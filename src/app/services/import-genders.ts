import { Gender } from '../models/player.model';
import { ImportedEncounter, ImportedGame, ImportedPlayerInfo } from './competition-import';

/**
 * S1.1: derives the genders of the players of mixed competitions, which the
 * data does not state. Two kinds of evidence are combined:
 *
 * - hard relations: all players of a single or of a men's/women's double share
 *   one gender; the two partners of a mixed double have different genders;
 * - weighted hints: the standard game order of a mixed encounter (HD, DD, HE1,
 *   DE1, HE2, DE2, MD1, MD2), the player number in a mixed double (1 = man,
 *   which is usually but not always true: submitted line-ups sometimes list
 *   the woman first) and, strongest, a gender stated in the data.
 *
 * Related players form groups (a union-find that also tracks "same" or
 * "different" gender); each group takes the gender with the most hint weight.
 */

const STATED_WEIGHT = 100;
const ORDER_WEIGHT = 3;
const POSITION_WEIGHT = 1;

/** The standard order: 1st double = men, 2nd = women; singles alternate men, women. */
const DOUBLE_ORDER: Gender[] = ['male', 'female'];
const SINGLE_ORDER: Gender[] = ['male', 'female', 'male', 'female'];

interface Link {
  parent: string;
  /** True when this player has the other gender than its parent. */
  flipped: boolean;
}

const other = (g: Gender): Gender => (g === 'male' ? 'female' : 'male');

export class MixedGenderResolver {
  private readonly links = new Map<string, Link>();
  private readonly hints: { id: string; gender: Gender; weight: number }[] = [];
  private scores: Map<string, number> | null = null;

  constructor(encounters: ImportedEncounter[], players: Iterable<ImportedPlayerInfo>) {
    encounters.forEach((e) => this.addEncounter(e));
    for (const info of players) {
      if (info.gender) this.hint(info.id, info.gender, STATED_WEIGHT);
    }
  }

  genderOf(id: string): Gender | null {
    const [root, flipped] = this.find(id);
    const score = this.rootScores().get(root) ?? 0;
    if (score === 0) return null;
    const rootGender: Gender = score > 0 ? 'male' : 'female';
    return flipped ? other(rootGender) : rootGender;
  }

  private addEncounter(e: ImportedEncounter): void {
    const rank = { single: 0, double: 0, mixed: 0 };
    for (const game of e.games) {
      const index = rank[game.kind]++;
      if (game.kind === 'mixed') {
        this.addMixedGame(game);
      } else {
        this.addSameGenderGame(game, (game.kind === 'double' ? DOUBLE_ORDER : SINGLE_ORDER)[index]);
      }
    }
  }

  private addSameGenderGame(game: ImportedGame, byOrder: Gender | undefined): void {
    const [first, ...rest] = game.players;
    if (!first) return;
    rest.forEach((p) => this.relate(first.id, p.id, false));
    if (byOrder) game.players.forEach((p) => this.hint(p.id, byOrder, ORDER_WEIGHT));
  }

  private addMixedGame(game: ImportedGame): void {
    for (const side of [1, 2]) {
      const pair = game.players.filter((p) => p.team === side);
      if (pair.length === 2) this.relate(pair[0].id, pair[1].id, true);
      pair.forEach((p) => this.hint(p.id, p.position === 1 ? 'male' : 'female', POSITION_WEIGHT));
    }
  }

  private hint(id: string, gender: Gender, weight: number): void {
    this.hints.push({ id, gender, weight });
    this.scores = null;
  }

  /** Root of the player's group, and whether the player has the other gender than the root. */
  private find(id: string): [string, boolean] {
    let flipped = false;
    let current = id;
    for (let link = this.links.get(current); link; link = this.links.get(current)) {
      flipped = flipped !== link.flipped;
      current = link.parent;
    }
    return [current, flipped];
  }

  /** Records that two players have the same (or different) gender; contradictions are ignored. */
  private relate(a: string, b: string, different: boolean): void {
    const [rootA, flipA] = this.find(a);
    const [rootB, flipB] = this.find(b);
    if (rootA === rootB) return;
    this.links.set(rootA, { parent: rootB, flipped: (flipA !== flipB) !== different });
    this.scores = null;
  }

  /** Sum of all hints per group root: positive = male, negative = female. */
  private rootScores(): Map<string, number> {
    if (this.scores) return this.scores;
    const scores = new Map<string, number>();
    for (const { id, gender, weight } of this.hints) {
      const [root, flipped] = this.find(id);
      const asRoot = flipped ? other(gender) : gender;
      scores.set(root, (scores.get(root) ?? 0) + (asRoot === 'male' ? weight : -weight));
    }
    this.scores = scores;
    return scores;
  }
}
