import { Component, computed, inject, input, output } from '@angular/core';
import { TranslatePipe } from '../i18n/translate.pipe';
import { CompetitionType } from '../models/player.model';
import { GameLeaderService } from '../services/game-leader.service';
import { LeaderMatch, LeaderMatchesService } from '../services/leader-matches.service';
import { MatchDayService } from '../services/match-day.service';
import { MatchSwitchService } from '../services/match-switch.service';
import { ParkedMatchesService } from '../services/parked-matches.service';
import { GenderIcon } from '../shared/gender-icon/gender-icon';

const TYPE_ICON: Record<CompetitionType, 'male' | 'female' | 'mixed'> = {
  men: 'male',
  women: 'female',
  mixed: 'mixed',
};

/** S1.7: popup listing today's matches of the game leader, to switch to another one. */
@Component({
  imports: [TranslatePipe, GenderIcon],
  selector: 'app-switch-game-dialog',
  styleUrl: './switch-game-dialog.css',
  templateUrl: './switch-game-dialog.html',
})
export class SwitchGameDialog {
  private readonly matchSwitch = inject(MatchSwitchService);
  private readonly parked = inject(ParkedMatchesService);

  readonly open = input(false);
  readonly closed = output<void>();

  readonly leader = inject(GameLeaderService).leader;
  readonly dayText = inject(MatchDayService).dayText;
  readonly switching = this.matchSwitch.switching;
  readonly error = this.matchSwitch.error;
  readonly typeIcon = TYPE_ICON;

  private readonly leaderMatches = inject(LeaderMatchesService).matches;

  /** Each match with its state: the current one, one opened before (parked) or a new one. */
  readonly options = computed(() => {
    this.open(); // re-read the parking each time the popup opens
    const current = this.matchSwitch.currentId();
    return this.leaderMatches().map((match) => ({
      match,
      status:
        match.id === current
          ? ('switch.current' as const)
          : this.parked.has(match.id)
            ? ('switch.kept' as const)
            : ('switch.new' as const),
    }));
  });

  readonly wouldLoseCurrent = computed(() => {
    this.open();
    return this.matchSwitch.wouldLoseCurrent();
  });

  async choose(match: LeaderMatch): Promise<void> {
    if (await this.matchSwitch.switchTo(match)) this.closed.emit();
  }

  cancel(): void {
    if (!this.switching()) this.closed.emit();
  }
}
