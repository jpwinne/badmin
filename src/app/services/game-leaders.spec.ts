import { describe, expect, it } from 'vitest';
import { dayGameLeadersRequest, leaderDayEncountersRequest, localDayRange } from './badman-api';
import { parseCompetitionData } from './competition-import';
import { gameLeaderMatchesFilter, gameLeadersOf } from './game-leaders';
import { matchesAllWords } from './text-search';

// ----- fixture: the light DayGameLeaders answer of badman.app ---------------------------------

const row = (id: string, home: string, away: string, leader: object | null, type = 'MX') => ({
  id,
  home: { id: `${id}-h`, name: home, type },
  away: { id: `${id}-a`, name: away, type },
  gameLeader: leader,
});

const denis = { id: 'denis', fullName: 'Denis Ryheul' };
const answer = {
  encounterCompetitions: {
    rows: [
      row('1', 'De Valkaart 1H', 'OBTC 1H', denis, 'M'),
      row('2', 'Looise 2G', 'W&L BV 4G', { id: 'pascale', fullName: 'Pascale Deceulaer' }),
      row('3', 'De Valkaart 1G', 'Tielt 1G', denis),
      row('4', 'Olve 2', 'Oelegem 1', { id: 'youth', fullName: 'Youth Leader' }, 'NATIONAL'),
      row('5', 'Sentse 2G', 'Deinze 2G', null),
    ],
  },
};

describe('S1.5 game leaders', () => {
  const leaders = gameLeadersOf(parseCompetitionData(answer).encounters);

  it("lists every leader of today's (supported) matches once, by name, with his/her matches", () => {
    expect(leaders).toEqual([
      {
        id: 'denis',
        name: 'Denis Ryheul',
        matches: ['De Valkaart 1H – OBTC 1H', 'De Valkaart 1G – Tielt 1G'],
      },
      { id: 'pascale', name: 'Pascale Deceulaer', matches: ['Looise 2G – W&L BV 4G'] },
    ]);
  });

  it('finds a leader by name, team or club', () => {
    expect(gameLeaderMatchesFilter(leaders[0], 'denis')).toBe(true);
    expect(gameLeaderMatchesFilter(leaders[0], 'valkaart tielt')).toBe(true);
    expect(gameLeaderMatchesFilter(leaders[0], 'looise')).toBe(false);
  });

  it('asks only the encounters of one leader for the import, and a light list to choose from', () => {
    const day = new Date(2026, 10, 29, 12);
    const { from, to } = localDayRange(day);
    const date = { $and: [{ $gte: from }, { $lte: to }] };
    expect(leaderDayEncountersRequest(day, 'denis').variables['where']).toEqual({
      date,
      gameLeaderId: 'denis',
    });
    const list = dayGameLeadersRequest(day);
    expect(list.variables['where']).toEqual({ date, gameLeaderId: { $ne: null } });
    expect(list.query).toContain('gameLeader { id fullName }');
    expect(list.query).not.toContain('games');
  });
});

describe('matchesAllWords', () => {
  it('needs every word somewhere in the texts, ignoring case and accents', () => {
    expect(matchesAllWords(['Sentsé 2G', null, 'PBO'], 'sentse pbo')).toBe(true);
    expect(matchesAllWords(['Sentse 2G'], '')).toBe(true);
    expect(matchesAllWords(['Sentse 2G'], 'sentse lede')).toBe(false);
  });
});
