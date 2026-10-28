import { describe, expect, it } from 'vitest';
import { InjuryRecord, ReplacementRecord, TeamMatchSetup } from '../models/match-state.model';
import { TeamPlayer } from '../models/player.model';
import {
  computeReplacerOptions,
  countEffectiveAssignments,
  doublesOrderCheckEntries,
  effectiveDoublePair,
  effectiveSingle,
  isFullyReplaced,
  isIncompleteCouple,
  isInjured,
  isPartiallyReplaced,
  maxMatchesFor,
  singlesOrderCheckEntries,
} from './live-match';

function player(id: string, gender: 'male' | 'female', single: number, double: number): TeamPlayer {
  return { id, name: id, gender, singleRanking: single, doubleRanking: double };
}

describe('isInjured / effective resolution (S8.3.2)', () => {
  const injuries: InjuryRecord[] = [{ id: 'i1', side: 'home', playerId: 'Koen' }];
  const replacements: ReplacementRecord[] = [
    {
      side: 'home',
      category: 'menSingles',
      index: 1,
      injuredPlayerId: 'Koen',
      replacerId: 'Didier',
    },
  ];

  it('reports an injured player as such only for the correct side', () => {
    expect(isInjured('home', 'Koen', injuries)).toBe(true);
    expect(isInjured('away', 'Koen', injuries)).toBe(false);
  });

  it('resolves an injured single slot to its chosen replacer', () => {
    expect(effectiveSingle('home', 'menSingles', 1, 'Koen', injuries, replacements)).toBe('Didier');
  });

  it('resolves an injured slot with no replacer chosen yet to null (forfeit)', () => {
    expect(effectiveSingle('home', 'menSingles', 2, 'Koen', injuries, [])).toBeNull();
  });

  it('leaves a non-injured player untouched', () => {
    expect(effectiveSingle('home', 'menSingles', 0, 'Sylvio', injuries, replacements)).toBe(
      'Sylvio',
    );
  });

  it('only replaces the injured half of a double pair (S8.3.2.2)', () => {
    const doubleInjuries: InjuryRecord[] = [{ id: 'i2', side: 'home', playerId: 'Jan' }];
    const doubleReplacements: ReplacementRecord[] = [
      {
        side: 'home',
        category: 'menDoubles',
        index: 0,
        injuredPlayerId: 'Jan',
        replacerId: 'Piet',
      },
    ];
    const pair = effectiveDoublePair(
      'home',
      'menDoubles',
      0,
      { player1Id: 'Jan', player2Id: 'Jurgen' },
      doubleInjuries,
      doubleReplacements,
    );
    expect(pair).toEqual({ player1Id: 'Piet', player2Id: 'Jurgen' });
  });
});

describe('isPartiallyReplaced / isFullyReplaced / isIncompleteCouple (S8.3.2.2)', () => {
  const bothInjured: InjuryRecord[] = [
    { id: 'i1', side: 'home', playerId: 'Jan' },
    { id: 'i2', side: 'home', playerId: 'Jurgen' },
  ];
  const oneInjured: InjuryRecord[] = [{ id: 'i1', side: 'home', playerId: 'Jan' }];

  it('flags a pair as partially replaced when only one original member is injured', () => {
    expect(isPartiallyReplaced('home', ['Jan', 'Jurgen'], oneInjured)).toBe(true);
    expect(isPartiallyReplaced('home', ['Jan', 'Jurgen'], bothInjured)).toBe(false);
    expect(isPartiallyReplaced('home', ['Jan', 'Jurgen'], [])).toBe(false);
  });

  it('flags a pair as fully replaced only when both members are injured and both have a replacer', () => {
    const full: ReplacementRecord[] = [
      {
        side: 'home',
        category: 'menDoubles',
        index: 0,
        injuredPlayerId: 'Jan',
        replacerId: 'Piet',
      },
      {
        side: 'home',
        category: 'menDoubles',
        index: 0,
        injuredPlayerId: 'Jurgen',
        replacerId: 'Kris',
      },
    ];
    const partial: ReplacementRecord[] = [full[0]];
    expect(isFullyReplaced('home', 'menDoubles', 0, ['Jan', 'Jurgen'], bothInjured, full)).toBe(
      true,
    );
    expect(isFullyReplaced('home', 'menDoubles', 0, ['Jan', 'Jurgen'], bothInjured, partial)).toBe(
      false,
    );
  });

  it('detects an incomplete couple (exactly one filled position)', () => {
    expect(isIncompleteCouple(['Jan', null])).toBe(true);
    expect(isIncompleteCouple(['Jan', 'Jurgen'])).toBe(false);
    expect(isIncompleteCouple([null, null])).toBe(false);
  });
});

describe('maxMatchesFor (S8.3.2.1)', () => {
  it('allows 2 doubles + 1 single for men/women, no mixed games', () => {
    expect(maxMatchesFor('men')).toEqual({ double: 2, single: 1, mixed: 0 });
  });

  it('allows 1 double + 1 single + 1 mixed for mixed competitions', () => {
    expect(maxMatchesFor('mixed')).toEqual({ double: 1, single: 1, mixed: 1 });
  });
});

describe('computeReplacerOptions (S8.3.2.1 example)', () => {
  // Injured: Koen, doubles ranking 10. Candidates: Didier(11,male - eligible), Ivan(9,male - too good),
  // Ivana(11,female - wrong gender), Koen himself excluded.
  const koen = player('Koen', 'male', 10, 10);
  const didier = player('Didier', 'male', 11, 11);
  const ivan = player('Ivan', 'male', 9, 9);
  const ivana = player('Ivana', 'female', 11, 11);
  const roster = [koen, didier, ivan, ivana];

  it('only allows same-gender players with an equal-or-worse ranking', () => {
    const counts = countEffectiveAssignments('home', emptyMenSetup(), 'men', [], []);
    const options = computeReplacerOptions(
      roster,
      koen,
      'menDoubles',
      counts,
      maxMatchesFor('men'),
      'home',
      [],
      null,
    );
    expect(options.map((p) => p.id)).toEqual(['Didier']);
  });

  it('excludes a candidate already at their max number of matches of that kind', () => {
    const setup = emptyMenSetup();
    setup.menDoubles[0] = { player1Id: 'Didier', player2Id: 'Ivan' };
    setup.menDoubles[1] = { player1Id: 'Didier', player2Id: 'Ivan' };
    const counts = countEffectiveAssignments('home', setup, 'men', [], []);
    const options = computeReplacerOptions(
      roster,
      koen,
      'menDoubles',
      counts,
      maxMatchesFor('men'),
      'home',
      [],
      null,
    );
    expect(options.map((p) => p.id)).toEqual([]);
  });

  it('excludes a candidate who is themselves currently injured', () => {
    const counts = countEffectiveAssignments('home', emptyMenSetup(), 'men', [], []);
    const injuries = [{ id: 'i1', side: 'home' as const, playerId: 'Didier' }];
    const options = computeReplacerOptions(
      roster,
      koen,
      'menDoubles',
      counts,
      maxMatchesFor('men'),
      'home',
      injuries,
      null,
    );
    expect(options.map((p) => p.id)).toEqual([]);
  });
});

describe('doublesOrderCheckEntries / singlesOrderCheckEntries (S8.3.2.2 / S8.3.2.3)', () => {
  const jan = player('Jan', 'male', 7, 7);
  const jurgen = player('Jurgen', 'male', 8, 8);
  const piet = player('Piet', 'male', 2, 2);
  const players = [jan, jurgen, piet];

  it('excludes a partially-replaced pair from the order check (ranking ignored, S8.3.2.2)', () => {
    // Jan (rank 7) injured and replaced by Piet (rank 2, much better) -- would normally break order,
    // but since only one half of the pair was replaced, this slot must be exempted.
    const injuries: InjuryRecord[] = [{ id: 'i1', side: 'home', playerId: 'Jan' }];
    const replacements: ReplacementRecord[] = [
      {
        side: 'home',
        category: 'menDoubles',
        index: 0,
        injuredPlayerId: 'Jan',
        replacerId: 'Piet',
      },
    ];
    const pairs = [{ player1Id: 'Jan', player2Id: 'Jurgen' }];
    const entries = doublesOrderCheckEntries(
      'home',
      'menDoubles',
      pairs,
      new Set(),
      players,
      injuries,
      replacements,
      'HD',
    );
    expect(entries).toEqual([]);
  });

  it('includes a singles slot replacement in the order check (S8.3.2.3 example)', () => {
    // HE1: Sylvio(9 as a stand-in), HE2: Koen(10) replaced by Didier(11) -- order should now be checked.
    const sylvio = player('Sylvio', 'male', 9, 9);
    const didier = player('Didier', 'male', 11, 11);
    const joost = player('Joost', 'male', 10, 10);
    const allPlayers = [sylvio, didier, joost];
    const injuries: InjuryRecord[] = [{ id: 'i1', side: 'home', playerId: 'Koen' }];
    const replacements: ReplacementRecord[] = [
      {
        side: 'home',
        category: 'menSingles',
        index: 1,
        injuredPlayerId: 'Koen',
        replacerId: 'Didier',
      },
    ];
    const slots = ['Sylvio', 'Koen', 'Joost'];
    const entries = singlesOrderCheckEntries(
      'home',
      'menSingles',
      slots,
      new Set(),
      allPlayers,
      injuries,
      replacements,
      'HE',
    );
    expect(entries).toEqual([
      { label: 'HE1', key: [9] },
      { label: 'HE2', key: [11] },
      { label: 'HE3', key: [10] },
    ]);
  });
});

function emptyMenSetup(): TeamMatchSetup {
  return {
    menDoubles: [
      { player1Id: null, player2Id: null },
      { player1Id: null, player2Id: null },
      { player1Id: null, player2Id: null },
      { player1Id: null, player2Id: null },
    ],
    menSingles: [null, null, null, null],
    womenDoubles: [
      { player1Id: null, player2Id: null },
      { player1Id: null, player2Id: null },
      { player1Id: null, player2Id: null },
      { player1Id: null, player2Id: null },
    ],
    womenSingles: [null, null, null, null],
    mixedDoubles: [
      { maleId: null, femaleId: null },
      { maleId: null, femaleId: null },
    ],
    completed: true,
  };
}
