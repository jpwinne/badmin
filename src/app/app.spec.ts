import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { MatchStateService } from './services/match-state.service';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the header and start at step 1 (S1)', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.home-button svg')).toBeTruthy();
    expect(compiled.querySelector('app-competition-type-step')).toBeTruthy();
  });

  it('home icon returns to S1', async () => {
    const fixture = TestBed.createComponent(App);
    const matchState = TestBed.inject(MatchStateService);
    matchState.goToStep(2);
    await fixture.whenStable();
    (fixture.nativeElement.querySelector('.home-button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(matchState.step()).toBe(1);
  });

  describe('Android back button', () => {
    it('goes to the previous step', async () => {
      const fixture = TestBed.createComponent(App);
      const matchState = TestBed.inject(MatchStateService);
      matchState.goToStep(8);
      await fixture.whenStable();
      fixture.componentInstance.handleBackButton();
      expect(matchState.step()).toBe(6);
    });

    it('closes an open popup instead of changing the step', async () => {
      const fixture = TestBed.createComponent(App);
      const matchState = TestBed.inject(MatchStateService);
      matchState.goToStep(3);
      fixture.componentInstance.openResetConfirm();
      await fixture.whenStable();
      fixture.componentInstance.handleBackButton();
      await fixture.whenStable();
      expect(fixture.componentInstance.resetConfirmOpen()).toBe(false);
      expect(matchState.step()).toBe(3);
    });
  });
});
