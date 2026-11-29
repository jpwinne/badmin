import { Component, inject, signal } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { CompetitionType } from '../../models/player.model';
import { MatchStateService } from '../../services/match-state.service';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';
import { GenderIcon } from '../../shared/gender-icon/gender-icon';

/** S1: select the type of competition match (men, woman or mixed). */
@Component({
  imports: [GenderIcon, ConfirmDialog, TranslatePipe],
  selector: 'app-competition-type-step',
  styleUrl: './competition-type-step.css',
  templateUrl: './competition-type-step.html',
})
export class CompetitionTypeStep {
  private readonly matchState = inject(MatchStateService);

  readonly competitionType = this.matchState.competitionType;
  readonly homeTeam = this.matchState.homeTeam;
  readonly awayTeam = this.matchState.awayTeam;
  readonly confirmChangeOpen = signal(false);
  private pendingType: CompetitionType | null = null;

  select(type: CompetitionType): void {
    if (this.competitionType() === type) {
      return;
    }
    if (this.hasExistingTeamData()) {
      this.pendingType = type;
      this.confirmChangeOpen.set(true);
    } else {
      this.matchState.setCompetitionType(type);
    }
  }

  confirmChange(): void {
    if (this.pendingType) {
      this.matchState.setCompetitionType(this.pendingType);
    }
    this.pendingType = null;
    this.confirmChangeOpen.set(false);
  }

  cancelChange(): void {
    this.pendingType = null;
    this.confirmChangeOpen.set(false);
  }

  continue(): void {
    this.matchState.continueFromStep1();
  }

  private hasExistingTeamData(): boolean {
    return this.homeTeam().players.length > 0 || this.awayTeam().players.length > 0;
  }
}
