import { LANGUAGES, setLanguage } from '../../core/shared/i18n';
import type { Language, Texts } from '../../core/shared/i18n';
import { loadSave, updateSave } from './storage';

/** One folder per language, loaded only by those who need it. */
const FILES = import.meta.glob<Texts>('../../locales/*/*.json', { import: 'default' });

/** The player's choice, or else the first language of the browser that we have. */
function preferred(): Language {
  const asked = navigator.languages.map((tag) => tag.slice(0, 2));
  const known = asked.find((code): code is Language => code in LANGUAGES);
  return loadSave().language ?? known ?? 'en';
}

/** Must be done before any other module of the game is loaded: see `core/shared/i18n`. */
export async function loadLanguage(): Promise<void> {
  const language = preferred();
  const files = Object.entries(FILES).filter(([path]) => path.includes(`/${language}/`));
  const texts = await Promise.all(files.map(([, load]) => load()));
  setLanguage(language, Object.assign({}, ...texts) as Texts);
  document.documentElement.lang = language;
}

/** The texts are already in place all over the game, so it starts again. */
export function chooseLanguage(language: Language): void {
  updateSave({ language });
  location.reload();
}
