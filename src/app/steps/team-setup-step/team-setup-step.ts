import { Component, computed, inject, input, signal } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { Gender, StoredPlayer, TeamPlayer } from '../../models/player.model';
import { MatchStateService } from '../../services/match-state.service';
import {
  femalePlayers as femalePlayersOf,
  getTeamSizeRules,
  malePlayers as malePlayersOf,
  validateTeamRoster,
} from '../../services/team-rules';
import { GenderIcon } from '../../shared/gender-icon/gender-icon';
import { PlayerFormDialog, PlayerFormResult } from './player-form-dialog/player-form-dialog';
import { PlayerList } from './player-list/player-list';
import { PlayerLoadDialog } from './player-load-dialog/player-load-dialog';
import { TeamNameInput } from './team-name-input/team-name-input';

export type TeamSide = 'home' | 'away';

/** S2 / S4: build up a team's name and player roster. */
@Component({
  imports: [
    TeamNameInput,
    PlayerFormDialog,
    PlayerLoadDialog,
    PlayerList,
    GenderIcon,
    TranslatePipe,
  ],
  selector: 'app-team-setup-step',
  styleUrl: './team-setup-step.css',
  templateUrl: './team-setup-step.html',
})
export class TeamSetupStep {
  private readonly matchState = inject(MatchStateService);

  readonly side = input.required<TeamSide>();
  readonly stepLabel = computed(() => (this.side() === 'home' ? 'S2' : 'S4'));

  readonly competitionType = this.matchState.competitionType;
  readonly team = computed(() =>
    this.side() === 'home' ? this.matchState.homeTeam() : this.matchState.awayTeam(),
  );
  readonly malePlayers = computed(() => malePlayersOf(this.team().players));
  readonly femalePlayers = computed(() => femalePlayersOf(this.team().players));

  readonly showMale = computed(() => this.competitionType() !== 'women');
  readonly showFemale = computed(() => this.competitionType() !== 'men');
  readonly maleAtMax = computed(() => this.isGenderAtMax('male'));
  readonly femaleAtMax = computed(() => this.isGenderAtMax('female'));

  readonly validationErrors = computed(() => {
    const type = this.competitionType();
    return type ? validateTeamRoster(type, this.team().players) : [];
  });

  readonly formDialogOpen = signal(false);
  readonly formDialogGender = signal<Gender>('male');
  readonly editingPlayer = signal<TeamPlayer | null>(null);
  readonly loadDialogOpen = signal(false);
  readonly loadDialogGender = signal<Gender>('male');

  setName(name: string): void {
    this.matchState.setTeamName(this.side(), name);
  }

  openAddPlayer(gender: Gender): void {
    this.formDialogGender.set(gender);
    this.editingPlayer.set(null);
    this.formDialogOpen.set(true);
  }

  openEditPlayer(id: string): void {
    const player = this.team().players.find((p) => p.id === id);
    if (!player) {
      return;
    }
    this.formDialogGender.set(player.gender);
    this.editingPlayer.set(player);
    this.formDialogOpen.set(true);
  }

  onPlayerSaved(result: PlayerFormResult): void {
    if (result.editingId) {
      this.matchState.updatePlayer(this.side(), result.editingId, result.player);
    } else {
      this.matchState.addPlayer(this.side(), result.player);
    }
    this.formDialogOpen.set(false);
  }

  openLoadDialog(gender: Gender): void {
    this.loadDialogGender.set(gender);
    this.loadDialogOpen.set(true);
  }

  onPlayersLoaded(players: StoredPlayer[]): void {
    players.forEach((p) => this.matchState.addPlayer(this.side(), p));
    this.loadDialogOpen.set(false);
  }

  removePlayer(id: string): void {
    this.matchState.removePlayer(this.side(), id);
  }

  back(): void {
    this.matchState.goToStep(this.side() === 'home' ? 1 : 3);
  }

  complete(): void {
    if (this.validationErrors().length) {
      return;
    }
    if (this.side() === 'home') {
      this.matchState.completeHomePlayers();
    } else {
      this.matchState.completeAwayPlayers();
    }
  }

  private isGenderAtMax(gender: Gender): boolean {
    const type = this.competitionType();
    if (!type) {
      return false;
    }
    const rules = getTeamSizeRules(type);
    const max = gender === 'male' ? rules.maxMale : rules.maxFemale;
    const count = gender === 'male' ? this.malePlayers().length : this.femalePlayers().length;
    return count >= max;
  }
}
