import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BadmanRefreshService } from './badman-refresh.service';
import { parseCompetitionData } from './competition-import';
import { buildImportPlan } from './import-plan';
import { MatchStateService } from './match-state.service';

// ----- fixture: a men's encounter as badman.app returns it, with some games played -------------

const player = (id: string, team: number, position = 1) => ({
  id,
  fullName: id.toUpperCase(),
  team,
  player: position,
  single: 9,
  double: 9,
});

/** HD1-HD3 then HE1-HE3; the games with an order in `played` have a winner and a score. */
function encounter(played: number[]) {
  const home = ['a', 'b', 'c'];
  const away = ['x', 'y', 'z'];
  const pairs = [
    [0, 1],
    [0, 2],
    [1, 2],
  ];
  const result = (order: number) =>
    played.includes(order)
      ? { winner: 1, set1Team1: 21, set1Team2: 10 + order, set2Team1: 21, set2Team2: 5 }
      : { winner: 0, set1Team1: null, set1Team2: null };
  const doubles = pairs.map(([i, j], n) => ({
    gameType: 'D',
    order: n + 1,
    ...result(n + 1),
    players: [player(home[i], 1), player(home[j], 1, 2), player(away[i], 2), player(away[j], 2, 2)],
  }));
  const singles = home.map((id, n) => ({
    gameType: 'S',
    order: n + 5,
    ...result(n + 5),
    players: [player(id, 1), player(away[n], 2)],
  }));
  return {
    id: 'enc',
    date: '2026-11-29T18:00:00.000Z',
    home: { id: 'home-team', name: 'Home 1H', type: 'M', players: [] },
    away: { id: 'away-team', name: 'Away 1H', type: 'M', players: [] },
    games: [...doubles, ...singles],
  };
}

const answer = (played: number[]) => ({ encounterCompetitions: { rows: [encounter(played)] } });

function planOf(played: number[]) {
  const data = parseCompetitionData(answer(played));
  return buildImportPlan(data, data.encounters[0]);
}

const BADMAN = { encounterId: 'enc' };

describe('S1.4 refresh from badman.app (MatchStateService.applyBadmanRefresh)', () => {
  let service: MatchStateService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(MatchStateService);
  });

  it('starts the live match when games got played since the import', () => {
    service.importMatch({ ...planOf([]), badman: BADMAN });
    expect(service.step()).toBe(6);
    expect(service.state().badman).toEqual(BADMAN);

    expect(service.applyBadmanRefresh(planOf([1, 5]))).toBe(2);
    expect(service.step()).toBe(9);
    expect(service.liveSnapshot().playedOrder).toEqual([
      { category: 'menDoubles', index: 0 },
      { category: 'menSingles', index: 0 },
    ]);
    expect(service.scores().map((s) => s.sets)).toEqual([
      [
        [21, 11],
        [21, 5],
      ],
      [
        [21, 15],
        [21, 5],
      ],
    ]);
  });

  it('adds only the newly played games, after the injuries already recorded', () => {
    service.importMatch({ ...planOf([1]), badman: BADMAN });
    service.addInjury('home', 'c');

    expect(service.applyBadmanRefresh(planOf([1, 2, 5]))).toBe(2);
    expect(service.live().actions).toEqual([
      { type: 'play', category: 'menDoubles', index: 0 },
      { type: 'injury', side: 'home', playerId: 'c' },
      { type: 'play', category: 'menDoubles', index: 1 },
      { type: 'play', category: 'menSingles', index: 0 },
    ]);
    expect(service.liveSnapshot().injuries).toEqual([{ side: 'home', playerId: 'c' }]);
  });

  it('only updates the scores when nothing new was played, and never unplays a match', () => {
    service.importMatch({ ...planOf([1, 2]), badman: BADMAN });
    service.playMatch('menSingles', 2);
    const actions = service.live().actions;

    expect(service.applyBadmanRefresh(planOf([1]))).toBe(0);
    expect(service.live().actions).toEqual(actions);
    expect(service.scores().length).toBe(1);
  });
});

describe('S1.4 BadmanRefreshService', () => {
  let service: MatchStateService;
  let refresh: BadmanRefreshService;
  const fetchAnswer = (data: unknown) =>
    vi.fn().mockResolvedValue(new Response(JSON.stringify({ data }), { status: 200 }));

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(MatchStateService);
    refresh = TestBed.inject(BadmanRefreshService);
  });

  it('is only offered for a match imported from badman.app', () => {
    service.importMatch(planOf([]));
    expect(refresh.available()).toBe(false);
    service.importMatch({ ...planOf([]), badman: BADMAN });
    expect(refresh.available()).toBe(true);
  });

  it('loads only the imported encounter again and reports what changed', async () => {
    service.importMatch({ ...planOf([1]), badman: BADMAN });
    const fetchFn = fetchAnswer(answer([1, 2, 3]));
    await refresh.refresh(fetchFn);

    expect(JSON.parse(fetchFn.mock.calls[0][1].body).variables).toEqual({
      where: { id: 'enc' },
      take: 1,
    });
    expect(service.liveSnapshot().playedOrder.length).toBe(3);
    expect(refresh.result()).toEqual({ key: 'app.refreshNew', params: { count: 2 } });
    expect(refresh.refreshing()).toBe(false);
  });

  it('reports a match that is gone, or a failed connection', async () => {
    service.importMatch({ ...planOf([]), badman: BADMAN });
    await refresh.refresh(fetchAnswer({ encounterCompetitions: { rows: [] } }));
    expect(refresh.result()).toEqual({ key: 'app.refreshNotFound' });
    await refresh.refresh(vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(refresh.result()).toEqual({ key: 'app.refreshFailed' });
    expect(service.step()).toBe(6);
  });
});
