import { Component, input, output, signal } from '@angular/core';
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

  /**
   * S2.1.1: text in the field while it has focus. Without it, clearing the field stores an
   * empty name, which is shown as the default name again, so the last letter could not be erased.
   * Null when not focused: then the stored (or default) name is shown.
   */
  protected readonly draft = signal<string | null>(null);

  onFocus(value: string): void {
    this.draft.set(value);
  }

  onInput(value: string): void {
    const name = value.slice(0, 64);
    this.draft.set(name);
    this.nameChange.emit(name);
  }

  onBlur(): void {
    this.draft.set(null);
  }
}
