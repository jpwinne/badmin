import { describe, expect, it, vi } from 'vitest';
import {
  BADMAN_API_URL,
  dayEncountersRequest,
  encounterRequest,
  fetchBadman,
  localDayRange,
  seasonOf,
  teamEncountersRequest,
} from './badman-api';

describe('S1.2 badman.app requests', () => {
  it('covers the whole local calendar day', () => {
    const { from, to } = localDayRange(new Date(2026, 10, 29, 19, 30));
    const start = new Date(from);
    const end = new Date(to);
    expect([start.getDate(), start.getHours(), start.getMinutes()]).toEqual([29, 0, 0]);
    expect([end.getDate(), end.getHours(), end.getMinutes(), end.getMilliseconds()]).toEqual([
      29, 23, 59, 999,
    ]);
  });

  it('asks the encounters of the day of one competition type, in the current season', () => {
    const request = dayEncountersRequest(new Date(2026, 10, 29, 12), 'mixed');
    const { from, to } = localDayRange(new Date(2026, 10, 29));
    expect(request.variables).toEqual({
      events: { season: 2026 },
      subEvents: { eventType: 'MX' },
      encounters: { date: { $and: [{ $gte: from }, { $lte: to }] } },
    });
    expect(request.query).toContain('subEventCompetitions(where: $subEvents)');
    expect(request.query).toContain('encounterCompetitions(where: $encounters)');
    expect(request.query).toContain('rankingLastPlaces { single double mix }');
    expect(request.query).toContain('gameLeader { id fullName }');
    expect(dayEncountersRequest(new Date(), 'men').variables['subEvents']).toEqual({
      eventType: 'M',
    });
    expect(dayEncountersRequest(new Date(), 'women').variables['subEvents']).toEqual({
      eventType: 'F',
    });
  });

  it('names a season after the year it starts in (from July)', () => {
    expect(seasonOf(new Date(2026, 8, 1))).toBe(2026);
    expect(seasonOf(new Date(2027, 2, 15))).toBe(2026);
    expect(seasonOf(new Date(2027, 6, 1))).toBe(2027);
  });

  it('asks just one encounter for a refresh', () => {
    expect(encounterRequest('enc').variables).toEqual({ where: { id: 'enc' }, take: 1 });
  });

  it('asks the encounters of both teams, home or away', () => {
    const request = teamEncountersRequest(['a', 'b']);
    expect(request.variables['where']).toEqual({
      $or: [{ homeTeamId: ['a', 'b'] }, { awayTeamId: ['a', 'b'] }],
    });
  });
});

describe('S1.2 fetchBadman', () => {
  const answer = (body: unknown, status = 200) =>
    vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

  it('posts the request and returns the data', async () => {
    const fetchFn = answer({ data: { encounterCompetitions: { rows: [] } } });
    const request = teamEncountersRequest(['a']);
    await expect(fetchBadman(request, fetchFn)).resolves.toEqual({
      encounterCompetitions: { rows: [] },
    });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe(BADMAN_API_URL);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(request);
  });

  it('fails on GraphQL errors, HTTP errors and network errors', async () => {
    const request = teamEncountersRequest(['a']);
    await expect(fetchBadman(request, answer({ errors: [{ message: 'bad' }] }))).rejects.toThrow(
      'bad',
    );
    await expect(fetchBadman(request, answer({}, 500))).rejects.toThrow('500');
    await expect(
      fetchBadman(request, vi.fn().mockRejectedValue(new TypeError('offline'))),
    ).rejects.toThrow('offline');
  });
});
