import { Injectable } from '@angular/core';
import { MatchState } from '../models/match-state.model';

/** One key per parked match, next to the active one in 'badmin-match-state'. */
const PARKED_KEY_PREFIX = 'badmin-match-state:';

/**
 * S1.7: a game leader follows 2 or 3 matches at a time. The active match is
 * the normal match state; the others are parked here, each under the id of its
 * badman.app encounter, with everything recorded (injuries, played matches...).
 */
@Injectable({ providedIn: 'root' })
export class ParkedMatchesService {
  /** Parks a badman match (others have no id to find them back by). */
  park(state: MatchState): void {
    const id = state.badman?.encounterId;
    if (!id) return;
    try {
      localStorage.setItem(PARKED_KEY_PREFIX + id, JSON.stringify(state));
    } catch {
      // Storage full or blocked: the match cannot be kept.
    }
  }

  has(encounterId: string): boolean {
    return localStorage.getItem(PARKED_KEY_PREFIX + encounterId) !== null;
  }

  /** The parked match, removed from the parking (it becomes the active match), or null. */
  take(encounterId: string): MatchState | null {
    const raw = localStorage.getItem(PARKED_KEY_PREFIX + encounterId);
    localStorage.removeItem(PARKED_KEY_PREFIX + encounterId);
    try {
      return raw ? (JSON.parse(raw) as MatchState) : null;
    } catch {
      return null;
    }
  }

  /** Drops the parked matches that are not among `keepIds` (e.g. matches of earlier days). */
  prune(keepIds: string[]): void {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(PARKED_KEY_PREFIX)) keys.push(key);
    }
    keys
      .filter((key) => !keepIds.includes(key.slice(PARKED_KEY_PREFIX.length)))
      .forEach((key) => localStorage.removeItem(key));
  }
}
