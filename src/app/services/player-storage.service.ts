import { Injectable } from '@angular/core';
import { Gender, StoredPlayer } from '../models/player.model';

/**
 * Manages the persistent player library in local storage, keyed as
 * `${gender}-${name}` (S2.2.1 / S2.3.1 / S2.4.1 / S2.5.1).
 */
@Injectable({ providedIn: 'root' })
export class PlayerStorageService {
  private storageKey(gender: Gender, name: string): string {
    return `${gender}-${name}`;
  }

  /** Returns all stored players of a given gender, sorted alphabetically. */
  getAll(gender: Gender): StoredPlayer[] {
    const prefix = `${gender}-`;
    const players: StoredPlayer[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) {
        continue;
      }
      const player = this.parse(key);
      if (player) {
        players.push(player);
      }
    }
    return players.sort((a, b) => a.name.localeCompare(b.name));
  }

  exists(gender: Gender, name: string): boolean {
    return localStorage.getItem(this.storageKey(gender, name)) !== null;
  }

  get(gender: Gender, name: string): StoredPlayer | null {
    return this.parse(this.storageKey(gender, name));
  }

  /** Saves (or overwrites) a player in the library (S2.2.1). */
  save(player: StoredPlayer): void {
    localStorage.setItem(this.storageKey(player.gender, player.name), JSON.stringify(player));
  }

  private parse(key: string): StoredPlayer | null {
    const raw = localStorage.getItem(key);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as StoredPlayer;
    } catch {
      return null;
    }
  }
}
