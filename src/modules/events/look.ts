/** How an event presents itself. Safe to use on both server and client. */

export const EVENT_KINDS = ['wedding', 'birthday', 'company', 'party', 'conference', 'other'] as const
export type EventKind = (typeof EVENT_KINDS)[number]
export type TitleStyle = 'modern' | 'classic'

export const KIND_LABEL: Record<EventKind, string> = {
  wedding: 'Wedding',
  birthday: 'Birthday',
  company: 'Company event',
  party: 'Party',
  conference: 'Conference',
  other: 'Something else',
}

/** The kind of event and how its title is set, for events made before either was chosen too. */
export function eventLook(event: { settings: { kind?: EventKind; titleStyle?: TitleStyle } }): { kind: EventKind; titleStyle: TitleStyle } {
  return { kind: event.settings.kind ?? 'other', titleStyle: event.settings.titleStyle ?? 'modern' }
}
