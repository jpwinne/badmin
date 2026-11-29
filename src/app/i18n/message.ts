import en from './en.json';

/** Every translatable text has a key in `en.json` (the reference language). */
export type TranslationKey = keyof typeof en;

/** A parameter is plain data (names, numbers, labels) or another translatable message. */
export type MessageParam = string | number | Message;

/**
 * A language-neutral text: a translation key plus its parameters. Services
 * return these instead of finished sentences, so no logic or state depends on
 * the chosen language; only the view translates them (see I18nService).
 */
export interface Message {
  key: TranslationKey;
  params?: Record<string, MessageParam>;
}

export function msg(key: TranslationKey, params?: Record<string, MessageParam>): Message {
  return params ? { key, params } : { key };
}
