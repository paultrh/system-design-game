import '@fontsource-variable/overpass';
import '@fontsource-variable/overpass-mono';
import './styles/tokens.css';
import './styles/base.css';
import './styles/pages.css';
import './styles/ops.css';
import './styles/reward.css';
import './styles/phone.css';
import './styles/interview.css';
import { rememberInstallOffer } from './ui/install';
import { loadLanguage } from './ui/language';
import { reloadAfterUpdate } from './ui/update';

reloadAfterUpdate();
rememberInstallOffer();

// Texts are translated as the modules of the game load, so the language comes first.
// Without its file, the game is in English.
await loadLanguage().catch(() => undefined);
await import('./app');

// Last, because it downloads the rest of the game. Without it, the game only needs a network.
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(() => undefined);
