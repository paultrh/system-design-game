import '@fontsource-variable/overpass';
import '@fontsource-variable/overpass-mono';
import './styles/tokens.css';
import './styles/base.css';
import './styles/pages.css';
import './styles/ops.css';
import './styles/phone.css';
import './styles/interview.css';
import { loadLanguage } from './ui/language';
import { reloadAfterUpdate } from './ui/update';

reloadAfterUpdate();

// Texts are translated as the modules of the game load, so the language comes first.
// Without its file, the game is in English.
await loadLanguage().catch(() => undefined);
await import('./app');
