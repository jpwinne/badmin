import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CompetitionTypeStep } from '../steps/competition-type-step/competition-type-step';
import { parseCompetitionData } from './competition-import';
import { buildImportPlan } from './import-plan';
import { MatchStateService } from './match-state.service';
import { PlayerStorageService } from './player-storage.service';

// ----- fixture: a men's encounter; the rankings are those of the players in that encounter -----

const gp = (id: string, team: number, position: number, single: number, double: number) => ({
  id,
  fullName: id.toUpperCase(),
  team,
  player: position,
  single,
  double,
  mix: 12,
});

/** One double and one single, not played yet (line-ups known); `a` has the given rankings. */
function encounter(id: string, a: [single: number, double: number]) {
  return {
    id,
    date: '2026-11-29T18:00:00.000Z',
    home: { id: 'home', name: 'Home 1H', type: 'M', players: [] },
    away: { id: 'away', name: 'Away 1H', type: 'M', players: [] },
    games: [
      {
        order: 1,
        gameType: 'D',
        players: [
          gp('a', 1, 1, ...a),
          gp('b', 1, 2, 10, 9),
          gp('x', 2, 1, 10, 9),
          gp('y', 2, 2, 11, 11),
        ],
      },
      { order: 5, gameType: 'S', players: [gp('a', 1, 1, ...a), gp('x', 2, 1, 10, 9)] },
    ],
  };
}

function planOf(e: object) {
  const data = parseCompetitionData({ encounterCompetitions: { rows: [e] } });
  return buildImportPlan(data, data.encounters[0]);
}

describe('S1.1 importing a match saves its players to the player library', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('overwrites a player stored before with the name and rankings of the imported match', () => {
    const step = TestBed.createComponent(CompetitionTypeStep).componentInstance;
    const storage = TestBed.inject(PlayerStorageService);
    const state = TestBed.inject(MatchStateService);
    storage.save({
      id: 'a',
      name: 'Old name',
      gender: 'male',
      singleRanking: 12,
      doubleRanking: 12,
    });

    step.onImported(planOf(encounter('first', [9, 8])));
    expect(storage.get('a')).toMatchObject({ name: 'A', singleRanking: 9, doubleRanking: 8 });
    expect(storage.get('x')).toMatchObject({ singleRanking: 10, doubleRanking: 9 });

    step.onImported(planOf(encounter('second', [8, 7])));
    expect(storage.get('a')).toMatchObject({ singleRanking: 8, doubleRanking: 7 });
    expect(state.homeTeam().players.find((p) => p.id === 'a')).toMatchObject({
      singleRanking: 8,
      doubleRanking: 7,
    });
  });
});
