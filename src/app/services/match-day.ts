/**
 * S1.8: the match day: the day whose matches are loaded from badman.app. Pure
 * helpers; the chosen day itself is in MatchDayService.
 */

/** The calendar day of `d` (local time), at noon so that DST changes never shift it. */
export function dayOf(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
}

/** `yyyy-MM-dd` in local time, the value format of an `<input type="date">`. */
export function dayKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The day of a `yyyy-MM-dd` text, or null when it is no valid date. */
export function parseDayKey(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const d = new Date(year, month - 1, day, 12);
  return d.getMonth() === month - 1 && d.getDate() === day ? d : null;
}

/** `dd/MM/yyyy`, as the app shows dates elsewhere. */
export function formatDay(d: Date): string {
  const [year, month, day] = dayKey(d).split('-');
  return `${day}/${month}/${year}`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return dayKey(a) === dayKey(b);
}
