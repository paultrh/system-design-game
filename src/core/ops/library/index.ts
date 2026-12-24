import { localised } from '../../shared/i18n';
import { MEDIA } from './media';
import { SERVICES } from './services';
import { SOCIAL } from './social';
import type { FamousSystem } from './system';

/** The famous systems, in groups. */
export const LIBRARY: readonly { title: string; systems: readonly FamousSystem[] }[] = localised([
  { title: 'Watch and listen', systems: MEDIA },
  { title: 'Talk to each other', systems: SOCIAL },
  { title: 'Find, buy and ask', systems: SERVICES },
]);

export const systemById = (id: string): FamousSystem | undefined =>
  LIBRARY.flatMap(({ systems }) => systems).find((system) => system.id === id);
