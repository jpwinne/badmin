import { describe, expect, it } from 'vitest';
import { parseCompetitionData } from './competition-import';
import { buildImportPlan, encounterMatchesFilter, withKnownPlayers } from './import-plan';

// ----- fixture: the shape of a badman.app answer (see badman-api.ts), shortened -----------------

const draw = (eventType: string, name = '3e Provinciale - B') => ({
  id: 'draw',
  name,
  subEventCompetition: {
    id: 'sub',
    eventType,
    eventCompetition: { id: 'event', name: 'PBO Competitie 2026-2027' },
  },
});

/** A team player as badman.app lists it: gender M/F and the current ranking. */
function teamPlayer(id: string, fullName: string, gender: 'M' | 'F', ranks: number[]) {
  const [single, double, mix] = ranks;
  return { id, fullName, gender, rankingLastPlaces: [{ single, double, mix }] };
}

const sentse = {
  id: 'sentse-2g',
  name: 'Sentse 2G',
  type: 'MX',
  captain: { id: 'seppe', fullName: 'Seppe Welvaert' },
  players: [
    teamPlayer('seppe', 'Seppe Welvaert', 'M', [9, 7, 9]),
    teamPlayer('sarah', 'Sarah Meysman', 'F', [12, 12, 10]),
  ],
};
const deinze = {
  id: 'deinze-2g',
  name: 'Deinze 2G',
  type: 'MX',
  captain: null,
  players: [teamPlayer('ann', 'Ann Peeters', 'F', [10, 9, 9])],
};

/** Not played yet, no line-up submitted. */
const today = {
  id: 'sentse-deinze',
  date: '2026-11-29T18:00:00.000Z',
  homeScore: 0,
  awayScore: 0,
  home: sentse,
  away: deinze,
  games: [],
  drawCompetition: draw('MX'),
  gameLeader: { id: 'leader', fullName: 'Denis Ryheul' },
};

/** A youth encounter: team type NATIONAL, 6 games. The app cannot set it up. */
const youth = {
  id: 'youth',
  date: '2026-11-29T09:00:00.000Z',
  home: { id: 'olve', name: 'Olve 2', type: 'NATIONAL', players: [] },
  away: { id: 'oelegem', name: 'Oelegem 1', type: 'NATIONAL', players: [] },
  games: [],
  drawCompetition: draw('M', 'JJ-17 - Jeugd Jongens JJ-17A'),
};

const p = (id: string, team: number, player = 1) => ({ id, fullName: id, team, player });
const mx = (order: number, ...players: object[]) => ({
  id: `g${order}`,
  gameType: 'MX',
  winner: 1,
  order,
  set1Team1: 21,
  set1Team2: 10,
  players,
});

/** Played, but every game is labelled MX (seen in real data). */
const mislabelled = {
  id: 'mislabelled',
  date: '2026-09-03T18:00:00.000Z',
  homeScore: 8,
  awayScore: 0,
  home: { id: 'h', name: 'Home 1G', type: 'MX', players: [] },
  away: { id: 'a', name: 'Away 1G', type: 'MX', players: [] },
  games: [
    mx(1, p('m1', 1), p('m2', 1, 2), p('x1', 2), p('x2', 2, 2)),
    mx(2, p('f1', 1), p('f2', 1, 2), p('y1', 2), p('y2', 2, 2)),
    mx(3, p('m1', 1), p('x1', 2)),
    mx(4, p('f1', 1), p('y1', 2)),
    mx(5, p('m2', 1), p('x2', 2)),
    mx(6, p('f2', 1), p('y2', 2)),
    mx(7, p('m1', 1), p('f2', 1, 2), p('x1', 2), p('y2', 2, 2)),
    mx(8, p('m2', 1), p('f1', 1, 2), p('x2', 2), p('y1', 2, 2)),
  ],
  drawCompetition: draw('MX'),
};

const answer = { encounterCompetitions: { rows: [today, youth, mislabelled] } };

describe('S1.2 import of badman.app data', () => {
  const data = parseCompetitionData(answer);
  const find = (id: string) => data.encounters.find((e) => e.id === id)!;

  it('leaves out encounters the app cannot set up, and counts them', () => {
    expect(data.encounters.map((e) => e.id)).toEqual(['mislabelled', 'sentse-deinze']);
    expect(data.unsupported).toBe(1);
  });

  it('reads the competition name', () => {
    expect(find('sentse-deinze').eventName).toBe('PBO Competitie 2026-2027');
  });

  it('takes name, gender and current ranking of the team players', () => {
    const plan = buildImportPlan(data, find('sentse-deinze'));
    expect(plan.home.players).toEqual([
      {
        id: 'seppe',
        name: 'Seppe Welvaert',
        gender: 'male',
        singleRanking: 9,
        doubleRanking: 7,
        mixedRanking: 9,
      },
      {
        id: 'sarah',
        name: 'Sarah Meysman',
        gender: 'female',
        singleRanking: 12,
        doubleRanking: 12,
        mixedRanking: 10,
      },
    ]);
    expect(plan.away.players.map((x) => x.name)).toEqual(['Ann Peeters']);
    expect(plan.skippedPlayers).toBe(0);
  });

  it('takes the game kinds from the standard order when all games are labelled mixed', () => {
    expect(find('mislabelled').games.map((g) => g.kind)).toEqual([
      'double',
      'double',
      'single',
      'single',
      'single',
      'single',
      'mixed',
      'mixed',
    ]);
  });
});

describe('S1.2 encounterMatchesFilter', () => {
  const encounter = parseCompetitionData(answer).encounters[1];

  it('matches every word in team, division or competition names, ignoring case and accents', () => {
    expect(encounterMatchesFilter(encounter, '')).toBe(true);
    expect(encounterMatchesFilter(encounter, 'deinze')).toBe(true);
    expect(encounterMatchesFilter(encounter, 'SENTSE  3e prov')).toBe(true);
    expect(encounterMatchesFilter(encounter, 'pbo sentsé')).toBe(true);
    expect(encounterMatchesFilter(encounter, 'sentse lede')).toBe(false);
  });

  it('also finds the encounter by its game leader (S1.5)', () => {
    expect(encounter.gameLeader?.name).toBe('Denis Ryheul');
    expect(encounterMatchesFilter(encounter, 'ryheul')).toBe(true);
    expect(encounterMatchesFilter(encounter, 'denis sentse')).toBe(true);
    expect(encounterMatchesFilter(parseCompetitionData(answer).encounters[0], 'ryheul')).toBe(
      false,
    );
  });
});

describe('S1.4 withKnownPlayers', () => {
  it('fills in what the app knows where the data lacks it, but keeps the data', () => {
    const data = parseCompetitionData(answer);
    const known = withKnownPlayers(data, [
      { id: 'm1', name: 'Mo', gender: 'male', singleRanking: 9, doubleRanking: 8, mixedRanking: 7 },
      { id: 'seppe', name: 'Old', gender: 'male', singleRanking: 12, doubleRanking: 12 },
    ]);
    expect(data.players.get('m1')?.gender).toBeFalsy();
    expect(known.players.get('m1')).toMatchObject({ gender: 'male', singleRanking: 9 });
    expect(known.players.get('seppe')).toMatchObject({ name: 'Seppe Welvaert', singleRanking: 9 });
  });
});
