import { Component, computed, inject, signal } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { CompetitionType } from '../../models/player.model';
import { GameLeaderService } from '../../services/game-leader.service';
import { LeaderMatch, LeaderMatchesService } from '../../services/leader-matches.service';
import { dayKey } from '../../services/match-day';
import { MatchDayService } from '../../services/match-day.service';
import { ParkedMatchesService } from '../../services/parked-matches.service';
import { MatchSwitchService } from '../../services/match-switch.service';
import { GameLeader } from '../../services/game-leaders';
import { ImportPlan } from '../../services/import-plan';
import { MatchStateService } from '../../services/match-state.service';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';
import { GenderIcon } from '../../shared/gender-icon/gender-icon';
import { TranslationKey } from '../../i18n/message';
import { GameLeaderDialog } from './game-leader-dialog/game-leader-dialog';
import { ImportDialog } from './import-dialog/import-dialog';
import { CompetitionsDialog } from './competitions-dialog/competitions-dialog';
import {
  CompetitionSelection,
  CompetitionSelectionService,
} from '../../services/competition-selection.service';

const TYPE_ICON: Record<CompetitionType, 'male' | 'female' | 'mixed'> = {
  men: 'male',
  women: 'female',
  mixed: 'mixed',
};

/**
 * S1: select the type of competition match (men, woman or mixed), or import one
 * (S1.1 JSON, S1.2 today's match of the chosen type from badman.app, S1.5
 * or of the chosen game leader).
 */
@Component({
  imports: [GenderIcon, ConfirmDialog, ImportDialog, GameLeaderDialog, CompetitionsDialog, TranslatePipe],
  selector: 'app-competition-type-step',
  styleUrl: './competition-type-step.css',
  templateUrl: './competition-type-step.html',
})
export class CompetitionTypeStep {
  private readonly matchState = inject(MatchStateService);
  private readonly matchSwitch = inject(MatchSwitchService);
  private readonly gameLeaders = inject(GameLeaderService);

  readonly competitionType = this.matchState.competitionType;
  readonly homeTeam = this.matchState.homeTeam;
  readonly awayTeam = this.matchState.awayTeam;
  readonly confirmChangeOpen = signal(false);
  readonly importOpen = signal(false);
  readonly importSource = signal<'json' | 'badman'>('json');
  /** S1.8: the match day (date picker); today whenever the app is loaded. */
  private readonly matchDay = inject(MatchDayService);
  readonly dayValue = computed(() => dayKey(this.matchDay.day()));
  readonly dayText = this.matchDay.dayText;
  /** S1.5: the chosen game leader (remembered between match days). */
  readonly gameLeader = this.gameLeaders.leader;
  readonly leaderDialogOpen = signal(false);
  readonly competitionsDialogOpen = signal(false);
  private readonly competitions = inject(CompetitionSelectionService);
  readonly competitionSelection = this.competitions.selection;
  /** The names when at most 2 competitions are chosen (and known), else null: show the count. */
  readonly competitionNames = computed(() => {
    const { ids, names } = this.competitionSelection();
    return ids.length > 0 && ids.length <= 2 && names.length === ids.length
      ? names
          .map((n) => n.replace(/\s*\d{4}-\d{4}$/, '').replace(/\s*competitie\b\s*/gi, ' ').trim())
          .join(', ')
      : null;
  });

  chooseCompetitions(selection: CompetitionSelection): void {
    this.competitions.set(selection);
    this.competitionsDialogOpen.set(false);
  }
  /** S1.2: badman.app is only asked for one type (or, S1.5, one leader), never everything. */
  readonly canImportBadman = computed(() => !!this.competitionType() || !!this.gameLeader());

  /** S1.5: today's matches of the chosen game leader, loaded as soon as one is chosen. */
  private readonly leaderMatchesService = inject(LeaderMatchesService);
  private readonly parked = inject(ParkedMatchesService);
  readonly leaderMatches = this.leaderMatchesService.matches;
  readonly leaderMatchesLoading = this.leaderMatchesService.loading;
  readonly leaderMatchesFailed = this.leaderMatchesService.failed;
  readonly opening = this.matchSwitch.switching;
  readonly openError = this.matchSwitch.error;
  readonly typeIcon = TYPE_ICON;
  /** S1.7: a match not imported from badman.app cannot be parked: opening another replaces it. */
  readonly openReplacesCurrent = computed(
    () => !this.matchState.state().badman && this.hasExistingTeamData(),
  );
  private readonly chosenMatchId = signal<string | null>(null);

  /** The chosen match of the leader; the first one until another is chosen. */
  readonly selectedMatch = computed<LeaderMatch | null>(() => {
    const matches = this.leaderMatches();
    return matches.find((m) => m.id === this.chosenMatchId()) ?? matches[0] ?? null;
  });

  /** Per match: the active one, one opened before (parked) or a new one. */
  readonly leaderMatchRows = computed(() => {
    const current = this.matchState.state().badman?.encounterId;
    return this.leaderMatches().map((match) => ({
      match,
      status: (match.id === current
        ? 'switch.current'
        : this.parked.has(match.id)
          ? 'switch.kept'
          : 'switch.new') as TranslationKey,
    }));
  });
  private pendingType: CompetitionType | null = null;
  private pendingReset = false;

  select(type: CompetitionType): void {
    if (this.competitionType() === type) {
      return;
    }
    if (this.hasExistingTeamData()) {
      this.pendingType = type;
      this.pendingReset = false;
      this.confirmChangeOpen.set(true);
    } else {
      this.matchState.setCompetitionType(type);
    }
  }

  confirmChange(): void {
    if (this.pendingReset) {
      this.matchState.setCompetitionType(null);
    } else if (this.pendingType) {
      this.matchState.setCompetitionType(this.pendingType);
    }
    this.pendingType = null;
    this.pendingReset = false;
    this.confirmChangeOpen.set(false);
  }

  cancelChange(): void {
    this.pendingType = null;
    this.pendingReset = false;
    this.confirmChangeOpen.set(false);
  }

  /** S1.1 JSON import, or S1.2 today's matches of the chosen type from badman.app. */
  openImport(source: 'json' | 'badman'): void {
    if (source === 'badman' && !this.canImportBadman()) return;
    this.importSource.set(source);
    this.importOpen.set(true);
  }

  setDay(value: string): void {
    this.chosenMatchId.set(null);
    this.matchDay.setFromKey(value);
  }

  selectMatch(id: string): void {
    this.chosenMatchId.set(id);
  }

  /** S1.5: opens the chosen match of the leader (see MatchSwitchService.open). */
  openSelectedMatch(): void {
    const match = this.selectedMatch();
    if (match) void this.matchSwitch.open(match);
  }

  reloadLeaderMatches(): void {
    void this.leaderMatchesService.reload();
  }

  chooseGameLeader(leader: GameLeader | null): void {
    this.chosenMatchId.set(null);
    this.gameLeaders.set(leader);
    this.leaderDialogOpen.set(false);
  }

  /**
   * S1.1: imported players also go to the library (by id). S1.7: an active
   * badman match is parked, not erased, when another badman match is imported.
   */
  onImported(plan: ImportPlan): void {
    this.importOpen.set(false);
    this.matchSwitch.importPlan(plan);
  }

  /** Back to the default search: no type, today, the default competitions and no game leader. */
  resetSearch(): void {
    this.chosenMatchId.set(null);
    this.matchDay.resetToToday();
    this.competitions.resetToDefault();
    this.gameLeaders.set(null);
    if (!this.competitionType()) return;
    // Clearing the type erases the rosters: ask first when there are any.
    if (this.hasExistingTeamData()) {
      this.pendingReset = true;
      this.confirmChangeOpen.set(true);
    } else {
      this.matchState.setCompetitionType(null);
    }
  }

  continue(): void {
    this.matchState.continueFromStep1();
  }

  hasExistingTeamData(): boolean {
    return this.homeTeam().players.length > 0 || this.awayTeam().players.length > 0;
  }
}
