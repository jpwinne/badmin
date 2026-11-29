import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { Message, msg } from '../../../i18n/message';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { dayGameLeadersRequest, fetchBadman } from '../../../services/badman-api';
import { parseCompetitionData } from '../../../services/competition-import';
import {
  GameLeader,
  gameLeaderMatchesFilter,
  GameLeaderOption,
  gameLeadersOf,
} from '../../../services/game-leaders';

/**
 * S1.5: popup to choose the game leader (wedstrijdleider) from the leaders of
 * today's matches on badman.app; the badman import then shows only his/her matches.
 */
@Component({
  imports: [TranslatePipe],
  selector: 'app-game-leader-dialog',
  styleUrl: './game-leader-dialog.css',
  templateUrl: './game-leader-dialog.html',
})
export class GameLeaderDialog {
  readonly open = input(false);
  readonly chosen = output<GameLeader>();
  readonly cancelled = output<void>();

  readonly options = signal<GameLeaderOption[]>([]);
  readonly loading = signal(false);
  readonly errorMessage = signal<Message | null>(null);
  readonly filter = signal('');
  readonly visibleOptions = computed(() =>
    this.options().filter((o) => gameLeaderMatchesFilter(o, this.filter())),
  );
  /** Bumped on every load, so an answer for a closed or reopened popup is ignored. */
  private generation = 0;

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const generation = ++this.generation;
    this.options.set([]);
    this.filter.set('');
    this.errorMessage.set(null);
    this.loading.set(true);
    try {
      const data = parseCompetitionData(await fetchBadman(dayGameLeadersRequest(new Date())));
      if (generation !== this.generation) return;
      const options = gameLeadersOf(data.encounters);
      this.options.set(options);
      if (!options.length) this.errorMessage.set(msg('leader.none'));
    } catch {
      if (generation === this.generation) this.errorMessage.set(msg('import.errNetwork'));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  choose(option: GameLeaderOption): void {
    this.chosen.emit({ id: option.id, name: option.name });
  }

  cancel(): void {
    this.generation++;
    this.cancelled.emit();
  }
}
