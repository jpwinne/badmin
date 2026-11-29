import { Component, computed, effect, input, output } from '@angular/core';
import { TeamPlayer } from '../../../models/player.model';
import { Message, msg } from '../../../i18n/message';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import {
  mandatorySlotCount,
  singleRankingKey,
  validateAscendingOrder,
  validateContiguousFill,
  sortByRankThenName,
  validateUsageLimit,
} from '../../../services/ranking-rules';

/**
 * S3.1.2 / S3.2 / S3.3.2: assigns players to the (up to 4) single match slots
 * of a single gender, e.g. HE1-HE4 or DE1-DE4.
 */
@Component({
  imports: [TranslatePipe],
  selector: 'app-singles-assignment',
  styleUrl: './singles-assignment.css',
  templateUrl: './singles-assignment.html',
})
export class SinglesAssignment {
  readonly players = input.required<TeamPlayer[]>();
  readonly slots = input.required<(string | null)[]>();

  /** Dropdown order: best single ranking first, then name (case insensitive). */
  readonly sortedPlayers = computed(() => sortByRankThenName(this.players(), 'singleRanking'));
  readonly labelPrefix = input.required<string>();
  readonly slotChange = output<{ index: number; playerId: string | null }>();
  readonly validityChange = output<boolean>();
  readonly fixableChange = output<boolean>();

  constructor() {
    effect(() => this.validityChange.emit(this.isValid()));
    effect(() => this.fixableChange.emit(this.fixableOrderOnly()));
  }

  readonly mandatorySlots = computed(() =>
    mandatorySlotCount(this.players().length, this.slots().length),
  );

  private readonly gapErrors = computed(() =>
    validateContiguousFill(this.slots().map((id) => !!id)),
  );
  private readonly orderErrors = computed(() => validateAscendingOrder(this.orderEntries()));
  private readonly otherErrors = computed(() =>
    validateUsageLimit(this.slots(), 1, (id) => this.nameOf(id)),
  );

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
    return `${this.labelPrefix()}${index + 1}`;
  }

  isOptional(index: number): boolean {
    return index >= this.mandatorySlots();
  }

  setPlayer(index: number, id: string): void {
    this.slotChange.emit({ index, playerId: id || null });
  }

  getNonSelectedInOtherSlotPlayers(selectedPlayerForThisSlot: string | null): TeamPlayer[] {
    let currentSlots = this.slots();
    return this.sortedPlayers().filter(
      (p) => p.id == selectedPlayerForThisSlot || currentSlots.indexOf(p.id) == -1,
    );
  }

  private mandatorySlotsFilled(): boolean {
    const slots = this.slots();
    for (let i = 0; i < this.mandatorySlots(); i++) {
      if (!slots[i]) {
        return false;
      }
    }
    return true;
  }

  private orderEntries(): { label: string; key: number[] }[] {
    return this.slots()
      .map((id, i) => ({ label: this.slotLabel(i), key: singleRankingKey(this.players(), id) }))
      .filter((e): e is { label: string; key: number[] } => e.key !== null);
  }

  private nameOf(id: string): string {
    return this.players().find((p) => p.id === id)?.name ?? id;
  }
}
