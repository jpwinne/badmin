import { Injectable, signal } from '@angular/core';

/** Stored apart from the match state, like the language: it is a view choice, not match data. */
const HIDE_SCORES_KEY = 'badmin-hide-scores';

/** S1.3: whether the imported set scores are hidden (the "hide scores" checkbox). */
@Injectable({ providedIn: 'root' })
export class ScoreDisplayService {
  private readonly hiddenSignal = signal(readHidden());

  readonly hidden = this.hiddenSignal.asReadonly();

  setHidden(hidden: boolean): void {
    this.hiddenSignal.set(hidden);
    try {
      localStorage.setItem(HIDE_SCORES_KEY, String(hidden));
    } catch {
      // Storage full or blocked: the choice just is not remembered.
    }
  }
}

function readHidden(): boolean {
  try {
    return localStorage.getItem(HIDE_SCORES_KEY) === 'true';
  } catch {
    return false;
  }
}
