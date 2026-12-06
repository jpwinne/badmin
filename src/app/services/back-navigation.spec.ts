import { previousStep } from './back-navigation';

describe('previousStep', () => {
  it('returns null on the first step, so back leaves the app', () => {
    expect(previousStep(1)).toBeNull();
  });

  it('goes one step back through the setup and from the live match', () => {
    expect(previousStep(2)).toBe(1);
    expect(previousStep(3)).toBe(2);
    expect(previousStep(4)).toBe(3);
    expect(previousStep(5)).toBe(4);
    expect(previousStep(6)).toBe(5);
    expect(previousStep(7)).toBe(6);
    expect(previousStep(9)).toBe(8);
  });

  it('goes from the future match preview back to S1', () => {
    expect(previousStep(10)).toBe(1);
  });

  it('goes from the play order (S7) to the overview (S6), like its Back button', () => {
    expect(previousStep(8)).toBe(6);
  });
});
