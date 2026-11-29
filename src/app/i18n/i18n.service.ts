import { Injectable, signal } from '@angular/core';
import { TeamSide } from '../models/match-state.model';
import en from './en.json';
import { Message, MessageParam, TranslationKey } from './message';
import nl from './nl.json';

export type Language = 'en' | 'nl';

/** Languages offered in the header; names are shown in their own language. */
export const LANGUAGES: { code: Language; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'nl', name: 'Nederlands' },
];

/** Stored apart from the match state, so the state never depends on the language. */
export const LANGUAGE_STORAGE_KEY = 'badmin-language';

/** One translation file per language; `nl` must provide every key of `en` (checked at compile time). */
const TRANSLATIONS: Record<Language, Record<TranslationKey, string>> = { en, nl };

function isLanguage(value: string | null): value is Language {
  return LANGUAGES.some((l) => l.code === value);
}

/**
 * Translates keys and messages into the chosen language (English by default).
 * The chosen language is remembered in local storage.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly languageSignal = signal<Language>(this.load());
  readonly language = this.languageSignal.asReadonly();

  constructor() {
    document.documentElement.lang = this.languageSignal();
  }

  setLanguage(language: Language): void {
    this.languageSignal.set(language);
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    document.documentElement.lang = language;
  }

  /** Translates a key, filling `{name}` placeholders with the given parameters. */
  t(key: TranslationKey, params?: Record<string, MessageParam>): string {
    const template = TRANSLATIONS[this.languageSignal()][key] ?? en[key] ?? key;
    if (!params) {
      return template;
    }
    return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
      name in params ? this.param(params[name]) : placeholder,
    );
  }

  translate(message: Message): string {
    return this.t(message.key, message.params);
  }

  /** S2.1.1: an empty team name shows the default name in the current language. */
  teamName(name: string, side: TeamSide): string {
    return name.trim() || this.t(side === 'home' ? 'side.home' : 'side.away');
  }

  private param(value: MessageParam): string {
    return typeof value === 'object' ? this.translate(value) : String(value);
  }

  private load(): Language {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return isLanguage(stored) ? stored : 'en';
  }
}
