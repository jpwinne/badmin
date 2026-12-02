import { Injectable, signal } from '@angular/core';

const COMPETITIONS_KEY = 'badmin-competitions';

import {
  competitionsRequest,
  competitionYearsRequest,
  fetchBadman,
  latestSeasonOf,
  officialCompetitionsOf,
} from './badman-api';

/** Used only while nothing is stored. */
export const DEFAULT_COMPETITION_IDS = [
  'ef25fcfb-f860-415a-a4f4-e8dca7ea70cb',
  'bffb855c-74a4-4a60-aa1a-179682d93662',
];

export interface CompetitionSelection {
  /** True when the user ticked every competition of the season. */
  all: boolean;
  ids: string[];
  /** Names of `ids`, same order; empty while not known (the defaults, until fetched). */
  names: string[];
}

/** The chosen competitions (ids), remembered in local storage like the game leader. */
@Injectable({ providedIn: 'root' })
export class CompetitionSelectionService {
  private readonly selectionSignal = signal<CompetitionSelection>(readSelection());

  readonly selection = this.selectionSignal.asReadonly();

  constructor() {
    if (!this.selectionSignal().names.length && this.selectionSignal().ids.length) {
      void this.resolveNames();
    }
  }

  /** Looks the names of the selected ids up; kept in memory only, so defaults stay defaults. */
  private async resolveNames(): Promise<void> {
    try {
      const season = latestSeasonOf(await fetchBadman(competitionYearsRequest()));
      if (season === null) return;
      const options = officialCompetitionsOf(await fetchBadman(competitionsRequest(season)));
      const current = this.selectionSignal();
      const names = current.ids.map((id) => options.find((o) => o.id === id)?.name);
      if (names.every((n) => n !== undefined)) {
        this.selectionSignal.set({ ...current, names: names as string[] });
      }
    } catch {
      // Offline: the row shows the number instead of the names.
    }
  }

  /** Back to the default competitions; nothing stays stored. */
  resetToDefault(): void {
    this.selectionSignal.set({ all: false, ids: DEFAULT_COMPETITION_IDS, names: [] });
    try {
      localStorage.removeItem(COMPETITIONS_KEY);
    } catch {
      // Blocked storage: the in-memory default still applies.
    }
    void this.resolveNames();
  }

  set(selection: CompetitionSelection): void {
    this.selectionSignal.set(selection);
    try {
      localStorage.setItem(COMPETITIONS_KEY, JSON.stringify(selection));
    } catch {
      // Storage full or blocked: the choice just is not remembered.
    }
  }
}

function readSelection(): CompetitionSelection {
  try {
    const raw = localStorage.getItem(COMPETITIONS_KEY);
    if (raw !== null) {
      const value = JSON.parse(raw);
      if (Array.isArray(value?.ids) && value.ids.every((id: unknown) => typeof id === 'string')) {
        const names = Array.isArray(value.names) ? value.names : [];
        return {
          all: value.all === true,
          ids: value.ids,
          names:
            names.length === value.ids.length && names.every((n: unknown) => typeof n === 'string')
              ? names
              : [],
        };
      }
    }
  } catch {
    // Unreadable: fall back to the default.
  }
  return { all: false, ids: DEFAULT_COMPETITION_IDS, names: [] };
}
