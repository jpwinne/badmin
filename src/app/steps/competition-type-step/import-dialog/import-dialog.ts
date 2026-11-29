import { Component, computed, effect, input, output, signal } from '@angular/core';
import { Message, msg } from '../../../i18n/message';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { CompetitionType } from '../../../models/player.model';
import { ImportData, parseCompetitionText } from '../../../services/competition-import';
import {
  buildImportPlan,
  competitionTypeOf,
  encounterStatus,
  formatEncounterDate,
  ImportPlan,
} from '../../../services/import-plan';
import { GenderIcon } from '../../../shared/gender-icon/gender-icon';

/** One selectable encounter in the list. */
interface EncounterRow {
  id: string;
  date: string;
  home: string;
  away: string;
  drawName: string | null;
  type: CompetitionType;
  status: Message;
}

const TYPE_ICON: Record<CompetitionType, 'male' | 'female' | 'mixed'> = {
  men: 'male',
  women: 'female',
  mixed: 'mixed',
};

/**
 * S1.1: popup to paste (or load from a file) competition JSON, list the team
 * matches found in it and import exactly one of them.
 */
@Component({
  imports: [TranslatePipe, GenderIcon],
  selector: 'app-import-dialog',
  styleUrl: './import-dialog.css',
  templateUrl: './import-dialog.html',
})
export class ImportDialog {
  readonly open = input(false);
  /** Shows a warning that the current setup will be replaced. */
  readonly hasExistingData = input(false);
  readonly imported = output<ImportPlan>();
  readonly cancelled = output<void>();

  readonly text = signal('');
  readonly data = signal<ImportData | null>(null);
  readonly selectedId = signal<string | null>(null);
  readonly errorMessage = signal<Message | null>(null);
  readonly typeIcon = TYPE_ICON;

  readonly rows = computed<EncounterRow[]>(() =>
    (this.data()?.encounters ?? []).map((e) => ({
      id: e.id,
      date: formatEncounterDate(e.date),
      home: e.home.name,
      away: e.away.name,
      drawName: e.drawName,
      type: competitionTypeOf(e),
      status: this.statusMessage(e),
    })),
  );

  /** What importing the selected encounter would give, shown before importing. */
  readonly plan = computed<ImportPlan | null>(() => {
    const data = this.data();
    const encounter = data?.encounters.find((e) => e.id === this.selectedId());
    return data && encounter ? buildImportPlan(data, encounter) : null;
  });

  readonly planSummary = computed<Message[]>(() => {
    const plan = this.plan();
    if (!plan) return [];
    const lines = [
      msg('import.players', { home: plan.home.players.length, away: plan.away.players.length }),
      this.lineUpMessage(plan),
    ];
    if (plan.skippedPlayers) lines.push(msg('import.skipped', { count: plan.skippedPlayers }));
    return lines;
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        this.reset();
      }
    });
  }

  setText(value: string): void {
    this.text.set(value);
    this.data.set(null);
    this.selectedId.set(null);
    this.errorMessage.set(null);
  }

  /** Reads a chosen file into the text box and analyses it right away. */
  loadFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    file
      .text()
      .then((content) => {
        this.setText(content);
        this.analyse();
      })
      .catch(() => this.errorMessage.set(msg('import.errFile')));
  }

  analyse(): void {
    const data = parseCompetitionText(this.text());
    this.selectedId.set(null);
    if (!data) {
      this.data.set(null);
      this.errorMessage.set(msg('import.errNoJson'));
      return;
    }
    this.data.set(data);
    this.errorMessage.set(data.encounters.length ? null : msg('import.errNoMatches'));
  }

  select(id: string): void {
    this.selectedId.set(id);
  }

  confirm(): void {
    const plan = this.plan();
    if (plan) {
      this.imported.emit(plan);
    }
  }

  cancel(): void {
    this.cancelled.emit();
  }

  private lineUpMessage(plan: ImportPlan): Message {
    if (plan.home.setup && plan.away.setup) return msg('import.lineUpKnown');
    const known = plan.home.setup ? plan.home : plan.away.setup ? plan.away : null;
    return known ? msg('import.lineUpOne', { team: known.name }) : msg('import.lineUpUnknown');
  }

  private statusMessage(e: ImportData['encounters'][number]): Message {
    const status = encounterStatus(e);
    if (status.kind === 'planned') {
      const sides = ([1, 2] as const).filter((side) =>
        e.games.some((g) => g.players.some((p) => p.team === side)),
      );
      if (sides.length !== 1) return msg('import.planned');
      const team = sides[0] === 1 ? e.home.name : e.away.name;
      return msg('import.plannedLineUp', { team });
    }
    if (status.kind === 'partial') return msg('import.partial', { count: status.playedGames });
    return msg('import.played', { home: e.homeScore ?? '?', away: e.awayScore ?? '?' });
  }

  private reset(): void {
    this.text.set('');
    this.data.set(null);
    this.selectedId.set(null);
    this.errorMessage.set(null);
  }
}
