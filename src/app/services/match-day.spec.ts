import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { dayEncountersRequest, localDayRange } from './badman-api';
import { dayKey, dayOf, formatDay, isSameDay, parseDayKey } from './match-day';
import { MatchDayService } from './match-day.service';

describe('S1.8 match day helpers', () => {
  it('converts between dates and date picker values', () => {
    const day = new Date(2026, 10, 30, 23, 45);
    expect(dayKey(day)).toBe('2026-11-30');
    expect(formatDay(day)).toBe('30/11/2026');
    expect(parseDayKey('2026-11-30')).toEqual(dayOf(day));
    expect(dayOf(day).getHours()).toBe(12);
  });

  it('rejects empty and impossible dates', () => {
    expect(parseDayKey('')).toBeNull();
    expect(parseDayKey('2026-02-30')).toBeNull();
    expect(parseDayKey('30/11/2026')).toBeNull();
  });

  it('asks badman.app for the whole chosen day', () => {
    const day = parseDayKey('2026-12-06')!;
    const { from, to } = localDayRange(day);
    expect(isSameDay(new Date(from), day)).toBe(true);
    expect(isSameDay(new Date(to), day)).toBe(true);
    expect(dayEncountersRequest(day, 'men').variables['encounters']).toEqual({
      date: { $and: [{ $gte: from }, { $lte: to }] },
    });
  });
});

describe('S1.8 MatchDayService', () => {
  let matchDay: MatchDayService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    matchDay = TestBed.inject(MatchDayService);
  });

  it('starts at today', () => {
    expect(isSameDay(matchDay.day(), new Date())).toBe(true);
    expect(matchDay.isToday()).toBe(true);
    expect(matchDay.dayText()).toBe(formatDay(new Date()));
  });

  it('takes the day of the date picker, and ignores an empty value', () => {
    matchDay.setFromKey('2026-12-06');
    expect(dayKey(matchDay.day())).toBe('2026-12-06');
    expect(matchDay.isToday()).toBe(false);
    matchDay.setFromKey('');
    expect(dayKey(matchDay.day())).toBe('2026-12-06');
  });

  it('goes back to today when the app is shown again on a later day', () => {
    matchDay.setFromKey('2026-12-06');
    matchDay.resetIfNewDay(new Date()); // still the day the app was loaded: keep the choice
    expect(dayKey(matchDay.day())).toBe('2026-12-06');

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    matchDay.resetIfNewDay(tomorrow);
    expect(dayKey(matchDay.day())).toBe(dayKey(tomorrow));
  });
});
