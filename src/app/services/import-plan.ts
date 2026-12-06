import {
  BadmanLink,
  MatchCategory,
  MatchScore,
  MatchSlotRef,
  TeamMatchSetup,
} from '../models/match-state.model';
import { CompetitionType, Gender, TeamPlayer } from '../models/player.model';
import {
  ImportData,
  ImportedEncounter,
  ImportedGame,
  ImportedPlayerInfo,
} from './competition-import';
import { emptySetup } from './empty-setup';
import { MixedGenderResolver } from './import-genders';
import { allMatchSlots } from './live-match';
import { matchesAllWords } from './text-search';

/**
 * S1.1: turns one imported encounter into what the app needs: the competition
 * type, both rosters, both match setups (when the line-up is known) and the
 * matches already played. Pure functions only.
 */

export interface ImportSide {
  name: string;
  players: TeamPlayer[];
  /** null when the data has no line-up for this side (an encounter not played yet). */
  setup: TeamMatchSetup | null;
}

export interface ImportPlan {
  competitionType: CompetitionType;
  home: ImportSide;
  away: ImportSide;
  /** Slots of the games already played, in game order (only when both setups are known). */
  playedSlots: MatchSlotRef[];
  /** S1.3: set scores of the games with a score (only when both setups are known). */
  scores: MatchScore[];
  /** S1.4: set by the import popup when the encounter came from badman.app. */
  badman?: BadmanLink;
  /** Team players left out because their name, ranking or gender is unknown. */
  skippedPlayers: number;
  /** Start time (ISO) of the encounter, null when unknown (future match preview). */
  startTime: string | null;
}

export type EncounterStatusKind = 'planned' | 'partial' | 'played';

export interface EncounterStatus {
  kind: EncounterStatusKind;
  playedGames: number;
}

type GenderOf = (id: string) => Gender | null;

/** S1.1: is the encounter not played yet, partly played or played? */
export function encounterStatus(e: ImportedEncounter): EncounterStatus {
  const playedGames = e.games.filter((g) => g.played).length;
  const scoreTotal = (e.homeScore ?? 0) + (e.awayScore ?? 0);
  if (playedGames === 0 && scoreTotal === 0) {
    return { kind: 'planned', playedGames };
  }
  const allPlayed = e.games.length > 0 && playedGames === e.games.length;
  if (allPlayed || e.games.length === 0 || scoreTotal >= 8) {
    return { kind: 'played', playedGames };
  }
  return { kind: 'partial', playedGames };
}

/** `dd/MM/yyyy HH:mm` in local time; the raw text when it is no valid date. */
export function formatEncounterDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * S1.2: does the encounter match a search text? Every word must occur in a
 * team, division or competition name or (S1.5) the game leader's name (case
 * and accents ignored).
 */
export function encounterMatchesFilter(e: ImportedEncounter, filter: string): boolean {
  const texts = [e.home.name, e.away.name, e.drawName, e.eventName, e.gameLeader?.name ?? null];
  return matchesAllWords(texts, filter);
}

/**
 * S1.4: adds what the app already knows about its players (gender, name,
 * rankings) where the data lacks it. A refresh loads only one encounter, so
 * the genders of a mixed competition cannot be derived from the season.
 */
export function withKnownPlayers(data: ImportData, players: TeamPlayer[]): ImportData {
  const merged = new Map(data.players);
  for (const p of players) {
    const known = merged.get(p.id);
    const defined = Object.fromEntries(Object.entries(known ?? {}).filter(([, v]) => v != null));
    merged.set(p.id, { ...p, ...defined, gender: known?.gender ?? p.gender });
  }
  return { ...data, players: merged };
}

/** Best guess of the competition type: the data's own code, else whether mixed games exist. */
export function competitionTypeOf(e: ImportedEncounter): CompetitionType {
  if (e.competitionType) return e.competitionType;
  return e.games.some((g) => g.kind === 'mixed') ? 'mixed' : 'men';
}

// ----- genders -------------------------------------------------------------------

function genderResolver(data: ImportData, type: CompetitionType): GenderOf {
  if (type === 'mixed') {
    const mixed = data.encounters.filter((e) => competitionTypeOf(e) === 'mixed');
    const resolver = new MixedGenderResolver(mixed, data.players.values());
    return (id) => resolver.genderOf(id);
  }
  const fixed: Gender = type === 'men' ? 'male' : 'female';
  return (id) => data.players.get(id)?.gender ?? fixed;
}

// ----- rosters ---------------------------------------------------------------------

function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}

function idsOfSide(games: ImportedGame[], side: 1 | 2): string[] {
  return unique(games.flatMap((g) => g.players.filter((p) => p.team === side).map((p) => p.id)));
}

/**
 * The line-up when known; otherwise the team's base players plus everybody who
 * played for that team in any other encounter of the data (reserves).
 */
function rosterIds(data: ImportData, e: ImportedEncounter, side: 1 | 2): string[] {
  const own = idsOfSide(e.games, side);
  if (own.length) return own;
  const team = side === 1 ? e.home : e.away;
  const same = (t: { id: string | null; name: string }) =>
    team.id ? t.id === team.id : t.name === team.name;
  const reserves = data.encounters.flatMap((x) => [
    ...(same(x.home) ? idsOfSide(x.games, 1) : []),
    ...(same(x.away) ? idsOfSide(x.games, 2) : []),
  ]);
  return unique([...team.playerIds, ...reserves]);
}

/** Known fields of the player, with the rankings as they were in this encounter when present. */
function infoOf(data: ImportData, e: ImportedEncounter, id: string): Partial<ImportedPlayerInfo> {
  const own = e.players.find((p) => p.id === id) ?? {};
  const defined = Object.fromEntries(Object.entries(own).filter(([, v]) => v != null));
  return { ...data.players.get(id), ...defined };
}

function toTeamPlayer(
  info: Partial<ImportedPlayerInfo>,
  gender: Gender | null,
  type: CompetitionType,
): TeamPlayer | null {
  const genderOk = gender && (type === 'mixed' || gender === (type === 'men' ? 'male' : 'female'));
  const rankingsOk =
    info.singleRanking != null &&
    info.doubleRanking != null &&
    (type !== 'mixed' || info.mixedRanking != null);
  if (!info.id || !info.name || !genderOk || !rankingsOk) {
    return null;
  }
  return {
    id: info.id,
    name: info.name,
    gender,
    singleRanking: info.singleRanking,
    doubleRanking: info.doubleRanking,
    mixedRanking: info.mixedRanking,
  };
}

// ----- setups --------------------------------------------------------------------------

/**
 * In a mixed encounter a double or single belongs to the men or the women by
 * the (majority) gender of its players; without known genders the standard
 * order decides: HD, DD and HE1, DE1, HE2, DE2.
 */
function isWomensGame(game: ImportedGame, rankInKind: number, genderOf: GenderOf): boolean {
  const genders = game.players.map((p) => genderOf(p.id)).filter((g) => g !== null);
  const women = genders.filter((g) => g === 'female').length;
  if (genders.length && women * 2 !== genders.length) {
    return women * 2 > genders.length;
  }
  return rankInKind % 2 === 1;
}

function categoryOf(
  game: ImportedGame,
  rankInKind: number,
  type: CompetitionType,
  genderOf: GenderOf,
): MatchCategory {
  if (game.kind === 'mixed') return 'mixedDoubles';
  const female = type === 'women' || (type === 'mixed' && isWomensGame(game, rankInKind, genderOf));
  if (game.kind === 'single') return female ? 'womenSingles' : 'menSingles';
  return female ? 'womenDoubles' : 'menDoubles';
}

/** Writes the players of one side of a game into its slot; unknown players stay empty. */
function fillSlot(
  setup: TeamMatchSetup,
  ref: MatchSlotRef,
  ids: string[],
  genderOf: GenderOf,
): void {
  if (ref.category === 'mixedDoubles') {
    setup.mixedDoubles[ref.index] = {
      maleId: ids.find((id) => genderOf(id) === 'male') ?? null,
      femaleId: ids.find((id) => genderOf(id) === 'female') ?? null,
    };
  } else if (ref.category === 'menDoubles' || ref.category === 'womenDoubles') {
    setup[ref.category][ref.index] = { player1Id: ids[0] ?? null, player2Id: ids[1] ?? null };
  } else {
    setup[ref.category][ref.index] = ids[0] ?? null;
  }
}

interface SetupResult {
  home: TeamMatchSetup;
  away: TeamMatchSetup;
  played: MatchSlotRef[];
  scores: MatchScore[];
}

/** Maps every game (in game order) to the next free slot of its category: HD1, HD2, ... */
function buildSetups(
  e: ImportedEncounter,
  type: CompetitionType,
  genderOf: GenderOf,
  roster: Set<string>,
): SetupResult {
  const result: SetupResult = { home: emptySetup(), away: emptySetup(), played: [], scores: [] };
  const slots = allMatchSlots(type);
  const used = new Map<MatchCategory, number>();
  const rank = { single: 0, double: 0, mixed: 0 };
  for (const game of e.games) {
    const category = categoryOf(game, rank[game.kind]++, type, genderOf);
    const index = used.get(category) ?? 0;
    used.set(category, index + 1);
    const ref = slots.find((s) => s.category === category && s.index === index);
    if (!ref) continue;
    const [homeIds, awayIds] = ([1, 2] as const).map((side) =>
      game.players
        .filter((p) => p.team === side && roster.has(p.id))
        .sort((a, b) => a.position - b.position)
        .map((p) => p.id),
    );
    fillSlot(result.home, ref, homeIds, genderOf);
    fillSlot(result.away, ref, awayIds, genderOf);
    if (game.played) result.played.push(ref);
    if (game.sets.length) result.scores.push({ ...ref, homeIds, awayIds, sets: game.sets });
  }
  return result;
}

// ----- the plan --------------------------------------------------------------------------

/** S1.1: everything needed to set up the app for one chosen encounter. */
export function buildImportPlan(data: ImportData, e: ImportedEncounter): ImportPlan {
  const type = competitionTypeOf(e);
  const genderOf = genderResolver(data, type);
  let skippedPlayers = 0;
  const players = ([1, 2] as const).map((side) =>
    rosterIds(data, e, side).flatMap((id) => {
      const player = toTeamPlayer(infoOf(data, e, id), genderOf(id), type);
      skippedPlayers += player ? 0 : 1;
      return player ? [player] : [];
    }),
  );
  const roster = new Set(players.flat().map((p) => p.id));
  const setups = buildSetups(e, type, genderOf, roster);
  const hasLineUp = (side: 1 | 2) => idsOfSide(e.games, side).length > 0;
  const bothKnown = hasLineUp(1) && hasLineUp(2);
  return {
    competitionType: type,
    home: { name: e.home.name, players: players[0], setup: hasLineUp(1) ? setups.home : null },
    away: { name: e.away.name, players: players[1], setup: hasLineUp(2) ? setups.away : null },
    playedSlots: bothKnown ? setups.played : [],
    scores: bothKnown ? setups.scores : [],
    skippedPlayers,
    startTime: e.date,
  };
}
