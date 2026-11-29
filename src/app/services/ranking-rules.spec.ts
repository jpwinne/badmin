import { describe, expect, it } from 'vitest';
import { TeamPlayer } from '../models/player.model';
import {
  doubleRankingKey,
  fixDoublesOrder,
  fixMixedDoublesOrder,
  fixSinglesOrder,
  mandatorySlotCount,
  mixedRankingKey,
  singleRankingKey,
  sortByRankThenName,
  validateAscendingOrder,
  validateContiguousFill,
  validateUsageLimit,
} from './ranking-rules';

function player(name: string, doubleRanking: number, singleRanking = doubleRanking): TeamPlayer {
  return { id: name, name, gender: 'male', doubleRanking, singleRanking };
}

function mixedPlayer(name: string, gender: 'male' | 'female', mixedRanking: number): TeamPlayer {
  return { id: name, name, gender, mixedRanking };
}

describe('mandatorySlotCount', () => {
  it('requires all 4 slots once 4+ players are available', () => {
    expect(mandatorySlotCount(4, 4, 2)).toBe(4);
    expect(mandatorySlotCount(8, 4, 2)).toBe(4);
  });

  it('only requires 3 slots when exactly 3 players are available (S3.1.1)', () => {
    expect(mandatorySlotCount(3, 4, 2)).toBe(3);
  });

  it('requires 0 slots when fewer players than needed per slot are available', () => {
    expect(mandatorySlotCount(1, 4, 2)).toBe(0);
  });
});

describe('doubles ordering (S3.1.1 example)', () => {
  // Jan (7), Joost (9), Jurgen (8), Ed (8), Patrick (8)
  const jan = player('Jan', 7);
  const joost = player('Joost', 9);
  const jurgen = player('Jurgen', 8);
  const ed = player('Ed', 8);
  const patrick = player('Patrick', 8);
  const players = [jan, joost, jurgen, ed, patrick];

  it('requires Jan-Joost (sum 16, best 7) before Jurgen-Ed/Jurgen-Patrick (sum 16, best 8)', () => {
    const correctOrder = [
      { label: 'HD1', key: doubleRankingKey(players, { player1Id: 'Jan', player2Id: 'Joost' })! },
      { label: 'HD2', key: doubleRankingKey(players, { player1Id: 'Jurgen', player2Id: 'Ed' })! },
      {
        label: 'HD3',
        key: doubleRankingKey(players, { player1Id: 'Jurgen', player2Id: 'Patrick' })!,
      },
      { label: 'HD4', key: doubleRankingKey(players, { player1Id: 'Ed', player2Id: 'Joost' })! },
    ];
    expect(validateAscendingOrder(correctOrder)).toEqual([]);
  });

  it('flags HD4 (worst team) placed before HD1 (best team)', () => {
    const wrongOrder = [
      { label: 'HD1', key: doubleRankingKey(players, { player1Id: 'Ed', player2Id: 'Joost' })! },
      { label: 'HD2', key: doubleRankingKey(players, { player1Id: 'Jan', player2Id: 'Joost' })! },
    ];
    expect(validateAscendingOrder(wrongOrder).length).toBe(1);
  });
});

describe('singles ordering (S3.1.2 example)', () => {
  const jan = player('Jan', 0, 7);
  const jurgen = player('Jurgen', 0, 8);
  const ed = player('Ed', 0, 8);
  const joost = player('Joost', 0, 9);
  const players = [jan, jurgen, ed, joost];

  it('requires Jan (7) first and Joost (9) last', () => {
    const order = [
      { label: 'HE1', key: singleRankingKey(players, 'Jan')! },
      { label: 'HE2', key: singleRankingKey(players, 'Jurgen')! },
      { label: 'HE3', key: singleRankingKey(players, 'Ed')! },
      { label: 'HE4', key: singleRankingKey(players, 'Joost')! },
    ];
    expect(validateAscendingOrder(order)).toEqual([]);
  });
});

describe('mixed doubles ordering (S3.3.3)', () => {
  // Kurt (11), Els (10): sum 21, best 10. Peter (12), Evelyn (9): sum 21, best 9.
  // Equal sums, so the pair with the better individual player (Evelyn, 9) must come first.
  const kurt = mixedPlayer('Kurt', 'male', 11);
  const els = mixedPlayer('Els', 'female', 10);
  const peter = mixedPlayer('Peter', 'male', 12);
  const evelyn = mixedPlayer('Evelyn', 'female', 9);
  const players = [kurt, els, peter, evelyn];

  it('flags Kurt-Els placed before Peter-Evelyn despite an equal sum', () => {
    const wrongOrder = [
      { label: 'MD1', key: mixedRankingKey(players, { maleId: 'Kurt', femaleId: 'Els' })! },
      { label: 'MD2', key: mixedRankingKey(players, { maleId: 'Peter', femaleId: 'Evelyn' })! },
    ];
    expect(validateAscendingOrder(wrongOrder).length).toBe(1);
  });

  it('accepts Peter-Evelyn (best player Evelyn) placed before Kurt-Els', () => {
    const correctOrder = [
      { label: 'MD1', key: mixedRankingKey(players, { maleId: 'Peter', femaleId: 'Evelyn' })! },
      { label: 'MD2', key: mixedRankingKey(players, { maleId: 'Kurt', femaleId: 'Els' })! },
    ];
    expect(validateAscendingOrder(correctOrder)).toEqual([]);
  });
});

describe('validateContiguousFill', () => {
  it('flags a filled slot appearing after an earlier empty slot', () => {
    expect(validateContiguousFill([true, false, true, false]).length).toBe(1);
  });

  it('accepts trailing empty slots', () => {
    expect(validateContiguousFill([true, true, true, false])).toEqual([]);
  });
});

describe('validateUsageLimit', () => {
  it('flags a player used more than the allowed number of times', () => {
    const errors = validateUsageLimit(['Jan', 'Joost', 'Jan', 'Ed', 'Jan'], 2, (id) => id);
    expect(errors.length).toBe(1);
    expect(errors[0]).toEqual({ key: 'rules.usage', params: { name: 'Jan', count: 3, max: 2 } });
  });
});

describe('fixDoublesOrder (S3.4 Fix order)', () => {
  const jan = player('Jan', 7);
  const joost = player('Joost', 9);
  const jurgen = player('Jurgen', 8);
  const players = [jan, joost, jurgen];

  it('reorders filled pairs best-to-worst, ignoring their current slot', () => {
    const pairs = [
      { player1Id: 'Joost', player2Id: 'Jurgen' }, // sum 17, worst
      { player1Id: 'Jan', player2Id: null },
      { player1Id: null, player2Id: null },
      { player1Id: null, player2Id: null },
    ];
    // Only one fully-filled pair exists; it should simply move to slot 1.
    const fixed = fixDoublesOrder(players, pairs);
    expect(fixed[0]).toEqual({ player1Id: 'Joost', player2Id: 'Jurgen' });
    expect(fixed[1]).toEqual({ player1Id: null, player2Id: null });
  });

  it('moves a filled pair sitting in a later slot into the first empty slot (fixes gaps)', () => {
    const pairs = [
      { player1Id: null, player2Id: null },
      { player1Id: 'Jan', player2Id: 'Joost' },
      { player1Id: null, player2Id: null },
      { player1Id: null, player2Id: null },
    ];
    const fixed = fixDoublesOrder(players, pairs);
    expect(fixed[0]).toEqual({ player1Id: 'Jan', player2Id: 'Joost' });
    expect(fixed[1]).toEqual({ player1Id: null, player2Id: null });
  });

  it('sorts multiple filled pairs best-to-worst', () => {
    const pairs = [
      { player1Id: 'Joost', player2Id: 'Jurgen' }, // sum 17
      { player1Id: 'Jan', player2Id: 'Jurgen' }, // sum 15, best
      { player1Id: null, player2Id: null },
      { player1Id: null, player2Id: null },
    ];
    const fixed = fixDoublesOrder(players, pairs);
    expect(fixed[0]).toEqual({ player1Id: 'Jan', player2Id: 'Jurgen' });
    expect(fixed[1]).toEqual({ player1Id: 'Joost', player2Id: 'Jurgen' });
  });
});

describe('fixSinglesOrder (S3.4 Fix order)', () => {
  const jan = player('Jan', 0, 7);
  const jurgen = player('Jurgen', 0, 8);
  const joost = player('Joost', 0, 9);
  const players = [jan, jurgen, joost];

  it('reorders filled slots best-to-worst and closes gaps', () => {
    const slots = [null, 'Joost', null, 'Jan'];
    const fixed = fixSinglesOrder(players, slots);
    expect(fixed).toEqual(['Jan', 'Joost', null, null]);
  });
});

describe('fixMixedDoublesOrder (S3.4 Fix order)', () => {
  const kurt = mixedPlayer('Kurt', 'male', 11);
  const els = mixedPlayer('Els', 'female', 10);
  const peter = mixedPlayer('Peter', 'male', 12);
  const evelyn = mixedPlayer('Evelyn', 'female', 9);
  const players = [kurt, els, peter, evelyn];

  it('reorders mixed pairs so the equal-sum pair with the better player comes first', () => {
    const pairs = [
      { maleId: 'Kurt', femaleId: 'Els' }, // sum 21, best 10
      { maleId: 'Peter', femaleId: 'Evelyn' }, // sum 21, best 9
    ];
    const fixed = fixMixedDoublesOrder(players, pairs);
    expect(fixed[0]).toEqual({ maleId: 'Peter', femaleId: 'Evelyn' });
    expect(fixed[1]).toEqual({ maleId: 'Kurt', femaleId: 'Els' });
  });
});

describe('sortByRankThenName (S3 / S8.3.2.1 dropdowns)', () => {
  it('orders by ranking first, then by name ignoring case', () => {
    const players = [player('bram', 11), player('Ann', 11), player('zoe', 10)];
    expect(sortByRankThenName(players, 'doubleRanking').map((p) => p.name)).toEqual([
      'zoe',
      'Ann',
      'bram',
    ]);
  });
});
