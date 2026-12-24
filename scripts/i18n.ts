/**
 * Brings the files of a language up to date: `npm run i18n fr`.
 * New texts are added without a translation, and those that the game no longer has are removed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { englishTexts } from './i18n-texts';

const [language] = process.argv.slice(2);
if (!language || !/^[a-z]{2}$/.test(language))
  throw new Error('Say which language: npm run i18n fr');

const folder = `src/locales/${language}`;
mkdirSync(folder, { recursive: true });
const files = Object.entries(englishTexts());
const read = (path: string) =>
  existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>) : {};
// A text can move from one file to another.
const known = Object.assign({}, ...files.map(([name]) => read(`${folder}/${name}.json`)));

for (const [name, texts] of files) {
  const translations = Object.fromEntries(texts.map((text) => [text, known[text] ?? '']));
  const missing = texts.filter((text) => !translations[text]).length;
  writeFileSync(`${folder}/${name}.json`, `${JSON.stringify(translations, null, 2)}\n`);
  console.log(`${name}: ${texts.length} texts, ${missing} to translate`);
}
