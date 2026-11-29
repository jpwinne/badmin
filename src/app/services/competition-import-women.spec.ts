import { describe, expect, it } from 'vitest';
import { parseCompetitionText } from './competition-import';
import { buildImportPlan, encounterStatus } from './import-plan';

// ----- fixture: Gentse 2D - Lede 2D (8-0) from a real women's response (2e Provinciale - B) -------
// Team and event type 'F'; game order DD1-DD4 (gameType D), then DE1-DE4 (gameType S).

const RANKS: Record<string, [name: string, single: number, double: number, mix: number]> = {
  aurelie: ['Aurelie Khammavong', 9, 7, 8],
  paulien: ['Paulien Van Luijk', 10, 8, 10],
  felien: ['Felien Morlion', 10, 8, 10],
  kamasha: ['Kamasha Robertson', 10, 8, 9],
  ann: ['Ann Smekens', 11, 9, 11],
  tiany: ['Tiany Van Hecke', 12, 12, 12],
  elsy: ['Elsy De Geyter', 12, 12, 10],
  erika: ['Erika Duysens', 12, 12, 12],
  tine: ['Tine Van Den Eede', 12, 12, 12],
};

function gp(id: string, team: number, player = 1) {
  const [fullName, single, double, mix] = RANKS[id];
  return { id, slug: id, fullName, team, player, single, double, mix };
}

function game(order: number, gameType: 'D' | 'S', home: string[], away: string[]) {
  return {
    id: `g${order}`,
    gameType,
    winner: 1,
    status: 'NORMAL',
    players: [...home.map((p, i) => gp(p, 1, i + 1)), ...away.map((p, i) => gp(p, 2, i + 1))],
    set1Team1: 21,
    set1Team2: 10,
    set3Team1: null,
    order,
  };
}

const encounter = {
  id: 'gentse-lede',
  date: '2026-11-22T18:00:00.000Z',
  homeScore: 8,
  awayScore: 0,
  home: {
    id: 'gentse-2d',
    name: 'Gentse 2D',
    type: 'F',
    captain: { id: 'elisa', fullName: "Elisa D'haese" },
    players: ['aurelie', '8946ae11', 'sarah', 'e76ef44e', 'elisa'].map((id) => ({ id })),
  },
  away: {
    id: 'lede-2d',
    name: 'Lede 2D',
    type: 'F',
    captain: { id: 'ann', fullName: 'Ann Smekens' },
    players: ['580b869f', 'stephanie', 'ann', 'f4e2e5a8'].map((id) => ({ id })),
  },
  games: [
    game(1, 'D', ['aurelie', 'paulien'], ['ann', 'tiany']),
    game(2, 'D', ['aurelie', 'felien'], ['ann', 'elsy']),
    game(3, 'D', ['kamasha', 'paulien'], ['tiany', 'erika']),
    game(4, 'D', ['kamasha', 'felien'], ['erika', 'tine']),
    game(5, 'S', ['aurelie'], ['elsy']),
    game(6, 'S', ['paulien'], ['tiany']),
    game(7, 'S', ['kamasha'], ['erika']),
    game(8, 'S', ['felien'], ['tine']),
  ],
  drawCompetition: { name: '2e Provinciale - B', subEventCompetition: { eventType: 'F' } },
};

describe("S1.1 import of a women's competition", () => {
  const data = parseCompetitionText(JSON.stringify({ data: { rows: [encounter] } }))!;
  const plan = buildImportPlan(data, data.encounters[0]);

  it('recognises the type F as a women competition, completely played', () => {
    expect(data.encounters[0].competitionType).toBe('women');
    expect(encounterStatus(data.encounters[0]).kind).toBe('played');
    expect(plan.competitionType).toBe('women');
  });

  it('imports all players as women with their rankings', () => {
    expect(plan.away.players.map((p) => p.name)).toEqual([
      'Ann Smekens',
      'Tiany Van Hecke',
      'Elsy De Geyter',
      'Erika Duysens',
      'Tine Van Den Eede',
    ]);
    expect([...plan.home.players, ...plan.away.players].every((p) => p.gender === 'female')).toBe(
      true,
    );
    expect(plan.home.players[0]).toMatchObject({ singleRanking: 9, doubleRanking: 7 });
    expect(plan.skippedPlayers).toBe(0);
  });

  it('maps the games to DD1-DD4 and DE1-DE4', () => {
    const home = plan.home.setup!;
    expect(home.womenDoubles).toEqual([
      { player1Id: 'aurelie', player2Id: 'paulien' },
      { player1Id: 'aurelie', player2Id: 'felien' },
      { player1Id: 'kamasha', player2Id: 'paulien' },
      { player1Id: 'kamasha', player2Id: 'felien' },
    ]);
    expect(home.womenSingles).toEqual(['aurelie', 'paulien', 'kamasha', 'felien']);
    expect(plan.away.setup!.womenSingles).toEqual(['elsy', 'tiany', 'erika', 'tine']);
    expect(home.menDoubles.every((pair) => pair.player1Id === null)).toBe(true);
    expect(plan.playedSlots.length).toBe(8);
    expect(plan.playedSlots[4]).toEqual({ category: 'womenSingles', index: 0 });
  });
});
