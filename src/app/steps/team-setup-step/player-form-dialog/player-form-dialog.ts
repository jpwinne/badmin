import { Component, effect, inject, input, output, signal } from '@angular/core';
import { TranslationKey } from '../../../i18n/message';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { CompetitionType, Gender, StoredPlayer, TeamPlayer } from '../../../models/player.model';
import { PlayerStorageService } from '../../../services/player-storage.service';
import { ConfirmDialog } from '../../../shared/confirm-dialog/confirm-dialog';

/** Result emitted when the player form is saved. */
export interface PlayerFormResult {
  player: StoredPlayer;
  editingId?: string;
}

const RANKING_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);

/**
 * Popup to create a new player or edit an existing team player (S2.2.1 / S2.4.1).
 * Saves the player into the local storage library under its id. A new player
 * with the name of a stored player (same gender) overwrites that entry after
 * confirmation, keeping its id; an edited player keeps its own id.
 */
@Component({
  imports: [ConfirmDialog, TranslatePipe],
  selector: 'app-player-form-dialog',
  styleUrl: './player-form-dialog.css',
  templateUrl: './player-form-dialog.html',
})
export class PlayerFormDialog {
  private readonly playerStorage = inject(PlayerStorageService);

  readonly open = input(false);
  readonly gender = input.required<Gender>();
  readonly competitionType = input.required<CompetitionType | null>();
  readonly editingPlayer = input<TeamPlayer | null>(null);
  readonly saved = output<PlayerFormResult>();
  readonly cancelled = output<void>();

  readonly rankingOptions = RANKING_OPTIONS;
  readonly nameValue = signal('');
  readonly singleRanking = signal<number | null>(null);
  readonly doubleRanking = signal<number | null>(null);
  readonly mixedRanking = signal<number | null>(null);
  readonly errorMessage = signal<TranslationKey | null>(null);
  readonly overwriteConfirmOpen = signal(false);

  private pendingPlayer: StoredPlayer | null = null;

  constructor() {
    effect(() => {
      if (this.open()) {
        this.resetForm();
      }
    });
  }

  get needsMixedRanking(): boolean {
    return this.competitionType() === 'mixed';
  }

  save(): void {
    const validationError = this.validate();
    if (validationError) {
      this.errorMessage.set(validationError);
      return;
    }
    const player = this.buildPlayer();
    const existing = this.editingPlayer()
      ? null
      : this.playerStorage.findByName(player.gender, player.name);
    if (existing) {
      this.pendingPlayer = { ...player, id: existing.id };
      this.overwriteConfirmOpen.set(true);
      return;
    }
    this.commitSave(player);
  }

  confirmOverwrite(): void {
    if (this.pendingPlayer) {
      this.commitSave(this.pendingPlayer);
    }
    this.overwriteConfirmOpen.set(false);
    this.pendingPlayer = null;
  }

  cancelOverwrite(): void {
    this.overwriteConfirmOpen.set(false);
    this.pendingPlayer = null;
  }

  cancel(): void {
    this.cancelled.emit();
  }

  private buildPlayer(): StoredPlayer {
    return {
      id: this.editingPlayer()?.id ?? crypto.randomUUID(),
      name: this.nameValue().trim(),
      gender: this.gender(),
      singleRanking: this.singleRanking()!,
      doubleRanking: this.doubleRanking()!,
      // Outside mixed games the mixed ranking is not asked, but a known one is kept.
      mixedRanking: this.needsMixedRanking
        ? this.mixedRanking()!
        : this.editingPlayer()?.mixedRanking,
    };
  }

  private commitSave(player: StoredPlayer): void {
    this.playerStorage.save(player);
    this.saved.emit({ player, editingId: this.editingPlayer()?.id });
  }

  private resetForm(): void {
    const editing = this.editingPlayer();
    this.nameValue.set(editing?.name ?? '');
    this.singleRanking.set(editing?.singleRanking ?? null);
    this.doubleRanking.set(editing?.doubleRanking ?? null);
    this.mixedRanking.set(editing?.mixedRanking ?? null);
    this.errorMessage.set(null);
    this.overwriteConfirmOpen.set(false);
  }

  private validate(): TranslationKey | null {
    const name = this.nameValue().trim();
    if (!name) {
      return 'form.errNameRequired';
    }
    if (name.length > 32) {
      return 'form.errNameLength';
    }
    if (this.singleRanking() == null) {
      return 'form.errSingle';
    }
    if (this.doubleRanking() == null) {
      return 'form.errDouble';
    }
    if (this.needsMixedRanking && this.mixedRanking() == null) {
      return 'form.errMixed';
    }
    return null;
  }
}
