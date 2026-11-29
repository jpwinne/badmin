import { describe, expect, it } from 'vitest';
import { extractJsonValues, parseCompetitionText } from './competition-import';
import { buildImportPlan, encounterStatus } from './import-plan';

// ----- fixture shaped like the federation's GraphQL response (irrelevant fields kept on purpose) ----

interface P {
  id: string;
  name: string;
  s: number;
  d: number;
  m?: number;
}

const pjotr: P = { id: 'pjotr', name: 'Pjotr Geerinckx', s: 11, d: 9, m: 11 };
const dany: P = { id: 'dany', name: 'Dany Polspoel', s: 12, d: 10, m: 12 };
const gerben: P = { id: 'gerben', name: 'Gerben Van Snick', s: 12, d: 11, m: 12 };
const xavier: P = { id: 'xavier', name: 'Xavier Van Hoorebeke', s: 12, d: 10, m: 12 };
const witse: P = { id: 'witse', name: 'Witse Van Snick', s: 12, d: 12, m: 12 };
const jeroen: P = { id: 'jeroen', name: 'Jeroen Lanckmans', s: 8, d: 6, m: 8 };
const dimitri: P = { id: 'dimitri', name: 'Dimitri Van Damme', s: 9, d: 9, m: 11 };
const chris: P = { id: 'chris', name: 'Chris Van De Meerssche', s: 10, d: 8, m: 10 };
const stefaan: P = { id: 'stefaan', name: 'Stefaan Helderweirt', s: 10, d: 9, m: 9 };
const guy: P = { id: 'guy', name: 'Guy Van Lierde', s: 11, d: 9, m: 11 };

function gp(p: P, team: number, player: number) {
  return {
    id: p.id,
    slug: p.id,
    fullName: p.name,
    team,
    player,
    single: p.s,
    double: p.d,
    mix: p.m ?? null,
    __typename: 'GamePlayerMembershipType',
  };
}

function game(order: number, gameType: string, home: P[], away: P[], winner = 1) {
  return {
    id: `game-${order}`,
    gameType,
    winner,
    status: 'NORMAL',
    visualCode: String(3392 + order),
    players: [...home.map((p, i) => gp(p, 1, i + 1)), ...away.map((p, i) => gp(p, 2, i + 1))],
    rankingPoints: [{ id: 'rp', points: 0, playerId: home[0].id, system: { id: 'sys' } }],
    set1Team1: winner ? 21 : 0,
    set1Team2: winner ? 15 : 0,
    set3Team1: null,
    set3Team2: null,
    order,
    __typename: 'Game',
  };
}

function team(id: string, name: string, playerIds: string[]) {
  return {
    id,
    name,
    abbreviation: name,
    type: 'M',
    captain: { id: playerIds[0], fullName: 'Captain', memberId: '123' },
    club: { id: 'club', slug: 'club' },
    players: playerIds.map((pid) => ({ id: pid, __typename: 'PlayerTeam' })),
  };
}

const lede = team('lede', 'Lede 2H', ['pjotr', 'xavier', 'unknown-base-player']);
const denderleeuw = team('denderleeuw', 'Denderleeuw 2H', ['chris', 'dimitri', 'jeroen']);
const vlabad = team('vlabad', 'Vlabad 1H', ['v1']);

const playedEncounter = {
  id: 'enc-played',
  date: '2026-11-22T19:00:00.000Z',
  gameLeader: { id: 'gl', fullName: 'Game Leader' },
  location: { id: 'loc', name: 'Sportcomplex' },
  awayScore: 5,
  homeScore: 3,
  home: lede,
  away: denderleeuw,
  games: [
    game(1, 'D', [pjotr, dany], [jeroen, dimitri], 2),
    game(2, 'D', [pjotr, gerben], [chris, stefaan], 2),
    game(3, 'D', [dany, xavier], [guy, dimitri]),
    game(4, 'D', [gerben, xavier], [guy, stefaan]),
    game(5, 'S', [pjotr], [jeroen], 2),
    game(6, 'S', [dany], [dimitri], 2),
    // Order 8 comes before order 7 in the data, like in the real response.
    game(8, 'S', [witse], [stefaan], 2),
    game(7, 'S', [gerben], [chris]),
  ],
  drawCompetition: {
    id: 'draw',
    name: '4e Provinciale - B',
    subEventCompetition: { id: 'sub', eventType: 'M', eventId: 'event' },
  },
  assemblies: [{ id: 'a', createdAt: '2026-11-19T21:29:31.174Z', teamId: 'lede' }],
  __typename: 'EncounterCompetition',
};

const plannedEncounter = {
  id: 'enc-planned',
  date: '2026-12-06T19:00:00.000Z',
  gameLeader: null,
  awayScore: 0,
  homeScore: 0,
  home: vlabad,
  away: lede,
  games: [],
  drawCompetition: { id: 'draw', name: '4e Provinciale - B' },
};

const response = {
  data: {
    encounterCompetitions: {
      rows: [plannedEncounter, playedEncounter],
      __typename: 'PagedEncounterCompetition',
    },
  },
};

// ----- tests ---------------------------------------------------------------------------

describe('extractJsonValues (S1.1)', () => {
  it('finds the JSON between other text', () => {
    const text = `HTTP/1.1 200 OK\ncontent-type: application/json\n\n${JSON.stringify(response)}\n-- end`;
    const values = extractJsonValues(text);
    expect(values.some((v) => JSON.stringify(v) === JSON.stringify(response))).toBe(true);
  });

  it('copes with braces inside strings and returns nothing for plain text', () => {
    expect(extractJsonValues('x {"a":"}{"} y')).toEqual([{ a: '}{' }]);
    expect(extractJsonValues('no json here')).toEqual([]);
  });
});

describe('parseCompetitionText (S1.1)', () => {
  it('finds all encounters, sorted by date, ignoring irrelevant fields', () => {
    const data = parseCompetitionText(`garbage ${JSON.stringify(response)} more garbage`)!;
    expect(data.encounters.map((e) => e.id)).toEqual(['enc-played', 'enc-planned']);
    const played = data.encounters[0];
    expect(played.competitionType).toBe('men');
    expect(played.home.name).toBe('Lede 2H');
    expect(played.drawName).toBe('4e Provinciale - B');
    expect(played.games.map((g) => g.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(encounterStatus(played).kind).toBe('played');
    expect(encounterStatus(data.encounters[1]).kind).toBe('planned');
  });

  it('returns null without JSON and no encounters for unrelated JSON', () => {
    expect(parseCompetitionText('hello')).toBeNull();
    expect(parseCompetitionText('{"foo": [1, 2]}')!.encounters).toEqual([]);
  });

  it('finds JSON that is nested as a string (e.g. a HAR file)', () => {
    const har = {
      log: { entries: [{ response: { content: { text: JSON.stringify(response) } } }] },
    };
    expect(parseCompetitionText(JSON.stringify(har))!.encounters.length).toBe(2);
  });

  it('keeps the rankings of the most recent encounter', () => {
    const later = structuredClone(playedEncounter);
    later.id = 'enc-later';
    later.date = '2026-12-20T19:00:00.000Z';
    later.games.flatMap((g) => g.players).forEach((p) => p.id === 'pjotr' && (p.double = 8));
    const data = parseCompetitionText(JSON.stringify([playedEncounter, later]))!;
    expect(data.players.get('pjotr')?.doubleRanking).toBe(8);
  });
});

describe('buildImportPlan (S1.1)', () => {
  const data = parseCompetitionText(JSON.stringify(response))!;
  const played = data.encounters.find((e) => e.id === 'enc-played')!;
  const planned = data.encounters.find((e) => e.id === 'enc-planned')!;

  it('uses the line-up of a played encounter as rosters and setups', () => {
    const plan = buildImportPlan(data, played);
    expect(plan.competitionType).toBe('men');
    expect(plan.home.name).toBe('Lede 2H');
    expect(plan.home.players.map((p) => p.id)).toEqual([
      'pjotr',
      'dany',
      'gerben',
      'xavier',
      'witse',
    ]);
    expect(plan.home.players[0]).toEqual({
      id: 'pjotr',
      name: 'Pjotr Geerinckx',
      gender: 'male',
      singleRanking: 11,
      doubleRanking: 9,
      mixedRanking: 11,
    });
    const home = plan.home.setup!;
    expect(home.menDoubles[0]).toEqual({ player1Id: 'pjotr', player2Id: 'dany' });
    expect(home.menDoubles[3]).toEqual({ player1Id: 'gerben', player2Id: 'xavier' });
    expect(home.menSingles).toEqual(['pjotr', 'dany', 'gerben', 'witse']);
    expect(plan.away.setup!.menSingles).toEqual(['jeroen', 'dimitri', 'chris', 'stefaan']);
    expect(plan.skippedPlayers).toBe(0);
  });

  it('lists the played games as played slots, in game order', () => {
    const plan = buildImportPlan(data, played);
    expect(plan.playedSlots.length).toBe(8);
    expect(plan.playedSlots[0]).toEqual({ category: 'menDoubles', index: 0 });
    expect(plan.playedSlots[7]).toEqual({ category: 'menSingles', index: 3 });
  });

  it('builds the roster of a planned encounter from base players and reserves', () => {
    const plan = buildImportPlan(data, planned);
    expect(plan.home.setup).toBeNull();
    expect(plan.away.setup).toBeNull();
    expect(plan.playedSlots).toEqual([]);
    // Lede: known base players first, then everybody who played for Lede elsewhere.
    expect(plan.away.players.map((p) => p.id)).toEqual([
      'pjotr',
      'xavier',
      'dany',
      'gerben',
      'witse',
    ]);
    // 'unknown-base-player' and Vlabad's 'v1' have no name or ranking.
    expect(plan.skippedPlayers).toBe(2);
  });

  it('derives genders in a mixed competition from the mixed doubles', () => {
    const mixed = structuredClone(playedEncounter);
    mixed.home.type = 'MX';
    mixed.away.type = 'MX';
    mixed.drawCompetition.subEventCompetition.eventType = 'MX';
    mixed.games = [
      game(1, 'D', [pjotr, dany], [jeroen, dimitri]),
      game(2, 'D', [gerben, xavier], [chris, stefaan]),
      game(3, 'S', [pjotr], [jeroen]),
      game(4, 'S', [dany], [dimitri]),
      game(5, 'S', [gerben], [chris]),
      game(6, 'S', [xavier], [stefaan]),
      game(7, 'MX', [pjotr, gerben], [jeroen, chris]),
      game(8, 'MX', [dany, xavier], [dimitri, stefaan]),
    ];
    const data = parseCompetitionText(JSON.stringify(mixed))!;
    const plan = buildImportPlan(data, data.encounters[0]);
    expect(plan.competitionType).toBe('mixed');
    const gender = (id: string) => plan.home.players.find((p) => p.id === id)?.gender;
    expect([gender('pjotr'), gender('dany'), gender('gerben'), gender('xavier')]).toEqual([
      'male',
      'male',
      'female',
      'female',
    ]);
    const home = plan.home.setup!;
    expect(home.menDoubles[0]).toEqual({ player1Id: 'pjotr', player2Id: 'dany' });
    expect(home.womenDoubles[0]).toEqual({ player1Id: 'gerben', player2Id: 'xavier' });
    expect(home.menSingles.slice(0, 2)).toEqual(['pjotr', 'dany']);
    expect(home.womenSingles.slice(0, 2)).toEqual(['gerben', 'xavier']);
    expect(home.mixedDoubles).toEqual([
      { maleId: 'pjotr', femaleId: 'gerben' },
      { maleId: 'dany', femaleId: 'xavier' },
    ]);
  });
});
