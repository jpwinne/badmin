import { Component, effect, inject, input, output, signal } from '@angular/core';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { MatchCategory, TeamSide } from '../../../models/match-state.model';
import { MatchStateService } from '../../../services/match-state.service';

/** One other incomplete couple that this slot could be joined with. */
export interface JoinCoupleOption {
  index: number;
  label: string;
  survivorId: string;
}

/** S8.3.2.2 "join couple": merges this slot's left-over player with another incomplete couple's. */
@Component({
  imports: [TranslatePipe],
  selector: 'app-join-couple-dialog',
  styleUrl: './join-couple-dialog.css',
  templateUrl: './join-couple-dialog.html',
})
export class JoinCoupleDialog {
  private readonly matchState = inject(MatchStateService);

  readonly open = input(false);
  readonly side = input.required<TeamSide>();
  readonly category =
    input.required<Extract<MatchCategory, 'menDoubles' | 'womenDoubles' | 'mixedDoubles'>>();
  readonly sourceIndex = input.required<number>();
  readonly sourceLabel = input.required<string>();
  readonly options = input.required<JoinCoupleOption[]>();
  readonly closed = output<void>();

  readonly selectedIndex = signal<number | null>(null);

  constructor() {
    effect(() => {
      if (this.open()) {
        this.selectedIndex.set(null);
      }
    });
  }

  confirm(): void {
    const other = this.selectedIndex();
    if (other == null) {
      return;
    }
    this.matchState.joinCouple(this.side(), this.category(), this.sourceIndex(), other);
    this.closed.emit();
  }

  cancel(): void {
    this.closed.emit();
  }
}
