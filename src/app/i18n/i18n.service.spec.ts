import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import en from './en.json';
import { I18nService, LANGUAGE_STORAGE_KEY } from './i18n.service';
import { msg } from './message';
import nl from './nl.json';

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

describe('translation files', () => {
  it('nl has exactly the same keys as en', () => {
    expect(Object.keys(nl).sort()).toEqual(Object.keys(en).sort());
  });

  it('nl uses the same placeholders as en for every key', () => {
    const mismatches = (Object.keys(en) as (keyof typeof en)[]).filter(
      (key) => placeholders(en[key]).join() !== placeholders(nl[key]).join(),
    );
    expect(mismatches).toEqual([]);
  });

  it('has no empty translations', () => {
    expect(Object.values(en).filter((v) => !v.trim())).toEqual([]);
    expect(Object.values(nl).filter((v) => !v.trim())).toEqual([]);
  });
});

describe('I18nService', () => {
  let i18n: I18nService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    i18n = TestBed.inject(I18nService);
  });

  it('defaults to English', () => {
    expect(i18n.language()).toBe('en');
    expect(i18n.t('common.back')).toBe('Back');
  });

  it('fills placeholders, including nested messages', () => {
    const text = i18n.translate(
      msg('live.warnRearrange', { side: msg('side.home'), kind: msg('kind.singles') }),
    );
    expect(text).toBe('Home team: remaining singles order needs rearranging.');
  });

  it('switches language and remembers it in local storage', () => {
    i18n.setLanguage('nl');
    expect(i18n.t('common.back')).toBe('Terug');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('nl');
  });

  it('shows the default team name in the current language for an empty name', () => {
    expect(i18n.teamName('', 'home')).toBe('Home team');
    i18n.setLanguage('nl');
    expect(i18n.teamName('', 'away')).toBe('Bezoekers');
    expect(i18n.teamName('BC Gent', 'home')).toBe('BC Gent');
  });
});

describe('I18nService start-up', () => {
  it('loads the last chosen language from local storage', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'nl');
    TestBed.configureTestingModule({});
    expect(TestBed.inject(I18nService).language()).toBe('nl');
  });

  it('ignores an unknown stored language', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'fr');
    TestBed.configureTestingModule({});
    expect(TestBed.inject(I18nService).language()).toBe('en');
  });
});
