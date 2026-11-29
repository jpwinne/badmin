import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseCompetitionText } from './competition-import';
import { buildImportPlan } from './import-plan';
import { findMatch } from './live-match';
import { MatchStateService } from './match-state.service';

/** Builds a small, fully assigned men's team on both sides for S8 testing. */
function setUpMenMatch(state: MatchStateService): {
  jan: string;
  jurgen: string;
  joost: string;
  ed: string;
} {
  state.setCompetitionType('men');
  const names = ['Jan', 'Jurgen', 'Joost', 'Ed'] as const;
  const ids: Record<string, string> = {};
  names.forEach((name, i) => {
    state.addPlayer('home', { name, gender: 'male', singleRanking: i + 7, doubleRanking: i + 7 });
    state.addPlayer('away', {
      name: `A${name}`,
      gender: 'male',
      singleRanking: i + 7,
      doubleRanking: i + 7,
    });
  });
  state.homeTeam().players.forEach((p) => (ids[p.name] = p.id));
  const [jan, jurgen, joost, ed] = names.map((n) => ids[n]);
  state.setDoublePair('home', 'menDoubles', 0, { player1Id: jan, player2Id: jurgen });
  state.setDoublePair('home', 'menDoubles', 1, { player1Id: joost, player2Id: ed });
  state.setSingle('home', 'menSingles', 0, jan);
  state.setSingle('home', 'menSingles', 1, jurgen);
  state.startMatch();
  return { jan, jurgen, joost, ed };
}

describe('MatchStateService S8 (play the entire competition)', () => {
  let service: MatchStateService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MatchStateService] });
    service = TestBed.inject(MatchStateService);
  });

  const played = () =>
    service.liveSnapshot().playedOrder.map((r) => ({ category: r.category, index: r.index }));
  const hd = (index: number) =>
    findMatch(service.liveSnapshot().matches, { category: 'menDoubles', index })!;

  it('S7 -> S8: start match freezes the setups into the live start', () => {
    const { jan, jurgen } = setUpMenMatch(service);
    expect(service.state().step).toBe(9);
    expect(hd(0).home.map((p) => p.originalId)).toEqual([jan, jurgen]);
    expect(hd(0).home.map((p) => p.playerId)).toEqual([jan, jurgen]);
  });

  it('S8.1 / S8.2: playing a match is logged in order; undo restores it', () => {
    setUpMenMatch(service);
    service.playMatch('menDoubles', 0);
    service.playMatch('menSingles', 0);
    expect(played()).toEqual([
      { category: 'menDoubles', index: 0 },
      { category: 'menSingles', index: 0 },
    ]);
    service.undoLast();
    expect(played()).toEqual([{ category: 'menDoubles', index: 0 }]);
  });

  it('S8.1: a played match is frozen, unaffected by a later injury to a participant', () => {
    const { jan } = setUpMenMatch(service);
    service.playMatch('menDoubles', 0);
    service.addInjury('home', jan);
    expect(hd(0).home[0].playerId).toBe(jan);
  });

  it('S8.3 / S8.4: undo always reverses the last action', () => {
    const { jan } = setUpMenMatch(service);
    service.addInjury('home', jan);
    service.playMatch('menDoubles', 1);
    service.undoLast();
    expect(service.liveSnapshot().injuries).toHaveLength(1);
    expect(played()).toEqual([]);
    service.undoLast();
    expect(service.liveSnapshot().injuries).toHaveLength(0);
    expect(hd(0).home[0].playerId).toBe(jan);
  });

  it('S8.3.2: a replacer is an undoable action and never touches the S3 setup', () => {
    const { jan, jurgen } = setUpMenMatch(service);
    service.addPlayer('home', { name: 'Piet', gender: 'male', singleRanking: 8, doubleRanking: 8 });
    service.addPlayer('home', { name: 'Kris', gender: 'male', singleRanking: 8, doubleRanking: 8 });
    const idOf = (n: string) => service.homeTeam().players.find((p) => p.name === n)!.id;
    service.addInjury('home', jan);
    service.setReplacement('home', 'menDoubles', 0, 0, idOf('Piet'));
    // Changing the same dropdown right away overwrites instead of stacking.
    service.setReplacement('home', 'menDoubles', 0, 0, idOf('Kris'));
    expect(service.live().actions).toHaveLength(2);
    expect(hd(0).home[0]).toEqual({ originalId: jan, playerId: idOf('Kris'), injuredId: jan });
    expect(service.homeTeam().setup.menDoubles[0]).toEqual({ player1Id: jan, player2Id: jurgen });
    service.undoLast();
    expect(hd(0).home[0].playerId).toBeNull();
  });

  it('S8.3.2.2: rearranging doubles only re-sorts unplayed matches and is undoable', () => {
    const { joost, ed } = setUpMenMatch(service);
    service.playMatch('menDoubles', 0);
    const before = hd(0);
    service.rearrange('home', 'menDoubles');
    expect(hd(0)).toEqual(before);
    service.undoLast();
    expect(hd(1).home.map((p) => p.playerId)).toEqual([joost, ed]);
  });

  it('S8.3.2.2 "join couple": merges two incomplete pairs into the lower-indexed match', () => {
    const { jan, jurgen, joost, ed } = setUpMenMatch(service);
    service.addInjury('home', jurgen);
    service.addInjury('home', ed);
    service.joinCouple('home', 'menDoubles', 1, 0);
    expect(hd(0).home.map((p) => p.playerId)).toEqual([jan, joost]);
    expect(hd(1).home.map((p) => p.playerId)).toEqual([null, null]);
    expect(hd(1).home.map((p) => p.originalId)).toEqual([joost, ed]);
    service.undoLast();
    expect(hd(0).home.map((p) => p.injuredId)).toEqual([null, jurgen]);
    expect(hd(1).home[0].playerId).toBe(joost);
  });

  it('S7: going back and starting again keeps an ongoing live match', () => {
    setUpMenMatch(service);
    service.playMatch('menDoubles', 0);
    service.goToStep(8);
    service.startMatch();
    expect(played()).toEqual([{ category: 'menDoubles', index: 0 }]);
  });
});

describe('MatchStateService: setup changes during match play', () => {
  let service: MatchStateService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MatchStateService] });
    service = TestBed.inject(MatchStateService);
  });

  it('freezes the rosters into the live start', () => {
    setUpMenMatch(service);
    expect(service.live().rosters.home).toEqual(service.homeTeam().players);
    expect(service.matchInPlay()).toBe(false);
  });

  it('without recorded actions, setup changes apply directly and a new start is frozen', () => {
    const { jan } = setUpMenMatch(service);
    service.updatePlayer('home', jan, { doubleRanking: 12 });
    expect(service.setupChangePending()).toBe(false);
    service.startMatch();
    expect(service.live().rosters.home.find((p) => p.id === jan)!.doubleRanking).toBe(12);
  });

  it('holds a setup change back while a match is in play; cancel keeps everything', () => {
    const { jan } = setUpMenMatch(service);
    service.playMatch('menDoubles', 0);
    const revision = service.setupRevision();
    service.setSingle('home', 'menSingles', 0, null);
    expect(service.setupChangePending()).toBe(true);
    expect(service.homeTeam().setup.menSingles[0]).toBe(jan);
    service.cancelSetupChange();
    expect(service.setupChangePending()).toBe(false);
    expect(service.setupRevision()).toBe(revision + 1);
    expect(service.homeTeam().setup.menSingles[0]).toBe(jan);
    expect(service.live().actions).toHaveLength(1);
  });

  it('confirming erases the match play and applies all held-back changes', () => {
    setUpMenMatch(service);
    service.playMatch('menDoubles', 0);
    service.addPlayer('home', { name: 'Piet', gender: 'male', singleRanking: 8, doubleRanking: 8 });
    service.addPlayer('home', { name: 'Kris', gender: 'male', singleRanking: 8, doubleRanking: 8 });
    expect(service.homeTeam().players).toHaveLength(4);
    service.confirmSetupChange();
    expect(service.homeTeam().players.map((p) => p.name)).toContain('Kris');
    expect(service.homeTeam().players).toHaveLength(6);
    expect(service.live().actions).toEqual([]);
    expect(service.live().start).toEqual([]);
    expect(service.matchInPlay()).toBe(false);
  });

  it('renaming a team does not affect the match play', () => {
    setUpMenMatch(service);
    service.playMatch('menDoubles', 0);
    service.setTeamName('home', 'Renamed');
    expect(service.setupChangePending()).toBe(false);
    expect(service.homeTeam().name).toBe('Renamed');
    expect(service.live().actions).toHaveLength(1);
  });
});

describe('MatchStateService: language independence', () => {
  beforeEach(() => localStorage.clear());

  it('stores empty default team names, so the view can show them in any language', () => {
    TestBed.configureTestingModule({ providers: [MatchStateService] });
    const service = TestBed.inject(MatchStateService);
    expect(service.homeTeam().name).toBe('');
    expect(service.awayTeam().name).toBe('');
  });

  it('migrates the old English default names to empty names', () => {
    const saved = {
      step: 2,
      competitionType: 'men',
      homeTeam: { name: 'Home team', players: [], playersCompleted: false, setup: {} },
      awayTeam: { name: 'BC Gent', players: [], playersCompleted: false, setup: {} },
      live: { start: [], rosters: { home: [], away: [] }, actions: [] },
    };
    localStorage.setItem('badmin-match-state', JSON.stringify(saved));
    TestBed.configureTestingModule({ providers: [MatchStateService] });
    const service = TestBed.inject(MatchStateService);
    expect(service.homeTeam().name).toBe('');
    expect(service.awayTeam().name).toBe('BC Gent');
  });
});

describe('MatchStateService S1.1 (import)', () => {
  let service: MatchStateService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MatchStateService] });
    service = TestBed.inject(MatchStateService);
  });

  const player = (id: string, team: number, position: number) => ({
    id,
    fullName: id.toUpperCase(),
    team,
    player: position,
    single: 9,
    double: 9,
  });

  function encounter(played: boolean) {
    const names = ['a', 'b', 'c'];
    const opponents = ['x', 'y', 'z'];
    const doubles = [
      [0, 1],
      [0, 2],
      [1, 2],
    ].map(([i, j], n) => ({
      gameType: 'D',
      order: n + 1,
      winner: played ? 1 : null,
      set1Team1: played ? 21 : null,
      set1Team2: played ? 17 - n : null,
      set2Team1: played ? 21 : null,
      set2Team2: played ? 10 : null,
      players: [
        player(names[i], 1, 1),
        player(names[j], 1, 2),
        player(opponents[i], 2, 1),
        player(opponents[j], 2, 2),
      ],
    }));
    const singles = names.map((name, n) => ({
      gameType: 'S',
      order: n + 5,
      winner: played && n === 0 ? 2 : null,
      players: [player(name, 1, 1), player(opponents[n], 2, 1)],
    }));
    return {
      id: 'e',
      date: '2026-11-22T19:00:00.000Z',
      home: { id: 'h', name: 'Home club', type: 'M', players: [] },
      away: { id: 'w', name: 'Away club', type: 'M', players: [] },
      games: [...doubles, ...singles],
    };
  }

  function importEncounter(played: boolean): void {
    const data = parseCompetitionText(JSON.stringify(encounter(played)))!;
    service.importMatch(buildImportPlan(data, data.encounters[0]));
  }

  it('imports a match with line-ups but nothing played into the overview (S6)', () => {
    importEncounter(false);
    expect(service.step()).toBe(6);
    expect(service.competitionType()).toBe('men');
    expect(service.homeTeam().name).toBe('Home club');
    expect(service.homeTeam().players.map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(service.awayTeam().setup.menSingles).toEqual(['x', 'y', 'z', null]);
    expect(service.matchInPlay()).toBe(false);
  });

  it('keeps the set scores of the imported games, and drops them with a new competition type (S1.3)', () => {
    importEncounter(true);
    expect(service.scores().map((x) => [x.category, x.index, x.sets])).toEqual([
      [
        'menDoubles',
        0,
        [
          [21, 17],
          [21, 10],
        ],
      ],
      [
        'menDoubles',
        1,
        [
          [21, 16],
          [21, 10],
        ],
      ],
      [
        'menDoubles',
        2,
        [
          [21, 15],
          [21, 10],
        ],
      ],
    ]);
    expect(service.scores()[0]).toMatchObject({ homeIds: ['a', 'b'], awayIds: ['x', 'y'] });
    service.setCompetitionType('women');
    service.confirmSetupChange();
    expect(service.scores()).toEqual([]);
  });

  it('imports played games as played live matches (S8)', () => {
    importEncounter(true);
    expect(service.step()).toBe(9);
    const playedOrder = service.liveSnapshot().playedOrder;
    expect(playedOrder.length).toBe(4);
    expect(playedOrder[3]).toEqual({ category: 'menSingles', index: 0 });
    expect(
      service
        .liveSnapshot()
        .matches.find((m) => m.category === 'menDoubles')!
        .home.map((p) => p.playerId),
    ).toEqual(['a', 'b']);
  });

  it('asks before an import erases a match in play', () => {
    importEncounter(true);
    importEncounter(false);
    expect(service.setupChangePending()).toBe(true);
    service.confirmSetupChange();
    expect(service.step()).toBe(6);
    expect(service.matchInPlay()).toBe(false);
  });
});
