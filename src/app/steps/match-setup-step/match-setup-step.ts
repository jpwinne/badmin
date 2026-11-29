import { Component, computed, inject, input, signal } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { DoublePair, MixedPair } from '../../models/match-state.model';
import { MatchStateService } from '../../services/match-state.service';
import {
  fixDoublesOrder,
  fixMixedDoublesOrder,
  fixSinglesOrder,
} from '../../services/ranking-rules';
import {
  femalePlayers as femalePlayersOf,
  malePlayers as malePlayersOf,
} from '../../services/team-rules';
import { DoublesAssignment } from './doubles-assignment/doubles-assignment';
import { MixedDoublesAssignment } from './mixed-doubles-assignment/mixed-doubles-assignment';
import { SinglesAssignment } from './singles-assignment/singles-assignment';

export type TeamSide = 'home' | 'away';
type DoublesCategory = 'menDoubles' | 'womenDoubles';
type SinglesCategory = 'menSingles' | 'womenSingles';

/** S3 / S5: assign the team's own players to the labelled match slots (HD1, HE1, ...). */
@Component({
  imports: [DoublesAssignment, SinglesAssignment, MixedDoublesAssignment, TranslatePipe],
  selector: 'app-match-setup-step',
  styleUrl: './match-setup-step.css',
  templateUrl: './match-setup-step.html',
})
export class MatchSetupStep {
  private readonly matchState = inject(MatchStateService);

  readonly side = input.required<TeamSide>();
  readonly stepLabel = computed(() => (this.side() === 'home' ? 'S3' : 'S5'));

  readonly competitionType = this.matchState.competitionType;
  readonly team = computed(() =>
    this.side() === 'home' ? this.matchState.homeTeam() : this.matchState.awayTeam(),
  );
  readonly malePlayers = computed(() => malePlayersOf(this.team().players));
  readonly femalePlayers = computed(() => femalePlayersOf(this.team().players));

  readonly showMen = computed(() => this.competitionType() === 'men');
  readonly showWomen = computed(() => this.competitionType() === 'women');
  readonly showMixed = computed(() => this.competitionType() === 'mixed');

  readonly mixedMenDoubles = computed(() => this.team().setup.menDoubles.slice(0, 1));
  readonly mixedWomenDoubles = computed(() => this.team().setup.womenDoubles.slice(0, 1));
  readonly mixedMenSingles = computed(() => this.team().setup.menSingles.slice(0, 2));
  readonly mixedWomenSingles = computed(() => this.team().setup.womenSingles.slice(0, 2));

  private readonly validity = signal<Record<string, boolean>>({});
  private readonly fixable = signal<Record<string, boolean>>({});

  readonly canComplete = computed(() => {
    const v = this.validity();
    return this.activeSectionKeys().every((k) => v[k] === true);
  });

  /** S3.4: show 'Fix order' when at least one active section has only an ordering/gap error. */
  readonly canFixOrder = computed(() => {
    const f = this.fixable();
    return this.activeSectionKeys().some((k) => f[k] === true);
  });

  onValidity(key: string, valid: boolean): void {
    this.validity.update((v) => ({ ...v, [key]: valid }));
  }

  onFixable(key: string, fixable: boolean): void {
    this.fixable.update((f) => ({ ...f, [key]: fixable }));
  }

  onDoublePair(category: DoublesCategory, event: { index: number; pair: DoublePair }): void {
    this.matchState.setDoublePair(this.side(), category, event.index, event.pair);
  }

  onSingle(category: SinglesCategory, event: { index: number; playerId: string | null }): void {
    this.matchState.setSingle(this.side(), category, event.index, event.playerId);
  }

  onMixedPair(event: { index: number; pair: MixedPair }): void {
    this.matchState.setMixedPair(this.side(), event.index, event.pair);
  }

  /** S3.4 "Fix order": re-sorts every section whose only errors are ordering/gap issues. */
  fixOrder(): void {
    const f = this.fixable();
    const setup = this.team().setup;
    const side = this.side();
    if (f['menDoubles']) {
      this.matchState.setDoublesOrder(
        side,
        'menDoubles',
        fixDoublesOrder(this.malePlayers(), setup.menDoubles),
      );
    }
    if (f['womenDoubles']) {
      this.matchState.setDoublesOrder(
        side,
        'womenDoubles',
        fixDoublesOrder(this.femalePlayers(), setup.womenDoubles),
      );
    }
    if (f['menSingles']) {
      this.matchState.setSinglesOrder(
        side,
        'menSingles',
        fixSinglesOrder(this.malePlayers(), setup.menSingles),
      );
    }
    if (f['womenSingles']) {
      this.matchState.setSinglesOrder(
        side,
        'womenSingles',
        fixSinglesOrder(this.femalePlayers(), setup.womenSingles),
      );
    }
    if (f['mixedDoubles']) {
      const allPlayers = [...this.malePlayers(), ...this.femalePlayers()];
      this.matchState.setMixedDoublesOrder(
        side,
        fixMixedDoublesOrder(allPlayers, setup.mixedDoubles),
      );
    }
  }

  back(): void {
    this.matchState.goToStep(this.side() === 'home' ? 2 : 4);
  }

  complete(): void {
    if (!this.canComplete()) {
      return;
    }
    if (this.side() === 'home') {
      this.matchState.completeHomeSetup();
    } else {
      this.matchState.completeAwaySetup();
    }
  }

  private activeSectionKeys(): string[] {
    const type = this.competitionType();
    if (type === 'men') {
      return ['menDoubles', 'menSingles'];
    }
    if (type === 'women') {
      return ['womenDoubles', 'womenSingles'];
    }
    if (type === 'mixed') {
      return ['menDoubles', 'womenDoubles', 'menSingles', 'womenSingles', 'mixedDoubles'];
    }
    return [];
  }
}
