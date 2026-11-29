import { Component, computed, effect, input, output } from '@angular/core';
import { MixedPair } from '../../../models/match-state.model';
import { TeamPlayer } from '../../../models/player.model';
import { Message, msg } from '../../../i18n/message';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import {
  isMixedPairFilled,
  mixedRankingKey,
  validateAscendingOrder,
  validateContiguousFill,
  sortByRankThenName,
  validateUsageLimit,
} from '../../../services/ranking-rules';

/** S3.3.3: assigns players to the 2 mixed double slots (MD1, MD2). */
@Component({
  imports: [TranslatePipe],
  selector: 'app-mixed-doubles-assignment',
  styleUrl: './mixed-doubles-assignment.css',
  templateUrl: './mixed-doubles-assignment.html',
})
export class MixedDoublesAssignment {
  readonly males = input.required<TeamPlayer[]>();
  readonly females = input.required<TeamPlayer[]>();
  readonly pairs = input.required<MixedPair[]>();

  /** Dropdown order: best mixed ranking first, then name (case insensitive). */
  readonly sortedMales = computed(() => sortByRankThenName(this.males(), 'mixedRanking'));
  readonly sortedFemales = computed(() => sortByRankThenName(this.females(), 'mixedRanking'));
  readonly pairChange = output<{ index: number; pair: MixedPair }>();
  readonly validityChange = output<boolean>();
  readonly fixableChange = output<boolean>();

  constructor() {
    effect(() => this.validityChange.emit(this.isValid()));
    effect(() => this.fixableChange.emit(this.fixableOrderOnly()));
  }

  readonly mandatorySlots = computed(() =>
    Math.min(this.males().length, this.females().length, this.pairs().length),
  );

  private readonly gapErrors = computed(() =>
    validateContiguousFill(this.pairs().map(isMixedPairFilled)),
  );
  private readonly orderErrors = computed(() => validateAscendingOrder(this.orderEntries()));
  private readonly otherErrors = computed(() => this.playerUsageErrors());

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

  slotLabel(index: number): string {
    return `MD${index + 1}`;
  }

  isOptional(index: number): boolean {
    return index >= this.mandatorySlots();
  }

  setMale(index: number, id: string): void {
    const pair = this.pairs()[index];
    this.pairChange.emit({ index, pair: { ...pair, maleId: id || null } });
  }

  setFemale(index: number, id: string): void {
    const pair = this.pairs()[index];
    this.pairChange.emit({ index, pair: { ...pair, femaleId: id || null } });
  }

  private mandatorySlotsFilled(): boolean {
    const pairs = this.pairs();
    for (let i = 0; i < this.mandatorySlots(); i++) {
      if (!isMixedPairFilled(pairs[i])) {
        return false;
      }
    }
    return true;
  }

  /** S3.3.3: each player may play at most one of the 2 mixed games. */
  private playerUsageErrors(): Message[] {
    const maleIds = this.pairs().map((p) => p.maleId);
    const femaleIds = this.pairs().map((p) => p.femaleId);
    return [
      ...validateUsageLimit(maleIds, 1, (id) => this.nameOf(id)),
      ...validateUsageLimit(femaleIds, 1, (id) => this.nameOf(id)),
    ];
  }

  private nameOf(id: string): string {
    return [...this.males(), ...this.females()].find((p) => p.id === id)?.name ?? id;
  }

  private orderEntries(): { label: string; key: number[] }[] {
    return this.pairs()
      .map((pair, i) => ({
        label: this.slotLabel(i),
        key: mixedRankingKey([...this.males(), ...this.females()], pair),
      }))
      .filter((e): e is { label: string; key: number[] } => e.key !== null);
  }
}
