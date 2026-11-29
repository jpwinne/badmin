import { MatchCategory, MatchSlotRef, TeamMatchSetup } from '../models/match-state.model';
import { CompetitionType, Gender, TeamPlayer } from '../models/player.model';
import {
  ImportData,
  ImportedEncounter,
  ImportedGame,
  ImportedPlayerInfo,
} from './competition-import';
import { emptySetup } from './empty-setup';
import { allMatchSlots } from './live-match';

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
  /** Team players left out because their name, ranking or gender is unknown. */
  skippedPlayers: number;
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

/** Best guess of the competition type: the data's own code, else whether mixed games exist. */
export function competitionTypeOf(e: ImportedEncounter): CompetitionType {
  if (e.competitionType) return e.competitionType;
  return e.games.some((g) => g.kind === 'mixed') ? 'mixed' : 'men';
}

// ----- genders -------------------------------------------------------------------

/**
 * Mixed competitions rarely state genders, so they are derived: in a mixed
 * double, player 1 is the man and player 2 the woman; all players of a single
 * or a (men's/women's) double share one gender. A gender stated in the data wins.
 */
function mixedGenders(data: ImportData): Map<string, Gender> {
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    while (parent.has(id) && parent.get(id) !== id) id = parent.get(id)!;
    return id;
  };
  const seeds = new Map<string, Gender>();
  for (const e of data.encounters.filter((x) => competitionTypeOf(x) === 'mixed')) {
    for (const g of e.games) {
      if (g.kind === 'mixed') {
        g.players.forEach((p) => seeds.set(p.id, p.position === 1 ? 'male' : 'female'));
      } else if (g.players.length) {
        const root = find(g.players[0].id);
        parent.set(root, root);
        g.players.slice(1).forEach((p) => find(p.id) !== root && parent.set(find(p.id), root));
      }
    }
  }
  data.players.forEach((info) => info.gender && seeds.set(info.id, info.gender));
  const groupGender = new Map<string, Gender>();
  seeds.forEach((gender, id) => groupGender.set(find(id), gender));
  const result = new Map<string, Gender>();
  [...parent.keys(), ...seeds.keys()].forEach((id) => {
    const gender = seeds.get(id) ?? groupGender.get(find(id));
    if (gender) result.set(id, gender);
  });
  return result;
}

function genderResolver(data: ImportData, type: CompetitionType): GenderOf {
  if (type === 'mixed') {
    const genders = mixedGenders(data);
    return (id) => genders.get(id) ?? null;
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

function categoryOf(game: ImportedGame, type: CompetitionType, genderOf: GenderOf): MatchCategory {
  if (game.kind === 'mixed') return 'mixedDoubles';
  const female =
    type === 'women' || (type === 'mixed' && game.players.some((p) => genderOf(p.id) === 'female'));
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
}

/** Maps every game (in game order) to the next free slot of its category: HD1, HD2, ... */
function buildSetups(
  e: ImportedEncounter,
  type: CompetitionType,
  genderOf: GenderOf,
  roster: Set<string>,
): SetupResult {
  const result: SetupResult = { home: emptySetup(), away: emptySetup(), played: [] };
  const slots = allMatchSlots(type);
  const used = new Map<MatchCategory, number>();
  for (const game of e.games) {
    const category = categoryOf(game, type, genderOf);
    const index = used.get(category) ?? 0;
    used.set(category, index + 1);
    const ref = slots.find((s) => s.category === category && s.index === index);
    if (!ref) continue;
    for (const side of [1, 2] as const) {
      const ids = game.players
        .filter((p) => p.team === side && roster.has(p.id))
        .sort((a, b) => a.position - b.position)
        .map((p) => p.id);
      fillSlot(side === 1 ? result.home : result.away, ref, ids, genderOf);
    }
    if (game.played) result.played.push(ref);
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
    skippedPlayers,
  };
}
