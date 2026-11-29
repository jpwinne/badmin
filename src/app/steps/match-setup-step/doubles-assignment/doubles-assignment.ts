import { Component, computed, effect, input, output } from '@angular/core';
import { DoublePair } from '../../../models/match-state.model';
import { TeamPlayer } from '../../../models/player.model';
import { Message, msg } from '../../../i18n/message';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import {
  doubleRankingKey,
  isPairFilled,
  mandatorySlotCount,
  validateAscendingOrder,
  validateContiguousFill,
  sortByRankThenName,
  validateUsageLimit,
} from '../../../services/ranking-rules';

/**
 * S3.1.1 / S3.2 / S3.3.1: assigns players to the (up to 4) double match slots
 * of a single gender, e.g. HD1-HD4 or DD1-DD4. For mixed competitions this is
 * reused with a single slot (HD / DD).
 */
@Component({
  imports: [TranslatePipe],
  selector: 'app-doubles-assignment',
  styleUrl: './doubles-assignment.css',
  templateUrl: './doubles-assignment.html',
})
export class DoublesAssignment {
  readonly players = input.required<TeamPlayer[]>();
  readonly pairs = input.required<DoublePair[]>();

  /** Dropdown order: best double ranking first, then name (case insensitive). */
  readonly sortedPlayers = computed(() => sortByRankThenName(this.players(), 'doubleRanking'));
  readonly labelPrefix = input.required<string>();
  readonly pairChange = output<{ index: number; pair: DoublePair }>();
  readonly validityChange = output<boolean>();
  readonly fixableChange = output<boolean>();

  constructor() {
    effect(() => this.validityChange.emit(this.isValid()));
    effect(() => this.fixableChange.emit(this.fixableOrderOnly()));
  }

  /** Doubles always need at least 2 players per slot (S3.1.1 / S3.3.1). */
  readonly mandatorySlots = computed(() =>
    mandatorySlotCount(this.players().length, this.pairs().length, 2),
  );

  private readonly gapErrors = computed(() =>
    validateContiguousFill(this.pairs().map(isPairFilled)),
  );
  private readonly orderErrors = computed(() => validateAscendingOrder(this.orderEntries()));
  private readonly otherErrors = computed(() => [
    ...this.duplicateErrors(),
    ...validateUsageLimit(this.flattenIds(), 2, (id) => this.nameOf(id)),
  ]);

  readonly errors = computed(() => [
    ...this.gapErrors(),
    ...this.otherErrors(),
    ...this.orderErrors(),
  ]);

  readonly isValid = computed(() => this.errors().length === 0 && this.mandatorySlotsFilled());

  /** S3.4: only a pure ordering/gap problem can be auto-fixed by 'Fix order'. */
  readonly fixableOrderOnly = computed(
    () =>
      this.otherErrors().length === 0 &&
      (this.gapErrors().length > 0 || this.orderErrors().length > 0),
  );

  /** Mixed competitions have a single double slot (HD/DD), shown without a number. */
  slotLabel(index: number): string {
    return this.pairs().length === 1 ? this.labelPrefix() : `${this.labelPrefix()}${index + 1}`;
  }

  isOptional(index: number): boolean {
    return index >= this.mandatorySlots();
  }

  setPlayer1(index: number, id: string): void {
    const pair = this.pairs()[index];
    this.pairChange.emit({ index, pair: { ...pair, player1Id: id || null } });
  }

  setPlayer2(index: number, id: string): void {
    const pair = this.pairs()[index];
    this.pairChange.emit({ index, pair: { ...pair, player2Id: id || null } });
  }

  private mandatorySlotsFilled(): boolean {
    const pairs = this.pairs();
    for (let i = 0; i < this.mandatorySlots(); i++) {
      if (!isPairFilled(pairs[i])) {
        return false;
      }
    }
    return true;
  }

  private duplicateErrors(): Message[] {
    return this.pairs()
      .map((pair, i) =>
        pair.player1Id && pair.player1Id === pair.player2Id ? this.slotLabel(i) : null,
      )
      .filter((label): label is string => !!label)
      .map((label) => msg('rules.samePlayers', { label }));
  }

  private flattenIds(): (string | null)[] {
    return this.pairs().flatMap((p) => [p.player1Id, p.player2Id]);
  }

  private orderEntries(): { label: string; key: number[] }[] {
    return this.pairs()
      .map((pair, i) => ({ label: this.slotLabel(i), key: doubleRankingKey(this.players(), pair) }))
      .filter((e): e is { label: string; key: number[] } => e.key !== null);
  }

  private nameOf(id: string): string {
    return this.players().find((p) => p.id === id)?.name ?? id;
  }
}
