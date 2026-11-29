import { describe, expect, it } from 'vitest';
import { DoublePair, TeamMatchSetup } from '../models/match-state.model';
import { verifyMatchSetup } from './match-verification';

function pair(player1Id: string | null, player2Id: string | null): DoublePair {
  return { player1Id, player2Id };
}

function setupWithMenDoubles(pairs: DoublePair[]): TeamMatchSetup {
  return {
    menDoubles: pairs,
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

describe('verifyMatchSetup (S6.1)', () => {
  it('reports no conflict when every match-up is unique', () => {
    const home = setupWithMenDoubles([
      pair('A', 'B'),
      pair('C', 'D'),
      pair('E', 'F'),
      pair('G', 'H'),
    ]);
    const away = setupWithMenDoubles([
      pair('W', 'X'),
      pair('Y', 'Z'),
      pair('V', 'U'),
      pair('Q', 'R'),
    ]);
    const result = verifyMatchSetup(home, away, 'men');
    expect(result.hasConflict).toBe(false);
  });

  it('never conflicts for mixed or women competitions outside their own category', () => {
    const home = setupWithMenDoubles([
      pair('A', 'B'),
      pair('A', 'B'),
      pair('A', 'B'),
      pair('A', 'B'),
    ]);
    const away = setupWithMenDoubles([
      pair('W', 'X'),
      pair('W', 'X'),
      pair('W', 'X'),
      pair('W', 'X'),
    ]);
    expect(verifyMatchSetup(home, away, 'mixed').hasConflict).toBe(false);
  });

  it('detects HD2/HD3 identical matches and fixes them by swapping HD3 and HD4 (first priority)', () => {
    // Home repeats C-D at HD2/HD3 (allowed); away repeats Y-Z at HD2/HD3 too -> identical matches.
    const home = setupWithMenDoubles([
      pair('A', 'B'),
      pair('C', 'D'),
      pair('C', 'D'),
      pair('E', 'F'),
    ]);
    const away = setupWithMenDoubles([
      pair('W', 'X'),
      pair('Y', 'Z'),
      pair('Y', 'Z'),
      pair('V', 'U'),
    ]);
    const result = verifyMatchSetup(home, away, 'men');
    expect(result.hasConflict).toBe(true);
    expect(result.conflictDescriptions[0]).toEqual({
      key: 'verify.identical',
      params: { first: 'HD2', second: 'HD3' },
    });
    expect(result.fixExplanations[0]).toEqual({
      key: 'verify.switched',
      params: { first: 'HD3', second: 'HD4' },
    });
    expect(result.correctedAwayPairs).toEqual([
      pair('W', 'X'),
      pair('Y', 'Z'),
      pair('V', 'U'),
      pair('Y', 'Z'),
    ]);
  });

  it('falls through two failed priority swaps before the third (HD1) succeeds', () => {
    // Home: HD2/HD3/HD4 all C-D. Away: HD1=W-X, HD2=Y-Z, HD3=V-U, HD4=Y-Z.
    // Duplicate first found at HD4 (index 3): swap HD4<->HD3 fails (moves dup to HD2/HD3),
    // swap HD4<->HD2 fails (no-op, both Y-Z), swap HD4<->HD1 succeeds.
    const home = setupWithMenDoubles([
      pair('A', 'B'),
      pair('C', 'D'),
      pair('C', 'D'),
      pair('C', 'D'),
    ]);
    const away = setupWithMenDoubles([
      pair('W', 'X'),
      pair('Y', 'Z'),
      pair('V', 'U'),
      pair('Y', 'Z'),
    ]);
    const result = verifyMatchSetup(home, away, 'men');
    expect(result.hasConflict).toBe(true);
    expect(result.fixExplanations[0]).toEqual({
      key: 'verify.switched',
      params: { first: 'HD4', second: 'HD1' },
    });
    expect(result.correctedAwayPairs).toEqual([
      pair('Y', 'Z'),
      pair('Y', 'Z'),
      pair('V', 'U'),
      pair('W', 'X'),
    ]);
  });

  it('only considers playable slots (both home and away filled) when swapping', () => {
    // HD4 is forfeited on the home side, so it must never be touched by the fix.
    const home = setupWithMenDoubles([
      pair('A', 'B'),
      pair('C', 'D'),
      pair('C', 'D'),
      pair(null, null),
    ]);
    const away = setupWithMenDoubles([
      pair('W', 'X'),
      pair('Y', 'Z'),
      pair('Y', 'Z'),
      pair('Q', 'R'),
    ]);
    const result = verifyMatchSetup(home, away, 'men');
    expect(result.hasConflict).toBe(true);
    expect(result.correctedAwayPairs?.[3]).toEqual(pair('Q', 'R'));
  });

  it('iterates until every duplicate is resolved and lists every swap performed', () => {
    // Two independent conflicts: HD1/HD2 identical, and HD3/HD4 identical too.
    const home = setupWithMenDoubles([
      pair('A', 'B'),
      pair('A', 'B'),
      pair('C', 'D'),
      pair('C', 'D'),
    ]);
    const away = setupWithMenDoubles([
      pair('W', 'X'),
      pair('W', 'X'),
      pair('Y', 'Z'),
      pair('Y', 'Z'),
    ]);
    const result = verifyMatchSetup(home, away, 'men');
    expect(result.hasConflict).toBe(true);
    expect(result.conflictDescriptions.length).toBe(2);
    expect(result.fixExplanations.length).toBeGreaterThanOrEqual(1);
    // Re-running verification on the corrected pairs must find no more conflicts.
    const correctedAway = setupWithMenDoubles(result.correctedAwayPairs!);
    expect(verifyMatchSetup(home, correctedAway, 'men').hasConflict).toBe(false);
  });

  it('uses the DD prefix for a women competition', () => {
    const home: TeamMatchSetup = {
      ...setupWithMenDoubles([
        pair(null, null),
        pair(null, null),
        pair(null, null),
        pair(null, null),
      ]),
      womenDoubles: [pair('A', 'B'), pair('C', 'D'), pair('C', 'D'), pair('E', 'F')],
    };
    const away: TeamMatchSetup = {
      ...setupWithMenDoubles([
        pair(null, null),
        pair(null, null),
        pair(null, null),
        pair(null, null),
      ]),
      womenDoubles: [pair('W', 'X'), pair('Y', 'Z'), pair('Y', 'Z'), pair('V', 'U')],
    };
    const result = verifyMatchSetup(home, away, 'women');
    expect(result.hasConflict).toBe(true);
    expect(result.category).toBe('womenDoubles');
    expect(result.conflictDescriptions[0].params).toEqual({ first: 'DD2', second: 'DD3' });
  });
});
