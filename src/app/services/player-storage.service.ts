import { Injectable } from '@angular/core';
import { Gender, StoredPlayer } from '../models/player.model';

/** Every library entry is stored as `badmin-player-<id>`; ids are unique per player. */
export const PLAYER_KEY_PREFIX = 'badmin-player-';

/** Key of the match state, read once to keep team player ids when migrating old entries. */
const MATCH_STATE_KEY = 'badmin-match-state';

/** Old library keys (`male-<name>` / `female-<name>`) from before the player ids. */
const LEGACY_KEY = /^(male|female)-/;

function parsePlayer(raw: string | null): StoredPlayer | null {
  if (!raw) {
    return null;
  }
  try {
    const player = JSON.parse(raw) as StoredPlayer;
    return player && typeof player.name === 'string' ? player : null;
  } catch {
    return null;
  }
}

/** `${gender}-${name}` -> team player id, so migrated library entries keep the ids already used in the teams. */
function teamPlayerIds(): Map<string, string> {
  const ids = new Map<string, string>();
  try {
    const state = JSON.parse(localStorage.getItem(MATCH_STATE_KEY) ?? '{}');
    for (const team of [state?.homeTeam, state?.awayTeam]) {
      for (const p of team?.players ?? []) {
        ids.set(`${p.gender}-${p.name}`, p.id);
      }
    }
  } catch {
    // No (valid) match state: new ids are generated.
  }
  return ids;
}

/**
 * Manages the persistent player library in local storage (S2.2.1 / S2.3.1 /
 * S2.4.1 / S2.5.1). Each player is keyed by its unique id, see `StoredPlayer`.
 */
@Injectable({ providedIn: 'root' })
export class PlayerStorageService {
  constructor() {
    this.migrateLegacyKeys();
  }

  /** Returns all stored players of a given gender, sorted alphabetically. */
  getAll(gender: Gender): StoredPlayer[] {
    return this.allPlayers()
      .filter((p) => p.gender === gender)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  get(id: string): StoredPlayer | null {
    return parsePlayer(localStorage.getItem(PLAYER_KEY_PREFIX + id));
  }

  /** A stored player with this gender and (case-insensitive) name, if any (S2.2.1 overwrite check). */
  findByName(gender: Gender, name: string): StoredPlayer | null {
    const wanted = name.trim().toLowerCase();
    return (
      this.allPlayers().find((p) => p.gender === gender && p.name.toLowerCase() === wanted) ?? null
    );
  }

  /** Saves (or overwrites) a player in the library under its id (S2.2.1 / S1.1). */
  save(player: StoredPlayer): void {
    localStorage.setItem(PLAYER_KEY_PREFIX + player.id, JSON.stringify(player));
  }

  private allPlayers(): StoredPlayer[] {
    const players: StoredPlayer[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(PLAYER_KEY_PREFIX)) {
        const player = parsePlayer(localStorage.getItem(key));
        if (player) {
          players.push({ ...player, id: key.slice(PLAYER_KEY_PREFIX.length) });
        }
      }
    }
    return players;
  }

  /** Moves entries of the old `male-<name>` / `female-<name>` library to id based keys. */
  private migrateLegacyKeys(): void {
    const legacyKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && LEGACY_KEY.test(key)) {
        legacyKeys.push(key);
      }
    }
    if (!legacyKeys.length) {
      return;
    }
    const knownIds = teamPlayerIds();
    for (const key of legacyKeys) {
      const player = parsePlayer(localStorage.getItem(key));
      if (player?.gender) {
        const id = knownIds.get(`${player.gender}-${player.name}`) ?? crypto.randomUUID();
        this.save({ ...player, id });
        localStorage.removeItem(key);
      }
    }
  }
}
