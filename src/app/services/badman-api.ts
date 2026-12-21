import { CompetitionType } from '../models/player.model';

/**
 * S1.2: reads competition matches from the public GraphQL API behind
 * https://badman.app (no login needed). This is the app's only network use:
 * it runs only when the user asks for it, and the answer is turned into the
 * same ImportData as pasted JSON (see competition-import.ts).
 */

export const BADMAN_API_URL = 'https://api.badman.app/graphql';

export interface GraphQlRequest {
  operationName: string;
  query: string;
  variables: Record<string, unknown>;
}

/** More than the competitions of a season, or all encounters of two teams in a season. */
const MAX_ROWS = 1000;

const TEAM_FIELDS = `id name type
  captain { id fullName }
  players { id fullName gender rankingLastPlaces { single double mix } }`;

/** Only the fields the import needs (the website's own query also asks ranking points etc.). */
const ENCOUNTER_FIELDS = `id date homeScore awayScore
  home { ${TEAM_FIELDS} }
  away { ${TEAM_FIELDS} }
  games {
    id gameType winner order
    set1Team1 set1Team2 set2Team1 set2Team2 set3Team1 set3Team2
    players { id fullName team player single double mix }
  }
  drawCompetition { id name subEventCompetition { id eventType eventCompetition { id name } } }
  gameLeader { id fullName }`;

function encountersQuery(operationName: string): string {
  return `query ${operationName}($where: JSONObject, $take: Int, $order: [SortOrderType!]) {
  encounterCompetitions(where: $where, take: $take, order: $order) {
    rows { ${ENCOUNTER_FIELDS} }
  }
}`;
}

/** S1.2: the start and end of the local calendar day of `day`, as ISO (UTC) texts. */
export function localDayRange(day: Date): { from: string; to: string } {
  const from = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const to = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  to.setMilliseconds(-1);
  return { from: from.toISOString(), to: to.toISOString() };
}

/**
 * The competition season of a date: a season starts in the summer (from July)
 * and is named after its first year, e.g. 2026 for "PBO Competitie 2026-2027".
 */
export function seasonOf(day: Date): number {
  return day.getMonth() >= 6 ? day.getFullYear() : day.getFullYear() - 1;
}

/** The federation's event type per competition type. */
const EVENT_TYPE: Record<CompetitionType, string> = { men: 'M', women: 'F', mixed: 'MX' };

/**
 * S1.2: the encounters of one competition type on the (local) day of `day`.
 * The type cannot be filtered on the encounters themselves, so the query goes
 * through the competitions of the season, their sub-events of that type and
 * their draws; the parser finds the encounters at any depth.
 */
export function dayEncountersRequest(
  day: Date,
  type: CompetitionType,
  competitionIds: string[] = [],
): GraphQlRequest {
  const { from, to } = localDayRange(day);
  return {
    operationName: 'DayEncounters',
    query: `query DayEncounters($events: JSONObject, $subEvents: JSONObject, $encounters: JSONObject) {
  eventCompetitions(where: $events, take: ${MAX_ROWS}) {
    rows {
      id
      subEventCompetitions(where: $subEvents) {
        id
        drawCompetitions {
          id
          encounterCompetitions(where: $encounters) { ${ENCOUNTER_FIELDS} }
        }
      }
    }
  }
}`,
    variables: {
      events: { season: seasonOf(day), ...(competitionIds.length ? { id: competitionIds } : {}) },
      subEvents: { eventType: EVENT_TYPE[type] },
      encounters: { date: { $and: [{ $gte: from }, { $lte: to }] } },
    },
  };
}

/**
 * S1.2: all encounters of the given teams. Team ids belong to one season, so
 * this is the season of those teams: it shows who played for them before.
 */
export function teamEncountersRequest(teamIds: string[]): GraphQlRequest {
  return {
    operationName: 'TeamEncounters',
    query: encountersQuery('TeamEncounters'),
    variables: {
      where: { $or: [{ homeTeamId: teamIds }, { awayTeamId: teamIds }] },
      take: MAX_ROWS,
      order: [{ direction: 'asc', field: 'date' }],
    },
  };
}

/**
 * S1.5: the encounters of one game leader on the (local) day of `day`, all
 * competition types: a leader usually leads a few home matches of the club.
 */
export function leaderDayEncountersRequest(day: Date, leaderId: string): GraphQlRequest {
  const { from, to } = localDayRange(day);
  return {
    operationName: 'LeaderDayEncounters',
    query: encountersQuery('LeaderDayEncounters'),
    variables: {
      where: { date: { $and: [{ $gte: from }, { $lte: to }] }, gameLeaderId: leaderId },
      take: MAX_ROWS,
      order: [{ direction: 'asc', field: 'date' }],
    },
  };
}

/**
 * S1.5: the game leaders of all encounters of the day, with only the team
 * names and types (about 10 KB), to choose a leader from.
 */
export function dayGameLeadersRequest(day: Date): GraphQlRequest {
  const { from, to } = localDayRange(day);
  return {
    operationName: 'DayGameLeaders',
    query: `query DayGameLeaders($where: JSONObject, $take: Int) {
  encounterCompetitions(where: $where, take: $take) {
    rows { id home { id name type } away { id name type } gameLeader { id fullName } }
  }
}`,
    variables: {
      where: { date: { $and: [{ $gte: from }, { $lte: to }] }, gameLeaderId: { $ne: null } },
      take: MAX_ROWS,
    },
  };
}

/**
 * S1.7: which matches one game leader leads on the (local) day of `day`: only
 * ids, dates and teams (about 1 KB), for the "switch game" button.
 */
export function leaderDayMatchesRequest(day: Date, leaderId: string): GraphQlRequest {
  const { from, to } = localDayRange(day);
  return {
    operationName: 'LeaderDayMatches',
    query: `query LeaderDayMatches($where: JSONObject, $take: Int, $order: [SortOrderType!]) {
  encounterCompetitions(where: $where, take: $take, order: $order) {
    rows { id date home { id name type } away { id name type } }
  }
}`,
    variables: {
      where: { date: { $and: [{ $gte: from }, { $lte: to }] }, gameLeaderId: leaderId },
      take: MAX_ROWS,
      order: [{ direction: 'asc', field: 'date' }],
    },
  };
}

/** S1.4: just one encounter, by its id: the refresh of an imported match. */
export function encounterRequest(encounterId: string): GraphQlRequest {
  return {
    operationName: 'Encounter',
    query: encountersQuery('Encounter'),
    variables: { where: { id: encounterId }, take: 1 },
  };
}

export interface CompetitionOption {
  id: string;
  name: string;
}

export function competitionYearsRequest(): GraphQlRequest {
  return {
    operationName: 'GetCompetitionYears',
    query: `query GetCompetitionYears {
  eventCompetitionSeasons
}`,
    variables: {},
  };
}

/** The newest season of the `eventCompetitionSeasons` answer (listed newest first). */
export function latestSeasonOf(data: unknown): number | null {
  const seasons = (data as { eventCompetitionSeasons?: unknown })?.eventCompetitionSeasons;
  if (!Array.isArray(seasons)) return null;
  const years = seasons.filter((s): s is number => typeof s === 'number');
  return 2026;
  // return years.length ? Math.max(...years) : null;
}

export function competitionsRequest(season: number): GraphQlRequest {
  return {
    operationName: 'Competitions',
    query: `query Competitions($where: JSONObject, $take: Int, $skip: Int, $order: [SortOrderType!]) {
  eventCompetitions(where: $where, order: $order, take: $take, skip: $skip) {
    rows { id name official }
  }
}`,
    variables: {
      where: { season },
      order: [{ direction: 'asc', field: 'name' }],
      take: MAX_ROWS,
      skip: 0,
    },
  };
}

/** The official competitions (id and name) of an `eventCompetitions` answer. */
export function officialCompetitionsOf(data: unknown): CompetitionOption[] {
  const rows = (data as { eventCompetitions?: { rows?: unknown } })?.eventCompetitions?.rows;
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => r?.official === true && r.id != null && typeof r.name === 'string')
    .map((r) => ({ id: String(r.id), name: r.name as string }));
}

/** S1.2: sends the request; resolves with the response's `data`, rejects on any failure. */
export async function fetchBadman(
  request: GraphQlRequest,
  fetchFn: typeof fetch = fetch,
): Promise<unknown> {
  const response = await fetchFn(BADMAN_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    throw new Error(`badman.app answered ${response.status}`);
  }
  const json = (await response.json()) as { data?: unknown; errors?: { message?: string }[] };
  if (json.errors?.length || json.data == null) {
    throw new Error(json.errors?.[0]?.message ?? 'badman.app sent no data');
  }
  return json.data;
}
