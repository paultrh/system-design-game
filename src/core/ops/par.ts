/**
 * What a level costs those who design it well, as in golf. Both tables are written by `npm run lean`, and
 * `tests/ops/par.test.ts` proves them: nobody is asked for what cannot be done.
 */

/** The price of our own solution, in dollars, by the id of the level. */
const PAR: Readonly<Record<string, number>> = {
  'hello-world': 390,
  'hug-of-death': 630,
  'read-heavy': 1070,
  'lights-out': 1220,
  'pretty-pictures': 1080,
  'works-on-my-machine': 1260,
  'black-friday': 1560,
  'surge-pricing': 1000,
  pager: 1650,
  'quote-unquote': 1340,
  'script-kiddies': 1005,
  'count-together': 1560,
  'side-door': 2665,
  'right-drawer': 1100,
  'did-you-mean': 1325,
  'home-timeline': 1240,
  typing: 2630,
  dashboard: 1730,
  'upload-complete': 1540,
  'no-two-alike': 1500,
  'people-you-know': 1160,
  'every-second': 1280,
  'one-drawer-each': 1820,
  'shard-happens': 2840,
  'hot-key': 1350,
  'two-truths': 1470,
  refresh: 1560,
  'second-opinion': 3070,
  'prime-time': 6900,
};

/**
 * Cheaper still, and won with it by a stored design. A level is missing where we know none that saves
 * 3% or more.
 */
export const LEAN: Readonly<Record<string, number>> = {
  'read-heavy': 950,
  'lights-out': 820,
  'pretty-pictures': 960,
  'surge-pricing': 810,
  'quote-unquote': 1060,
  'script-kiddies': 970,
  'count-together': 1280,
  'side-door': 1790,
  'did-you-mean': 1130,
  'home-timeline': 1190,
  typing: 1840,
  dashboard: 1550,
  'no-two-alike': 990,
  'every-second': 1130,
  'one-drawer-each': 1320,
  'shard-happens': 2660,
  'prime-time': 5730,
};

/** Undefined for a level that has not been measured yet. */
export const parOf = (levelId: string): number | undefined => PAR[levelId];
