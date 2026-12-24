/**
 * Translations. English is written in the code, and is the key to its translations: see
 * `src/locales`. The client chooses a language before it loads the rest of the game, so that
 * texts can be translated once, wherever they are defined.
 */

/** From English to another language. */
export type Texts = Readonly<Record<string, string>>;

/** What each language calls itself. */
export const LANGUAGES = { en: 'English', fr: 'Français', es: 'Español' } as const;
export type Language = keyof typeof LANGUAGES;

/** British English: metric, with the spelling of our texts. */
const LOCALES: Record<Language, string> = { en: 'en-GB', fr: 'fr-FR', es: 'es-ES' };

let language: Language = 'en';
let texts: Texts = {};

export function setLanguage(chosen: Language, translations: Texts): void {
  language = chosen;
  texts = translations;
}

export const currentLanguage = (): Language => language;

/** A text in the player's language. `{name}` stands for a value: t('Wave {number}', { number }). */
export function t(english: string, values: Readonly<Record<string, string | number>> = {}): string {
  const text = texts[english] || english;
  return text.replace(/\{(\w+)\}/g, (hole, name: string) => String(values[name] ?? hole));
}

export function decimal(value: number, digits = 0): string {
  return value.toLocaleString(LOCALES[language], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** With only the digits that it needs: 7, but 0.6. */
export const plain = (value: number): string =>
  value.toLocaleString(LOCALES[language], { maximumFractionDigits: 2 });

/** `share` goes from 0 to 1. */
export function percentage(share: number, digits = 0): string {
  return share.toLocaleString(LOCALES[language], {
    style: 'percent',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** A label within a sentence: 'app server', but still 'CDN' and 'DDoS bot'. */
export function inSentence(label: string): string {
  return /^.\p{Lu}/u.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
}

/** 'a, b or c', in the player's language. */
export function listOf(items: readonly string[], link: 'and' | 'or'): string {
  const type = link === 'and' ? 'conjunction' : 'disjunction';
  return new Intl.ListFormat(LOCALES[language], { type }).format(items);
}

/** One word without capitals is a name for the code, such as `db` or `url-shortener`. */
export const isIdentifier = (text: string): boolean => /^[a-z][a-zA-Z0-9-]*$/.test(text);

/** Content with all its texts translated. Everything else stays as it is. */
export function localised<T>(content: T): T {
  if (typeof content === 'string') {
    return (isIdentifier(content) ? content : texts[content] || content) as T;
  }
  if (Array.isArray(content)) return content.map(localised) as T;
  if (typeof content !== 'object' || content === null) return content;
  return Object.fromEntries(
    Object.entries(content).map(([key, value]) => [key, localised(value)]),
  ) as T;
}
