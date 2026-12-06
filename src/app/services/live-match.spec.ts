import { describe, expect, it } from 'vitest';
import { LiveAction, LiveMatch, LiveSnapshot, TeamMatchSetup } from '../models/match-state.model';
import { TeamPlayer } from '../models/player.model';
import {
  computeReplacerOptions,
  findMatch,
  isIncompleteCouple,
  maxMatchesFor,
  needsRearrange,
  playPhaseOf,
  sidesBlockingPlay,
  unplayedEarlierMatches,
} from './live-match';
import { LiveRosters } from '../models/match-state.model';
import { buildStartMatches, replayLive } from './live-replay';

function player(id: string, single: number, double: number, gender: 'male' | 'female' = 'male') {
  return { id, name: id, gender, singleRanking: single, doubleRanking: double } as TeamPlayer;
}

const ROSTER: TeamPlayer[] = [
  player('Sylvio', 9, 9),
  player('Koen', 10, 10),
  player('Joost', 10, 10),
  player('Ivan', 12, 12),
  player('Didier', 11, 11),
  player('Piet', 11, 11),
  player('Ivana', 11, 11, 'female'),
];
const ROSTERS: LiveRosters = { home: ROSTER, away: ROSTER };

function emptyMenSetup(): TeamMatchSetup {
  const pair = () => ({ player1Id: null, player2Id: null });
  return {
    menDoubles: [pair(), pair(), pair(), pair()],
    menSingles: [null, null, null, null],
    womenDoubles: [pair(), pair(), pair(), pair()],
    womenSingles: [null, null, null, null],
    mixedDoubles: [
      { maleId: null, femaleId: null },
      { maleId: null, femaleId: null },
    ],
    completed: true,
  };
}

/** S8.3.2.3 example: HE1 Sylvio(9), HE2 Koen(10), HE3 Joost(10), HE4 Ivan(12). */
function exampleStart(): LiveMatch[] {
  const home = emptyMenSetup();
  home.menSingles = ['Sylvio', 'Koen', 'Joost', 'Ivan'];
  home.menDoubles[0] = { player1Id: 'Sylvio', player2Id: 'Koen' };
  home.menDoubles[1] = { player1Id: 'Joost', player2Id: 'Ivan' };
  return buildStartMatches('men', home, emptyMenSetup());
}

function singlesIds(s: LiveSnapshot, field: 'playerId' | 'originalId'): (string | null)[] {
  return s.matches.filter((m) => m.category === 'menSingles').map((m) => m.home[0][field]);
}

const injureKoen: LiveAction = { type: 'injury', side: 'home', playerId: 'Koen' };
const didierForKoen: LiveAction = {
  type: 'replace',
  side: 'home',
  category: 'menSingles',
  index: 1,
  position: 0,
  replacerId: 'Didier',
};
const rearrangeSingles: LiveAction = { type: 'rearrange', side: 'home', category: 'menSingles' };

describe('buildStartMatches (S7 -> S8)', () => {
  it('creates all 8 men matches with original and current player equal', () => {
    const start = exampleStart();
    expect(start).toHaveLength(8);
    const he2 = findMatch(start, { category: 'menSingles', index: 1 })!;
    expect(he2.home).toEqual([{ originalId: 'Koen', playerId: 'Koen', injuredId: null }]);
    expect(he2.played).toBe(false);
  });
});

describe('replayLive: injuries and replacements (S8.3)', () => {
  it('an injury opens a gap in every unplayed position of that player, keeping the original', () => {
    const s = replayLive(exampleStart(), [injureKoen], ROSTERS);
    const he2 = findMatch(s.matches, { category: 'menSingles', index: 1 })!;
    expect(he2.home[0]).toEqual({ originalId: 'Koen', playerId: null, injuredId: 'Koen' });
    const hd1 = findMatch(s.matches, { category: 'menDoubles', index: 0 })!;
    expect(hd1.home[1].injuredId).toBe('Koen');
    expect(s.injuries).toEqual([{ side: 'home', playerId: 'Koen' }]);
  });

  it('never changes a match that was already played (S8.1 frozen)', () => {
    const play: LiveAction = { type: 'play', category: 'menDoubles', index: 0 };
    const s = replayLive(exampleStart(), [play, injureKoen], ROSTERS);
    const hd1 = findMatch(s.matches, { category: 'menDoubles', index: 0 })!;
    expect(hd1.home[1]).toEqual({ originalId: 'Koen', playerId: 'Koen', injuredId: null });
    expect(s.playedOrder).toEqual([{ category: 'menDoubles', index: 0 }]);
  });

  it('a replacer fills the open gap; replacing a non-injured position is ignored', () => {
    const s = replayLive(exampleStart(), [injureKoen, didierForKoen], ROSTERS);
    expect(singlesIds(s, 'playerId')).toEqual(['Sylvio', 'Didier', 'Joost', 'Ivan']);
    const wrong: LiveAction = { ...didierForKoen, index: 0 };
    expect(replayLive(exampleStart(), [wrong], ROSTERS).matches).toEqual(exampleStart());
  });
});

describe('replayLive: rearrange singles (S8.3.2.3 example)', () => {
  it('re-sorts the replaced singles and keeps the originals for display', () => {
    const s = replayLive(exampleStart(), [injureKoen, didierForKoen, rearrangeSingles], ROSTERS);
    expect(singlesIds(s, 'playerId')).toEqual(['Sylvio', 'Joost', 'Didier', 'Ivan']);
    expect(singlesIds(s, 'originalId')).toEqual(['Sylvio', 'Koen', 'Joost', 'Ivan']);
  });

  it('without replacement, moves the gap to the end', () => {
    const s = replayLive(exampleStart(), [injureKoen, rearrangeSingles], ROSTERS);
    expect(singlesIds(s, 'playerId')).toEqual(['Sylvio', 'Joost', 'Ivan', null]);
  });

  it('without replacement, the rearrange fixes the empty last single (no replacer any more)', () => {
    const s = replayLive(exampleStart(), [injureKoen, rearrangeSingles], ROSTERS);
    const he4 = s.matches.filter((m) => m.category === 'menSingles')[3];
    expect(he4.home[0]).toEqual({ originalId: 'Ivan', playerId: null, injuredId: null });
    expect(needsRearrange(s, 'home', 'menSingles')).toBe(false);
  });

  it('flags the singles for rearranging without replacer too, until the rearrange is done', () => {
    const injured = replayLive(exampleStart(), [injureKoen], ROSTERS);
    expect(needsRearrange(injured, 'home', 'menSingles')).toBe(true);
    expect(needsRearrange(injured, 'away', 'menSingles')).toBe(false);
    const before = replayLive(exampleStart(), [injureKoen, didierForKoen], ROSTERS);
    expect(needsRearrange(before, 'home', 'menSingles')).toBe(true);
    expect(needsRearrange(before, 'away', 'menSingles')).toBe(false);
    const after = replayLive(
      exampleStart(),
      [injureKoen, didierForKoen, rearrangeSingles],
      ROSTERS,
    );
    expect(needsRearrange(after, 'home', 'menSingles')).toBe(false);
  });
});

describe('sidesBlockingPlay (S8.3.2.2 / S8.3.2.3)', () => {
  it('blocks playing singles until the replaced singles are rearranged', () => {
    const before = replayLive(exampleStart(), [injureKoen, didierForKoen], ROSTERS);
    expect(sidesBlockingPlay(before, 'men', 'menSingles')).toEqual(['home']);
    const after = replayLive(
      exampleStart(),
      [injureKoen, didierForKoen, rearrangeSingles],
      ROSTERS,
    );
    expect(sidesBlockingPlay(after, 'men', 'menSingles')).toEqual([]);
  });

  it('blocks singles when no replacer is chosen and a later single still has a player', () => {
    const s = replayLive(exampleStart(), [injureKoen], ROSTERS);
    expect(sidesBlockingPlay(s, 'men', 'menSingles')).toEqual(['home']);
  });

  it('does not block when the single without replacer is already the last unplayed one', () => {
    const injureIvan: LiveAction = { type: 'injury', side: 'home', playerId: 'Ivan' };
    const s = replayLive(exampleStart(), [injureIvan], ROSTERS);
    expect(sidesBlockingPlay(s, 'men', 'menSingles')).toEqual([]);
  });

  it('blocks doubles when a couple misses a member without replacer, not once one is chosen', () => {
    const s = replayLive(exampleStart(), [injureKoen], ROSTERS);
    expect(sidesBlockingPlay(s, 'men', 'menDoubles')).toEqual(['home']);
    const didierInHd1: LiveAction = {
      type: 'replace',
      side: 'home',
      category: 'menDoubles',
      index: 0,
      position: 1,
      replacerId: 'Didier',
    };
    const replaced = replayLive(exampleStart(), [injureKoen, didierInHd1], ROSTERS);
    expect(sidesBlockingPlay(replaced, 'men', 'menDoubles')).toEqual([]);
  });

  it('never blocks a category that cannot be rearranged (mixed HD / DD)', () => {
    const s = replayLive(exampleStart(), [injureKoen], ROSTERS);
    expect(sidesBlockingPlay(s, 'mixed', 'menDoubles')).toEqual([]);
  });
});

describe('replayLive: doubles (S8.3.2.2)', () => {
  const injureSylvio: LiveAction = { type: 'injury', side: 'home', playerId: 'Sylvio' };
  const replaceHd1 = (position: number, replacerId: string): LiveAction => ({
    type: 'replace',
    side: 'home',
    category: 'menDoubles',
    index: 0,
    position,
    replacerId,
  });

  it('one replaced member does not require a rearrange, a fully replaced couple does', () => {
    const partial = replayLive(exampleStart(), [injureKoen, replaceHd1(1, 'Didier')], ROSTERS);
    expect(needsRearrange(partial, 'home', 'menDoubles')).toBe(false);
    const full = replayLive(
      exampleStart(),
      [injureKoen, injureSylvio, replaceHd1(1, 'Didier'), replaceHd1(0, 'Piet')],
      ROSTERS,
    );
    expect(needsRearrange(full, 'home', 'menDoubles')).toBe(true);
  });

  it('rearranging moves an incomplete couple below the complete ones', () => {
    const rearrangeDoubles: LiveAction = {
      type: 'rearrange',
      side: 'home',
      category: 'menDoubles',
    };
    const s = replayLive(exampleStart(), [injureKoen, rearrangeDoubles], ROSTERS);
    const doubles = s.matches.filter((m) => m.category === 'menDoubles');
    expect(doubles.map((m) => m.home.map((p) => p.playerId))).toEqual([
      ['Joost', 'Ivan'],
      ['Sylvio', null],
      [null, null],
      [null, null],
    ]);
    expect(doubles[1].home.every((p) => p.injuredId === null)).toBe(true);
    expect(needsRearrange(s, 'home', 'menDoubles')).toBe(false);
  });

  it('join couple merges two incomplete couples into the better match', () => {
    const injureIvan: LiveAction = { type: 'injury', side: 'home', playerId: 'Ivan' };
    const join: LiveAction = {
      type: 'joinCouple',
      side: 'home',
      category: 'menDoubles',
      keepIndex: 0,
      mergeIndex: 1,
    };
    const s = replayLive(exampleStart(), [injureKoen, injureIvan, join], ROSTERS);
    const [hd1, hd2] = s.matches;
    expect(hd1.home.map((p) => p.playerId)).toEqual(['Sylvio', 'Joost']);
    expect(hd1.home.map((p) => p.originalId)).toEqual(['Sylvio', 'Koen']);
    expect(hd2.home.map((p) => p.playerId)).toEqual([null, null]);
    expect(needsRearrange(s, 'home', 'menDoubles')).toBe(true);
  });

  it('detects an incomplete couple (exactly one filled position)', () => {
    const pos = (playerId: string | null) => ({ originalId: 'x', playerId, injuredId: null });
    expect(isIncompleteCouple([pos('Jan'), pos(null)])).toBe(true);
    expect(isIncompleteCouple([pos('Jan'), pos('Jurgen')])).toBe(false);
    expect(isIncompleteCouple([pos(null), pos(null)])).toBe(false);
  });
});

describe('replayLive: undo = replay without the last action', () => {
  it('reproduces every intermediate state from the start', () => {
    const actions: LiveAction[] = [
      { type: 'play', category: 'menDoubles', index: 0 },
      injureKoen,
      didierForKoen,
      rearrangeSingles,
    ];
    const states = actions.map((_, n) => replayLive(exampleStart(), actions.slice(0, n), ROSTERS));
    expect(states[0].matches).toEqual(exampleStart());
    expect(singlesIds(states[3], 'playerId')).toEqual(['Sylvio', 'Didier', 'Joost', 'Ivan']);
    expect(replayLive(exampleStart(), actions, ROSTERS)).toEqual(
      replayLive(exampleStart(), actions, ROSTERS),
    );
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

describe('computeReplacerOptions (S8.3.2.1)', () => {
  function optionsFor(start: LiveMatch[], actions: LiveAction[], index: number, position: number) {
    const snapshot = replayLive(start, actions, ROSTERS);
    const match = findMatch(snapshot.matches, { category: 'menDoubles', index })!;
    return computeReplacerOptions({
      roster: ROSTER,
      injuredPlayer: ROSTER.find((p) => p.id === match.home[position].injuredId)!,
      match,
      side: 'home',
      position,
      snapshot,
      maxCounts: maxMatchesFor('men'),
    }).map((p) => p.id);
  }

  it('only offers same-gender, equal-or-worse ranked, non-injured players, never the partner', () => {
    // Koen (10) injured in HD1: Sylvio is his partner (and better), Ivana is female.
    expect(optionsFor(exampleStart(), [injureKoen], 0, 1)).toEqual([
      'Joost',
      'Didier',
      'Piet',
      'Ivan',
    ]);
  });

  it('excludes players already at their max number of doubles', () => {
    const home = emptyMenSetup();
    home.menDoubles[0] = { player1Id: 'Koen', player2Id: 'Sylvio' };
    home.menDoubles[1] = { player1Id: 'Joost', player2Id: 'Ivan' };
    home.menDoubles[2] = { player1Id: 'Didier', player2Id: 'Piet' };
    home.menDoubles[3] = { player1Id: 'Didier', player2Id: 'Piet' };
    const start = buildStartMatches('men', home, emptyMenSetup());
    const injureJoost: LiveAction = { type: 'injury', side: 'home', playerId: 'Joost' };
    // Ivan is the partner, Didier and Piet already play 2 doubles, Sylvio is ranked better.
    expect(optionsFor(start, [injureJoost], 1, 0)).toEqual(['Koen']);
  });
});

describe('unplayedEarlierMatches (S8.1 usual play order)', () => {
  it('lists the unplayed doubles when a single is about to be played', () => {
    const s = replayLive(exampleStart(), [], ROSTERS);
    expect(unplayedEarlierMatches(s, 'menSingles').map((m) => m.index)).toEqual([0, 1, 2, 3]);
    expect(unplayedEarlierMatches(s, 'menDoubles')).toEqual([]);
  });

  it('is empty once all doubles are played', () => {
    const playAll: LiveAction[] = [0, 1, 2, 3].map((index) => ({
      type: 'play',
      category: 'menDoubles',
      index,
    }));
    const s = replayLive(exampleStart(), playAll, ROSTERS);
    expect(unplayedEarlierMatches(s, 'menSingles')).toEqual([]);
  });

  it('puts the mixed doubles after the singles', () => {
    expect(playPhaseOf('menDoubles')).toBeLessThan(playPhaseOf('womenSingles'));
    expect(playPhaseOf('womenSingles')).toBeLessThan(playPhaseOf('mixedDoubles'));
  });
});
