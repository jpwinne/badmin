import { describe, expect, it } from 'vitest';
import { TeamPlayer } from '../models/player.model';
import { validateTeamRoster } from './team-rules';

function players(count: number, gender: 'male' | 'female'): TeamPlayer[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${gender}-${i}`,
    name: `${gender}${i}`,
    gender,
    singleRanking: 1,
    doubleRanking: 1,
  }));
}

describe('validateTeamRoster (S1 / S2.7)', () => {
  it('requires at least 3 men for a men competition', () => {
    expect(validateTeamRoster('men', players(2, 'male')).length).toBeGreaterThan(0);
    expect(validateTeamRoster('men', players(3, 'male'))).toEqual([]);
  });

  it('requires at least 3 women specifically, on top of the 3-player total minimum', () => {
    expect(validateTeamRoster('women', players(1, 'female')).length).toBeGreaterThan(0);
    // 2 women alone fails the general "3 players total" rule (S2.7) since no men are allowed.
    expect(validateTeamRoster('women', players(2, 'female')).length).toBeGreaterThan(0);
    expect(validateTeamRoster('women', players(3, 'female'))).toEqual([]);
  });

  it('returns language-neutral messages (translated only in the view)', () => {
    expect(validateTeamRoster('men', players(2, 'male'))).toEqual([
      { key: 'rules.minTotal', params: { min: 3 } },
      { key: 'rules.minMale', params: { min: 3, count: 2 } },
    ]);
  });

  it('rejects more than 8 players of a gender', () => {
    expect(validateTeamRoster('men', players(9, 'male')).length).toBeGreaterThan(0);
  });

  it('requires 1-4 of each gender and a 3-8 total for mixed', () => {
    const tooFewFemales = [...players(3, 'male'), ...players(0, 'female')];
    expect(validateTeamRoster('mixed', tooFewFemales).length).toBeGreaterThan(0);

    const valid = [...players(2, 'male'), ...players(2, 'female')];
    expect(validateTeamRoster('mixed', valid)).toEqual([]);

    const tooManyMales = [...players(5, 'male'), ...players(1, 'female')];
    expect(validateTeamRoster('mixed', tooManyMales).length).toBeGreaterThan(0);
  });
});
