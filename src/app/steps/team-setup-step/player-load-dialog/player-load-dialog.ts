import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { Message, msg } from '../../../i18n/message';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { CompetitionType, Gender, StoredPlayer, TeamPlayer } from '../../../models/player.model';
import { PlayerStorageService } from '../../../services/player-storage.service';
import { matchesAllWords } from '../../../services/text-search';

interface LoadRow {
  player: StoredPlayer;
  selected: boolean;
  needsInput: boolean;
  single: number | null;
  double: number | null;
  mixed: number | null;
}

const RANKING_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);

/**
 * Popup listing all stored players of a gender as a multiselect checkbox list
 * (S2.3.1 / S2.5.1). Players already on the team are hidden. Players missing
 * a ranking needed for the current competition type get inline dropdowns.
 * A search box filters the list by name (case and accents ignored); selected
 * players stay visible so a selection is never hidden.
 */
@Component({
  imports: [TranslatePipe],
  selector: 'app-player-load-dialog',
  styleUrl: './player-load-dialog.css',
  templateUrl: './player-load-dialog.html',
})
export class PlayerLoadDialog {
  private readonly playerStorage = inject(PlayerStorageService);

  readonly open = input(false);
  readonly gender = input.required<Gender>();
  readonly competitionType = input.required<CompetitionType | null>();
  readonly existingPlayers = input.required<TeamPlayer[]>();
  readonly added = output<StoredPlayer[]>();
  readonly cancelled = output<void>();

  readonly rankingOptions = RANKING_OPTIONS;
  readonly rows = signal<LoadRow[]>([]);
  readonly errorMessage = signal<Message | null>(null);
  readonly filter = signal('');
  readonly visibleRows = computed(() =>
    this.rows().filter((r) => r.selected || matchesAllWords([r.player.name], this.filter())),
  );

  constructor() {
    effect(() => {
      if (this.open()) {
        this.buildRows();
      }
    });
  }

  get isMixed(): boolean {
    return this.competitionType() === 'mixed';
  }

  label(row: LoadRow): string {
    const parts = [row.player.singleRanking, row.player.doubleRanking];
    if (this.isMixed && row.player.mixedRanking != null) {
      parts.push(row.player.mixedRanking);
    }
    return `${row.player.name} ${parts.map((p) => p ?? '?').join('/')}`;
  }

  toggle(id: string): void {
    this.rows.update((rows) =>
      rows.map((r) => (r.player.id === id ? { ...r, selected: !r.selected } : r)),
    );
  }

  setField(id: string, field: 'single' | 'double' | 'mixed', value: number): void {
    this.rows.update((rows) =>
      rows.map((r) => (r.player.id === id ? { ...r, [field]: value } : r)),
    );
  }

  add(): void {
    const selectedRows = this.rows().filter((r) => r.selected);
    if (!selectedRows.length) {
      this.errorMessage.set(msg('load.errSelect'));
      return;
    }
    const incomplete = selectedRows.find((r) => this.missingRanking(r));
    if (incomplete) {
      this.errorMessage.set(msg('load.errRankings', { name: incomplete.player.name }));
      return;
    }
    const players = selectedRows.map((r) => this.toStoredPlayer(r));
    players.forEach((p) => this.playerStorage.save(p));
    this.added.emit(players);
  }

  cancel(): void {
    this.cancelled.emit();
  }

  private missingRanking(row: LoadRow): boolean {
    return row.single == null || row.double == null || (this.isMixed && row.mixed == null);
  }

  private toStoredPlayer(row: LoadRow): StoredPlayer {
    return {
      id: row.player.id,
      name: row.player.name,
      gender: row.player.gender,
      singleRanking: row.single!,
      doubleRanking: row.double!,
      mixedRanking: this.isMixed ? row.mixed! : row.player.mixedRanking,
    };
  }

  private buildRows(): void {
    const existingIds = new Set(this.existingPlayers().map((p) => p.id));
    const stored = this.playerStorage.getAll(this.gender()).filter((p) => !existingIds.has(p.id));
    this.rows.set(
      stored.map((player) => ({
        player,
        selected: false,
        needsInput: this.isIncomplete(player),
        single: player.singleRanking ?? null,
        double: player.doubleRanking ?? null,
        mixed: player.mixedRanking ?? null,
      })),
    );
    this.errorMessage.set(null);
    this.filter.set('');
  }

  private isIncomplete(player: StoredPlayer): boolean {
    if (player.singleRanking == null || player.doubleRanking == null) {
      return true;
    }
    return this.isMixed && player.mixedRanking == null;
  }
}
