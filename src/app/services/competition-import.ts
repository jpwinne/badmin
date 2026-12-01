import { CompetitionType, Gender } from '../models/player.model';

/**
 * S1.1: flexible parser for competition data pasted as JSON (e.g. the GraphQL
 * response of the federation's competition website). It looks for the JSON
 * inside any surrounding text, finds every object that looks like an
 * encounter (an object with a `home` and an `away` team), and ignores all
 * fields it does not need. Pure functions only: no Angular, no storage.
 */

type Obj = Record<string, unknown>;

export type ImportGameKind = 'single' | 'double' | 'mixed';

/** A player as known from the data: name, rankings and (if found) gender. */
export interface ImportedPlayerInfo {
  id: string;
  name: string | null;
  gender: Gender | null;
  singleRanking?: number;
  doubleRanking?: number;
  mixedRanking?: number;
}

export interface ImportedGamePlayer {
  id: string;
  /** 1 = home, 2 = away. */
  team: 1 | 2;
  /** 1 or 2 within the team (in a mixed double usually 1 = man, 2 = woman). */
  position: number;
}

export interface ImportedGame {
  kind: ImportGameKind;
  order: number;
  players: ImportedGamePlayer[];
  /** A winner or a set score is known. */
  played: boolean;
  /** The set scores [home, away] known so far (none for a game not played). */
  sets: [number, number][];
}

export interface ImportedTeam {
  id: string | null;
  name: string;
  /** Ids of the team's base players (often without name or ranking). */
  playerIds: string[];
  /** What the data tells about those base players (badman.app: name, gender, ranking). */
  players: ImportedPlayerInfo[];
}

/** One team encounter (8 games between two teams on one date). */
export interface ImportedEncounter {
  id: string;
  date: string | null;
  drawName: string | null;
  /** The competition, e.g. "PBO Competitie 2026-2027". */
  eventName: string | null;
  /** The id of that competition, to filter on the chosen competitions. */
  eventId: string | null;
  competitionType: CompetitionType | null;
  home: ImportedTeam;
  away: ImportedTeam;
  homeScore: number | null;
  awayScore: number | null;
  games: ImportedGame[];
  /** Players with the names and rankings as they were in the games of this encounter. */
  players: ImportedPlayerInfo[];
  /** The two team captains (name only). */
  captains: ImportedPlayerInfo[];
  /** S1.5: the game leader (wedstrijdleider), when the data has one. */
  gameLeader: ImportedPlayerInfo | null;
}

export interface ImportData {
  /** Sorted by date, oldest first. */
  encounters: ImportedEncounter[];
  /** All players over all encounters; rankings of the most recent encounter win. */
  players: Map<string, ImportedPlayerInfo>;
  /** Encounters left out because the app cannot set them up (e.g. youth competitions). */
  unsupported: number;
}

// ----- small, forgiving field readers -----------------------------------

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The first of the given fields holding a non-empty string (or a number, as text). */
function str(o: Obj | null, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = o?.[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
    if (typeof value === 'number') {
      return String(value);
    }
  }
  return null;
}

/** The first of the given fields holding a number (numeric strings are accepted). */
function num(o: Obj | null, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = o?.[key];
    const n = typeof value === 'string' && value.trim() ? Number(value) : value;
    if (typeof n === 'number' && Number.isFinite(n)) {
      return n;
    }
  }
  return null;
}

function obj(o: Obj | null, ...keys: string[]): Obj | null {
  for (const key of keys) {
    if (isObj(o?.[key])) {
      return o![key] as Obj;
    }
  }
  return null;
}

function objects(o: Obj | null, ...keys: string[]): Obj[] {
  for (const key of keys) {
    const value = o?.[key];
    if (Array.isArray(value)) {
      return value.filter(isObj);
    }
    if (isObj(value) && Array.isArray(value['rows'])) {
      return (value['rows'] as unknown[]).filter(isObj);
    }
  }
  return [];
}

// ----- finding the JSON inside arbitrary text ------------------------------

/** Index of the bracket closing the one at `start`, or -1 (strings and escapes are skipped). */
function matchingEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
    } else if (c === '{' || c === '[') {
      depth++;
    } else if (c === '}' || c === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * S1.1: every JSON value found in the text. The whole text is tried first;
 * otherwise each `{` / `[` is tried as the start of a JSON block, so log lines,
 * HTTP headers or other text around the JSON are simply skipped.
 */
export function extractJsonValues(text: string): unknown[] {
  try {
    return [JSON.parse(text.trim())];
  } catch {
    // Not pure JSON: search for JSON blocks below.
  }
  const found: unknown[] = [];
  let i = 0;
  const opening = /[{[]/g;
  while (i < text.length) {
    opening.lastIndex = i;
    const begin = opening.exec(text)?.index ?? -1;
    if (begin < 0) break;
    const end = matchingEnd(text, begin);
    try {
      found.push(JSON.parse(text.slice(begin, end + 1)));
      i = end + 1;
    } catch {
      i = begin + 1;
    }
  }
  return found;
}

// ----- finding encounters inside any JSON structure --------------------------

function isEncounter(o: Obj): boolean {
  const home = obj(o, 'home', 'homeTeam');
  const away = obj(o, 'away', 'awayTeam');
  return !!home && !!away && !!str(home, 'name', 'id') && !!str(away, 'name', 'id');
}

/** Walks the whole value; JSON nested as a string (e.g. in a HAR file) is parsed too. */
function collectEncounters(value: unknown, out: Obj[], depth = 0): void {
  if (depth > 40) return;
  if (typeof value === 'string') {
    const s = value.trim();
    if (s.length > 50 && (s.startsWith('{') || s.startsWith('['))) {
      extractJsonValues(s).forEach((v) => collectEncounters(v, out, depth + 1));
    }
  } else if (Array.isArray(value)) {
    value.forEach((v) => collectEncounters(v, out, depth + 1));
  } else if (isObj(value)) {
    if (isEncounter(value)) {
      out.push(value);
      return;
    }
    Object.values(value).forEach((v) => collectEncounters(v, out, depth + 1));
  }
}

// ----- interpreting codes -----------------------------------------------------

/** Competition / team type codes: M(en), F/W/V(women), MX(mixed), also Dutch words. */
export function competitionTypeFromCode(code: string | null): CompetitionType | null {
  const c = (code ?? '').trim().toUpperCase();
  if (['M', 'H', 'MEN', 'MALE', 'HEREN'].includes(c)) return 'men';
  if (['F', 'W', 'V', 'D', 'WOMEN', 'FEMALE', 'DAMES'].includes(c)) return 'women';
  if (['MX', 'X', 'MIX', 'MIXED', 'G', 'GD', 'GEMENGD'].includes(c)) return 'mixed';
  return null;
}

function genderFromCode(code: string | null): Gender | null {
  const c = (code ?? '').trim().toUpperCase();
  if (['M', 'MALE', 'MAN', 'H'].includes(c)) return 'male';
  if (['F', 'FEMALE', 'WOMAN', 'V', 'W'].includes(c)) return 'female';
  return null;
}

function gameKindFromCode(code: string | null, playerCount: number): ImportGameKind {
  const c = (code ?? '').trim().toUpperCase();
  if (['S', 'SINGLE', 'HE', 'DE'].includes(c)) return 'single';
  if (['MX', 'MIX', 'MIXED', 'GD', 'X'].includes(c)) return 'mixed';
  if (['D', 'DOUBLE', 'HD', 'DD'].includes(c)) return 'double';
  return playerCount <= 2 ? 'single' : 'double';
}

/** Searches a (small) object tree for the first object held by one of the fields. */
function findObject(value: unknown, ...keys: string[]): Obj | null {
  if (!isObj(value)) return null;
  const direct = obj(value, ...keys);
  if (direct) return direct;
  for (const child of Object.values(value)) {
    const found = findObject(child, ...keys);
    if (found) return found;
  }
  return null;
}

/** Searches a (small) object tree for the first value of a field, e.g. `eventType`. */
function findField(value: unknown, key: string, depth = 0): string | null {
  if (!isObj(value) || depth > 6) return null;
  const direct = str(value, key);
  if (direct) return direct;
  for (const child of Object.values(value)) {
    const found = findField(child, key, depth + 1);
    if (found) return found;
  }
  return null;
}

// ----- parsing one encounter ------------------------------------------------

function playerInfo(raw: Obj): ImportedPlayerInfo | null {
  // Some queries nest the person: { player: { id, fullName }, team: 1, ... }.
  const p = { ...raw, ...(obj(raw, 'player', 'person') ?? {}) };
  const id = str(p, 'id', 'playerId', 'memberId');
  if (!id) return null;
  const first = str(p, 'firstName');
  const last = str(p, 'lastName');
  const joined = [first, last].filter(Boolean).join(' ');
  const info: ImportedPlayerInfo = {
    id,
    name: str(p, 'fullName', 'name', 'displayName') ?? (joined || null),
    gender: genderFromCode(str(p, 'gender', 'sex')),
  };
  // badman.app team players: the current ranking is in rankingLastPlaces[0].
  const ranking = { ...objects(p, 'rankingLastPlaces', 'rankingPlaces', 'rankings')[0], ...p };
  const single = num(ranking, 'single', 'singleRanking', 'singles');
  const double = num(ranking, 'double', 'doubleRanking', 'doubles');
  const mixed = num(ranking, 'mix', 'mixed', 'mixedRanking');
  if (single != null) info.singleRanking = single;
  if (double != null) info.doubleRanking = double;
  if (mixed != null) info.mixedRanking = mixed;
  return info;
}

function parseTeam(raw: Obj | null): ImportedTeam {
  const players = objects(raw, 'players', 'entries')
    .map(playerInfo)
    .filter((info): info is ImportedPlayerInfo => !!info);
  return {
    id: str(raw, 'id'),
    name: str(raw, 'name', 'teamName', 'abbreviation') ?? '',
    playerIds: [...new Set(players.map((p) => p.id))],
    players,
  };
}

/**
 * A game is decided once it has a winner code (1, 2, or another code such as
 * 12 for a game nobody won, e.g. a double forfeit) or a set score.
 */
function isGamePlayed(game: Obj): boolean {
  const winner = num(game, 'winner');
  if (winner != null && winner !== 0) return true;
  return [1, 2, 3].some(
    (set) => (num(game, `set${set}Team1`) ?? 0) > 0 || (num(game, `set${set}Team2`) ?? 0) > 0,
  );
}

/** S1.3: the set scores of a game; a set counts once one of both scores is above 0. */
function gameSets(game: Obj): [number, number][] {
  const sets: [number, number][] = [];
  for (const set of [1, 2, 3]) {
    const home = num(game, `set${set}Team1`);
    const away = num(game, `set${set}Team2`);
    if (home != null && away != null && (home > 0 || away > 0)) sets.push([home, away]);
  }
  return sets;
}

function parseGame(raw: Obj, index: number): ImportedGame {
  const players: ImportedGamePlayer[] = [];
  for (const p of objects(raw, 'players', 'gamePlayers')) {
    const id = playerInfo(p)?.id;
    const team = num(p, 'team', 'teamNumber', 'side');
    if (id && (team === 1 || team === 2)) {
      players.push({ id, team, position: num(p, 'player', 'position', 'number') ?? 1 });
    }
  }
  return {
    kind: gameKindFromCode(str(raw, 'gameType', 'type', 'kind'), players.length),
    order: num(raw, 'order', 'orderNumber', 'number') ?? index + 1,
    players,
    played: isGamePlayed(raw),
    sets: gameSets(raw),
  };
}

/** The game kinds of a mixed encounter in the standard order: HD, DD, HE1, DE1, HE2, DE2, MD1-2. */
const MIXED_KINDS: ImportGameKind[] = [
  'double',
  'double',
  'single',
  'single',
  'single',
  'single',
  'mixed',
  'mixed',
];

/**
 * S1.1: some mixed encounters label all 8 games as mixed (a data error). A mixed
 * encounter has only 2 mixed doubles, so the kinds are then taken from the
 * standard order; a game with at most one player per team is a single anyway.
 */
function fixMislabelledGames(games: ImportedGame[]): ImportedGame[] {
  if (games.length !== 8 || games.filter((g) => g.kind === 'mixed').length <= 2) return games;
  return games.map((game, i) => ({
    ...game,
    kind: game.players.length && game.players.length <= 2 ? 'single' : MIXED_KINDS[i],
  }));
}

/**
 * S1.1: encounters the app cannot set up: a team type it does not know (e.g.
 * NATIONAL, used for youth teams that play other games) or more than 8 games.
 */
function isUnsupported(raw: Obj): boolean {
  const teams = [obj(raw, 'home', 'homeTeam'), obj(raw, 'away', 'awayTeam')];
  const types = teams.map((t) => str(t, 'type')).filter((t): t is string => !!t);
  return (
    types.some((t) => !competitionTypeFromCode(t)) || objects(raw, 'games', 'matches').length > 8
  );
}

function encounterType(raw: Obj, home: Obj | null, away: Obj | null): CompetitionType | null {
  return (
    competitionTypeFromCode(str(home, 'type')) ??
    competitionTypeFromCode(str(away, 'type')) ??
    competitionTypeFromCode(findField(raw, 'eventType')) ??
    competitionTypeFromCode(str(raw, 'type'))
  );
}

function playerOf(raw: Obj | null): ImportedPlayerInfo | null {
  return raw ? playerInfo(raw) : null;
}

/** The team captains: only a name, used for players who never appear in a game. */
function encounterCaptains(raw: Obj): ImportedPlayerInfo[] {
  return [obj(raw, 'home', 'homeTeam'), obj(raw, 'away', 'awayTeam')]
    .map((team) => obj(team, 'captain'))
    .map((captain) => (captain ? playerInfo(captain) : null))
    .filter((info): info is ImportedPlayerInfo => !!info);
}

/** Players with the names and rankings as listed in the games of this encounter. */
function encounterPlayers(games: Obj[]): ImportedPlayerInfo[] {
  const byId = new Map<string, ImportedPlayerInfo>();
  for (const game of games) {
    for (const p of objects(game, 'players', 'gamePlayers')) {
      const info = playerInfo(p);
      if (info) byId.set(info.id, { ...byId.get(info.id), ...info });
    }
  }
  return [...byId.values()];
}

function parseEncounter(raw: Obj, index: number): ImportedEncounter {
  const home = obj(raw, 'home', 'homeTeam');
  const away = obj(raw, 'away', 'awayTeam');
  const games = objects(raw, 'games', 'matches');
  return {
    id: str(raw, 'id') ?? `encounter-${index + 1}`,
    date: str(raw, 'date', 'startDate', 'playedAt'),
    drawName: str(obj(raw, 'drawCompetition', 'draw'), 'name'),
    eventName: str(findObject(raw, 'eventCompetition', 'event'), 'name'),
    eventId: str(findObject(raw, 'eventCompetition', 'event'), 'id'),
    competitionType: encounterType(raw, home, away),
    home: parseTeam(home),
    away: parseTeam(away),
    homeScore: num(raw, 'homeScore', 'scoreHome'),
    awayScore: num(raw, 'awayScore', 'scoreAway'),
    games: fixMislabelledGames(games.map(parseGame).sort((a, b) => a.order - b.order)),
    players: encounterPlayers(games),
    captains: encounterCaptains(raw),
    gameLeader: playerOf(obj(raw, 'gameLeader', 'leader')),
  };
}

// ----- all players over all encounters -----------------------------------------

/**
 * Merges player infos: captains first (a name only), then the game players of
 * each encounter, oldest first, so the most recent rankings win and a name
 * from a game always beats a captain name. Team players come last: when they
 * have a ranking (badman.app), it is the current one. Known fields are never lost.
 */
function mergePlayers(encounters: ImportedEncounter[]): Map<string, ImportedPlayerInfo> {
  const players = new Map<string, ImportedPlayerInfo>();
  const infos = [
    ...encounters.flatMap((e) => e.captains),
    ...encounters.flatMap((e) => e.players),
    ...encounters.flatMap((e) => [...e.home.players, ...e.away.players]),
  ];
  for (const info of infos) {
    const known = players.get(info.id);
    const defined = Object.fromEntries(Object.entries(info).filter(([, v]) => v != null));
    players.set(info.id, { ...known, ...defined } as ImportedPlayerInfo);
  }
  return players;
}

function byDate(a: ImportedEncounter, b: ImportedEncounter): number {
  if (!a.date || !b.date) return a.date ? -1 : b.date ? 1 : 0;
  return a.date.localeCompare(b.date);
}

/**
 * S1.1: parses pasted text into all encounters and players it contains.
 * Returns null when the text holds no JSON at all.
 */
export function parseCompetitionText(text: string): ImportData | null {
  const values = extractJsonValues(text);
  return values.length ? parseCompetitionData(values) : null;
}

/** S1.1 / S1.2: all encounters and players in already parsed JSON (e.g. an API response). */
export function parseCompetitionData(value: unknown): ImportData {
  const raw: Obj[] = [];
  collectEncounters(value, raw);
  const unsupported = new Set(raw.filter(isUnsupported).map((r, i) => str(r, 'id') ?? `${i}`));
  const seen = new Set<string>();
  const encounters = raw
    .filter((r) => !isUnsupported(r))
    .map(parseEncounter)
    .filter((e) => !seen.has(e.id) && !!seen.add(e.id))
    .sort(byDate);
  return { encounters, players: mergePlayers(encounters), unsupported: unsupported.size };
}
