import { CompetitionType, TeamPlayer } from '../models/player.model';

/**
 * Gender/size constraints per competition type (S1).
 */
export function getTeamSizeRules(type: CompetitionType) {
  switch (type) {
    case 'men':
      return { minMale: 3, maxMale: 8, minFemale: 0, maxFemale: 0, minTotal: 3, maxTotal: 8 };
    case 'women':
      return { minMale: 0, maxMale: 0, minFemale: 2, maxFemale: 8, minTotal: 2, maxTotal: 8 };
    case 'mixed':
      return { minMale: 1, maxMale: 4, minFemale: 1, maxFemale: 4, minTotal: 3, maxTotal: 8 };
  }
}

/**
 * S2.7: validates whether a team roster may be "completed", returning a list
 * of human readable problems (empty array means the roster is valid).
 */
export function validateTeamRoster(type: CompetitionType, players: TeamPlayer[]): string[] {
  const rules = getTeamSizeRules(type);
  const maleCount = players.filter((p) => p.gender === 'male').length;
  const femaleCount = players.filter((p) => p.gender === 'female').length;
  const errors: string[] = [];
  if (players.length < 3) {
    errors.push('A team requires at least 3 players in total.');
  }
  errors.push(...validateGenderCount('male', maleCount, rules.minMale, rules.maxMale));
  errors.push(...validateGenderCount('female', femaleCount, rules.minFemale, rules.maxFemale));
  if (players.length > rules.maxTotal) {
    errors.push(`A team may have at most ${rules.maxTotal} players in total.`);
  }
  return errors;
}

function validateGenderCount(label: string, count: number, min: number, max: number): string[] {
  const errors: string[] = [];
  if (max === 0) {
    return errors;
  }
  if (count < min) {
    errors.push(`At least ${min} ${label} player(s) required (currently ${count}).`);
  }
  if (count > max) {
    errors.push(`At most ${max} ${label} player(s) allowed (currently ${count}).`);
  }
  return errors;
}

export function malePlayers(players: TeamPlayer[]): TeamPlayer[] {
  return players.filter((p) => p.gender === 'male');
}

export function femalePlayers(players: TeamPlayer[]): TeamPlayer[] {
  return players.filter((p) => p.gender === 'female');
}
