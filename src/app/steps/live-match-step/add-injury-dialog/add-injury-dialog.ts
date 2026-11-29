import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { TeamSide } from '../../../models/match-state.model';
import { MatchStateService } from '../../../services/match-state.service';

/** S8.3.1: popup to record a new player injury (home/away, then a non-injured player of that team). */
@Component({
  imports: [TranslatePipe],
  selector: 'app-add-injury-dialog',
  styleUrl: './add-injury-dialog.css',
  templateUrl: './add-injury-dialog.html',
})
export class AddInjuryDialog {
  private readonly matchState = inject(MatchStateService);

  readonly open = input(false);
  readonly closed = output<void>();

  readonly side = signal<TeamSide>('home');
  readonly selectedPlayerId = signal<string | null>(null);

  private readonly injuries = computed(() => this.matchState.liveSnapshot().injuries);

  readonly availablePlayers = computed(() => {
    const roster = this.matchState.live().rosters[this.side()];
    const injuredIds = new Set(
      this.injuries()
        .filter((i) => i.side === this.side())
        .map((i) => i.playerId),
    );
    return roster.filter((p) => !injuredIds.has(p.id));
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        this.side.set('home');
        this.selectedPlayerId.set(null);
      }
    });
  }

  selectSide(side: TeamSide): void {
    this.side.set(side);
    this.selectedPlayerId.set(null);
  }

  confirm(): void {
    const playerId = this.selectedPlayerId();
    if (!playerId) {
      return;
    }
    this.matchState.addInjury(this.side(), playerId);
    this.closed.emit();
  }

  cancel(): void {
    this.closed.emit();
  }
}
