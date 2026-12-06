import { afterEach, describe, expect, it } from 'vitest';
import { CURRENT_TIME_KEY, currentTime, isFutureStart, parseCurrentTime } from './current-time';

describe('parseCurrentTime', () => {
  it('reads a local yyyy-MM-dd HH:mm time', () => {
    expect(parseCurrentTime('2026-12-25 15:00')).toEqual(new Date(2026, 11, 25, 15, 0));
    expect(parseCurrentTime(' 2026-12-25T15:00 ')).toEqual(new Date(2026, 11, 25, 15, 0));
    expect(parseCurrentTime('"2026-12-25 15:00"')).toEqual(new Date(2026, 11, 25, 15, 0));
  });

  it('ignores anything else', () => {
    expect(parseCurrentTime(null)).toBeNull();
    expect(parseCurrentTime('')).toBeNull();
    expect(parseCurrentTime('2026-12-25')).toBeNull();
    expect(parseCurrentTime('2026-02-30 15:00')).toBeNull();
    expect(parseCurrentTime('2026-12-25 25:00')).toBeNull();
    expect(parseCurrentTime('tomorrow')).toBeNull();
  });
});

describe('currentTime', () => {
  afterEach(() => localStorage.removeItem(CURRENT_TIME_KEY));

  it('uses the localStorage override when it is a valid time', () => {
    localStorage.setItem(CURRENT_TIME_KEY, '2026-12-25 15:00');
    expect(currentTime()).toEqual(new Date(2026, 11, 25, 15, 0));
  });

  it('uses the real time without (a valid) override', () => {
    const before = Date.now();
    expect(currentTime().getTime()).toBeGreaterThanOrEqual(before);
    localStorage.setItem(CURRENT_TIME_KEY, 'nonsense');
    expect(currentTime().getTime()).toBeGreaterThanOrEqual(before);
  });
});

describe('isFutureStart', () => {
  const now = new Date('2026-12-06T18:00:00.000Z');

  it('is true only for a known start time after now', () => {
    expect(isFutureStart('2026-12-06T18:30:00.000Z', now)).toBe(true);
    expect(isFutureStart('2026-12-06T18:00:00.000Z', now)).toBe(false);
    expect(isFutureStart('2026-12-06T17:00:00.000Z', now)).toBe(false);
    expect(isFutureStart(null, now)).toBe(false);
    expect(isFutureStart('not a date', now)).toBe(false);
  });
});
