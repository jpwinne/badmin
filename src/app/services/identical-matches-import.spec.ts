import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { DoublePair, LiveMatch } from '../models/match-state.model';
import { MatchesCorrected } from '../steps/matches-corrected/matches-corrected';
import { MatchesOverview } from '../steps/matches-overview/matches-overview';
import { parseCompetitionData } from './competition-import';
import { buildImportPlan } from './import-plan';
import { MatchStateService } from './match-state.service';
import { correctedAwaySetup } from './match-verification';

/**
 * S6.1 / S6.2 / S7 together with S1.1 / S1.4: an imported men's encounter
 * whose line-ups hold two identical doubles (HD2 and HD3 are both C+D against
 * U+V). Not played yet, the app must load it as it is, flag the clash on S6 and
 * play the corrected setup. Already played, the identical games are what really
 * happened: they load and replay without the correction.
 */

// ----- fixture shaped like a federation / badman.app encounter -----

const RANK: Record<string, [single: number, double: number]> = {
  a: [7, 7],
  b: [8, 8],
  c: [8, 9],
  d: [9, 9],
  e: [10, 10],
  f: [10, 11],
  g: [11, 11],
  s: [7, 8],
  t: [8, 8],
  u: [9, 9],
  v: [9, 10],
  w: [10, 10],
  x: [11, 11],
  y: [11, 12],
};

const gp = (id: string, team: number, player: number) => ({
  id,
  fullName: `Player ${id.toUpperCase()}`,
  team,
  player,
  single: RANK[id][0],
  double: RANK[id][1],
  mix: 12,
});

type Sets = [number, number][];

function game(order: number, gameType: 'D' | 'S', home: string[], away: string[], sets: Sets = []) {
  const setFields = Object.fromEntries(
    sets.flatMap(([h, a], i) => [
      [`set${i + 1}Team1`, h],
      [`set${i + 1}Team2`, a],
    ]),
  );
  return {
    id: `game-${order}`,
    order,
    gameType,
    winner: sets.length ? 1 : 0,
    players: [...home.map((id, i) => gp(id, 1, i + 1)), ...away.map((id, i) => gp(id, 2, i + 1))],
    ...setFields,
  };
}

const HD2_SETS: Sets = [
  [21, 15],
  [21, 18],
];
const HD3_SETS: Sets = [
  [15, 21],
  [21, 19],
  [21, 17],
];

/** HD2 and HD3 are identical: C+D against U+V. With `played`, HD1-HD3 have scores. */
function encounter(played: boolean) {
  return {
    id: 'enc-identical',
    date: '2026-11-29T18:00:00.000Z',
    homeScore: played ? 3 : 0,
    awayScore: 0,
    home: { id: 'home', name: 'Home 1H', type: 'M', players: [] },
    away: { id: 'away', name: 'Away 1H', type: 'M', players: [] },
    games: [
      game(1, 'D', ['a', 'b'], ['s', 't'], played ? [[21, 10]] : []),
      game(2, 'D', ['c', 'd'], ['u', 'v'], played ? HD2_SETS : []),
      game(3, 'D', ['c', 'd'], ['u', 'v'], played ? HD3_SETS : []),
      game(4, 'D', ['e', 'f'], ['w', 'x']),
      game(5, 'S', ['a'], ['s']),
      game(6, 'S', ['c'], ['u']),
      game(7, 'S', ['e'], ['w']),
      game(8, 'S', ['g'], ['y']),
    ],
    drawCompetition: {
      id: 'draw',
      name: '3e Provinciale',
      subEventCompetition: { eventType: 'M' },
    },
  };
}

/** The JSON text as pasted or loaded in the S1.1 popup, parsed into an import plan. */
function planOf(played: boolean) {
  const json = JSON.parse(JSON.stringify({ encounterCompetitions: { rows: [encounter(played)] } }));
  const data = parseCompetitionData(json);
  return buildImportPlan(data, data.encounters[0]);
}

const pair = (player1Id: string, player2Id: string): DoublePair => ({ player1Id, player2Id });

function doublesOf(matches: LiveMatch[], index: number) {
  const m = matches.find((x) => x.category === 'menDoubles' && x.index === index)!;
  return { home: m.home.map((p) => p.playerId), away: m.away.map((p) => p.playerId) };
}

/** Re-creates the service, so the state is read back from localStorage (an app reload). */
function reload(): MatchStateService {
  TestBed.tick(); // the persisting effect writes the state
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({});
  return TestBed.inject(MatchStateService);
}

describe('identical matches in an imported encounter (S1.1 + S6.1)', () => {
  let service: MatchStateService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(MatchStateService);
  });

  it('parses both identical games into HD2 and HD3', () => {
    const plan = planOf(false);
    expect(plan.competitionType).toBe('men');
    expect(plan.home.players.map((p) => p.id).sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(plan.away.players.map((p) => p.id).sort()).toEqual(['s', 't', 'u', 'v', 'w', 'x', 'y']);
    expect(plan.home.setup?.menDoubles).toEqual([
      pair('a', 'b'),
      pair('c', 'd'),
      pair('c', 'd'),
      pair('e', 'f'),
    ]);
    expect(plan.away.setup?.menDoubles).toEqual([
      pair('s', 't'),
      pair('u', 'v'),
      pair('u', 'v'),
      pair('w', 'x'),
    ]);
    expect(plan.home.setup?.menSingles).toEqual(['a', 'c', 'e', 'g']);
    expect(plan.away.setup?.menSingles).toEqual(['s', 'u', 'w', 'y']);
    expect(plan.playedSlots).toEqual([]);
  });

  describe('not played yet', () => {
    beforeEach(() => service.importMatch(planOf(false)));

    it('opens S6 with the line-ups as imported (the correction is not written)', () => {
      expect(service.step()).toBe(6);
      expect(service.awayTeam().setup.menDoubles[1]).toEqual(pair('u', 'v'));
      expect(service.awayTeam().setup.menDoubles[2]).toEqual(pair('u', 'v'));
      expect(service.awayTeam().setup.completed).toBe(true);
    });

    it('S6 flags HD2 and HD3 as identical and S6.2 shows the HD3/HD4 swap', () => {
      const overview = TestBed.createComponent(MatchesOverview).componentInstance;
      const verification = overview.verification();
      expect(verification.hasConflict).toBe(true);
      expect(verification.conflictDescriptions).toEqual([
        { key: 'verify.identical', params: { first: 'HD2', second: 'HD3' } },
      ]);

      overview.fixIdenticalMatches();
      expect(service.step()).toBe(7);
      const corrected = TestBed.createComponent(MatchesCorrected).componentInstance;
      expect(corrected.verification().fixExplanations).toEqual([
        { key: 'verify.switched', params: { first: 'HD3', second: 'HD4' } },
      ]);
      const doubles = corrected.rows().filter((r) => r.ref.category === 'menDoubles');
      expect(doubles.map((r) => r.awayIds)).toEqual([
        ['s', 't'],
        ['u', 'v'],
        ['w', 'x'],
        ['u', 'v'],
      ]);
    });

    it('S7 -> S8 starts the live match with the corrected away doubles', () => {
      service.goToStep(8);
      service.startMatch();
      const start = service.live().start;
      expect(doublesOf(start, 1)).toEqual({ home: ['c', 'd'], away: ['u', 'v'] });
      expect(doublesOf(start, 2)).toEqual({ home: ['c', 'd'], away: ['w', 'x'] });
      expect(doublesOf(start, 3)).toEqual({ home: ['e', 'f'], away: ['u', 'v'] });
      // The stored away setup itself still holds the original line-up.
      expect(service.awayTeam().setup.menDoubles[2]).toEqual(pair('u', 'v'));
    });

    it('still flags the clash after the app reloads the saved state', () => {
      const reloaded = reload();
      expect(reloaded.step()).toBe(6);
      const setup = correctedAwaySetup(
        reloaded.homeTeam().setup,
        reloaded.awayTeam().setup,
        reloaded.competitionType(),
      );
      expect(reloaded.awayTeam().setup.menDoubles[2]).toEqual(pair('u', 'v'));
      expect(setup.menDoubles[2]).toEqual(pair('w', 'x'));
    });

    it('S1.4: a refresh that finds HD2 and HD3 played starts S8 without the correction', () => {
      const added = service.applyBadmanRefresh(planOf(true));
      expect(added).toBe(3);
      expect(service.step()).toBe(9);
      const snapshot = service.liveSnapshot();
      expect(doublesOf(snapshot.matches, 1)).toEqual({ home: ['c', 'd'], away: ['u', 'v'] });
      expect(doublesOf(snapshot.matches, 2)).toEqual({ home: ['c', 'd'], away: ['u', 'v'] });
      const played = snapshot.matches.filter((m) => m.played).map((m) => m.index);
      expect(played).toEqual([0, 1, 2]);
    });
  });

  describe('already played', () => {
    beforeEach(() => service.importMatch(planOf(true)));

    it('opens S8 with both identical games played, as they really were', () => {
      expect(service.step()).toBe(9);
      const snapshot = service.liveSnapshot();
      expect(doublesOf(snapshot.matches, 1)).toEqual({ home: ['c', 'd'], away: ['u', 'v'] });
      expect(doublesOf(snapshot.matches, 2)).toEqual({ home: ['c', 'd'], away: ['u', 'v'] });
      expect(doublesOf(snapshot.matches, 3)).toEqual({ home: ['e', 'f'], away: ['w', 'x'] });
      const played = snapshot.matches.filter((m) => m.played);
      expect(played.map((m) => `${m.category}${m.index}`)).toEqual([
        'menDoubles0',
        'menDoubles1',
        'menDoubles2',
      ]);
    });

    it('keeps a separate score for each identical game (S1.3)', () => {
      const scores = service.scores();
      const hd2 = scores.find((s) => s.category === 'menDoubles' && s.index === 1);
      const hd3 = scores.find((s) => s.category === 'menDoubles' && s.index === 2);
      expect(hd2?.sets).toEqual(HD2_SETS);
      expect(hd3?.sets).toEqual(HD3_SETS);
    });

    it('loads the same live match again after the app reloads the saved state', () => {
      const before = service.live();
      const reloaded = reload();
      expect(reloaded.step()).toBe(9);
      expect(reloaded.live()).toEqual(before);
      expect(doublesOf(reloaded.liveSnapshot().matches, 2)).toEqual({
        home: ['c', 'd'],
        away: ['u', 'v'],
      });
    });

    it('going back to S7 and on to S8 continues the live match uncorrected', () => {
      service.goToStep(8);
      service.startMatch();
      expect(doublesOf(service.live().start, 2)).toEqual({
        home: ['c', 'd'],
        away: ['u', 'v'],
      });
    });
  });
});
