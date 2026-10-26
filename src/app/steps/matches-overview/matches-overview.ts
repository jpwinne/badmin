import { Component, computed, inject } from '@angular/core';
import { DoublePair, MixedPair, TeamState } from '../../models/match-state.model';
import { TeamPlayer } from '../../models/player.model';
import { MatchStateService } from '../../services/match-state.service';

interface MatchRow {
  label: string;
  home: string;
  away: string;
}

/** S6: read-only overview of all 8 labelled matches, combining both teams' setups. */
@Component({
  imports: [],
  selector: 'app-matches-overview',
  styleUrl: './matches-overview.css',
  templateUrl: './matches-overview.html',
})
export class MatchesOverview {
  private readonly matchState = inject(MatchStateService);

  readonly competitionType = this.matchState.competitionType;
  readonly homeTeam = this.matchState.homeTeam;
  readonly awayTeam = this.matchState.awayTeam;

  readonly rows = computed<MatchRow[]>(() => {
    const type = this.competitionType();
    const home = this.homeTeam();
    const away = this.awayTeam();
    if (type === 'men') {
      return this.genderRows('HD', 'HE', home, away, 'menDoubles', 'menSingles');
    }
    if (type === 'women') {
      return this.genderRows('DD', 'DE', home, away, 'womenDoubles', 'womenSingles');
    }
    if (type === 'mixed') {
      return this.mixedRows(home, away);
    }
    return [];
  });

  back(): void {
    this.matchState.goToStep(5);
  }

  private genderRows(
    doublePrefix: string,
    singlePrefix: string,
    home: TeamState,
    away: TeamState,
    doubleKey: 'menDoubles' | 'womenDoubles',
    singleKey: 'menSingles' | 'womenSingles',
  ): MatchRow[] {
    const doubles = home.setup[doubleKey].map((pair, i) => ({
      label: `${doublePrefix}${i + 1}`,
      home: this.pairText(pair, home.players),
      away: this.pairText(away.setup[doubleKey][i], away.players),
    }));
    const singles = home.setup[singleKey].map((id, i) => ({
      label: `${singlePrefix}${i + 1}`,
      home: this.singleText(id, home.players),
      away: this.singleText(away.setup[singleKey][i], away.players),
    }));
    return [...doubles, ...singles];
  }

  private mixedRows(home: TeamState, away: TeamState): MatchRow[] {
    const rows: MatchRow[] = [
      {
        label: 'HD',
        home: this.pairText(home.setup.menDoubles[0], home.players),
        away: this.pairText(away.setup.menDoubles[0], away.players),
      },
      {
        label: 'DD',
        home: this.pairText(home.setup.womenDoubles[0], home.players),
        away: this.pairText(away.setup.womenDoubles[0], away.players),
      },
    ];
    for (let i = 0; i < 2; i++) {
      rows.push({
        label: `HE${i + 1}`,
        home: this.singleText(home.setup.menSingles[i], home.players),
        away: this.singleText(away.setup.menSingles[i], away.players),
      });
    }
    for (let i = 0; i < 2; i++) {
      rows.push({
        label: `DE${i + 1}`,
        home: this.singleText(home.setup.womenSingles[i], home.players),
        away: this.singleText(away.setup.womenSingles[i], away.players),
      });
    }
    for (let i = 0; i < 2; i++) {
      rows.push({
        label: `MD${i + 1}`,
        home: this.mixedPairText(home.setup.mixedDoubles[i], home.players),
        away: this.mixedPairText(away.setup.mixedDoubles[i], away.players),
      });
    }
    return rows;
  }

  private pairText(pair: DoublePair | undefined, players: TeamPlayer[]): string {
    const p1 = players.find((p) => p.id === pair?.player1Id);
    const p2 = players.find((p) => p.id === pair?.player2Id);
    if (!p1 || !p2) {
      return 'forfeit';
    }
    return `${p1.name} (${p1.doubleRanking}) - ${p2.name} (${p2.doubleRanking})`;
  }

  private singleText(id: string | null | undefined, players: TeamPlayer[]): string {
    const p = players.find((pl) => pl.id === id);
    return p ? `${p.name} (${p.singleRanking})` : 'forfeit';
  }

  private mixedPairText(pair: MixedPair | undefined, players: TeamPlayer[]): string {
    const m = players.find((p) => p.id === pair?.maleId);
    const f = players.find((p) => p.id === pair?.femaleId);
    if (!m || !f) {
      return 'forfeit';
    }
    return `${m.name} (${m.mixedRanking}) - ${f.name} (${f.mixedRanking})`;
  }
}
