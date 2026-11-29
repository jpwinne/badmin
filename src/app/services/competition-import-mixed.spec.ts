import { describe, expect, it } from 'vitest';
import { parseCompetitionText } from './competition-import';
import { buildImportPlan, encounterStatus } from './import-plan';

// ----- fixture: taken from a real mixed response (3e Provinciale - A), ids shortened -------------
// Mixed game order is HD, DD, HE1, DE1, HE2, DE2, MD1, MD2. Played games list the man as
// player 1 of a mixed double, but submitted line-ups do not always (see Gentse 2G below).

type Rank = [single: number, double: number, mix: number];

const RANKS: Record<string, [name: string, ...Rank]> = {
  christophe: ['Christophe Rillaerts', 9, 7, 8],
  piet: ['Piet Scheerlinck', 8, 6, 8],
  laszlo: ['Laszlo Van Holder', 8, 7, 8],
  tine: ['Tine Jansegers', 8, 6, 8],
  nele: ['Nele Punie', 8, 6, 8],
  stephanie: ['Stephanie De Wael', 9, 8, 9],
  tom: ['Tom Vercauteren', 7, 6, 7],
  kim: ['Kim Peeters', 7, 6, 8],
  nathalie: ['Nathalie De Mey', 9, 7, 9],
  joy: ['Joy Van Cauteren', 10, 10, 8],
  jolien: ['Jolien Muller', 7, 5, 6],
  jelle: ['Jelle Van Dummelen', 8, 6, 8],
  sarah: ['Sarah Missinne', 8, 6, 8],
  thomas: ['Thomas Dekeyser', 7, 6, 8],
  robin: ['Robin John Vargese', 7, 5, 7],
};

/** [id, team, player] -> a game player as in the response. */
function gp(id: string, team: number, player: number) {
  const [fullName, single, double, mix] = RANKS[id] ?? [id, 9, 9, 9];
  return { id, slug: id, fullName, team, player, single, double, mix };
}

function game(order: number, gameType: string, winner: number | null, ...players: object[]) {
  const set = winner ? 21 : null;
  return {
    id: `g${order}`,
    gameType,
    winner,
    status: 'NORMAL',
    visualCode: null,
    players,
    rankingPoints: [],
    set1Team1: set,
    set1Team2: set,
    set3Team1: null,
    order,
  };
}

function team(id: string, name: string, players: string[]) {
  return {
    id,
    name,
    type: 'MX',
    captain: { id: players[0], fullName: 'Captain' },
    players: players.map((p) => ({ id: p })),
  };
}

const lede = team('lede-1g', 'Lede 1G', ['tine', 'laszlo', '65498168-unknown', 'christophe']);
const stekene = team('stekene-1g', 'Stekene 1G', ['tom', 'kim', 'nathalie', 'joy']);
const gentse = team('gentse-2g', 'Gentse 2G', ['robin', 'jolien', '8946ae11-unknown', 'thomas']);
const draw = { name: '3e Provinciale - A', subEventCompetition: { eventType: 'MX' } };

/** Played 6-2; the games are listed in the response's own (mixed up) order. */
const ledeStekene = {
  id: 'lede-stekene',
  date: '2026-11-08T19:00:00.000Z',
  homeScore: 6,
  awayScore: 2,
  home: lede,
  away: stekene,
  drawCompetition: draw,
  games: [
    game(7, 'MX', 1, gp('laszlo', 1, 1), gp('tine', 1, 2), gp('tom', 2, 1), gp('nathalie', 2, 2)),
    game(8, 'MX', 1, gp('kim', 2, 1), gp('joy', 2, 2), gp('nele', 1, 2), gp('piet', 1, 1)),
    game(1, 'D', 1, gp('christophe', 1, 1), gp('piet', 1, 2), gp('tom', 2, 1), gp('kim', 2, 2)),
    game(3, 'S', 1, gp('laszlo', 1, 1), gp('tom', 2, 1)),
    game(4, 'S', 2, gp('nele', 1, 1), gp('nathalie', 2, 1)),
    game(5, 'S', 1, gp('christophe', 1, 1), gp('kim', 2, 1)),
    game(6, 'S', 2, gp('stephanie', 1, 1), gp('joy', 2, 1)),
    game(2, 'D', 1, gp('nele', 1, 1), gp('tine', 1, 2), gp('nathalie', 2, 1), gp('joy', 2, 2)),
  ],
};

/** Tonight: only Gentse submitted its line-up, with the woman as player 1 of both mixed doubles. */
const ledeGentse = {
  id: 'lede-gentse',
  date: '2026-11-29T19:00:00.000Z',
  homeScore: 0,
  awayScore: 0,
  home: lede,
  away: gentse,
  drawCompetition: draw,
  games: [
    game(7, 'MX', null, gp('jolien', 2, 1), gp('jelle', 2, 2)),
    game(8, 'MX', null, gp('sarah', 2, 1), gp('thomas', 2, 2)),
    game(1, 'D', null, gp('robin', 2, 1), gp('thomas', 2, 2)),
    game(2, 'D', null, gp('jolien', 2, 1), gp('sarah', 2, 2)),
    game(3, 'S', null, gp('robin', 2, 1)),
    game(4, 'S', null, gp('jolien', 2, 1)),
    game(5, 'S', null, gp('jelle', 2, 1)),
    game(6, 'S', null, gp('sarah', 2, 1)),
  ],
};

/** Played 4-3: game 8 has winner code 12 and no score (nobody won it). */
const pluimplukkersMintons = {
  id: 'pluimplukkers-mintons',
  date: '2026-11-14T17:00:00.000Z',
  homeScore: 4,
  awayScore: 3,
  home: team('pb-11g', 'Pluimplukkers 11G', ['p1']),
  away: team('dm-3g', 'De Mintons 3G', ['m1']),
  drawCompetition: draw,
  games: [1, 2, 3, 4, 5, 6, 7, 8].map((order) => ({
    ...game(order, order > 6 ? 'MX' : order > 2 ? 'S' : 'D', order === 8 ? 12 : 1),
    set1Team1: order === 8 ? 0 : 21,
    set1Team2: 0,
  })),
};

const text = JSON.stringify({
  data: { encounterCompetitions: { rows: [ledeGentse, pluimplukkersMintons, ledeStekene] } },
});

// ----- tests ------------------------------------------------------------------------------------

describe('S1.1 import of a mixed competition', () => {
  const data = parseCompetitionText(text)!;
  const find = (id: string) => data.encounters.find((e) => e.id === id)!;

  it('recognises the mixed competition and the status of each encounter', () => {
    expect(data.encounters.map((e) => e.competitionType)).toEqual(['mixed', 'mixed', 'mixed']);
    expect(encounterStatus(find('lede-stekene')).kind).toBe('played');
    expect(encounterStatus(find('lede-gentse')).kind).toBe('planned');
    // Winner code 12 still means "decided", so this 4-3 encounter is complete.
    expect(encounterStatus(find('pluimplukkers-mintons'))).toEqual({
      kind: 'played',
      playedGames: 8,
    });
  });

  it('maps a played mixed encounter to HD, DD, HE1-2, DE1-2 and MD1-2', () => {
    const plan = buildImportPlan(data, find('lede-stekene'));
    expect(plan.competitionType).toBe('mixed');
    const gender = (id: string) => plan.home.players.find((p) => p.id === id)?.gender;
    expect(plan.home.players.map((p) => p.id)).toEqual([
      'christophe',
      'piet',
      'nele',
      'tine',
      'laszlo',
      'stephanie',
    ]);
    expect(['christophe', 'piet', 'laszlo'].map(gender)).toEqual(['male', 'male', 'male']);
    expect(['nele', 'tine', 'stephanie'].map(gender)).toEqual(['female', 'female', 'female']);
    const home = plan.home.setup!;
    expect(home.menDoubles[0]).toEqual({ player1Id: 'christophe', player2Id: 'piet' });
    expect(home.womenDoubles[0]).toEqual({ player1Id: 'nele', player2Id: 'tine' });
    expect(home.menSingles.slice(0, 2)).toEqual(['laszlo', 'christophe']);
    expect(home.womenSingles.slice(0, 2)).toEqual(['nele', 'stephanie']);
    expect(home.mixedDoubles).toEqual([
      { maleId: 'laszlo', femaleId: 'tine' },
      { maleId: 'piet', femaleId: 'nele' },
    ]);
    expect(plan.away.setup!.mixedDoubles).toEqual([
      { maleId: 'tom', femaleId: 'nathalie' },
      { maleId: 'kim', femaleId: 'joy' },
    ]);
    expect(plan.home.players[0].mixedRanking).toBe(8);
  });

  it('lists the played games in the standard mixed order', () => {
    const plan = buildImportPlan(data, find('lede-stekene'));
    expect(plan.playedSlots).toEqual([
      { category: 'menDoubles', index: 0 },
      { category: 'womenDoubles', index: 0 },
      { category: 'menSingles', index: 0 },
      { category: 'womenSingles', index: 0 },
      { category: 'menSingles', index: 1 },
      { category: 'womenSingles', index: 1 },
      { category: 'mixedDoubles', index: 0 },
      { category: 'mixedDoubles', index: 1 },
    ]);
  });

  it('gets the genders right when a submitted line-up lists the woman first', () => {
    const plan = buildImportPlan(data, find('lede-gentse'));
    const gender = (id: string) => plan.away.players.find((p) => p.id === id)?.gender;
    expect(['robin', 'thomas', 'jelle'].map(gender)).toEqual(['male', 'male', 'male']);
    expect(['jolien', 'sarah'].map(gender)).toEqual(['female', 'female']);
    const away = plan.away.setup!;
    expect(away.menDoubles[0]).toEqual({ player1Id: 'robin', player2Id: 'thomas' });
    expect(away.womenDoubles[0]).toEqual({ player1Id: 'jolien', player2Id: 'sarah' });
    expect(away.menSingles.slice(0, 2)).toEqual(['robin', 'jelle']);
    expect(away.womenSingles.slice(0, 2)).toEqual(['jolien', 'sarah']);
    expect(away.mixedDoubles).toEqual([
      { maleId: 'jelle', femaleId: 'jolien' },
      { maleId: 'thomas', femaleId: 'sarah' },
    ]);
  });

  it('fills in only the submitted line-up; the other team comes from its players elsewhere', () => {
    const plan = buildImportPlan(data, find('lede-gentse'));
    expect(plan.home.setup).toBeNull();
    expect(plan.away.setup).not.toBeNull();
    expect(plan.playedSlots).toEqual([]);
    // Lede 1G: known base players, then the players of its other encounter (genders from there).
    expect(plan.home.players.map((p) => [p.id, p.gender])).toEqual([
      ['tine', 'female'],
      ['laszlo', 'male'],
      ['christophe', 'male'],
      ['piet', 'male'],
      ['nele', 'female'],
      ['stephanie', 'female'],
    ]);
    // Tine is only captain in tonight's encounter: her name comes from the games, not the captain field.
    expect(plan.home.players[0].name).toBe('Tine Jansegers');
    // Only Lede's base player 65498168 is unknown (Gentse's roster is its line-up).
    expect(plan.skippedPlayers).toBe(1);
  });
});
