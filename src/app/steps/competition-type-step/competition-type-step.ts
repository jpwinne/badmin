import { Component, inject, signal } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { CompetitionType } from '../../models/player.model';
import { ImportPlan } from '../../services/import-plan';
import { MatchStateService } from '../../services/match-state.service';
import { PlayerStorageService } from '../../services/player-storage.service';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';
import { GenderIcon } from '../../shared/gender-icon/gender-icon';
import { ImportDialog } from './import-dialog/import-dialog';

/**
 * S1: select the type of competition match (men, woman or mixed), or import one
 * (S1.1 JSON, S1.2 today's match of the chosen type from badman.app).
 */
@Component({
  imports: [GenderIcon, ConfirmDialog, ImportDialog, TranslatePipe],
  selector: 'app-competition-type-step',
  styleUrl: './competition-type-step.css',
  templateUrl: './competition-type-step.html',
})
export class CompetitionTypeStep {
  private readonly matchState = inject(MatchStateService);
  private readonly playerStorage = inject(PlayerStorageService);

  readonly competitionType = this.matchState.competitionType;
  readonly homeTeam = this.matchState.homeTeam;
  readonly awayTeam = this.matchState.awayTeam;
  readonly confirmChangeOpen = signal(false);
  readonly importOpen = signal(false);
  readonly importSource = signal<'json' | 'badman'>('json');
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

  /** S1.1 JSON import, or S1.2 today's matches of the chosen type from badman.app. */
  openImport(source: 'json' | 'badman'): void {
    if (source === 'badman' && !this.competitionType()) return;
    this.importSource.set(source);
    this.importOpen.set(true);
  }

  /** S1.1: imported players also go to the library (by id), so they can be loaded again later. */
  onImported(plan: ImportPlan): void {
    [...plan.home.players, ...plan.away.players].forEach((p) => this.playerStorage.save(p));
    this.importOpen.set(false);
    this.matchState.importMatch(plan);
  }

  continue(): void {
    this.matchState.continueFromStep1();
  }

  hasExistingTeamData(): boolean {
    return this.homeTeam().players.length > 0 || this.awayTeam().players.length > 0;
  }
}
