import { Injectable, signal } from '@angular/core';
import { GameLeader } from './game-leaders';

/** Stored apart from the match state, like the language: it stays from one match day to the next. */
const GAME_LEADER_KEY = 'badmin-game-leader';

/** S1.5: the chosen game leader (wedstrijdleider), or null. */
@Injectable({ providedIn: 'root' })
export class GameLeaderService {
  private readonly leaderSignal = signal<GameLeader | null>(readLeader());

  readonly leader = this.leaderSignal.asReadonly();

  set(leader: GameLeader | null): void {
    this.leaderSignal.set(leader);
    try {
      if (leader) localStorage.setItem(GAME_LEADER_KEY, JSON.stringify(leader));
      else localStorage.removeItem(GAME_LEADER_KEY);
    } catch {
      // Storage full or blocked: the choice just is not remembered.
    }
  }
}

function readLeader(): GameLeader | null {
  try {
    const value = JSON.parse(localStorage.getItem(GAME_LEADER_KEY) ?? 'null');
    return typeof value?.id === 'string' && typeof value?.name === 'string'
      ? { id: value.id, name: value.name }
      : null;
  } catch {
    return null;
  }
}
