import { describe, expect, it } from 'vitest';
import { DoublePair, MixedPair, TeamMatchSetup, TeamState } from '../models/match-state.model';
import { proposePlayOrder } from './play-order';

function pair(player1Id: string | null, player2Id: string | null): DoublePair {
  return { player1Id, player2Id };
}

function emptySetup(): TeamMatchSetup {
  return {
    menDoubles: [pair(null, null), pair(null, null), pair(null, null), pair(null, null)],
    menSingles: [null, null, null, null],
    womenDoubles: [pair(null, null), pair(null, null), pair(null, null), pair(null, null)],
    womenSingles: [null, null, null, null],
    mixedDoubles: [
      { maleId: null, femaleId: null },
      { maleId: null, femaleId: null },
    ],
    completed: true,
  };
}

function team(setup: Partial<TeamMatchSetup>): TeamState {
  return {
    name: 'Team',
    players: [],
    playersCompleted: true,
    setup: { ...emptySetup(), ...setup },
  };
}

function labels(rows: { label: string }[]): string[] {
  return rows.map((r) => r.label);
}

describe('proposePlayOrder (S7)', () => {
  it('matches the README example: HD1 pairs with HD3 when it clashes with HD2', () => {
    // HD1=A-B, HD2=A-C (shares A with HD1), HD3=D-E (no shared player with HD1), HD4=B-F.
    const home = team({
      menDoubles: [pair('A', 'B'), pair('A', 'C'), pair('D', 'E'), pair('B', 'F')],
    });
    const away = team({
      menDoubles: [pair('W', 'X'), pair('W', 'Y'), pair('Z', 'Q'), pair('X', 'R')],
    });
    const rows = proposePlayOrder('men', home, away);
    expect(labels(rows)).toEqual(['HD1', 'HD3', 'HD2', 'HD4', 'HE1', 'HE2', 'HE3', 'HE4']);
  });

  it('keeps the absolute order when no two doubles can be played together', () => {
    // Every double shares a home or away player with every other double.
    const home = team({
      menDoubles: [pair('A', 'B'), pair('A', 'C'), pair('A', 'D'), pair('B', 'D')],
    });
    const away = team({
      menDoubles: [pair('W', 'X'), pair('W', 'Y'), pair('W', 'Z'), pair('X', 'Y')],
    });
    const rows = proposePlayOrder('men', home, away);
    expect(labels(rows)).toEqual(['HD1', 'HD2', 'HD3', 'HD4', 'HE1', 'HE2', 'HE3', 'HE4']);
  });

  it('plays the HD2/HD4 pair first when HD1 cannot pair with anything', () => {
    // HD1 shares a player with HD2, HD3 and HD4 (all contain A or B). HD2 and HD4 are compatible.
    const home = team({
      menDoubles: [pair('A', 'B'), pair('A', 'C'), pair('A', 'D'), pair('B', 'F')],
    });
    const away = team({
      menDoubles: [pair('W', 'X'), pair('Y', 'Z'), pair('Q', 'R'), pair('S', 'T')],
    });
    const rows = proposePlayOrder('men', home, away);
    expect(labels(rows)).toEqual(['HD2', 'HD4', 'HD1', 'HD3', 'HE1', 'HE2', 'HE3', 'HE4']);
  });

  it('plays the HD3/HD4 pair first when HD1 and HD2 cannot pair with anything', () => {
    // HD1 clashes with HD2 (A), HD3 (B) and HD4 (W); HD2 clashes with HD3 (C) and HD4 (Y).
    // HD3 and HD4 share no player.
    const home = team({
      menDoubles: [pair('A', 'B'), pair('A', 'C'), pair('B', 'C'), pair('D', 'E')],
    });
    const away = team({
      menDoubles: [pair('W', 'X'), pair('Y', 'Z'), pair('P', 'Q'), pair('W', 'Y')],
    });
    const rows = proposePlayOrder('men', home, away);
    expect(labels(rows)).toEqual(['HD3', 'HD4', 'HD1', 'HD2', 'HE1', 'HE2', 'HE3', 'HE4']);
  });

  it('places doubles entirely before singles', () => {
    const home = team({
      menDoubles: [pair('A', 'B'), pair('C', 'D'), pair('E', 'F'), pair('G', 'H')],
      menSingles: ['A', 'C', 'E', 'G'],
    });
    const away = team({
      menDoubles: [pair('W', 'X'), pair('Y', 'Z'), pair('Q', 'R'), pair('S', 'T')],
      menSingles: ['W', 'Y', 'Q', 'S'],
    });
    const rows = proposePlayOrder('men', home, away);
    expect(labels(rows)).toEqual(['HD1', 'HD2', 'HD3', 'HD4', 'HE1', 'HE2', 'HE3', 'HE4']);
  });

  it('leaves a forfeited slot in its original position and reorders only playable ones', () => {
    // HD2 is forfeited (home has no pair); HD1 clashes with HD3 but not HD4.
    const home = team({
      menDoubles: [pair('A', 'B'), pair(null, null), pair('A', 'C'), pair('D', 'E')],
    });
    const away = team({
      menDoubles: [pair('W', 'X'), pair(null, null), pair('W', 'Y'), pair('Z', 'Q')],
    });
    const rows = proposePlayOrder('men', home, away);
    expect(labels(rows)).toEqual(['HD1', 'HD2', 'HD4', 'HD3', 'HE1', 'HE2', 'HE3', 'HE4']);
  });

  it('orders a mixed competition as doubles, then singles, then mixed doubles', () => {
    const home = team({
      menDoubles: [pair('A', 'B'), pair(null, null), pair(null, null), pair(null, null)],
      womenDoubles: [pair('C', 'D'), pair(null, null), pair(null, null), pair(null, null)],
      menSingles: ['A', 'E', null, null],
      womenSingles: ['C', 'F', null, null],
      mixedDoubles: [
        { maleId: 'A', femaleId: 'C' },
        { maleId: 'E', femaleId: 'F' },
      ],
    });
    const away = team({
      menDoubles: [pair('W', 'X'), pair(null, null), pair(null, null), pair(null, null)],
      womenDoubles: [pair('Y', 'Z'), pair(null, null), pair(null, null), pair(null, null)],
      menSingles: ['W', 'P', null, null],
      womenSingles: ['Y', 'Q', null, null],
      mixedDoubles: [
        { maleId: 'W', femaleId: 'Y' },
        { maleId: 'P', femaleId: 'Q' },
      ],
    });
    const rows = proposePlayOrder('mixed', home, away);
    expect(labels(rows)).toEqual(['HD', 'DD', 'HE1', 'HE2', 'DE1', 'DE2', 'MD1', 'MD2']);
  });
});
