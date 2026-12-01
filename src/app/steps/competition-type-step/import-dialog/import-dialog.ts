import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Message, msg } from '../../../i18n/message';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { CompetitionType } from '../../../models/player.model';
import {
  dayEncountersRequest,
  fetchBadman,
  leaderDayEncountersRequest,
  teamEncountersRequest,
} from '../../../services/badman-api';
import {
  ImportData,
  ImportedEncounter,
  parseCompetitionData,
  parseCompetitionText,
} from '../../../services/competition-import';
import {
  buildImportPlan,
  competitionTypeOf,
  encounterMatchesFilter,
  encounterStatus,
  formatEncounterDate,
  ImportPlan,
} from '../../../services/import-plan';
import { GameLeader } from '../../../services/game-leaders';
import { CompetitionSelectionService } from '../../../services/competition-selection.service';
import { MatchDayService } from '../../../services/match-day.service';
import { GenderIcon } from '../../../shared/gender-icon/gender-icon';

/** One selectable encounter in the list. */
interface EncounterRow {
  id: string;
  date: string;
  home: string;
  away: string;
  division: string | null;
  /** S1.5: the game leader's name, when the data has one. */
  gameLeader: string | null;
  type: CompetitionType;
  status: Message;
}

const TYPE_ICON: Record<CompetitionType, 'male' | 'female' | 'mixed'> = {
  men: 'male',
  women: 'female',
  mixed: 'mixed',
};

/** S1.2: the last search text, so the user's own club is found again next time. */
const FILTER_STORAGE_KEY = 'badmin-import-filter';

/**
 * S1.1 / S1.2: popup to find team matches, either today's matches from
 * badman.app or pasted (or file) competition JSON, list them and import
 * exactly one of them.
 */
@Component({
  imports: [TranslatePipe, GenderIcon],
  selector: 'app-import-dialog',
  styleUrl: './import-dialog.css',
  templateUrl: './import-dialog.html',
})
export class ImportDialog {
  private readonly matchDay = inject(MatchDayService);
  private readonly competitions = inject(CompetitionSelectionService);
  /** S1.8: the matches of this day are loaded from badman.app. */
  readonly dayText = this.matchDay.dayText;
  readonly open = input(false);
  /** S1.1 pasted JSON (or a file), or S1.2 today's matches from badman.app. */
  readonly source = input<'json' | 'badman'>('json');
  /** S1.2: only today's matches of this competition type are loaded. */
  readonly competitionType = input<CompetitionType | null>(null);
  /** S1.5: only today's matches of this game leader are loaded (then the type is optional). */
  readonly gameLeader = input<GameLeader | null>(null);
  /** Shows a warning that the current setup will be replaced. */
  readonly hasExistingData = input(false);
  readonly imported = output<ImportPlan>();
  readonly cancelled = output<void>();

  readonly text = signal('');
  readonly data = signal<ImportData | null>(null);
  /** S1.2: the data comes from badman.app, so the teams' other matches can be loaded too. */
  readonly online = computed(() => this.source() === 'badman');
  /** S1.2: per encounter id, the season data of both its teams (badman.app). */
  readonly details = signal<ReadonlyMap<string, ImportData>>(new Map());
  readonly loadingDay = signal(false);
  /** S1.2: encounter ids whose teams are being loaded. */
  readonly pendingTeams = signal<ReadonlySet<string>>(new Set());
  readonly loadingTeams = computed(() => this.pendingTeams().has(this.selectedId() ?? ''));
  readonly selectedId = signal<string | null>(null);
  readonly errorMessage = signal<Message | null>(null);
  readonly filter = signal(readStoredFilter());
  readonly typeIcon = TYPE_ICON;
  /** Bumped on every new search, so answers of an older search are ignored. */
  private generation = 0;

  readonly rows = computed<EncounterRow[]>(() =>
    (this.data()?.encounters ?? []).map((e) => ({
      id: e.id,
      date: formatEncounterDate(e.date),
      home: e.home.name,
      away: e.away.name,
      division: [e.eventName, e.drawName].filter(Boolean).join(' · ') || null,
      gameLeader: e.gameLeader?.name ?? null,
      type: competitionTypeOf(e),
      status: this.statusMessage(e),
    })),
  );

  /** The rows matching the search text; the selected row always stays visible. */
  readonly visibleRows = computed<EncounterRow[]>(() => {
    const encounters = this.data()?.encounters ?? [];
    return this.rows().filter(
      (row, i) =>
        row.id === this.selectedId() || encounterMatchesFilter(encounters[i], this.filter()),
    );
  });

  /** What importing the selected encounter would give, shown before importing. */
  readonly plan = computed<ImportPlan | null>(() => {
    const id = this.selectedId();
    const data = (id && this.details().get(id)) || this.data();
    const encounter = data?.encounters.find((e) => e.id === id);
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
        untracked(() => {
          this.reset();
          if (this.online()) void this.findToday();
        });
      }
    });
  }

  setText(value: string): void {
    this.generation++;
    this.text.set(value);
    this.data.set(null);
    this.details.set(new Map());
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

  /**
   * S1.2: loads today's encounters of the chosen competition type from
   * badman.app; S1.5: with a game leader, all of that leader's encounters (the
   * chosen type is then not used).
   */
  async findToday(): Promise<void> {
    const type = this.competitionType();
    const leader = this.gameLeader();
    if (!type && !leader) return;
    this.setText('');
    const generation = this.generation;
    this.loadingDay.set(true);
    try {
      const selection = this.competitions.selection();
      const competitionIds = selection.all ? [] : selection.ids;
      const request = leader
        ? leaderDayEncountersRequest(this.matchDay.day(), leader.id)
        : dayEncountersRequest(this.matchDay.day(), type!, competitionIds);
      const answer = await fetchBadman(request);
      if (generation !== this.generation) return;
      const parsed = parseCompetitionData(answer);
      // S1.5: with a game leader, all his/her matches are listed, whatever the chosen type.
      const inChosenCompetitions = (e: ImportedEncounter) =>
        !competitionIds.length || (e.eventId !== null && competitionIds.includes(e.eventId));
      const encounters = leader
        ? parsed.encounters.filter(inChosenCompetitions)
        : parsed.encounters.filter((e) => competitionTypeOf(e) === type);
      const data = { ...parsed, encounters };
      this.data.set(data);
      const none = leader
        ? msg('import.errNoLeaderToday', { name: leader.name, date: this.dayText() })
        : msg('import.errNoToday', { date: this.dayText() });
      this.errorMessage.set(data.encounters.length ? null : none);
    } catch {
      if (generation === this.generation) this.errorMessage.set(msg('import.errNetwork'));
    } finally {
      if (generation === this.generation) this.loadingDay.set(false);
    }
  }

  setFilter(value: string): void {
    this.filter.set(value);
    try {
      localStorage.setItem(FILTER_STORAGE_KEY, value);
    } catch {
      // Storage full or blocked: the filter just is not remembered.
    }
  }

  select(id: string): void {
    this.selectedId.set(id);
    this.errorMessage.set(null);
    const encounter = this.data()?.encounters.find((e) => e.id === id);
    if (this.online() && encounter && !this.details().has(id) && !this.pendingTeams().has(id)) {
      void this.loadTeams(encounter);
    }
  }

  confirm(): void {
    const plan = this.plan();
    const encounter = this.data()?.encounters.find((e) => e.id === this.selectedId());
    if (!plan || !encounter) return;
    // S1.4: a badman import can be refreshed later (scores and played matches).
    this.imported.emit(this.online() ? { ...plan, badman: { encounterId: encounter.id } } : plan);
  }

  cancel(): void {
    this.cancelled.emit();
  }

  /**
   * S1.2: today's data only knows the teams' base players. The season of both
   * teams adds who played for them before (reserves) and their genders.
   */
  private async loadTeams(e: ImportedEncounter): Promise<void> {
    const teamIds = [e.home.id, e.away.id].filter((id): id is string => !!id);
    if (!teamIds.length) return;
    const generation = this.generation;
    this.pendingTeams.update((ids) => new Set(ids).add(e.id));
    try {
      const data = parseCompetitionData(await fetchBadman(teamEncountersRequest(teamIds)));
      if (generation === this.generation && data.encounters.some((x) => x.id === e.id)) {
        this.details.update((map) => new Map(map).set(e.id, data));
      }
    } catch {
      if (generation === this.generation && this.selectedId() === e.id) {
        this.errorMessage.set(msg('import.errTeams'));
      }
    } finally {
      this.pendingTeams.update((ids) => new Set([...ids].filter((id) => id !== e.id)));
    }
  }

  private lineUpMessage(plan: ImportPlan): Message {
    if (plan.home.setup && plan.away.setup) return msg('import.lineUpKnown');
    const known = plan.home.setup ? plan.home : plan.away.setup ? plan.away : null;
    return known ? msg('import.lineUpOne', { team: known.name }) : msg('import.lineUpUnknown');
  }

  private statusMessage(e: ImportedEncounter): Message {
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
    this.setText('');
    this.loadingDay.set(false);
    this.pendingTeams.set(new Set());
  }
}

function readStoredFilter(): string {
  try {
    return localStorage.getItem(FILTER_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}
