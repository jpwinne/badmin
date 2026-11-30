import { Component, computed, DestroyRef, ElementRef, inject, signal } from '@angular/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { previousStep } from './services/back-navigation';
import { MatchStateService } from './services/match-state.service';
import { ScoreDisplayService } from './services/score-display.service';
import { BadmanRefreshService } from './services/badman-refresh.service';
import { GameLeaderService } from './services/game-leader.service';
import { LeaderMatchesService } from './services/leader-matches.service';
import { SwitchGameDialog } from './switch-game-dialog/switch-game-dialog';
import { I18nService, Language, LANGUAGES } from './i18n/i18n.service';
import { TranslatePipe } from './i18n/translate.pipe';
import { ConfirmDialog } from './shared/confirm-dialog/confirm-dialog';
import { CompetitionTypeStep } from './steps/competition-type-step/competition-type-step';
import { LiveMatchStep } from './steps/live-match-step/live-match-step';
import { MatchSetupStep } from './steps/match-setup-step/match-setup-step';
import { MatchesCorrected } from './steps/matches-corrected/matches-corrected';
import { MatchesOverview } from './steps/matches-overview/matches-overview';
import { PlayOrderStep } from './steps/play-order-step/play-order-step';
import { TeamSetupStep } from './steps/team-setup-step/team-setup-step';

/**
 * Application shell: shows the wizard step matching S1-S8, the global reset
 * action, and the warning when the setup is changed while a match is in play.
 */
@Component({
  imports: [
    CompetitionTypeStep,
    TeamSetupStep,
    MatchSetupStep,
    MatchesOverview,
    MatchesCorrected,
    PlayOrderStep,
    LiveMatchStep,
    ConfirmDialog,
    SwitchGameDialog,
    TranslatePipe,
  ],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly matchState = inject(MatchStateService);
  private readonly i18n = inject(I18nService);

  /** Language switch in the header, so it is available on every page. */
  readonly languages = LANGUAGES;
  readonly language = this.i18n.language;

  readonly step = this.matchState.step;
  readonly resetConfirmOpen = signal(false);
  private readonly scoreDisplay = inject(ScoreDisplayService);
  private readonly badmanRefresh = inject(BadmanRefreshService);
  /** S1.3 / S1.4: the score bar sits on top of the screens that show the matches (S6, S8). */
  private readonly scoreScreen = computed(() => this.step() === 6 || this.step() === 9);
  /** S1.3: "hide scores" is offered on S8 only, when there are imported set scores. S6 never shows scores. */
  readonly showScoreToggle = computed(
    () => this.step() === 9 && this.matchState.scores().length > 0,
  );
  readonly scoresHidden = this.scoreDisplay.hidden;
  /** S1.4: "refresh from badman" is offered for a match imported from badman.app. */
  readonly showRefresh = computed(() => this.scoreScreen() && this.badmanRefresh.available());
  readonly refreshing = this.badmanRefresh.refreshing;
  readonly refreshResult = this.badmanRefresh.result;
  private readonly gameLeader = inject(GameLeaderService).leader;
  private readonly leaderMatches = inject(LeaderMatchesService).matches;
  /** S1.7: shown when the chosen game leader leads more than one match today. */
  readonly canSwitchGame = computed(() => !!this.gameLeader() && this.leaderMatches().length > 1);
  readonly switchOpen = signal(false);
  readonly matchInPlay = this.matchState.matchInPlay;
  readonly actionCount = computed(() => this.matchState.live().actions.length);
  readonly setupChangePending = this.matchState.setupChangePending;
  readonly setupRevision = this.matchState.setupRevision;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    if (Capacitor.isNativePlatform()) {
      this.listenToBackButton();
    }
  }

  setScoresHidden(hidden: boolean): void {
    this.scoreDisplay.setHidden(hidden);
  }

  refreshFromBadman(): void {
    void this.badmanRefresh.refresh();
  }

  /**
   * Android hardware back button. Without a handler it closes the app, because the
   * wizard has no browser history. It closes the topmost popup first, then goes to the
   * previous step (like the on-screen Back button); on S1 it moves the app to the background.
   */
  handleBackButton(): void {
    const backdrops = this.host.nativeElement.querySelectorAll<HTMLElement>('.dialog-backdrop');
    if (backdrops.length > 0) {
      // Every popup cancels when its backdrop is clicked.
      backdrops[backdrops.length - 1].click();
      return;
    }
    const previous = previousStep(this.step());
    if (previous === null) {
      void CapacitorApp.minimizeApp();
    } else {
      this.matchState.goToStep(previous);
    }
  }

  private listenToBackButton(): void {
    let handle: PluginListenerHandle | undefined;
    void CapacitorApp.addListener('backButton', () => this.handleBackButton()).then((h) => {
      handle = h;
    });
    inject(DestroyRef).onDestroy(() => void handle?.remove());
  }

  setLanguage(language: Language): void {
    this.i18n.setLanguage(language);
  }

  backToMatch(): void {
    this.matchState.goToStep(9);
  }

  confirmSetupChange(): void {
    this.matchState.confirmSetupChange();
  }

  cancelSetupChange(): void {
    this.matchState.cancelSetupChange();
  }

  openResetConfirm(): void {
    this.resetConfirmOpen.set(true);
  }

  confirmReset(): void {
    this.matchState.resetAll();
    this.resetConfirmOpen.set(false);
  }

  cancelReset(): void {
    this.resetConfirmOpen.set(false);
  }
}
