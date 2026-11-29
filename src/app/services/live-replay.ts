import {
  CoupleCategory,
  LiveAction,
  LiveMatch,
  LivePosition,
  LiveRosters,
  LiveSnapshot,
  MatchCategory,
  MatchSlotRef,
  TeamMatchSetup,
  TeamSide,
} from '../models/match-state.model';
import { CompetitionType, TeamPlayer } from '../models/player.model';
import {
  allMatchSlots,
  findMatch,
  gameKindOf,
  joinedKey,
  sameSlot,
  unplayedMatchesOf,
} from './live-match';
import {
  compareRankKeys,
  doubleRankingKey,
  mixedRankingKey,
  singleRankingKey,
} from './ranking-rules';

type Group = (string | null)[];

function startPosition(id: string | null | undefined): LivePosition {
  return { originalId: id ?? null, playerId: id ?? null, injuredId: null };
}

function setupIds(setup: TeamMatchSetup, ref: MatchSlotRef): Group {
  if (ref.category === 'mixedDoubles') {
    const pair = setup.mixedDoubles[ref.index];
    return [pair?.maleId ?? null, pair?.femaleId ?? null];
  }
  if (ref.category === 'menDoubles' || ref.category === 'womenDoubles') {
    const pair = setup[ref.category][ref.index];
    return [pair?.player1Id ?? null, pair?.player2Id ?? null];
  }
  return [setup[ref.category][ref.index] ?? null];
}

/** S7 -> S8: freezes both team setups into the immutable starting list of live matches. */
export function buildStartMatches(
  competitionType: CompetitionType | null,
  home: TeamMatchSetup,
  away: TeamMatchSetup,
): LiveMatch[] {
  return allMatchSlots(competitionType).map((ref) => ({
    ...ref,
    home: setupIds(home, ref).map(startPosition),
    away: setupIds(away, ref).map(startPosition),
    played: false,
  }));
}

/**
 * S8: the heart of the live model. Replays every action, in order, on top of
 * the start matches. Pure and deterministic, so undo = replay without the
 * last action, and any intermediate state can be reconstructed.
 */
export function replayLive(
  start: LiveMatch[],
  actions: LiveAction[],
  rosters: LiveRosters,
): LiveSnapshot {
  const initial: LiveSnapshot = {
    matches: start,
    injuries: [],
    playedOrder: [],
    joinedCategories: [],
  };
  return actions.reduce((snapshot, action) => applyAction(snapshot, action, rosters), initial);
}

/** Applies one action; actions that are not (or no longer) applicable leave the snapshot untouched. */
export function applyAction(
  s: LiveSnapshot,
  action: LiveAction,
  rosters: LiveRosters,
): LiveSnapshot {
  switch (action.type) {
    case 'play':
      return applyPlay(s, action);
    case 'injury':
      return applyInjury(s, action.side, action.playerId);
    case 'replace':
      return applyReplace(s, action);
    case 'rearrange':
      return applyRearrange(s, action.side, action.category, rosters[action.side]);
    case 'joinCouple':
      return applyJoinCouple(s, action);
  }
}

/** Replaces one side's positions of the given (unplayed) matches. */
function updateSide(
  s: LiveSnapshot,
  side: TeamSide,
  updater: (match: LiveMatch) => LivePosition[] | null,
): LiveMatch[] {
  return s.matches.map((m) => {
    if (m.played) {
      return m;
    }
    const positions = updater(m);
    return positions ? { ...m, [side]: positions } : m;
  });
}

/** S8.1: marks a match as played; from now on no action changes it. */
function applyPlay(s: LiveSnapshot, ref: MatchSlotRef): LiveSnapshot {
  const match = findMatch(s.matches, ref);
  if (!match || match.played) {
    return s;
  }
  return {
    ...s,
    matches: s.matches.map((m) => (m === match ? { ...m, played: true } : m)),
    playedOrder: [...s.playedOrder, { category: ref.category, index: ref.index }],
  };
}

/** S8.3: the injured player leaves every unplayed position, leaving an open (injured) gap. */
function applyInjury(s: LiveSnapshot, side: TeamSide, playerId: string): LiveSnapshot {
  if (s.injuries.some((i) => i.side === side && i.playerId === playerId)) {
    return s;
  }
  const matches = updateSide(s, side, (m) =>
    m[side].some((p) => p.playerId === playerId)
      ? m[side].map((p) =>
          p.playerId === playerId
            ? { ...p, playerId: null, injuredId: p.injuredId ?? playerId }
            : p,
        )
      : null,
  );
  return { ...s, matches, injuries: [...s.injuries, { side, playerId }] };
}

/** S8.3.2: fills (or clears, with null) an open injured position with a replacer. */
function applyReplace(s: LiveSnapshot, a: Extract<LiveAction, { type: 'replace' }>): LiveSnapshot {
  const matches = updateSide(s, a.side, (m) => {
    const pos = m[a.side][a.position];
    if (!sameSlot(m, a) || !pos?.injuredId) {
      return null;
    }
    return m[a.side].map((p, i) => (i === a.position ? { ...p, playerId: a.replacerId } : p));
  });
  return { ...s, matches };
}

function rankKeyFor(category: MatchCategory, players: TeamPlayer[], group: Group): number[] | null {
  const kind = gameKindOf(category);
  if (kind === 'single') {
    return singleRankingKey(players, group[0]);
  }
  if (kind === 'mixed') {
    return mixedRankingKey(players, { maleId: group[0], femaleId: group[1] });
  }
  return doubleRankingKey(players, { player1Id: group[0], player2Id: group[1] });
}

/**
 * Best-to-worst order of the groups (players of one slot): complete groups by
 * rank (stable for ties), then incomplete couples, then empty slots (forfeits).
 */
function sortGroups(category: MatchCategory, players: TeamPlayer[], groups: Group[]): Group[] {
  const key = (g: Group) => rankKeyFor(category, players, g);
  const complete = groups
    .filter((g) => key(g) != null)
    .sort((a, b) => compareRankKeys(key(a)!, key(b)!));
  const partial = groups.filter((g) => key(g) == null && g.some((id) => !!id));
  const empty = groups.filter((g) => !g.some((id) => !!id));
  return [...complete, ...partial, ...empty];
}

/**
 * S8.3.2.2 / S8.3.2.3: re-sorts the players of the unplayed matches of one
 * category by rank. Open gaps are resolved by this (injuredId cleared), while
 * `originalId` keeps showing who was planned there at the start.
 */
function applyRearrange(
  s: LiveSnapshot,
  side: TeamSide,
  category: MatchCategory,
  players: TeamPlayer[],
): LiveSnapshot {
  const unplayed = unplayedMatchesOf(s.matches, category);
  const sorted = sortGroups(
    category,
    players,
    unplayed.map((m) => m[side].map((p) => p.playerId)),
  );
  const matches = updateSide(s, side, (m) => {
    const k = unplayed.indexOf(m);
    return k < 0
      ? null
      : m[side].map((p, i) => ({ ...p, playerId: sorted[k][i], injuredId: null }));
  });
  const key = joinedKey(side, category);
  return { ...s, matches, joinedCategories: s.joinedCategories.filter((c) => c !== key) };
}

function joinedPlayers(
  category: CoupleCategory,
  keep: LivePosition[],
  merge: LivePosition[],
): Group {
  if (category === 'mixedDoubles') {
    return [keep[0].playerId ?? merge[0].playerId, keep[1].playerId ?? merge[1].playerId];
  }
  const survivors = [...keep, ...merge].map((p) => p.playerId).filter((id) => !!id);
  return [survivors[0] ?? null, survivors[1] ?? null];
}

/**
 * S8.3.2.2 "join couple": the left-over players of two incomplete couples
 * form a new couple in the better (lower index) match; the other match is
 * emptied and becomes a forfeit.
 */
function applyJoinCouple(
  s: LiveSnapshot,
  a: Extract<LiveAction, { type: 'joinCouple' }>,
): LiveSnapshot {
  const keep = findMatch(s.matches, { category: a.category, index: a.keepIndex });
  const merge = findMatch(s.matches, { category: a.category, index: a.mergeIndex });
  if (!keep || !merge || keep.played || merge.played || keep === merge) {
    return s;
  }
  const joined = joinedPlayers(a.category, keep[a.side], merge[a.side]);
  const matches = updateSide(s, a.side, (m) => {
    if (m !== keep && m !== merge) {
      return null;
    }
    return m[a.side].map((p, i) => ({
      ...p,
      playerId: m === keep ? joined[i] : null,
      injuredId: null,
    }));
  });
  const key = joinedKey(a.side, a.category);
  const joinedCategories = s.joinedCategories.includes(key)
    ? s.joinedCategories
    : [...s.joinedCategories, key];
  return { ...s, matches, joinedCategories };
}
