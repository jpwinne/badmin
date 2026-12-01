import { Component, computed, inject, signal } from '@angular/core';
import { Message, msg, TranslationKey } from '../../i18n/message';
import { TeamNamePipe, TranslatePipe } from '../../i18n/translate.pipe';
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
  unplayedEarlierMatches,
  unplayedMatchesOf,
} from '../../services/live-match';
import { applyAction } from '../../services/live-replay';
import { MatchStateService } from '../../services/match-state.service';
import { scoreText } from '../../services/match-scores';
import { proposePlayOrderOfRows } from '../../services/play-order';
import { AddInjuryDialog } from './add-injury-dialog/add-injury-dialog';
import { JoinCoupleDialog, JoinCoupleOption } from './join-couple-dialog/join-couple-dialog';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';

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
  /** S1.3: set scores of the imported game (small text), null when unknown or hidden. */
  score: string | null;
}

/** One entry of the chronological action log (S8.1 / S8.2 / S8.3.2.1 / S8.4). */
export interface LogRow {
  key: string;
  /** Set for a 'play' action: the match as it was played. */
  match: MatchView | null;
  /** Set for every other action: a one line description. */
  text: Message | null;
  canUndo: boolean;
}

/**
 * One "needs rearrange" warning (S8.3.2.2 / S8.3.2.3), shown just above the
 * first remaining match of its category.
 */
export interface RearrangeWarning {
  side: TeamSide;
  category: MatchCategory;
  text: Message;
  buttonText: TranslationKey;
}

function sideWord(side: TeamSide): Message {
  return msg(side === 'home' ? 'side.home' : 'side.away');
}

function sideWordLower(side: TeamSide): Message {
  return msg(side === 'home' ? 'side.homeLower' : 'side.awayLower');
}

function kindWord(category: MatchCategory): Message {
  const kind = gameKindOf(category);
  return msg(kind === 'single' ? 'kind.singles' : kind === 'mixed' ? 'kind.mixed' : 'kind.doubles');
}

/** One remaining (unplayed) match row with what is shown around it. */
export interface RemainingRow extends MatchView {
  /** Rearrange warnings for this category, shown above its first remaining match. */
  warnings: RearrangeWarning[];
}

/**
 * S8: play the entire competition. Everything shown here is derived from the
 * replayed live snapshot (start matches + action log) of the MatchStateService.
 */
@Component({
  imports: [AddInjuryDialog, JoinCoupleDialog, ConfirmDialog, TranslatePipe, TeamNamePipe],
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
   * S8.3.2.2 / S8.3.2.3: shown as a popup when the user tries to play a match
   * of a category that must be rearranged first.
   */
  readonly playBlocked = signal<{
    message: Message;
    category: MatchCategory;
    sides: TeamSide[];
  } | null>(null);

  readonly remainingRows = computed(() => this.buildRemainingRows());

  /** S8.1: a match the user wants to play out of the usual order, waiting for confirmation. */
  readonly outOfOrderPlay = signal<{ ref: MatchSlotRef; message: Message } | null>(null);

  proposedPlayOrderMsg(): Message {
    // Built from the frozen start: it holds the S6.1 correction only where the match was
    // started in the app; imported line-ups are what really was (or will be) played.
    const type = this.competitionType();
    const rows = this.live().start.map((m) => ({
      ref: { category: m.category, index: m.index },
      label: labelFor(m, type),
      home: [],
      away: [],
      homeIds: m.home.flatMap((p) => (p.originalId ? [p.originalId] : [])),
      awayIds: m.away.flatMap((p) => (p.originalId ? [p.originalId] : [])),
    }));
    const order = proposePlayOrderOfRows(type, rows).map((r) => r.label);
    return msg('order.proposed', { order: order.join(' ') });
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

  /**
   * S8.1: plays a match. It is refused while its category must be rearranged
   * (S8.3.2.2 / S8.3.2.3), and needs confirmation when it breaks the usual
   * order (doubles, then singles, then mixed doubles).
   */
  play(ref: MatchSlotRef): void {
    const blocking = sidesBlockingPlay(this.snapshot(), this.competitionType(), ref.category);
    if (blocking.length > 0) {
      const params = { kind: kindWord(ref.category), label: labelFor(ref, this.competitionType()) };
      this.playBlocked.set({
        message:
          blocking.length > 1
            ? msg('live.playBlockedBoth', params)
            : msg('live.playBlockedOne', { ...params, team: sideWordLower(blocking[0]) }),
        category: ref.category,
        sides: blocking,
      });
      return;
    }
    const earlier = unplayedEarlierMatches(this.snapshot(), ref.category);
    if (earlier.length > 0) {
      this.outOfOrderPlay.set({ ref, message: this.outOfOrderMessage(ref, earlier) });
      return;
    }
    this.matchState.playMatch(ref.category, ref.index);
  }

  closePlayBlocked(): void {
    this.playBlocked.set(null);
  }

  /** "Rearrange now" in the popup: rearranges the category for every side that blocks play. */
  rearrangeBlocked(): void {
    const blocked = this.playBlocked();
    this.playBlocked.set(null);
    blocked?.sides.forEach((side) => this.matchState.rearrange(side, blocked.category));
  }

  confirmOutOfOrderPlay(): void {
    const pending = this.outOfOrderPlay();
    this.outOfOrderPlay.set(null);
    if (pending) {
      this.matchState.playMatch(pending.ref.category, pending.ref.index);
    }
  }

  cancelOutOfOrderPlay(): void {
    this.outOfOrderPlay.set(null);
  }

  private outOfOrderMessage(ref: MatchSlotRef, earlier: LiveMatch[]): Message {
    const type = this.competitionType();
    return msg(type === 'mixed' ? 'live.orderMessageMixed' : 'live.orderMessage', {
      labels: earlier.map((m) => labelFor(m, type)).join(', '),
      label: labelFor(ref, type),
    });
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
      score: scoreText(
        this.matchState.scores(),
        match,
        match.home.map((p) => p.playerId),
        match.away.map((p) => p.playerId),
      ),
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

  private describeAction(action: LiveAction, before: LiveSnapshot): Message {
    const type = this.competitionType();
    switch (action.type) {
      case 'play':
        return msg('live.logNotPlayed', { label: labelFor(action, type) });
      case 'injury':
        return this.describeInjury(action.side, action.playerId);
      case 'replace': {
        const pos = findMatch(before.matches, action)?.[action.side][action.position];
        const params = {
          side: sideWord(action.side),
          label: labelFor(action, type),
          injured: this.playerText(action.side, action.category, pos?.injuredId ?? null),
          replacer: this.playerText(action.side, action.category, action.replacerId),
        };
        return msg(action.replacerId ? 'live.logReplaced' : 'live.logNoReplacer', params);
      }
      case 'rearrange':
        return msg('live.logRearranged', {
          side: sideWord(action.side),
          kind: kindWord(action.category),
        });
      case 'joinCouple': {
        const keep = labelFor({ category: action.category, index: action.keepIndex }, type);
        const merge = labelFor({ category: action.category, index: action.mergeIndex }, type);
        return msg('live.logJoined', { side: sideWord(action.side), keep, merge });
      }
    }
  }

  /** S8.3.2.1: e.g. 'Injury home team male Koen (8/7)'. */
  private describeInjury(side: TeamSide, playerId: string): Message {
    const player = this.roster(side).find((p) => p.id === playerId);
    const mixed = this.competitionType() === 'mixed';
    const ranks = player
      ? [player.singleRanking, player.doubleRanking, mixed ? player.mixedRanking : null]
          .filter((r) => r != null)
          .join('/')
      : '';
    const params = { side: sideWordLower(side), name: player?.name ?? '?', ranks };
    // Gender and mixed ranking are only relevant in a mixed competition.
    if (!mixed) {
      return msg('live.logInjuryNoGender', params);
    }
    return msg('live.logInjury', {
      ...params,
      gender: msg(player?.gender === 'female' ? 'gender.female' : 'gender.male'),
    });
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
    const seen = new Set<MatchCategory>();
    return snapshot.matches
      .filter((m) => !m.played)
      .map((m) => {
        const first = !seen.has(m.category);
        seen.add(m.category);
        return {
          ...this.buildMatchView(m, snapshot, true),
          warnings: first ? warnings.filter((w) => w.category === m.category) : [],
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
          text: msg('live.warnRearrange', { side: sideWord(side), kind: kindWord(category) }),
          buttonText:
            kind === 'single'
              ? 'live.btnRearrangeSingles'
              : kind === 'mixed'
                ? 'live.btnArrangeMixed'
                : 'live.btnArrangeDoubles',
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
