import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { englishTexts } from '../scripts/i18n-texts';
import { INTERVIEWS } from '../src/core/interview';
import { LANGUAGES, decimal, listOf, localised, setLanguage, t } from '../src/core/shared/i18n';
import type { Language, Texts } from '../src/core/shared/i18n';

const FOLDER = 'src/locales';
const ENGLISH = englishTexts();
const holesIn = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort();
const read = (language: string, name: string) =>
  JSON.parse(readFileSync(`${FOLDER}/${language}/${name}.json`, 'utf8')) as Texts;

afterEach(() => setLanguage('en', {}));

it('every language has a folder', () => {
  expect(['en', ...readdirSync(FOLDER)].sort()).toEqual(Object.keys(LANGUAGES).sort());
});

describe.each(readdirSync(FOLDER))('the translation in %s', (language) => {
  // Run `npm run i18n <language>` to add what is missing and remove what is not used.
  it.each(Object.keys(ENGLISH))('has every text of %s, and no other', (name) => {
    const texts = read(language, name);
    expect(Object.keys(texts).sort()).toEqual([...ENGLISH[name]!].sort());
    expect(Object.keys(texts).filter((english) => !texts[english]!.trim())).toEqual([]);
  });

  it.each(Object.keys(ENGLISH))('keeps the values in the texts of %s', (name) => {
    const wrong = Object.entries(read(language, name)).filter(
      ([english, text]) => holesIn(english).join() !== holesIn(text).join(),
    );
    expect(wrong).toEqual([]);
  });

  it('does not betray the strong answers by their length', () => {
    setLanguage(language as Language, read(language, 'interviews'));
    const questions = localised(INTERVIEWS).flatMap((i) => [...i.decisions, i.api, ...i.followUps]);
    const longest = questions.filter(({ options }) => {
      const [first] = [...options].sort((a, b) => b.label.length - a.label.length);
      return first!.verdict === 'strong';
    });
    expect(longest.length / questions.length).toBeLessThan(0.45);
  });
});

it.each(Object.keys(ENGLISH))('no line of %s can start with a French colon', (name) => {
  const loose = Object.values(read('fr', name)).filter((text) => / [:;?!»%$]|« /.test(text));
  expect(loose).toEqual([]);
});

it('puts values in a text, and leaves English where a translation is missing', () => {
  setLanguage('fr', { 'Wave {number}': 'Vague {number}' });
  expect(t('Wave {number}', { number: 2 })).toBe('Vague 2');
  expect(t('Cash')).toBe('Cash');
});

it('translates the words of a content, not the names that the code uses', () => {
  setLanguage('fr', { Cache: 'Mémoire', cache: 'mémoire' });
  expect(localised({ kind: 'cache', label: 'Cache', rate: 3 })).toEqual({
    kind: 'cache',
    label: 'Mémoire',
    rate: 3,
  });
});

it('writes numbers and lists as the language does', () => {
  expect([decimal(1234.5, 1), listOf(['a', 'b', 'c'], 'or')]).toEqual(['1,234.5', 'a, b or c']);
  setLanguage('fr', {});
  expect([decimal(0.5, 1), listOf(['a', 'b'], 'and')]).toEqual(['0,5', 'a et b']);
});
