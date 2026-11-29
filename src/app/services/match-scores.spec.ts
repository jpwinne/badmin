import { describe, expect, it } from 'vitest';
import { MatchScore } from '../models/match-state.model';
import { scoreText } from './match-scores';

const scores: MatchScore[] = [
  {
    category: 'menDoubles',
    index: 0,
    homeIds: ['h1', 'h2'],
    awayIds: ['a1', 'a2'],
    sets: [
      [21, 15],
      [18, 21],
      [21, 19],
    ],
  },
  { category: 'menSingles', index: 1, homeIds: ['h1'], awayIds: ['a3'], sets: [[21, 4]] },
];
const HD1 = { category: 'menDoubles', index: 0 } as const;

describe('S1.3 scoreText', () => {
  it('shows the sets, home first', () => {
    expect(scoreText(scores, HD1, ['h1', 'h2'], ['a1', 'a2'])).toBe('21-15 18-21 21-19');
    expect(scoreText(scores, { category: 'menSingles', index: 1 }, ['h1'], ['a3'])).toBe('21-4');
  });

  it('does not care about the order of the partners', () => {
    expect(scoreText(scores, HD1, ['h2', 'h1'], ['a2', 'a1'])).toBe('21-15 18-21 21-19');
  });

  it('shows nothing for a slot without score or with other players', () => {
    expect(scoreText(scores, { category: 'menDoubles', index: 1 }, ['h1'], ['a1'])).toBeNull();
    expect(scoreText(scores, HD1, ['h1', 'h3'], ['a1', 'a2'])).toBeNull();
    expect(scoreText(scores, HD1, ['h1', null], ['a1', 'a2'])).toBeNull();
    expect(scoreText([], HD1, ['h1', 'h2'], ['a1', 'a2'])).toBeNull();
  });
});
