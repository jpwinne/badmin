import { Component, computed, inject, Signal, signal } from '@angular/core';
import {
  InjuryRecord,
  MatchCategory,
  MatchSlotRef,
  PlayedMatchRecord,
  TeamMatchSetup,
  TeamSide,
  TeamState,
} from '../../models/match-state.model';
import { TeamPlayer } from '../../models/player.model';
import {
  allMatchSlots,
  computeReplacerOptions,
  countEffectiveAssignments,
  effectiveDoublePair,
  effectiveMixedPair,
  effectiveSingle,
  findReplacement,
  gameKindOf,
  isFullyReplaced,
  isIncompleteCouple,
  isInjured,
  labelFor,
  maxMatchesFor,
  resolvePosition,
} from '../../services/live-match';
import { MatchStateService } from '../../services/match-state.service';
import { AddInjuryDialog } from './add-injury-dialog/add-injury-dialog';
import { JoinCoupleDialog, JoinCoupleOption } from './join-couple-dialog/join-couple-dialog';
import { proposePlayOrderShortMsg } from '../../services/play-order';

type DoubleCategory = 'menDoubles' | 'womenDoubles';
type SingleCategory = 'menSingles' | 'womenSingles';
type GroupCategory = 'menDoubles' | 'womenDoubles' | 'mixedDoubles';

/** One rendered position (a single player slot) within a match row (S8.3.2). */
export interface PositionView {
  side: TeamSide;
  category: MatchCategory;
  index: number;
  originalId: string | null;
  effectiveId: string | null;
  injured: boolean;
  displayText: string;
  replacerOptions: TeamPlayer[];
  selectedReplacerId: string | null;
}

/** One row of the "remaining matches" list (S8.1 / S8.3). */
export interface RemainingRow {
  ref: MatchSlotRef;
  label: string;
  homePositions: PositionView[];
  awayPositions: PositionView[];
}

/** One rendered entry of the already-played list (S8.1 / S8.2). */
export interface PlayedRow {
  // e.g. HD2
  id: string;
  // e.g. HD2
  label: string;
  // to be shown in strike through mode (original first player)
  preHome: string;
  // the home team players
  home: string;
  // to be shown in strike through mode (original second player)
  postHome: string;
  // same for away players
  preAway: string;
  away: string;
  postAway: string;
  // can we undo this now
  canUndo: boolean;
  eventOrderId: number; // this should have an event orderId, such that we can order injuries and played matches
}

/** One rendered injury log entry (S8.3.2.1 / S8.4). */
export interface InjuryRow {
  id: string;
  text: string;
  canUndo: boolean;
  eventOrderId: number; // this should have an event orderId, such that we can order injuries and played matches
}

/** One "needs rearrange" banner shown above the remaining matches (S8.3.2.2 / S8.3.2.3). */
export interface RearrangeWarning {
  side: TeamSide;
  category: MatchCategory;
  text: string;
}

function refKey(ref: MatchSlotRef): string {
  return `${ref.category}:${ref.index}`;
}

/** S8: play the entire competition (played list, injury log, remaining matches). */
@Component({
  imports: [AddInjuryDialog, JoinCoupleDialog],
  selector: 'app-live-match-step',
  styleUrl: './live-match-step.css',
  templateUrl: './live-match-step.html',
})
export class LiveMatchStep {
  private readonly matchState = inject(MatchStateService);

  readonly competitionType = this.matchState.competitionType;
  readonly homeTeam = this.matchState.homeTeam;
  readonly awayTeam = this.matchState.awayTeam;
  readonly live = this.matchState.live;

  readonly addInjuryOpen = signal(false);
  readonly joinCoupleTarget = signal<{
    side: TeamSide;
    category: GroupCategory;
    index: number;
    label: string;
    options: JoinCoupleOption[];
  } | null>(null);

  private readonly playedSet = computed(() => new Set(this.live().playedOrder.map(refKey)));

  readonly playedRows = computed(() =>
    this.live()
      .playedOrder.map((ref, i) => this.buildPlayedRow(ref, i))
      .reverse(),
  );

  readonly injuryRows = computed(() => this.live().injuries.map((inj) => this.buildInjuryRow(inj)));

  readonly playedAndInjuryRows = computed(() =>
    this.joinPlayerAndInjuries(
      this.live()
        .playedOrder.map((ref, i) => this.buildPlayedRow(ref, i))
        .reverse(),
      this.live().injuries.map((inj) => this.buildInjuryRow(inj)),
    ),
  );

  public castP(row: PlayedRow | InjuryRow): PlayedRow {
    return row as PlayedRow;
  }

  public castI(row: PlayedRow | InjuryRow): InjuryRow {
    return row as InjuryRow;
  }

  public isPlayedRow(row: PlayedRow | InjuryRow): boolean {
    return 'home' in row;
  }

  private joinPlayerAndInjuries(
    playedRows: PlayedRow[],
    injuries: InjuryRow[],
  ): (PlayedRow | InjuryRow)[] {
    let all: (PlayedRow | InjuryRow)[] = [];
    let playIndex = 0;
    let injuryIndex = 0;
    while (playIndex < playedRows.length || injuryIndex < injuries.length) {
      let currentPlay = undefined;
      if (playIndex < playedRows.length) {
        currentPlay = playedRows[playIndex];
      }
      let currentInjury = undefined;
      if (injuryIndex < injuries.length) {
        currentInjury = injuries[injuryIndex];
      }
      if (currentPlay == undefined && currentInjury != null) {
        all.push(currentInjury);
        ++injuryIndex;
      } else if (currentInjury == undefined && currentPlay != null) {
        all.push(currentPlay);
        ++playIndex;
      } else if (currentInjury != null && currentPlay != null) {
        if (currentInjury.eventOrderId < currentPlay.eventOrderId) {
          all.push(currentInjury);
          ++injuryIndex;
        } else {
          all.push(currentPlay);
          ++playIndex;
        }
      } else {
        break;
      }
    }
    return all;
  }

  readonly remainingRows = computed(() =>
    allMatchSlots(this.competitionType())
      .filter((ref) => !this.playedSet().has(refKey(ref)))
      .map((ref) => this.buildRemainingRow(ref)),
  );

  readonly rearrangeWarnings = computed(() => this.buildRearrangeWarnings());

  proposedPlayOrderMsg(): string {
    return proposePlayOrderShortMsg(this.competitionType(), this.homeTeam(), this.awayTeam());
  }

  back(): void {
    this.matchState.goToStep(8);
  }

  undo(): void {
    this.matchState.undoLast();
  }

  openAddInjury(): void {
    this.addInjuryOpen.set(true);
  }

  closeAddInjury(): void {
    this.addInjuryOpen.set(false);
  }

  play(ref: MatchSlotRef): void {
    this.matchState.playMatch(ref.category, ref.index);
  }

  onReplacerChange(position: PositionView, replacerId: string): void {
    this.matchState.setReplacement(
      position.side,
      position.category,
      position.index,
      position.originalId!,
      replacerId || null,
    );
  }

  /** True for a doubles/mixed row where exactly one side has an incomplete (one-player) couple. */
  isIncomplete(positions: PositionView[]): boolean {
    return positions.length === 2 && positions.filter((p) => p.effectiveId !== null).length === 1;
  }

  canJoinCouple(side: TeamSide, ref: MatchSlotRef, positions: PositionView[]): boolean {
    if (ref.category === 'menSingles' || ref.category === 'womenSingles') {
      return false;
    }
    if (!this.isIncomplete(positions)) {
      return false;
    }
    const survivorId = positions.find((p) => p.effectiveId !== null)!.effectiveId!;
    return this.incompleteSlots(side, ref.category as GroupCategory).some(
      (o) => o.survivorId !== survivorId,
    );
  }

  openJoinCouple(
    side: TeamSide,
    category: GroupCategory,
    index: number,
    label: string,
    positions: PositionView[],
  ): void {
    const survivorId = positions.find((p) => p.effectiveId !== null)!.effectiveId!;
    const options = this.incompleteSlots(side, category).filter(
      (o) => o.index !== index && o.survivorId !== survivorId,
    );
    this.joinCoupleTarget.set({ side, category, index, label, options });
  }

  closeJoinCouple(): void {
    this.joinCoupleTarget.set(null);
  }

  rearrangeDoubles(side: TeamSide, category: DoubleCategory): void {
    this.matchState.rearrangeDoubles(side, category);
  }

  rearrangeSingles(side: TeamSide, category: SingleCategory): void {
    this.matchState.rearrangeSingles(side, category);
  }

  rearrangeMixed(side: TeamSide): void {
    this.matchState.rearrangeMixedDoubles(side);
  }

  // ----- row builders ----------------------------------------------------

  private buildPlayedRow(record: PlayedMatchRecord, orderIndex: number): PlayedRow {
    const lastEvent = this.live().history.at(-1);
    let eventOrderId = 0;
    for (let hist of this.live().history) {
      if (hist?.type === 'play' && record.index == hist.index) {
        break;
      }
      ++eventOrderId;
    }
    let label = labelFor(record, this.competitionType());
    let preHome: string | null = '';
    let postHome: string | null = '';
    let preAway: string | null = '';
    let postAway: string | null = '';
    let homeTeam = this.homeTeam();
    let homeTeamState: TeamMatchSetup = homeTeam.setup;
    let awayTeam = this.awayTeam();
    let awayTeamState: TeamMatchSetup = awayTeam.setup;
    // need to verify with setup
    switch (record.category) {
      case 'menDoubles':
        preHome =
          record.homeIds[0] != null &&
          homeTeamState.menDoubles[record.index].player1Id != record.homeIds[0]
            ? homeTeamState.menDoubles[record.index].player1Id
            : '';
        postHome =
          record.homeIds[1] != null &&
          homeTeamState.menDoubles[record.index].player2Id != record.homeIds[1]
            ? homeTeamState.menDoubles[record.index].player2Id
            : '';
        preAway =
          record.awayIds[0] != null &&
          awayTeamState.menDoubles[record.index].player1Id != record.awayIds[0]
            ? awayTeamState.menDoubles[record.index].player1Id
            : '';
        postAway =
          record.awayIds[1] != null &&
          awayTeamState.menDoubles[record.index].player2Id != record.awayIds[1]
            ? awayTeamState.menDoubles[record.index].player2Id
            : '';
        preHome = this.getPlayerDoubleInfo(preHome, homeTeam.players);
        postHome = this.getPlayerDoubleInfo(postHome, homeTeam.players);
        preAway = this.getPlayerDoubleInfo(preAway, awayTeam.players);
        postAway = this.getPlayerDoubleInfo(postAway, awayTeam.players);
        break;
      case 'womenDoubles':
        preHome =
          record.homeIds[0] != null &&
          homeTeamState.womenDoubles[record.index].player1Id != record.homeIds[0]
            ? homeTeamState.womenDoubles[record.index].player1Id
            : '';
        postHome =
          record.homeIds[1] != null &&
          homeTeamState.womenDoubles[record.index].player2Id != record.homeIds[1]
            ? homeTeamState.womenDoubles[record.index].player2Id
            : '';
        preAway =
          record.awayIds[0] != null &&
          awayTeamState.womenDoubles[record.index].player1Id != record.awayIds[0]
            ? awayTeamState.womenDoubles[record.index].player1Id
            : '';
        postAway =
          record.awayIds[1] != null &&
          awayTeamState.womenDoubles[record.index].player2Id != record.awayIds[1]
            ? awayTeamState.womenDoubles[record.index].player2Id
            : '';
        preHome = this.getPlayerDoubleInfo(preHome, homeTeam.players);
        postHome = this.getPlayerDoubleInfo(postHome, homeTeam.players);
        preAway = this.getPlayerDoubleInfo(preAway, awayTeam.players);
        postAway = this.getPlayerDoubleInfo(postAway, awayTeam.players);
        break;
      case 'mixedDoubles':
        preHome =
          record.homeIds[0] != null &&
          homeTeamState.mixedDoubles[record.index].maleId != record.homeIds[0]
            ? homeTeamState.mixedDoubles[record.index].maleId
            : '';
        postHome =
          record.homeIds[1] != null &&
          homeTeamState.mixedDoubles[record.index].femaleId != record.homeIds[1]
            ? homeTeamState.mixedDoubles[record.index].femaleId
            : '';
        preAway =
          record.awayIds[0] != null &&
          awayTeamState.mixedDoubles[record.index].maleId != record.awayIds[0]
            ? awayTeamState.mixedDoubles[record.index].maleId
            : '';
        postAway =
          record.awayIds[1] != null &&
          awayTeamState.mixedDoubles[record.index].femaleId != record.awayIds[1]
            ? awayTeamState.mixedDoubles[record.index].femaleId
            : '';
        preHome = this.getPlayerMixedInfo(preHome, homeTeam.players);
        postHome = this.getPlayerMixedInfo(postHome, homeTeam.players);
        preAway = this.getPlayerMixedInfo(preAway, awayTeam.players);
        postAway = this.getPlayerMixedInfo(postAway, awayTeam.players);
        break;
      case 'menSingles':
        preHome =
          record.homeIds[0] != null && homeTeamState.menSingles[record.index] != record.homeIds[0]
            ? homeTeamState.menSingles[record.index]
            : '';
        preAway =
          record.awayIds[0] != null && awayTeamState.menSingles[record.index] != record.awayIds[0]
            ? awayTeamState.menSingles[record.index]
            : '';
        preHome = this.getPlayerSingleInfo(preHome, homeTeam.players);
        preAway = this.getPlayerSingleInfo(preAway, awayTeam.players);
        break;
      case 'womenSingles':
      default:
        preHome =
          record.homeIds[0] != null && homeTeamState.womenSingles[record.index] != record.homeIds[0]
            ? homeTeamState.womenSingles[record.index]
            : '';
        preAway =
          record.awayIds[0] != null && awayTeamState.womenSingles[record.index] != record.awayIds[0]
            ? awayTeamState.womenSingles[record.index]
            : '';
        preHome = this.getPlayerSingleInfo(preHome, homeTeam.players);
        preAway = this.getPlayerSingleInfo(preAway, awayTeam.players);
        break;
    }

    return {
      id: label,
      label: label,
      preHome,
      home: this.snapshotText(record.category, record.homeIds, this.homeTeam().players),
      postHome,
      preAway,
      away: this.snapshotText(record.category, record.awayIds, this.awayTeam().players),
      postAway,
      canUndo: orderIndex === 0 && lastEvent?.type === 'play',
      eventOrderId: eventOrderId,
    };
  }

  private getPlayerDoubleInfo(id: string | null, players: TeamPlayer[]): string {
    if (id != null) {
      let player = players.find((p) => p.id == id);
      if (player != null) {
        return player.name + '(' + player.doubleRanking + ')';
      }
    }
    return '';
  }

  private getPlayerMixedInfo(id: string | null, players: TeamPlayer[]): string {
    if (id != null) {
      let player = players.find((p) => p.id == id);
      if (player != null) {
        return player.name + '(' + player.mixedRanking + ')';
      }
    }
    return '';
  }

  private getPlayerSingleInfo(id: string | null, players: TeamPlayer[]): string {
    if (id != null) {
      let player = players.find((p) => p.id == id);
      if (player != null) {
        return player.name + '(' + player.singleRanking + ')';
      }
    }
    return '';
  }

  private buildInjuryRow(injury: InjuryRecord): InjuryRow {
    const team = injury.side === 'home' ? this.homeTeam() : this.awayTeam();
    const player = team.players.find((p) => p.id === injury.playerId);
    const sideWord = injury.side === 'home' ? 'home team' : 'away team';
    const genderWord = player?.gender ?? 'male';
    const ranks = player ? `${player.singleRanking}/${player.doubleRanking}` : '';
    const lastEvent = this.live().history.at(-1);
    let eventOrderId = 0;
    for (let hist of this.live().history) {
      if (hist?.type === 'injury' && injury.id == hist.injuryId) {
        break;
      }
      ++eventOrderId;
    }
    return {
      id: injury.id,
      text: `Injury ${sideWord} ${genderWord} ${player?.name ?? '?'} (${ranks})`,
      canUndo: lastEvent?.type === 'injury' && lastEvent.injuryId === injury.id,
      eventOrderId,
    };
  }

  private buildRemainingRow(ref: MatchSlotRef): RemainingRow {
    const homePositions = this.positionsFor('home', ref);
    const awayPositions = this.positionsFor('away', ref);
    return { ref, label: labelFor(ref, this.competitionType()), homePositions, awayPositions };
  }

  private positionsFor(side: TeamSide, ref: MatchSlotRef): PositionView[] {
    const team = side === 'home' ? this.homeTeam() : this.awayTeam();
    const { category, index } = ref;
    if (category === 'mixedDoubles') {
      const pair = team.setup.mixedDoubles[index];
      return [
        this.buildPosition(side, category, index, pair.maleId, team),
        this.buildPosition(side, category, index, pair.femaleId, team),
      ];
    }
    if (category === 'menDoubles' || category === 'womenDoubles') {
      const pair = team.setup[category][index];
      return [
        this.buildPosition(side, category, index, pair.player1Id, team),
        this.buildPosition(side, category, index, pair.player2Id, team),
      ];
    }
    return [this.buildPosition(side, category, index, team.setup[category][index], team)];
  }

  private buildPosition(
    side: TeamSide,
    category: MatchCategory,
    index: number,
    originalId: string | null,
    team: TeamState,
  ): PositionView {
    const { injuries, replacements } = this.live();
    const injured = !!originalId && isInjured(side, originalId, injuries);
    const effectiveId = resolvePosition(side, category, index, originalId, injuries, replacements);
    const original = team.players.find((p) => p.id === originalId);
    const displayText = original ? `${original.name} (${this.rankOf(original, category)})` : '----';
    const selectedReplacerId =
      injured && originalId
        ? (findReplacement(side, category, index, originalId, replacements) ?? null)
        : null;
    const replacerOptions =
      injured && original
        ? this.replacerOptionsFor(side, category, index, original, team, selectedReplacerId)
        : [];
    return {
      side,
      category,
      index,
      originalId,
      effectiveId,
      injured,
      displayText,
      replacerOptions,
      selectedReplacerId,
    };
  }

  private rankOf(player: TeamPlayer, category: MatchCategory): number | undefined {
    const kind = gameKindOf(category);
    if (kind === 'single') {
      return player.singleRanking;
    }
    return kind === 'mixed' ? player.mixedRanking : player.doubleRanking;
  }

  private replacerOptionsFor(
    side: TeamSide,
    category: MatchCategory,
    index: number,
    injuredPlayer: TeamPlayer,
    team: TeamState,
    selectedReplacerId: string | null,
  ): TeamPlayer[] {
    const { injuries, replacements } = this.live();
    const counts = countEffectiveAssignments(
      side,
      team.setup,
      this.competitionType(),
      injuries,
      replacements,
    );
    return computeReplacerOptions(
      team.players,
      injuredPlayer,
      category,
      counts,
      maxMatchesFor(this.competitionType()),
      side,
      injuries,
      selectedReplacerId,
    );
  }

  /** Formats a played match's frozen snapshot ids (S8.1) into display text. */
  private snapshotText(
    category: MatchCategory,
    ids: (string | null)[],
    players: TeamPlayer[],
  ): string {
    if (category === 'mixedDoubles') {
      const m = players.find((p) => p.id === ids[0]);
      const f = players.find((p) => p.id === ids[1]);
      return m && f ? `${m.name} (${m.mixedRanking}) - ${f.name} (${f.mixedRanking})` : '----';
    }
    if (category === 'menDoubles' || category === 'womenDoubles') {
      const p1 = players.find((p) => p.id === ids[0]);
      const p2 = players.find((p) => p.id === ids[1]);
      return p1 && p2
        ? `${p1.name} (${p1.doubleRanking}) - ${p2.name} (${p2.doubleRanking})`
        : '----';
    }
    const p = players.find((pl) => pl.id === ids[0]);
    return p ? `${p.name} (${p.singleRanking})` : '----';
  }

  // ----- rearrange warnings & join-couple ---------------------------------

  private buildRearrangeWarnings(): RearrangeWarning[] {
    const type = this.competitionType();
    const warnings: RearrangeWarning[] = [];
    (['home', 'away'] as TeamSide[]).forEach((side) => {
      if (type === 'men') {
        this.pushIfNeeded(
          warnings,
          side,
          'menDoubles',
          this.doublesNeedRearrange(side, 'menDoubles'),
        );
        this.pushIfNeeded(
          warnings,
          side,
          'menSingles',
          this.singlesNeedRearrange(side, 'menSingles'),
        );
      } else if (type === 'women') {
        this.pushIfNeeded(
          warnings,
          side,
          'womenDoubles',
          this.doublesNeedRearrange(side, 'womenDoubles'),
        );
        this.pushIfNeeded(
          warnings,
          side,
          'womenSingles',
          this.singlesNeedRearrange(side, 'womenSingles'),
        );
      } else if (type === 'mixed') {
        this.pushIfNeeded(
          warnings,
          side,
          'menSingles',
          this.singlesNeedRearrange(side, 'menSingles'),
        );
        this.pushIfNeeded(
          warnings,
          side,
          'womenSingles',
          this.singlesNeedRearrange(side, 'womenSingles'),
        );
        this.pushIfNeeded(warnings, side, 'mixedDoubles', this.mixedNeedsRearrange(side));
      }
    });
    return warnings;
  }

  private pushIfNeeded(
    warnings: RearrangeWarning[],
    side: TeamSide,
    category: MatchCategory,
    needed: boolean,
  ): void {
    if (needed) {
      const sideWord = side === 'home' ? 'Home' : 'Away';
      const kindWord = category.includes('Singles')
        ? 'singles'
        : category === 'mixedDoubles'
          ? 'mixed doubles'
          : 'doubles';
      warnings.push({
        side,
        category,
        text: `${sideWord} team: remaining ${kindWord} order needs rearranging.`,
      });
    }
  }

  private playedIndices(category: MatchCategory): Set<number> {
    return new Set(
      this.live()
        .playedOrder.filter((m) => m.category === category)
        .map((m) => m.index),
    );
  }

  private doublesNeedRearrange(side: TeamSide, category: DoubleCategory): boolean {
    const team = side === 'home' ? this.homeTeam() : this.awayTeam();
    const played = this.playedIndices(category);
    const { injuries, replacements } = this.live();
    return team.setup[category].some(
      (pair, i) =>
        !played.has(i) &&
        isFullyReplaced(
          side,
          category,
          i,
          [pair.player1Id, pair.player2Id],
          injuries,
          replacements,
        ),
    );
  }

  private mixedNeedsRearrange(side: TeamSide): boolean {
    const team = side === 'home' ? this.homeTeam() : this.awayTeam();
    const played = this.playedIndices('mixedDoubles');
    const { injuries, replacements } = this.live();
    return team.setup.mixedDoubles.some(
      (pair, i) =>
        !played.has(i) &&
        isFullyReplaced(
          side,
          'mixedDoubles',
          i,
          [pair.maleId, pair.femaleId],
          injuries,
          replacements,
        ),
    );
  }

  private singlesNeedRearrange(side: TeamSide, category: SingleCategory): boolean {
    const team = side === 'home' ? this.homeTeam() : this.awayTeam();
    const played = this.playedIndices(category);
    const { injuries } = this.live();
    return team.setup[category].some(
      (id, i) => !played.has(i) && !!id && isInjured(side, id, injuries),
    );
  }

  private incompleteSlots(side: TeamSide, category: GroupCategory): JoinCoupleOption[] {
    const team = side === 'home' ? this.homeTeam() : this.awayTeam();
    const played = this.playedIndices(category);
    const { injuries, replacements } = this.live();
    const length =
      category === 'mixedDoubles' ? team.setup.mixedDoubles.length : team.setup[category].length;
    const options: JoinCoupleOption[] = [];
    for (let i = 0; i < length; i++) {
      if (played.has(i)) {
        continue;
      }
      const ids: (string | null)[] =
        category === 'mixedDoubles'
          ? Object.values(
              effectiveMixedPair(
                side,
                category,
                i,
                team.setup.mixedDoubles[i],
                injuries,
                replacements,
              ),
            )
          : Object.values(
              effectiveDoublePair(
                side,
                category,
                i,
                team.setup[category][i],
                injuries,
                replacements,
              ),
            );
      if (isIncompleteCouple(ids)) {
        const survivorId = ids.find((id) => id !== null)!;
        options.push({
          index: i,
          label: labelFor({ category, index: i }, this.competitionType()),
          survivorId,
        });
      }
    }
    return options;
  }
}
