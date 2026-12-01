import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { LiveMatchStep } from '../steps/live-match-step/live-match-step';
import { PlayOrderStep } from '../steps/play-order-step/play-order-step';
import { parseCompetitionData } from './competition-import';
import { buildImportPlan } from './import-plan';
import { MatchStateService } from './match-state.service';

/**
 * S7 / S8: the proposed play order of an imported, not yet played badman encounter
 * (De Nekker 3H - Royal Antwerp 2H, 2026-12-01). HD1 and HD2 are identical (S6.1), so the away
 * setup is corrected. S7 proposes HD1 HD4 HD2 HD3 HE1 HE2 HE3 HE4 and S8 must show the same.
 */

const EXPECTED = 'HD1 HD4 HD2 HD3 HE1 HE2 HE3 HE4';

const P = {
  inf: ['1bfbc2c3-2bc8-4934-afe9-97096a18166d', 'Infant Jesus Ignatius', 8, 6, 12],
  adi: ['961e90fc-625c-40f2-a932-3f48b20ba12c', 'Aditya Sarin', 9, 7, 12],
  jdj: ['00d6d17f-886e-455e-9f69-c28db4f16679', 'Jonas De Jong', 9, 8, 10],
  sven: ['17685754-3162-4636-8e19-140b1ff309b4', 'Sven Agneessens', 10, 8, 10],
  frank: ['0ae52a16-d4e7-491d-8da1-c28ab3bb64de', 'Frank Peeters', 12, 11, 11],
  jv: ['46b23f4c-cfd3-4e98-a44b-a92f8ccc2d84', 'Jens Verwilligen', 8, 6, 8],
  akk: ['87deb01d-166f-4950-b8e0-88d27abb8d1c', 'Ajit Kumar Kalgi', 8, 6, 8],
  ak: ['21a72dc9-ae4a-4a9c-8b55-8280c477562f', 'Alex Klink', 8, 6, 8],
  kvl: ['5f058f8d-261c-4375-aa97-df293df23e3a', 'Koen Van Loon', 9, 7, 8],
} as const;
type Key = keyof typeof P;

const gp = (key: Key, team: number, player: number) => {
  const [id, fullName, single, double, mix] = P[key];
  return { id, fullName, team, player, single, double, mix };
};

/** A game with only its line-up, or (played) a 21-10 21-10 win for the home side. */
function game(order: number, gameType: 'D' | 'S', home: Key[], away: Key[], played = false) {
  return {
    id: `game-${order}`,
    gameType,
    winner: played ? 1 : null,
    order,
    set1Team1: played ? 21 : null,
    set1Team2: played ? 10 : null,
    set2Team1: played ? 21 : null,
    set2Team2: played ? 10 : null,
    set3Team1: null,
    set3Team2: null,
    players: [...home.map((k, i) => gp(k, 1, i + 1)), ...away.map((k, i) => gp(k, 2, i + 1))],
  };
}

const roster = (keys: Key[]) =>
  keys.map((k) => ({
    id: P[k][0],
    fullName: P[k][1],
    gender: 'M',
    rankingLastPlaces: [{ single: P[k][2], double: P[k][3], mix: P[k][4] }],
  }));

/** The badman answer (shape of `data.encounterCompetitions.rows`). */
const badmanAnswer = (played: boolean) => ({
  data: {
    encounterCompetitions: {
      rows: [
        {
          id: 'bc30528f-e9d4-421d-be50-ed4a2e8a5a9d',
          date: '2026-12-01T19:00:00.000Z',
          homeScore: 0,
          awayScore: 0,
          home: {
            id: 'a57adb32-83a1-4f52-9271-23b84cbcfbcb',
            name: 'De Nekker 3H',
            type: 'M',
            players: roster(['jdj', 'adi']),
          },
          away: {
            id: 'e5eb8522-b6e6-43d7-8be8-c6deea7c377e',
            name: 'Royal Antwerp 2H',
            type: 'M',
            players: roster(['ak', 'jv', 'akk']),
          },
          games: [
            game(1, 'D', ['inf', 'adi'], ['jv', 'akk'], played),
            game(2, 'D', ['inf', 'adi'], ['jv', 'akk']),
            game(3, 'D', ['jdj', 'sven'], ['ak', 'kvl']),
            game(4, 'D', ['jdj', 'sven'], ['ak', 'kvl']),
            game(5, 'S', ['inf'], ['jv']),
            game(6, 'S', ['adi'], ['akk']),
            game(7, 'S', ['jdj'], ['ak']),
            game(8, 'S', ['frank'], ['kvl']),
          ],
          drawCompetition: {
            id: '7cce7d05-dee2-4eb8-b3c2-5b35de7497cc',
            name: '4e Provinciale - C',
            subEventCompetition: { id: '21b655de', eventType: 'M' },
          },
          gameLeader: { id: P.frank[0], fullName: P.frank[1] },
        },
      ],
    },
  },
});

function importAnswer(played: boolean): MatchStateService {
  localStorage.clear();
  TestBed.configureTestingModule({});
  const service = TestBed.inject(MatchStateService);
  const data = parseCompetitionData(JSON.parse(JSON.stringify(badmanAnswer(played))));
  service.importMatch(buildImportPlan(data, data.encounters[0]));
  return service;
}

describe('proposed play order of an imported encounter (S7 / S8)', () => {
  describe('not played yet', () => {
    beforeEach(() => {
      const service = importAnswer(false);
      service.goToStep(8);
      service.startMatch();
    });

    it('S7 proposes HD1 HD4 HD2 HD3 HE1 HE2 HE3 HE4', () => {
      const step = TestBed.createComponent(PlayOrderStep).componentInstance;
      expect(
        step
          .rows()
          .map((r) => r.label)
          .join(' '),
      ).toBe(EXPECTED);
      expect(step.proposedPlayOrderMsg().params).toEqual({ order: EXPECTED });
    });

    it('S8 shows the same proposed play order as S7', () => {
      const step = TestBed.createComponent(LiveMatchStep).componentInstance;
      expect(step.proposedPlayOrderMsg().params).toEqual({ order: EXPECTED });
    });
  });

  describe('already being played', () => {
    it('S8 does not correct the imported line-ups', () => {
      const service = importAnswer(true);
      expect(service.step()).toBe(9);
      const step = TestBed.createComponent(LiveMatchStep).componentInstance;
      expect(step.proposedPlayOrderMsg().params).toEqual({
        order: 'HD1 HD3 HD2 HD4 HE1 HE2 HE3 HE4',
      });
    });
  });
});
