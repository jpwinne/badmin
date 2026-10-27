import { Component, inject } from '@angular/core';
import { MatchStateService } from '../../services/match-state.service';

/** Temporary placeholder for S7 'Started match', to be implemented in a later phase. */
@Component({
  imports: [],
  selector: 'app-match-play-placeholder',
  styleUrl: './match-play-placeholder.css',
  templateUrl: './match-play-placeholder.html',
})
export class MatchPlayPlaceholder {
  private readonly matchState = inject(MatchStateService);

  back(): void {
    this.matchState.goToStep(6);
  }
}
