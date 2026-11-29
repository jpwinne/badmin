import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { leaderDayMatchesRequest, localDayRange } from './badman-api';
import { parseCompetitionData } from './competition-import';
import { buildImportPlan } from './import-plan';
import { LeaderMatch, LeaderMatchesService } from './leader-matches.service';
import { MatchStateService } from './match-state.service';
import { MatchSwitchService, resumeStep } from './match-switch.service';
import { ParkedMatchesService } from './parked-matches.service';

// ----- fixture: two men's matches led by the same game leader ---------------------------------

const player = (id: string, team: number, position = 1) => ({
  id,
  fullName: id.toUpperCase(),
  team,
  player: position,
  single: 9,
  double: 9,
});

/** HD1 and HE1 with line-ups; the games whose order is in `played` have a score. */
function encounter(id: string, prefix: string, played: number[]) {
  const [h1, h2, a1, a2] = ['h1', 'h2', 'a1', 'a2'].map((p) => `${prefix}-${p}`);
  const result = (order: number) =>
    played.includes(order) ? { winner: 1, set1Team1: 21, set1Team2: 12 } : { winner: 0 };
  return {
    id,
    date: '2026-11-29T18:00:00.000Z',
    home: { id: `${id}-home`, name: `${prefix} home`, type: 'M', players: [] },
    away: { id: `${id}-away`, name: `${prefix} away`, type: 'M', players: [] },
    games: [
      {
        order: 1,
        gameType: 'D',
        ...result(1),
        players: [player(h1, 1), player(h2, 1, 2), player(a1, 2), player(a2, 2, 2)],
      },
      { order: 5, gameType: 'S', ...result(5), players: [player(h2, 1), player(a2, 2)] },
    ],
  };
}

/** What badman.app has now: in match A the single got played meanwhile. */
const BADMAN_NOW = {
  'enc-a': encounter('enc-a', 'A', [1, 5]),
  'enc-b': encounter('enc-b', 'B', []),
} as Record<string, ReturnType<typeof encounter>>;

/** Answers the team-season and single-encounter requests from BADMAN_NOW. */
const fakeBadman = vi.fn(async (_url: string, init: { body: string }) => {
  const { variables } = JSON.parse(init.body);
  const where = variables.where;
  const rows = Object.values(BADMAN_NOW).filter((e) =>
    where.id ? e.id === where.id : where.$or[0].homeTeamId.includes(e.home.id),
  );
  return new Response(JSON.stringify({ data: { encounterCompetitions: { rows } } }));
}) as unknown as typeof fetch;

const leaderMatch = (id: string): LeaderMatch => ({
  id,
  date: '29/11/2026 19:00',
  home: `${id} home`,
  away: `${id} away`,
  teamIds: [`${id}-home`, `${id}-away`],
  type: 'men',
});

describe('S1.7 switching between the matches of a game leader', () => {
  let state: MatchStateService;
  let matchSwitch: MatchSwitchService;
  let parked: ParkedMatchesService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    state = TestBed.inject(MatchStateService);
    matchSwitch = TestBed.inject(MatchSwitchService);
    parked = TestBed.inject(ParkedMatchesService);
    // Match A was imported when only its double was played; then an injury was added.
    const data = parseCompetitionData({ rows: [encounter('enc-a', 'A', [1])] });
    matchSwitch.importPlan({
      ...buildImportPlan(data, data.encounters[0]),
      badman: { encounterId: 'enc-a' },
    });
    state.addInjury('home', 'A-h1');
  });

  it('imports a match not opened before and parks the active one', async () => {
    expect(await matchSwitch.switchTo(leaderMatch('enc-b'), fakeBadman)).toBe(true);
    expect(state.state().badman).toEqual({ encounterId: 'enc-b' });
    expect(state.homeTeam().name).toBe('B home');
    expect(state.step()).toBe(6);
    expect(parked.has('enc-a')).toBe(true);
  });

  it('brings a parked match back with its injuries, refreshed from badman.app', async () => {
    await matchSwitch.switchTo(leaderMatch('enc-b'), fakeBadman);
    expect(await matchSwitch.switchTo(leaderMatch('enc-a'), fakeBadman)).toBe(true);

    expect(state.homeTeam().name).toBe('A home');
    expect(state.live().actions).toEqual([
      { type: 'play', category: 'menDoubles', index: 0 },
      { type: 'injury', side: 'home', playerId: 'A-h1' },
      { type: 'play', category: 'menSingles', index: 0 },
    ]);
    expect(parked.has('enc-a')).toBe(false);
    expect(parked.has('enc-b')).toBe(true);
  });

  it('keeps the active match when badman.app cannot be reached', async () => {
    const offline = vi.fn().mockRejectedValue(new TypeError('offline'));
    expect(await matchSwitch.switchTo(leaderMatch('enc-b'), offline)).toBe(false);
    expect(state.state().badman).toEqual({ encounterId: 'enc-a' });
    expect(matchSwitch.error()).toEqual({ key: 'import.errNetwork' });
    expect(parked.has('enc-a')).toBe(false);
  });

  it('opens a match from S1 where it stands: the active one is refreshed, another restored', async () => {
    state.goToStep(1);
    expect(await matchSwitch.open(leaderMatch('enc-a'), fakeBadman)).toBe(true);
    expect(state.step()).toBe(9);
    expect(state.live().actions.length).toBe(3); // the single got played meanwhile

    expect(await matchSwitch.open(leaderMatch('enc-b'), fakeBadman)).toBe(true);
    expect(state.homeTeam().name).toBe('B home');
    expect(state.step()).toBe(6);
    state.goToStep(1);
    await matchSwitch.open(leaderMatch('enc-a'), fakeBadman);
    await matchSwitch.open(leaderMatch('enc-b'), fakeBadman);
    expect(state.step()).toBe(6); // parked on S1, continues at its overview
  });

  it('resumes live play, else the overview, else the rosters', () => {
    const s = state.state();
    expect(resumeStep(s)).toBe(9);
    expect(resumeStep({ ...s, live: { ...s.live, actions: [] } })).toBe(6);
    const open = { ...s.homeTeam, setup: { ...s.homeTeam.setup, completed: false } };
    expect(resumeStep({ ...s, live: { ...s.live, actions: [] }, homeTeam: open })).toBe(2);
  });

  it('parks instead of erases when another badman match is imported on S1', () => {
    const data = parseCompetitionData({ rows: [BADMAN_NOW['enc-b']] });
    matchSwitch.importPlan({
      ...buildImportPlan(data, data.encounters[0]),
      badman: { encounterId: 'enc-b' },
    });
    expect(state.setupChangePending()).toBe(false);
    expect(state.homeTeam().name).toBe('B home');
    expect(parked.has('enc-a')).toBe(true);
  });
});

describe('S1.7 LeaderMatchesService and parking', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  it("loads the leader's matches of today and drops parked matches of other days", async () => {
    const parked = TestBed.inject(ParkedMatchesService);
    const leaderMatches = TestBed.inject(LeaderMatchesService);
    localStorage.setItem('badmin-match-state:old', '{}');
    localStorage.setItem('badmin-match-state:enc-a', '{}');
    const answer = { encounterCompetitions: { rows: Object.values(BADMAN_NOW) } };
    const fetchFn = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: answer })));

    await leaderMatches.load('denis', fetchFn);

    expect(leaderMatches.matches().map((m) => [m.id, m.home, m.teamIds])).toEqual([
      ['enc-a', 'A home', ['enc-a-home', 'enc-a-away']],
      ['enc-b', 'B home', ['enc-b-home', 'enc-b-away']],
    ]);
    expect(parked.has('enc-a')).toBe(true);
    expect(parked.has('old')).toBe(false);
    expect(JSON.parse(fetchFn.mock.calls[0][1].body).variables.where.gameLeaderId).toBe('denis');
  });

  it('asks only ids, dates and teams of the matches of one leader', () => {
    const day = new Date(2026, 10, 29, 12);
    const { from, to } = localDayRange(day);
    const request = leaderDayMatchesRequest(day, 'denis');
    expect(request.variables['where']).toEqual({
      date: { $and: [{ $gte: from }, { $lte: to }] },
      gameLeaderId: 'denis',
    });
    expect(request.query).not.toContain('games');
  });
});
