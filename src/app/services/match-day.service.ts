import { computed, Injectable, signal } from '@angular/core';
import { dayKey, dayOf, formatDay, isSameDay, parseDayKey } from './match-day';

/**
 * S1.8: the match day chosen on S1 (date picker). It is not stored: it starts
 * at today whenever the app is loaded, and goes back to today when the app is
 * shown again on a later day (on a phone the app often keeps running in the
 * background for days).
 */
@Injectable({ providedIn: 'root' })
export class MatchDayService {
  private readonly daySignal = signal(dayOf(new Date()));
  /** The day the app was loaded (or last reset), to notice a new day. */
  private startedOn = dayKey(new Date());

  readonly day = this.daySignal.asReadonly();
  /** `dd/MM/yyyy`, for texts. */
  readonly dayText = computed(() => formatDay(this.daySignal()));

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') this.resetIfNewDay();
      });
    }
  }

  /** Is the chosen day today (asked each time: the clock moves on)? */
  isToday(now: Date = new Date()): boolean {
    return isSameDay(this.daySignal(), now);
  }

  /** Sets the day from a date picker value (`yyyy-MM-dd`); an empty or invalid value is ignored. */
  setFromKey(value: string): void {
    const day = parseDayKey(value);
    if (day) this.daySignal.set(day);
  }

  /** Back to today, whatever day was picked. */
  resetToToday(now: Date = new Date()): void {
    this.startedOn = dayKey(now);
    this.daySignal.set(dayOf(now));
  }

  /** Back to today when the calendar day changed since the app was loaded. */
  resetIfNewDay(now: Date = new Date()): void {
    if (dayKey(now) === this.startedOn) return;
    this.startedOn = dayKey(now);
    this.daySignal.set(dayOf(now));
  }
}
