/**
 * The current time used to decide whether an imported match has started yet
 * (future match preview). For testing, localStorage `current-time` may hold a
 * local time like `2026-12-25 15:00`; that time is then used instead of the
 * real one. Anything else in that entry is ignored.
 */
export const CURRENT_TIME_KEY = 'current-time';

const TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/;

/** A local `yyyy-MM-dd HH:mm` time, or null when the text is no such (valid) time. */
export function parseCurrentTime(text: string | null): Date | null {
  // Also accept the text as a JSON string ("..."), as some storage editors write it.
  const match = text
    ?.trim()
    .replace(/^"(.*)"$/, '$1')
    .trim()
    .match(TIME_PATTERN);
  if (!match) return null;
  const [year, month, day, hours, minutes] = match.slice(1).map(Number);
  const d = new Date(year, month - 1, day, hours, minutes);
  const valid =
    d.getFullYear() === year &&
    d.getMonth() === month - 1 &&
    d.getDate() === day &&
    d.getHours() === hours &&
    d.getMinutes() === minutes;
  return valid ? d : null;
}

/** The real time, unless localStorage `current-time` holds a valid override. */
export function currentTime(): Date {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(CURRENT_TIME_KEY);
  } catch {
    // No storage: use the real time.
  }
  return parseCurrentTime(stored) ?? new Date();
}

/** True when the match has a known start time that is not reached yet at `now`. */
export function isFutureStart(startTime: string | null, now: Date): boolean {
  if (!startTime) return false;
  const start = new Date(startTime).getTime();
  return !Number.isNaN(start) && start > now.getTime();
}
