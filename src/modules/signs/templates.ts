import { contrast, textOn } from '@/lib/color'
import { qrColor, qrModules } from './qr'
import { layoutText, type TextLayout, type Weight } from './text'

export type SignSize = 'a6' | '4x6' | 'a4' | 'letter' | 'screen'
export type SignStyle = 'gather' | 'classic' | 'modern' | 'bold'
export type SignOptions = {
  size: SignSize
  style: SignStyle
  headline: string
  subtext: string
  accent: string
  url: string
  pin?: string
  /** Shown small at the top of the gather style. */
  eventName?: string
  /** YYYY-MM-DD */
  eventDate?: string
}

/** Pixels, at 300 per inch for paper. */
export const PIXELS: Record<SignSize, readonly [number, number]> = {
  a6: [1240, 1748],
  '4x6': [1200, 1800],
  a4: [2480, 3508],
  letter: [2550, 3300],
  screen: [1920, 1080],
}

type Box = { x: number; y: number; w: number; h: number }

const rect = (b: Box, fill: string, r = 0) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${r}" fill="${fill}"/>`

function shape(t: TextLayout, x: number, y: number, fill: string): string {
  return t.d ? `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" d="${t.d}" fill="${fill}"/>` : ''
}

/** A QR code as large as fits, on white, with whole pixels per module so its edges stay sharp. */
function qr(url: string, accent: string, b: Box, align: 'left' | 'center', level: 'M' | 'Q' = 'M'): string {
  const { size, path } = qrModules(url, level)
  const each = Math.floor(Math.min(b.w, b.h) / size)
  const side = each * size
  const x = Math.round(align === 'center' ? b.x + (b.w - side) / 2 : b.x)
  const y = Math.round(b.y + (b.h - side) / 2)
  return `${rect({ x, y, w: side, h: side }, '#ffffff')}<path transform="translate(${x} ${y}) scale(${each})" d="${path}" fill="${qrColor(accent)}" shape-rendering="crispEdges"/>`
}

type Words = { headline: TextLayout; subtext: TextLayout; pin: TextLayout }

function words(o: SignOptions, maxWidth: number, size: number, align: 'left' | 'center'): Words {
  const text = (value: string, weight: Weight, scale: number, maxLines: number) =>
    layoutText(value, { weight, size: size * scale, maxWidth, maxLines, align })
  return {
    headline: text(o.headline, 800, 1, 3),
    subtext: text(o.subtext, 500, 0.4, 3),
    pin: o.pin ? text(`PIN ${o.pin}`, 800, 0.6, 1) : text('', 800, 1, 1),
  }
}

/** Stacks text and the code down the page, centered in the height that's left. */
function stack(o: SignOptions, area: Box, ink: string, align: 'left' | 'center', unit: number): string {
  const t = words(o, area.w, unit * 0.115, align)
  const gap = unit * 0.035
  const texts = [t.headline, t.subtext, t.pin].filter((x) => x.d)
  const used = texts.reduce((sum, x) => sum + x.height + gap, 0)
  const side = Math.min(area.w, area.h - used)
  let y = area.y + Math.max(0, (area.h - used - side) / 2)
  let out = shape(t.headline, area.x, y, ink)
  if (t.headline.d) y += t.headline.height + gap
  out += qr(o.url, o.accent, { x: area.x, y, w: area.w, h: side }, align)
  y += side + gap
  out += shape(t.subtext, area.x, y, ink)
  if (t.subtext.d) y += t.subtext.height + gap
  return out + shape(t.pin, area.x, y, ink)
}

function portrait(o: SignOptions, w: number, h: number): string {
  const unit = Math.min(w, h)
  const page = { x: 0, y: 0, w, h }
  const inset = (by: number): Box => ({ x: by, y: by, w: w - by * 2, h: h - by * 2 })
  switch (o.style) {
    case 'gather':
      return gatherPortrait(o, w, h)
    case 'classic': {
      const line = unit * 0.045
      const edge = unit * 0.022
      return rect(page, o.accent) + rect(inset(edge), '#ffffff', unit * 0.02) + stack(o, inset(line * 2), '#000000', 'center', unit)
    }
    case 'bold':
      return rect(page, o.accent) + stack(o, inset(unit * 0.075), textOn(o.accent), 'left', unit)
    case 'modern': {
      const pad = unit * 0.075
      const t = words(o, w - pad * 2, unit * 0.115, 'left')
      const top = Math.max(h * 0.2, t.headline.height + pad * 2)
      const gap = unit * 0.035
      const under = [t.subtext, t.pin].filter((x) => x.d)
      const below = under.reduce((sum, x) => sum + x.height + gap, 0)
      const room = h - top - pad * 2 - below
      let y = top + pad + room + gap
      let out = rect(page, '#ffffff') + rect({ x: 0, y: 0, w, h: top }, o.accent)
      out += shape(t.headline, pad, top - pad - t.headline.height, textOn(o.accent))
      out += qr(o.url, o.accent, { x: pad, y: top + pad, w: w - pad * 2, h: room }, 'left')
      out += shape(t.subtext, pad, y, '#000000')
      if (t.subtext.d) y += t.subtext.height + gap
      return out + shape(t.pin, pad, y, '#000000')
    }
  }
}

/** For projectors and TVs: words on the left, code on the right. */
function landscape(o: SignOptions, w: number, h: number): string {
  const pad = h * 0.09
  const split = w * 0.55
  const t = words(o, split - pad * 1.5, h * 0.17, 'left')
  const gap = h * 0.05
  const texts = [t.headline, t.subtext, t.pin].filter((x) => x.d)
  let y = (h - texts.reduce((sum, x) => sum + x.height, 0) - gap * Math.max(0, texts.length - 1)) / 2
  const page = { x: 0, y: 0, w, h }
  const back =
    o.style === 'classic'
      ? rect(page, '#ffffff') + rect({ x: 0, y: 0, w: h * 0.03, h }, o.accent)
      : o.style === 'modern'
        ? rect(page, '#ffffff') + rect({ x: 0, y: 0, w: split, h }, o.accent)
        : rect(page, o.accent)
  const ink = o.style === 'classic' ? '#000000' : textOn(o.accent)
  let out = back
  for (const x of texts) {
    out += shape(x, pad, y, ink)
    y += x.height + gap
  }
  return out + qr(o.url, o.accent, { x: split + pad / 2, y: pad, w: w - split - pad * 1.5, h: h - pad * 2 }, 'center')
}

const GATHER = { paper: '#fffdf9', ink: '#1d2a22', soft: '#5d6a61', pine: '#1f3b2d', mist: '#b9c7bd', peach: '#e9a07f' }

const outline = (b: Box, stroke: string, width: number, r: number) =>
  `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${r}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`

/** "AMELIA & JONAH · 14.06.27" */
function eyebrowText(o: SignOptions, fallback: string): string {
  const date = o.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(o.eventDate) ? o.eventDate.slice(2).split('-').reverse().join('.') : ''
  return [o.eventName?.trim(), date || fallback].filter(Boolean).join(' · ').toLocaleUpperCase('en')
}

const shortUrl = (url: string) => url.replace(/^https?:\/\//, '')

/** The code with a small "g." in the middle, drawn on a white tile. The stronger error correction covers the badge. */
function badgedQr(o: SignOptions, b: Box, mark: string): string {
  const { size } = qrModules(o.url, 'Q')
  const each = Math.floor(Math.min(b.w, b.h) / size)
  const side = each * size
  const x = Math.round(b.x + (b.w - side) / 2)
  const y = Math.round(b.y + (b.h - side) / 2)
  const badge = Math.round((side - 8 * each) * 0.17)
  const bx = x + (side - badge) / 2
  const by = y + (side - badge) / 2
  const g = layoutText('g', { weight: 800, family: 'figtree', size: badge * 0.62, maxWidth: badge, maxLines: 1 })
  const dot = layoutText('.', { weight: 800, family: 'figtree', size: badge * 0.62, maxWidth: badge, maxLines: 1 })
  const tx = bx + (badge - g.width - dot.width) / 2
  const ty = by + (badge - g.height) / 2 - badge * 0.04
  return (
    qr(o.url, o.accent, b, 'center', 'Q') +
    rect({ x: bx - each, y: by - each, w: badge + each * 2, h: badge + each * 2 }, '#ffffff', badge * 0.22) +
    shape(g, tx, ty, GATHER.ink) +
    shape(dot, tx + g.width, ty, mark)
  )
}

/** Off-white card, a thin line inside the edge, the event at the top, and three steps under the code. */
function gatherPortrait(o: SignOptions, w: number, h: number): string {
  const s = w / 420
  const mark = contrast(o.accent, GATHER.paper) >= 3 ? o.accent : GATHER.pine
  const pad = 44 * s
  const cw = w - pad * 2
  const text = (value: string, weight: 500 | 800, family: 'figtree' | 'mono', size: number, maxLines: number, more: { tracking?: number; leading?: number } = {}) =>
    layoutText(value, { weight, family, size: size * s, maxWidth: cw, maxLines, ...more })

  const eyebrow = text(eyebrowText(o, 'Our album'), 500, 'mono', 11, 1, { tracking: 0.12 })
  const headline = text(o.headline || 'Share your photos', 800, 'figtree', 50, 3, { tracking: -0.05, leading: 0.98 })
  const subtext = text(o.subtext, 500, 'figtree', 16, 3, { leading: 1.3 })
  const footer = text(['No app needed', o.pin && `PIN ${o.pin}`, shortUrl(o.url)].filter(Boolean).join(' · '), 500, 'mono', 9.5, 2, { leading: 1.4 })

  let out = rect({ x: 0, y: 0, w, h }, GATHER.paper) + outline({ x: 16 * s, y: 16 * s, w: w - 32 * s, h: h - 32 * s }, mark, 1.5 * s, 10 * s)
  let y = pad
  out += shape(eyebrow, pad, y, mark)
  y += eyebrow.height + 16 * s
  out += shape(headline, pad, y, GATHER.ink)
  y += headline.height + 12 * s
  if (subtext.d) {
    out += shape(subtext, pad, y, GATHER.soft)
    y += subtext.height
  }

  // From the bottom up: the footer, then the steps.
  const footerY = h - pad - footer.height
  out += shape(footer, pad, footerY, GATHER.soft)
  const r = 10 * s
  const stepsY = footerY - 22 * s - r * 2
  // The three steps spread across the width with even gaps between them.
  const gap = 7 * s
  const steps = ['Open camera', 'Scan', 'Add photos'].map((label) =>
    layoutText(label, { weight: 800, family: 'figtree', size: 12.5 * s, maxWidth: cw / 3 - r * 2 - gap, maxLines: 1 }),
  )
  const used = steps.reduce((sum, words) => sum + r * 2 + gap + words.width, 0)
  const between = Math.max(0, (cw - used) / 2)
  let x = pad
  steps.forEach((words, i) => {
    const n = layoutText(String(i + 1), { weight: 800, family: 'figtree', size: 11 * s, maxWidth: r * 2, maxLines: 1, align: 'center' })
    out += `<circle cx="${x + r}" cy="${stepsY + r}" r="${r}" fill="${mark}"/>`
    out += shape(n, x, stepsY + r - n.height / 2, textOn(mark))
    out += shape(words, x + r * 2 + gap, stepsY + r - words.height / 2, GATHER.ink)
    x += r * 2 + gap + words.width + between
  })

  const top = y + 22 * s
  const bottom = stepsY - 22 * s
  const side = Math.max(0, Math.min(200 * s, bottom - top, cw))
  return out + badgedQr(o, { x: pad, y: top + (bottom - top - side) / 2, w: cw, h: side }, mark)
}

/** For the venue screen: pine, the words on the left, the code on a white tile on the right. */
function gatherLandscape(o: SignOptions, w: number, h: number): string {
  const pad = h * 0.1
  const split = w * 0.58
  const cw = split - pad * 1.4
  const text = (value: string, weight: 500 | 800, family: 'figtree' | 'mono', size: number, maxLines: number, more: { tracking?: number; leading?: number } = {}) =>
    layoutText(value, { weight, family, size, maxWidth: cw, maxLines, ...more })
  const eyebrow = text(eyebrowText(o, 'Live album'), 500, 'mono', h * 0.026, 1, { tracking: 0.12 })
  const headline = text(o.headline || 'Scan to add your photos.', 800, 'figtree', h * 0.11, 3, { tracking: -0.045, leading: 0.98 })
  const subtext = text(o.subtext, 500, 'figtree', h * 0.034, 3, { leading: 1.3 })
  const footer = text(['No app needed', o.pin && `PIN ${o.pin}`, shortUrl(o.url)].filter(Boolean).join(' · '), 500, 'mono', h * 0.022, 1)
  const gap = h * 0.035
  const blocks = [eyebrow, headline, subtext].filter((x) => x.d)
  let y = (h - blocks.reduce((sum, x) => sum + x.height, 0) - gap * (blocks.length - 1)) / 2
  let out = rect({ x: 0, y: 0, w, h }, GATHER.pine)
  for (const [x, fill] of [
    [eyebrow, GATHER.peach],
    [headline, GATHER.paper],
    [subtext, GATHER.mist],
  ] as const) {
    if (!x.d) continue
    out += shape(x, pad, y, fill)
    y += x.height + gap
  }
  out += shape(footer, pad, h - pad * 0.7 - footer.height, GATHER.mist)
  const tile = Math.min(h - pad * 2, w - split - pad)
  const tx = split + (w - split - pad - tile) / 2
  const ty = (h - tile) / 2
  const inner = tile * 0.08
  return out + rect({ x: tx, y: ty, w: tile, h: tile }, '#ffffff', h * 0.04) + badgedQr(o, { x: tx + inner, y: ty + inner, w: tile - inner * 2, h: tile - inner * 2 }, GATHER.pine)
}

/** Shapes only: no text elements, no fonts, nothing that could be read as markup. */
export function signSvg(o: SignOptions): string {
  const [w, h] = PIXELS[o.size]
  const body =
    o.style === 'gather'
      ? o.size === 'screen'
        ? gatherLandscape(o, w, h)
        : gatherPortrait(o, w, h)
      : o.size === 'screen'
        ? landscape(o, w, h)
        : portrait(o, w, h)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`
}
