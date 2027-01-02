/*
 * Which day's being looked at, and whether it's that day, today or the whole year. The map and the charts
 * share it, so going from one to the other stays on the same day. It's only kept while the site's open.
 */
export const SPANS = { now: "Today so far", day: "A day", year: "The year" } as const;
export type Span = keyof typeof SPANS;
/** Without a date, it's the last one there is. */
type Looking = { span: Span; date: string | null };

export const START: Looking = { span: "now", date: null };
let looking = START;
const listeners = new Set<() => void>();

export const lookingAt = () => looking;
export function look(next: Partial<Looking>) {
  looking = { ...looking, ...next };
  for (const l of listeners) l();
}
export function watchLooking(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}
