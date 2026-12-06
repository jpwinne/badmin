import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseCompetitionData } from './competition-import';
import { CURRENT_TIME_KEY } from './current-time';
import { buildImportPlan } from './import-plan';
import { MatchStateService } from './match-state.service';
import { resumeStep } from './match-switch.service';

// A women's encounter with both line-ups known (badman.app exposes them before the start).
const gp = (id: string, team: number, player: number) => ({
  id,
  fullName: id.toUpperCase(),
  team,
  player,
  single: 10,
  double: 10,
  mix: 12,
});

function planAt(date: string) {
  const encounter = {
    id: 'e1',
    date,
    home: { id: 'home', name: 'Home 1D', type: 'F', players: [] },
    away: { id: 'away', name: 'Away 1D', type: 'F', players: [] },
    games: [
      {
        order: 1,
        gameType: 'D',
        players: [gp('a', 1, 1), gp('b', 1, 2), gp('x', 2, 1), gp('y', 2, 2)],
      },
      {
        order: 2,
        gameType: 'D',
        players: [gp('a', 1, 1), gp('c', 1, 2), gp('z', 2, 1), gp('w', 2, 2)],
      },
    ],
  };
  const data = parseCompetitionData({ encounterCompetitions: { rows: [encounter] } });
  return buildImportPlan(data, data.encounters[0]);
}

describe('future match preview', () => {
  let state: MatchStateService;

  beforeEach(() => {
    localStorage.clear();
    // Local time, as a tester would set it.
    localStorage.setItem(CURRENT_TIME_KEY, '2026-12-06 18:00');
    TestBed.configureTestingModule({});
    state = TestBed.inject(MatchStateService);
  });

  afterEach(() => localStorage.clear());

  it('keeps the start time of an import', () => {
    expect(planAt('2026-12-06T20:00:00').startTime).toBe('2026-12-06T20:00:00');
  });

  it('shows only the preview for a match that has not started yet', () => {
    state.importMatch(planAt('2026-12-06T20:00:00'));
    expect(state.step()).toBe(10);
    // The line-ups are known, but no setup step can be reached before the start.
    state.goToStep(6);
    expect(state.step()).toBe(10);
    expect(resumeStep(state.state())).toBe(10);
  });

  it('goes to the preview from S1 too', () => {
    state.importMatch(planAt('2026-12-06T20:00:00'));
    state.goToStep(1);
    expect(state.step()).toBe(1);
    state.continueFromStep1();
    expect(state.step()).toBe(10);
  });

  it('works as before once the start time is reached', () => {
    state.importMatch(planAt('2026-12-06T18:00:00'));
    expect(state.step()).toBe(6);
  });

  it('follows the current-time override', () => {
    localStorage.setItem(CURRENT_TIME_KEY, '2026-12-06 21:00');
    state.importMatch(planAt('2026-12-06T20:00:00'));
    expect(state.step()).toBe(6);
  });

  it('forgets the start time when the competition type is changed by hand', () => {
    state.importMatch(planAt('2026-12-06T20:00:00'));
    state.setCompetitionType('men');
    expect(state.state().startTime).toBeNull();
  });
});
