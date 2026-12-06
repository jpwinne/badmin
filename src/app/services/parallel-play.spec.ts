import { describe, expect, it } from 'vitest';
import { TeamMatchSetup } from '../models/match-state.model';
import { emptySetup } from './empty-setup';
import { parallelDoublesRows, parallelVerdict } from './parallel-play';

const pair = (player1Id: string | null, player2Id: string | null) => ({ player1Id, player2Id });

function womenSetup(...pairs: [string | null, string | null][]): TeamMatchSetup {
  return { ...emptySetup(), womenDoubles: pairs.map(([a, b]) => pair(a, b)) };
}

describe('parallelVerdict', () => {
  it('is yes without a common player', () => {
    expect(parallelVerdict(pair('a', 'b'), pair('c', 'd'))).toBe('yes');
  });

  it('is no with a common player, even when another player is unknown', () => {
    expect(parallelVerdict(pair('a', 'b'), pair('b', 'c'))).toBe('no');
    expect(parallelVerdict(pair('a', null), pair(null, 'a'))).toBe('no');
  });

  it('is unknown when a player is missing and none is shared', () => {
    expect(parallelVerdict(pair('a', null), pair('c', 'd'))).toBe('unknown');
  });
});

describe('parallelDoublesRows', () => {
  const home = womenSetup(['a', 'b'], ['a', 'c'], ['d', 'e'], ['f', null]);
  const away = womenSetup(['p', 'q'], ['r', 's'], ['p', 'r'], ['q', 's']);

  it('lists every pair of the four women doubles for both teams on their own', () => {
    expect(parallelDoublesRows('women', home, away)).toEqual([
      { first: 'DD1', second: 'DD2', home: 'no', away: 'yes' },
      { first: 'DD1', second: 'DD3', home: 'yes', away: 'no' },
      { first: 'DD1', second: 'DD4', home: 'unknown', away: 'no' },
      { first: 'DD2', second: 'DD3', home: 'yes', away: 'no' },
      { first: 'DD2', second: 'DD4', home: 'unknown', away: 'no' },
      { first: 'DD3', second: 'DD4', home: 'unknown', away: 'yes' },
    ]);
  });

  it('uses the men doubles (HD) for a men competition', () => {
    const rows = parallelDoublesRows('men', emptySetup(), emptySetup());
    expect(rows.map((r) => `${r.first}&${r.second}`)).toEqual([
      'HD1&HD2',
      'HD1&HD3',
      'HD1&HD4',
      'HD2&HD3',
      'HD2&HD4',
      'HD3&HD4',
    ]);
    expect(rows.every((r) => r.home === 'unknown' && r.away === 'unknown')).toBe(true);
  });

  it('has no rows for a mixed competition', () => {
    expect(parallelDoublesRows('mixed', home, away)).toEqual([]);
    expect(parallelDoublesRows(null, home, away)).toEqual([]);
  });
});
