import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { effectiveDoublePair } from './live-match';
import { MatchStateService } from './match-state.service';

/** Builds a small, fully assigned men's team on both sides for S8 testing. */
function setUpMenMatch(state: MatchStateService): {
  jan: string;
  jurgen: string;
  joost: string;
  ed: string;
} {
  state.setCompetitionType('men');
  const names = ['Jan', 'Jurgen', 'Joost', 'Ed'] as const;
  const ids: Record<string, string> = {};
  names.forEach((name, i) => {
    state.addPlayer('home', { name, gender: 'male', singleRanking: i + 7, doubleRanking: i + 7 });
    state.addPlayer('away', {
      name: `A${name}`,
      gender: 'male',
      singleRanking: i + 7,
      doubleRanking: i + 7,
    });
  });
  state.homeTeam().players.forEach((p) => (ids[p.name] = p.id));
  const [jan, jurgen, joost, ed] = names.map((n) => ids[n]);
  state.setDoublePair('home', 'menDoubles', 0, { player1Id: jan, player2Id: jurgen });
  state.setDoublePair('home', 'menDoubles', 1, { player1Id: joost, player2Id: ed });
  state.setSingle('home', 'menSingles', 0, jan);
  state.setSingle('home', 'menSingles', 1, jurgen);
  return { jan, jurgen, joost, ed };
}

describe('MatchStateService S8 (play the entire competition)', () => {
  let service: MatchStateService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MatchStateService] });
    service = TestBed.inject(MatchStateService);
  });

  it('S8.1 / S8.2: playing a match bubbles it to the top; undo restores it', () => {
    setUpMenMatch(service);
    service.playMatch('menDoubles', 0);
    service.playMatch('menSingles', 0);
    const refs = service.live().playedOrder.map((r) => ({ category: r.category, index: r.index }));
    expect(refs).toEqual([
      { category: 'menSingles', index: 0 },
      { category: 'menDoubles', index: 0 },
    ]);
    service.undoLast();
    const refsAfterUndo = service
      .live()
      .playedOrder.map((r) => ({ category: r.category, index: r.index }));
    expect(refsAfterUndo).toEqual([{ category: 'menDoubles', index: 0 }]);
  });

  it('S8.1: a played match is a frozen snapshot, unaffected by a later injury to a participant', () => {
    const { jan } = setUpMenMatch(service);
    service.playMatch('menDoubles', 0);
    // Jan played in HD1 already; injuring him afterwards must not retroactively empty that slot.
    service.addInjury('home', jan);
    expect(service.live().playedOrder[0].homeIds).toContain(jan);
  });

  it('S8.3 / S8.4: adding an injury is undoable only while it is the last action', () => {
    const { jan } = setUpMenMatch(service);
    service.addInjury('home', jan);
    expect(service.live().injuries).toHaveLength(1);
    service.playMatch('menDoubles', 1);
    // The injury is no longer the last event, so undo now reverses the play instead.
    service.undoLast();
    expect(service.live().injuries).toHaveLength(1);
    expect(service.live().playedOrder).toEqual([]);
    service.undoLast();
    expect(service.live().injuries).toHaveLength(0);
  });

  it('S8.3.2: choosing a replacer resolves the double pair without touching the stored setup', () => {
    const { jan, jurgen } = setUpMenMatch(service);
    service.addPlayer('home', { name: 'Piet', gender: 'male', singleRanking: 8, doubleRanking: 8 });
    const piet = service.homeTeam().players.find((p) => p.name === 'Piet')!.id;
    service.addInjury('home', jan);
    service.setReplacement('home', 'menDoubles', 0, jan, piet);
    // The raw stored setup is untouched...
    expect(service.homeTeam().setup.menDoubles[0]).toEqual({ player1Id: jan, player2Id: jurgen });
    // ...but the effective (live) pair now shows the replacer in Jan's place.
    const live = service.live();
    const effective = effectiveDoublePair(
      'home',
      'menDoubles',
      0,
      service.homeTeam().setup.menDoubles[0],
      live.injuries,
      live.replacements,
    );
    expect(effective).toEqual({ player1Id: piet, player2Id: jurgen });
  });

  it('S8.3.2.2: rearranging doubles only re-sorts unplayed slots and is undoable', () => {
    const { joost, ed } = setUpMenMatch(service);
    service.playMatch('menDoubles', 0);
    const before = service.homeTeam().setup.menDoubles[0];
    service.rearrangeDoubles('home', 'menDoubles');
    // The played slot (index 0) must stay untouched.
    expect(service.homeTeam().setup.menDoubles[0]).toEqual(before);
    service.undoLast();
    expect(service.homeTeam().setup.menDoubles[1]).toEqual({ player1Id: joost, player2Id: ed });
  });

  it('S8.3.2.2 "join couple": merges two incomplete pairs into the lower-indexed slot', () => {
    const { jan, joost } = setUpMenMatch(service);
    service.addPlayer('home', { name: 'Piet', gender: 'male', singleRanking: 8, doubleRanking: 8 });
    service.addPlayer('home', { name: 'Kris', gender: 'male', singleRanking: 8, doubleRanking: 8 });
    const jurgenId = service.homeTeam().players.find((p) => p.name === 'Jurgen')!.id;
    const edId = service.homeTeam().players.find((p) => p.name === 'Ed')!.id;
    service.addInjury('home', jurgenId);
    service.addInjury('home', edId);
    // No replacers chosen -> both HD1 and HD2 become incomplete couples (Jan alone, Joost alone).
    service.joinCouple('home', 'menDoubles', 0, 1);
    expect(service.homeTeam().setup.menDoubles[0]).toEqual({ player1Id: jan, player2Id: joost });
    expect(service.homeTeam().setup.menDoubles[1]).toEqual({ player1Id: null, player2Id: null });
    service.undoLast();
    expect(service.homeTeam().setup.menDoubles[0].player2Id).toBe(jurgenId);
    expect(service.homeTeam().setup.menDoubles[1].player1Id).toBe(joost);
  });
});
