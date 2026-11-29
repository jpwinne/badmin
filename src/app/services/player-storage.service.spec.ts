import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { PLAYER_KEY_PREFIX, PlayerStorageService } from './player-storage.service';

describe('PlayerStorageService (player library keyed by id)', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  const create = () => TestBed.inject(PlayerStorageService);

  it('stores players under their id, so equal names do not collide', () => {
    const storage = create();
    storage.save({ id: 'a', name: 'Jan', gender: 'male', singleRanking: 7, doubleRanking: 8 });
    storage.save({ id: 'b', name: 'Jan', gender: 'male', singleRanking: 9, doubleRanking: 9 });
    expect(localStorage.getItem(`${PLAYER_KEY_PREFIX}a`)).not.toBeNull();
    expect(
      storage
        .getAll('male')
        .map((p) => p.id)
        .sort(),
    ).toEqual(['a', 'b']);
    expect(storage.getAll('female')).toEqual([]);
    expect(storage.get('b')?.singleRanking).toBe(9);
    expect(storage.findByName('male', ' jan ')?.name).toBe('Jan');
  });

  it('migrates old name based keys, reusing the team player id when known', () => {
    localStorage.setItem(
      'male-Jan',
      JSON.stringify({ name: 'Jan', gender: 'male', singleRanking: 7 }),
    );
    localStorage.setItem('female-An', JSON.stringify({ name: 'An', gender: 'female' }));
    localStorage.setItem(
      'badmin-match-state',
      JSON.stringify({ homeTeam: { players: [{ id: 'team-id', name: 'Jan', gender: 'male' }] } }),
    );
    const storage = create();
    expect(localStorage.getItem('male-Jan')).toBeNull();
    expect(localStorage.getItem('female-An')).toBeNull();
    expect(storage.get('team-id')).toEqual({
      id: 'team-id',
      name: 'Jan',
      gender: 'male',
      singleRanking: 7,
    });
    expect(storage.getAll('female')[0].name).toBe('An');
  });
});
