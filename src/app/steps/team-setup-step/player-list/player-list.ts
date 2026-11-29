import { Component, input, output } from '@angular/core';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { CompetitionType, TeamPlayer } from '../../../models/player.model';

/**
 * S2.6: shows the current roster of one gender, allowing removal (trash icon,
 * only removes from this match, not from the stored library) and editing.
 */
@Component({
  imports: [TranslatePipe],
  selector: 'app-player-list',
  styleUrl: './player-list.css',
  templateUrl: './player-list.html',
})
export class PlayerList {
  readonly players = input.required<TeamPlayer[]>();
  readonly title = input.required<string>();
  readonly competitionType = input.required<CompetitionType | null>();
  readonly edit = output<string>();
  readonly remove = output<string>();

  label(player: TeamPlayer): string {
    const parts: (number | string)[] = [player.singleRanking ?? '?', player.doubleRanking ?? '?'];
    if (this.competitionType() === 'mixed') {
      parts.push(player.mixedRanking ?? '?');
    }
    return `${player.name} (${parts.join('/')})`;
  }
}
