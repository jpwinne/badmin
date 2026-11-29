import { TeamMatchSetup } from '../models/match-state.model';

/** A team match setup with every slot empty (S3 / S5); always contains all arrays. */
export function emptySetup(): TeamMatchSetup {
  return {
    menDoubles: [0, 1, 2, 3].map(() => ({ player1Id: null, player2Id: null })),
    menSingles: [null, null, null, null],
    womenDoubles: [0, 1, 2, 3].map(() => ({ player1Id: null, player2Id: null })),
    womenSingles: [null, null, null, null],
    mixedDoubles: [0, 1].map(() => ({ maleId: null, femaleId: null })),
    completed: false,
  };
}
