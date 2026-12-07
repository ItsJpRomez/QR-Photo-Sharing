import fs from 'node:fs'
import path from 'node:path'
import * as opentype from 'opentype.js'
import type { Font, PathCommand } from 'opentype.js'

export type Weight = 500 | 800
/** Bricolage covers the most letters, so the others fall back to it for anything they lack. */
export type Family = 'bricolage' | 'figtree' | 'mono'

// Plain Node sees this library as one default export; bundlers see named ones.
const { parse } = 'parse' in opentype ? opentype : (opentype as unknown as { default: typeof opentype }).default

const FILES: Record<Family, { name: string; parts: string[]; weights?: Weight }> = {
  bricolage: { name: 'bricolage-grotesque', parts: ['latin', 'latin-ext', 'vietnamese'] },
  figtree: { name: 'figtree', parts: ['latin', 'latin-ext'] },
  // One weight is bundled.
  mono: { name: 'jetbrains-mono', parts: ['latin', 'latin-ext'], weights: 500 },
}
const loaded = new Map<string, Font[]>()

/** The bundled fonts, so a sign looks the same whatever is installed on the server. */
function fonts(weight: Weight, family: Family = 'bricolage'): Font[] {
  const { name, parts, weights } = FILES[family]
  const w = weights ?? weight
  const key = `${family}-${w}`
  let list = loaded.get(key)
  if (!list) {
    const dir = path.join(/* turbopackIgnore: true */ process.cwd(), 'assets', 'fonts')
    list = parts.map((part) => {
      const file = fs.readFileSync(path.join(dir, `${name}-${part}-${w}-normal.woff`))
      return parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
    })
    loaded.set(key, list)
  }
  return list
}

function fontFor(ch: string, weight: Weight, family: Family = 'bricolage'): Font | undefined {
  const own = fonts(weight, family).find((f) => f.charToGlyphIndex(ch) > 0)
  return own ?? (family === 'bricolage' ? undefined : fontFor(ch, weight))
}

const n = (v: number) => String(Math.round(v * 100) / 100)

/** Written out here because the library's own version turns some tiny numbers into "NaN". */
function pathData(commands: PathCommand[]): string {
  return commands
    .map((c) => {
      switch (c.type) {
        case 'M':
        case 'L':
          return `${c.type}${n(c.x)} ${n(c.y)}`
        case 'Q':
          return `Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}`
        case 'C':
          return `C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}`
        case 'Z':
          return 'Z'
      }
    })
    .join('')
}

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** A letter with its accents, as separate code points if the font has no single glyph for it. */
function isDrawable(grapheme: string): boolean {
  return [...grapheme].every((ch) => /\s/.test(ch) || fontFor(ch, 800) !== undefined)
}

const graphemes = (text: string) => [...segmenter.segment(text.normalize('NFC'))].map((s) => s.segment)

/** Characters a sign can't print. */
export function unsupportedGlyphs(text: string): string[] {
  return [...new Set(graphemes(text).filter((g) => !isDrawable(g)))]
}

export function printable(text: string): string {
  return graphemes(text)
    .filter(isDrawable)
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}

type Face = { weight: Weight; family?: Family; tracking?: number }

function advance(ch: string, face: Face, size: number): number {
  const font = fontFor(ch, face.weight, face.family) ?? fonts(face.weight, face.family)[0]!
  return ((font.charToGlyph(ch).advanceWidth ?? 0) / font.unitsPerEm) * size + (face.tracking ?? 0) * size
}

function measure(text: string, face: Face, size: number): number {
  let width = 0
  for (const ch of text) width += advance(ch, face, size)
  return width - (text ? (face.tracking ?? 0) * size : 0)
}

/** Breaks text into lines. Words are split only when allowed. Null when a word doesn't fit. */
function wrap(text: string, face: Face, size: number, maxWidth: number, split: boolean): string[] | null {
  const lines: string[] = []
  let line = ''
  for (let word of text.split(' ')) {
    const joined = line ? `${line} ${word}` : word
    if (measure(joined, face, size) <= maxWidth) {
      line = joined
      continue
    }
    if (line) lines.push(line)
    line = ''
    while (measure(word, face, size) > maxWidth) {
      if (!split) return null
      let fits = 1
      while (fits < word.length && measure(word.slice(0, fits + 1), face, size) <= maxWidth) fits++
      lines.push(word.slice(0, fits))
      word = word.slice(fits)
    }
    line = word
  }
  if (line) lines.push(line)
  return lines
}

export type TextOptions = {
  weight: Weight
  size: number
  maxWidth: number
  maxLines: number
  align?: 'left' | 'center'
  family?: Family
  /** Extra space between letters, in ems; negative draws them closer. */
  tracking?: number
  /** Line height, in ems. */
  leading?: number
}
export type TextLayout = { d: string; lines: number; fontSize: number; width: number; height: number }

const LEADING = 1.12
const SMALLEST = 0.4

/** Text as shapes, shrunk and wrapped to fit. The top left corner is at 0,0. */
export function layoutText(raw: string, o: TextOptions): TextLayout {
  const text = printable(raw)
  if (!text) return { d: '', lines: 0, fontSize: o.size, width: 0, height: 0 }

  let fontSize = o.size
  let lines: string[] | null = null
  for (const split of [false, true]) {
    for (fontSize = split ? o.size * SMALLEST : o.size; fontSize > (split ? 4 : o.size * SMALLEST); fontSize *= 0.95) {
      lines = wrap(text, o, fontSize, o.maxWidth, split)
      if (lines && lines.length <= o.maxLines) break
      lines = null
    }
    if (lines) break
  }
  lines ??= [text]

  const widths = lines.map((l) => measure(l, o, fontSize))
  const main = fonts(o.weight, o.family)[0]!
  const ascent = (main.ascender / main.unitsPerEm) * fontSize
  const step = fontSize * (o.leading ?? LEADING)
  let d = ''
  for (const [i, line] of lines.entries()) {
    let x = o.align === 'center' ? (o.maxWidth - widths[i]!) / 2 : 0
    for (const ch of line) {
      const font = fontFor(ch, o.weight, o.family) ?? main
      const glyph = font.charToGlyph(ch)
      if (!/\s/.test(ch)) d += pathData(glyph.getPath(x, ascent + i * step, fontSize).commands)
      x += advance(ch, o, fontSize)
    }
  }
  const descent = (-main.descender / main.unitsPerEm) * fontSize
  return { d, lines: lines.length, fontSize, width: Math.max(...widths), height: (lines.length - 1) * step + ascent + descent }
}
