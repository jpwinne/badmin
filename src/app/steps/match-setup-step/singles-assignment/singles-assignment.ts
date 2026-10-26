import { Component, computed, effect, input, output } from '@angular/core';
import { TeamPlayer } from '../../../models/player.model';
import {
  mandatorySlotCount,
  singleRankingKey,
  validateAscendingOrder,
  validateContiguousFill,
  validateUsageLimit,
} from '../../../services/ranking-rules';

/**
 * S3.1.2 / S3.2 / S3.3.2: assigns players to the (up to 4) single match slots
 * of a single gender, e.g. HE1-HE4 or DE1-DE4.
 */
@Component({
  imports: [],
  selector: 'app-singles-assignment',
  styleUrl: './singles-assignment.css',
  templateUrl: './singles-assignment.html',
})
export class SinglesAssignment {
  readonly players = input.required<TeamPlayer[]>();
  readonly slots = input.required<(string | null)[]>();
  readonly labelPrefix = input.required<string>();
  readonly slotChange = output<{ index: number; playerId: string | null }>();
  readonly validityChange = output<boolean>();

  constructor() {
    effect(() => this.validityChange.emit(this.isValid()));
  }

  readonly mandatorySlots = computed(() =>
    mandatorySlotCount(this.players().length, this.slots().length),
  );

  readonly errors = computed(() => [
    ...validateContiguousFill(this.slots().map((id) => !!id)),
    ...validateUsageLimit(this.slots(), 1, (id) => this.nameOf(id)),
    ...validateAscendingOrder(this.orderEntries()),
  ]);

  readonly isValid = computed(() => this.errors().length === 0 && this.mandatorySlotsFilled());

  slotLabel(index: number): string {
    return `${this.labelPrefix()}${index + 1}`;
  }

  isOptional(index: number): boolean {
    return index >= this.mandatorySlots();
  }

  setPlayer(index: number, id: string): void {
    this.slotChange.emit({ index, playerId: id || null });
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
