import { DoublePair, MatchSlotRef, MixedPair, TeamState } from '../models/match-state.model';
import { CompetitionType, TeamPlayer } from '../models/player.model';

/** A single labelled match row combining both teams' entries (S6). */
export interface MatchRow {
  ref: MatchSlotRef;
  label: string;
  home: string[];
  away: string[];
  /** Player ids involved on each side, used for S7 clash detection. */
  homeIds: string[];
  awayIds: string[];
}

/** S6: builds the read-only list of all labelled matches for the current competition type. */
export function buildMatchRows(
  competitionType: CompetitionType | null,
  home: TeamState,
  away: TeamState,
): MatchRow[] {
  if (competitionType === 'men') {
    return genderRows('HD', 'HE', home, away, 'menDoubles', 'menSingles');
  }
  if (competitionType === 'women') {
    return genderRows('DD', 'DE', home, away, 'womenDoubles', 'womenSingles');
  }
  if (competitionType === 'mixed') {
    return mixedRows(home, away);
  }
  return [];
}

function genderRows(
  doublePrefix: string,
  singlePrefix: string,
  home: TeamState,
  away: TeamState,
  doubleKey: 'menDoubles' | 'womenDoubles',
  singleKey: 'menSingles' | 'womenSingles',
): MatchRow[] {
  const doubles = home.setup[doubleKey].map((pair, i) => ({
    ref: { category: doubleKey, index: i },
    label: `${doublePrefix}${i + 1}`,
    home: pairText(pair, home.players),
    away: pairText(away.setup[doubleKey][i], away.players),
    homeIds: pairIds(pair),
    awayIds: pairIds(away.setup[doubleKey][i]),
  }));
  const singles = home.setup[singleKey].map((id, i) => ({
    ref: { category: singleKey, index: i },
    label: `${singlePrefix}${i + 1}`,
    home: singleText(id, home.players),
    away: singleText(away.setup[singleKey][i], away.players),
    homeIds: id ? [id] : [],
    awayIds: away.setup[singleKey][i] ? [away.setup[singleKey][i]!] : [],
  }));
  return [...doubles, ...singles];
}

function mixedRows(home: TeamState, away: TeamState): MatchRow[] {
  const rows: MatchRow[] = [
    {
      ref: { category: 'menDoubles', index: 0 },
      label: 'HD',
      home: pairText(home.setup.menDoubles[0], home.players),
      away: pairText(away.setup.menDoubles[0], away.players),
      homeIds: pairIds(home.setup.menDoubles[0]),
      awayIds: pairIds(away.setup.menDoubles[0]),
    },
    {
      ref: { category: 'womenDoubles', index: 0 },
      label: 'DD',
      home: pairText(home.setup.womenDoubles[0], home.players),
      away: pairText(away.setup.womenDoubles[0], away.players),
      homeIds: pairIds(home.setup.womenDoubles[0]),
      awayIds: pairIds(away.setup.womenDoubles[0]),
    },
  ];
  rows.push(...singleCategoryRows('menSingles', 'HE', home, away));
  rows.push(...singleCategoryRows('womenSingles', 'DE', home, away));
  for (let i = 0; i < 2; i++) {
    rows.push({
      ref: { category: 'mixedDoubles', index: i },
      label: `MD${i + 1}`,
      home: mixedPairText(home.setup.mixedDoubles[i], home.players),
      away: mixedPairText(away.setup.mixedDoubles[i], away.players),
      homeIds: mixedPairIds(home.setup.mixedDoubles[i]),
      awayIds: mixedPairIds(away.setup.mixedDoubles[i]),
    });
  }
  return rows;
}

function singleCategoryRows(
  category: 'menSingles' | 'womenSingles',
  prefix: string,
  home: TeamState,
  away: TeamState,
): MatchRow[] {
  const awaySlots = away.setup[category];
  return home.setup[category].slice(0, 2).map((id, i) => ({
    ref: { category, index: i },
    label: `${prefix}${i + 1}`,
    home: singleText(id, home.players),
    away: singleText(awaySlots[i], away.players),
    homeIds: id ? [id] : [],
    awayIds: awaySlots[i] ? [awaySlots[i]!] : [],
  }));
}

function pairIds(pair: DoublePair | undefined): string[] {
  return [pair?.player1Id, pair?.player2Id].filter((id): id is string => !!id);
}

function mixedPairIds(pair: MixedPair | undefined): string[] {
  return [pair?.maleId, pair?.femaleId].filter((id): id is string => !!id);
}

function pairText(pair: DoublePair | undefined, players: TeamPlayer[]): string[] {
  const p1 = players.find((p) => p.id === pair?.player1Id);
  const p2 = players.find((p) => p.id === pair?.player2Id);
  if (!p1 || !p2) {
    return ['----'];
  }
  return [`${p1.name} (${p1.doubleRanking})`, `${p2.name} (${p2.doubleRanking})`];
}

function singleText(id: string | null | undefined, players: TeamPlayer[]): string[] {
  const p = players.find((pl) => pl.id === id);
  return [p ? `${p.name} (${p.singleRanking})` : '----'];
}

function mixedPairText(pair: MixedPair | undefined, players: TeamPlayer[]): string[] {
  const m = players.find((p) => p.id === pair?.maleId);
  const f = players.find((p) => p.id === pair?.femaleId);
  if (!m || !f) {
    return ['----'];
  }
  return [`${m.name} (${m.mixedRanking})`, `${f.name} (${f.mixedRanking})`];
}
