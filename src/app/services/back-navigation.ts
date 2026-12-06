import { WizardStep } from '../models/match-state.model';

/**
 * Step the Android hardware back button goes to: the same step as the on-screen
 * "Back" button of each step. Returns null on the first step (S1), where back
 * leaves the app.
 */
export function previousStep(step: WizardStep): WizardStep | null {
  switch (step) {
    case 1:
      return null;
    case 8:
      // S7 Back always returns to the S6 overview, also when S6.2 was skipped.
      return 6;
    case 10:
      // The future match preview: Back returns to S1.
      return 1;
    default:
      return (step - 1) as WizardStep;
  }
}
