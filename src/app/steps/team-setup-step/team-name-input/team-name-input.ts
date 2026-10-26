import { Component, input, output } from '@angular/core';

/** S2.1: team name input, max length 64, prefilled with a default name. */
@Component({
  imports: [],
  selector: 'app-team-name-input',
  styleUrl: './team-name-input.css',
  templateUrl: './team-name-input.html',
})
export class TeamNameInput {
  readonly name = input.required<string>();
  readonly nameChange = output<string>();

  onInput(value: string): void {
    this.nameChange.emit(value.slice(0, 64));
  }
}
