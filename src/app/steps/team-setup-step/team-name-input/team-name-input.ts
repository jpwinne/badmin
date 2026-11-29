import { Component, input, output } from '@angular/core';
import { TeamSide } from '../../../models/match-state.model';
import { TeamNamePipe, TranslatePipe } from '../../../i18n/translate.pipe';

/** S2.1: team name input, max length 64, prefilled with a default name. */
@Component({
  imports: [TranslatePipe, TeamNamePipe],
  selector: 'app-team-name-input',
  styleUrl: './team-name-input.css',
  templateUrl: './team-name-input.html',
})
export class TeamNameInput {
  /** Stored name; empty means "the default name", shown in the current language. */
  readonly name = input.required<string>();
  readonly side = input.required<TeamSide>();
  readonly nameChange = output<string>();

  onInput(value: string): void {
    this.nameChange.emit(value.slice(0, 64));
  }
}
