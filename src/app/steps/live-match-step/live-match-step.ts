import { Component, computed, inject, signal } from '@angular/core';
import {
  CoupleCategory,
  LiveAction,
  LiveMatch,
  LivePosition,
  LiveSnapshot,
  MatchCategory,
  MatchSlotRef,
  TeamSide,
} from '../../models/match-state.model';
import { TeamPlayer } from '../../models/player.model';
import {
  computeReplacerOptions,
  findMatch,
  gameKindOf,
  isIncompleteCouple,
  labelFor,
  maxMatchesFor,
  needsRearrange,
  rankingField,
  rearrangeableCategories,
  sidesBlockingPlay,
  unplayedMatchesOf,
} from '../../services/live-match';
import { applyAction } from '../../services/live-replay';
import { MatchStateService } from '../../services/match-state.service';
import { proposePlayOrderShortMsg } from '../../services/play-order';
import { AddInjuryDialog } from './add-injury-dialog/add-injury-dialog';
import { JoinCoupleDialog, JoinCoupleOption } from './join-couple-dialog/join-couple-dialog';

const SIDES: TeamSide[] = ['home', 'away'];

/** One rendered player position within a match row (S8.3.2). */
export interface PositionView {
  side: TeamSide;
  category: MatchCategory;
  index: number;
  position: number;
  /** Original (start) player, shown struck through when he/she no longer plays this position. */
  originalText: string | null;
  /** Injured player whose gap is still open (S8.3.2.1); a replacer dropdown is shown next to it. */
  injuredText: string | null;
  /** Player that currently plays this position, or '----'. */
  playerText: string;
  playerId: string | null;
  /** S8.3.2.1: eligible replacers, labelled e.g. 'Didier (11)' with the ranking of this game kind. */
  replacerOptions: { id: string; label: string }[];
}

/** One side (home or away) of a rendered match. */
export interface SideView {
  side: TeamSide;
  positions: PositionView[];
  canJoinCouple: boolean;
}

/** One rendered match row, used for both played and remaining matches (S8.1 / S8.3). */
export interface MatchView {
  ref: MatchSlotRef;
  label: string;
  sides: SideView[];
}

/** One entry of the chronological action log (S8.1 / S8.2 / S8.3.2.1 / S8.4). */
export interface LogRow {
  key: string;
  /** Set for a 'play' action: the match as it was played. */
  match: MatchView | null;
  /** Set for every other action: a one line description. */
  text: string | null;
  canUndo: boolean;
}

/**
 * One "needs rearrange" warning (S8.3.2.2 / S8.3.2.3), shown just above the
 * first remaining match of its category.
 */
export interface RearrangeWarning {
  side: TeamSide;
  category: MatchCategory;
  text: string;
  buttonText: string;
}

function sideWord(side: TeamSide): string {
  return side === 'home' ? 'Home team' : 'Away team';
}

/** One remaining (unplayed) match row with what is shown around it. */
export interface RemainingRow extends MatchView {
  /** Rearrange warnings for this category, shown above its first remaining match. */
  warnings: RearrangeWarning[];
  /** Error after trying to play while the category still has to be rearranged. */
  playError: string | null;
}

function slotKey(ref: MatchSlotRef): string {
  return `${ref.category}:${ref.index}`;
}

/**
 * S8: play the entire competition. Everything shown here is derived from the
 * replayed live snapshot (start matches + action log) of the MatchStateService.
 */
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
  readonly snapshot = this.matchState.liveSnapshot;

  readonly addInjuryOpen = signal(false);
  readonly joinCoupleTarget = signal<{
    side: TeamSide;
    category: CoupleCategory;
    index: number;
    label: string;
    options: JoinCoupleOption[];
  } | null>(null);

  /** S8.1 / S8.3.2.1: played matches and other actions, in the order they happened. */
  readonly logRows = computed(() => this.buildLogRows());

  /**
   * S8.3.2.2 / S8.3.2.3: set when the user tries to play a match of a category
   * that must be rearranged first; it disappears as soon as any action happens.
   */
  private readonly playError = signal<{ key: string; text: string; actionCount: number } | null>(
    null,
  );

  readonly remainingRows = computed(() => this.buildRemainingRows());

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

  /** S8.1: plays a match, unless its category must be rearranged first (S8.3.2.2 / S8.3.2.3). */
  play(ref: MatchSlotRef): void {
    const blocking = sidesBlockingPlay(this.snapshot(), this.competitionType(), ref.category);
    if (blocking.length > 0) {
      const teams = blocking.map((side) => sideWord(side).toLowerCase()).join(' and ');
      this.playError.set({
        key: slotKey(ref),
        text: `First rearrange the remaining ${this.kindWord(ref.category)} of the ${teams} before playing ${labelFor(ref, this.competitionType())}.`,
        actionCount: this.live().actions.length,
      });
      return;
    }
    this.playError.set(null);
    this.matchState.playMatch(ref.category, ref.index);
  }

  onReplacerChange(pos: PositionView, replacerId: string): void {
    this.matchState.setReplacement(
      pos.side,
      pos.category,
      pos.index,
      pos.position,
      replacerId || null,
    );
  }

  rearrange(warning: RearrangeWarning): void {
    this.matchState.rearrange(warning.side, warning.category);
  }

  openJoinCouple(row: MatchView, side: TeamSide): void {
    const category = row.ref.category as CoupleCategory;
    const options = this.joinOptions(side, category, row.ref.index);
    this.joinCoupleTarget.set({ side, category, index: row.ref.index, label: row.label, options });
  }

  closeJoinCouple(): void {
    this.joinCoupleTarget.set(null);
  }

  // ----- views -------------------------------------------------------------

  /** The rosters as frozen at the start of the match. */
  private roster(side: TeamSide): TeamPlayer[] {
    return this.live().rosters[side];
  }

  private playerText(side: TeamSide, category: MatchCategory, id: string | null): string {
    const player = this.roster(side).find((p) => p.id === id);
    return player ? `${player.name} (${player[rankingField(gameKindOf(category))] ?? '?'})` : '';
  }

  private buildMatchView(match: LiveMatch, snapshot: LiveSnapshot, editable: boolean): MatchView {
    return {
      ref: { category: match.category, index: match.index },
      label: labelFor(match, this.competitionType()),
      sides: SIDES.map((side) => ({
        side,
        positions: match[side].map((pos, i) =>
          this.buildPosition(match, side, i, pos, editable ? snapshot : null),
        ),
        canJoinCouple: editable && this.canJoinCouple(match, side),
      })),
    };
  }

  /** S8.3.2: one position; `snapshot` is only given for remaining (editable) matches. */
  private buildPosition(
    match: LiveMatch,
    side: TeamSide,
    position: number,
    pos: LivePosition,
    snapshot: LiveSnapshot | null,
  ): PositionView {
    const text = (id: string | null) => this.playerText(side, match.category, id);
    const originalReplaced =
      !!pos.originalId && pos.originalId !== pos.playerId && pos.originalId !== pos.injuredId;
    const injuredPlayer = this.roster(side).find((p) => p.id === pos.injuredId);
    const replacerOptions =
      snapshot && injuredPlayer
        ? computeReplacerOptions({
            roster: this.roster(side),
            injuredPlayer,
            match,
            side,
            position,
            snapshot,
            maxCounts: maxMatchesFor(this.competitionType()),
          }).map((p) => ({ id: p.id, label: text(p.id) }))
        : [];
    return {
      side,
      category: match.category,
      index: match.index,
      position,
      originalText: originalReplaced ? text(pos.originalId) : null,
      injuredText: pos.injuredId ? text(pos.injuredId) : null,
      playerText: text(pos.playerId) || '----',
      playerId: pos.playerId,
      replacerOptions,
    };
  }

  // ----- action log --------------------------------------------------------

  /** Replays the actions one by one, so every log line is described with the state it acted on. */
  private buildLogRows(): LogRow[] {
    const live = this.live();
    let before: LiveSnapshot = {
      matches: live.start,
      injuries: [],
      playedOrder: [],
      joinedCategories: [],
    };
    return live.actions.map((action, i) => {
      const after = applyAction(before, action, live.rosters);
      const row: LogRow = {
        key: `${i}`,
        match: null,
        text: null,
        canUndo: i === live.actions.length - 1,
      };
      const played = action.type === 'play' ? findMatch(after.matches, action) : undefined;
      if (played) {
        row.match = this.buildMatchView(played, after, false);
      } else {
        row.text = this.describeAction(action, before);
      }
      before = after;
      return row;
    });
  }

  private describeAction(action: LiveAction, before: LiveSnapshot): string {
    const type = this.competitionType();
    switch (action.type) {
      case 'play':
        return `${labelFor(action, type)} could not be played`;
      case 'injury':
        return this.describeInjury(action.side, action.playerId);
      case 'replace': {
        const pos = findMatch(before.matches, action)?.[action.side][action.position];
        const injured = this.playerText(action.side, action.category, pos?.injuredId ?? null);
        const replacer = this.playerText(action.side, action.category, action.replacerId);
        const what = action.replacerId ? `replaced by ${replacer}` : 'no replacer';
        return `${sideWord(action.side)} ${labelFor(action, type)}: ${injured} ${what}`;
      }
      case 'rearrange':
        return `${sideWord(action.side)}: rearranged remaining ${this.kindWord(action.category)}`;
      case 'joinCouple': {
        const keep = labelFor({ category: action.category, index: action.keepIndex }, type);
        const merge = labelFor({ category: action.category, index: action.mergeIndex }, type);
        return `${sideWord(action.side)}: joined couples ${keep} and ${merge} into ${keep}`;
      }
    }
  }

  /** S8.3.2.1: e.g. 'Injury home team male Koen (8/7)'. */
  private describeInjury(side: TeamSide, playerId: string): string {
    const player = this.roster(side).find((p) => p.id === playerId);
    const ranks = player
      ? [player.singleRanking, player.doubleRanking, player.mixedRanking]
          .filter((r) => r != null)
          .join('/')
      : '';
    return `Injury ${sideWord(side).toLowerCase()} ${player?.gender ?? ''} ${player?.name ?? '?'} (${ranks})`;
  }

  private kindWord(category: MatchCategory): string {
    const kind = gameKindOf(category);
    return kind === 'single' ? 'singles' : kind === 'mixed' ? 'mixed doubles' : 'doubles';
  }

  // ----- rearrange warnings & join couple ----------------------------------

  /**
   * Remaining matches in natural order. Each rearrange warning is attached to
   * the first remaining match of its category: right below the already played
   * matches of that category, or on top of the category when none was played.
   */
  private buildRemainingRows(): RemainingRow[] {
    const snapshot = this.snapshot();
    const warnings = this.buildRearrangeWarnings(snapshot);
    const error = this.playError();
    const errorKey = error?.actionCount === this.live().actions.length ? error.key : null;
    const seen = new Set<MatchCategory>();
    return snapshot.matches
      .filter((m) => !m.played)
      .map((m) => {
        const first = !seen.has(m.category);
        seen.add(m.category);
        return {
          ...this.buildMatchView(m, snapshot, true),
          warnings: first ? warnings.filter((w) => w.category === m.category) : [],
          playError: errorKey === slotKey(m) ? error!.text : null,
        };
      });
  }

  private buildRearrangeWarnings(snapshot: LiveSnapshot): RearrangeWarning[] {
    const warnings: RearrangeWarning[] = [];
    SIDES.forEach((side) =>
      rearrangeableCategories(this.competitionType()).forEach((category) => {
        if (!needsRearrange(snapshot, side, category)) {
          return;
        }
        const kind = gameKindOf(category);
        warnings.push({
          side,
          category,
          text: `${sideWord(side)}: remaining ${this.kindWord(category)} order needs rearranging.`,
          buttonText:
            kind === 'single'
              ? 'Rearrange singles'
              : kind === 'mixed'
                ? 'Arrange'
                : 'Arrange doubles',
        });
      }),
    );
    return warnings;
  }

  /** S8.3.2.2: other incomplete couples of the same category this one could be joined with. */
  private joinOptions(side: TeamSide, category: MatchCategory, index: number): JoinCoupleOption[] {
    const matches = unplayedMatchesOf(this.snapshot().matches, category);
    const source = matches.find((m) => m.index === index);
    const survivorOf = (m: LiveMatch) => m[side].find((p) => !!p.playerId)?.playerId ?? null;
    const sourceSurvivor = source ? survivorOf(source) : null;
    return matches
      .filter((m) => m.index !== index && isIncompleteCouple(m[side]))
      .filter((m) => survivorOf(m) !== sourceSurvivor)
      .filter((m) => category !== 'mixedDoubles' || this.mixedJoinFits(source, m, side))
      .map((m) => ({
        index: m.index,
        label: labelFor(m, this.competitionType()),
        survivorId: survivorOf(m)!,
      }));
  }

  /** A mixed couple can only be joined when the two survivors are of different gender. */
  private mixedJoinFits(source: LiveMatch | undefined, other: LiveMatch, side: TeamSide): boolean {
    return !!source && source[side].every((p, i) => !p.playerId || !other[side][i].playerId);
  }

  private canJoinCouple(match: LiveMatch, side: TeamSide): boolean {
    if (gameKindOf(match.category) === 'single' || !isIncompleteCouple(match[side])) {
      return false;
    }
    return this.joinOptions(side, match.category, match.index).length > 0;
  }
}
