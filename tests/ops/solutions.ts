import { LEVELS } from '../../src/core/ops/levels';
import type { Script } from '../../src/core/ops/solution';

import { SOLUTIONS } from '../../src/core/ops/solutions';

export { SOLUTIONS };

/** Where the board has a gap, the shortest way to close it, without the lesson. */
const SHORTCUTS: Record<string, Script['waves'][number]> = {
  'hug-of-death': [['link', 'www', 's1']],
  'read-heavy': [
    ['link', 's1', 'd'],
    ['link', 's2', 'd'],
  ],
  'quote-unquote': [['link', 'www', 'lb']],
  'script-kiddies': [['link', 'www', 'waf']],
  'side-door': [['link', 'www2', 'cdn']],
  'hot-key': [['link', 'a', 'sh']],
  'pretty-pictures': [
    ['link', 'www', 'lb'],
    ['link', 'www2', 'lb'],
  ],
  'upload-complete': [
    ['link', 'www2', 'cdn'],
    ['link', 'www3', 'cdn'],
  ],
  'shard-happens': [['link', 'a', 'd1']],
  refresh: [['link', 'www', 'lb']],
  'second-opinion': [['link', 'www2', 'cdn']],
};

/** An empty board cannot even start its wave. On all others, buying nothing must not be enough. */
export const NAIVE: Record<string, Script> = Object.fromEntries(
  LEVELS.filter(({ prebuilt }) => prebuilt).map(({ id }) => [
    id,
    { prebuilt: SOLUTIONS[id]!.prebuilt, waves: [SHORTCUTS[id] ?? []] },
  ]),
);
