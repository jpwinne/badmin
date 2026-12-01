import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { CompetitionSelection } from '../../../services/competition-selection.service';
import { Message, msg } from '../../../i18n/message';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import {
  competitionsRequest,
  competitionYearsRequest,
  CompetitionOption,
  fetchBadman,
  latestSeasonOf,
  officialCompetitionsOf,
} from '../../../services/badman-api';

/** Popup listing the official competitions of the latest season, to tick one or more. */
@Component({
  imports: [TranslatePipe],
  selector: 'app-competitions-dialog',
  styleUrl: './competitions-dialog.css',
  templateUrl: './competitions-dialog.html',
})
export class CompetitionsDialog {
  readonly open = input(false);
  /** Ids that start ticked. */
  readonly selected = input<string[]>([]);
  readonly confirmed = output<CompetitionSelection>();
  readonly cancelled = output<void>();

  readonly options = signal<CompetitionOption[]>([]);
  readonly checked = signal<ReadonlySet<string>>(new Set());
  readonly loading = signal(false);
  readonly errorMessage = signal<Message | null>(null);
  readonly allChecked = computed(
    () => this.options().length > 0 && this.checked().size === this.options().length,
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
    this.errorMessage.set(null);
    this.loading.set(true);
    try {
      const season = latestSeasonOf(await fetchBadman(competitionYearsRequest()));
      if (season === null) throw new Error('no seasons');
      const options = officialCompetitionsOf(await fetchBadman(competitionsRequest(season)));
      if (generation !== this.generation) return;
      this.options.set(options);
      const known = new Set(options.map((o) => o.id));
      this.checked.set(new Set(this.selected().filter((id) => known.has(id))));
      if (!options.length) this.errorMessage.set(msg('competitions.none', { season }));
    } catch {
      if (generation === this.generation) this.errorMessage.set(msg('import.errNetwork'));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  toggle(id: string): void {
    const next = new Set(this.checked());
    if (!next.delete(id)) next.add(id);
    this.checked.set(next);
  }

  toggleAll(): void {
    this.checked.set(this.allChecked() ? new Set() : new Set(this.options().map((o) => o.id)));
  }

  confirm(): void {
    const chosen = this.options().filter((o) => this.checked().has(o.id));
    this.confirmed.emit({
      all: this.allChecked(),
      ids: chosen.map((o) => o.id),
      names: chosen.map((o) => o.name),
    });
  }

  cancel(): void {
    this.generation++;
    this.cancelled.emit();
  }
}
