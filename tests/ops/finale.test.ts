import { describe, expect, it } from 'vitest';
import { levelById } from '../../src/core/ops/levels';
import { play } from './playthrough';
import type { Script, Step } from '../../src/core/ops/solution';
import { SOLUTIONS } from './solutions';

/** The last level is an exam: nothing in the reference design may be decoration. */
const LEVEL = levelById('prime-time')!;
const REFERENCE = SOLUTIONS[LEVEL.id]!;

const uses = (step: Step, alias: string) => (step.slice(1) as unknown[]).includes(alias);
/** `heir` gets the links that led to the missing part. */
const without = (alias: string, heir?: string): { waves: Step[][] } => ({
  waves: REFERENCE.waves.map((wave) =>
    wave.flatMap((step): Step[] => {
      if (!uses(step, alias)) return [step];
      if (!heir || (step[0] !== 'link' && step[0] !== 'unlink')) return [];
      return step[2] === alias && step[1] !== heir ? [[step[0], step[1], heir]] : [];
    }),
  ),
});

const withoutFirewall = without('waf');
withoutFirewall.waves[0]!.push(
  ['link', 'cdn', 'a'],
  ['link', 'asia', 'a'],
  ['link', 'africa', 'a'],
);
withoutFirewall.waves[1]!.push(
  ['unlink', 'cdn', 'a'],
  ['unlink', 'asia', 'a'],
  ['unlink', 'africa', 'a'],
  ['link', 'rl', 'lb'],
);
// Thieves take money too: there is none left for upgrades.
withoutFirewall.waves[2] = withoutFirewall.waves[2]!.filter(([verb]) => verb !== 'upgrade');
const withoutLimiter = without('rl');
withoutLimiter.waves[1] = withoutLimiter.waves[1]!.filter(([verb]) => verb !== 'unlink');

const CRIPPLED: Record<string, Script> = {
  firewall: withoutFirewall,
  'rate limiter': withoutLimiter,
  'CDN in Africa': without('africa', 'cdn'),
  'CDN in Asia': without('asia', 'cdn'),
  replica: without('r'),
  cache: without('c'),
  queue: without('q'),
  'first worker': without('w'),
  'second worker': without('w2'),
  'second group': without('a2'),
  'second transcoder': without('t2'),
  'preparation for the last wave': { waves: REFERENCE.waves.slice(0, -1) },
};

const atTheBorder = (step: Step): Step =>
  step[0] === 'place' && step[4] === 'cdn' ? ['place', 'cdn', 3, 3, 'cdn'] : step;

const lossesOf = (script: Script) =>
  [1, 2, 3, 4, 5].filter((seed) => play(LEVEL, script, { seed }).sim.phase === 'lost').length;

describe('the finale', () => {
  it('can be mastered', () => {
    const stars = [1, 2, 3, 4, 5].map((seed) => play(LEVEL, REFERENCE, { seed }).sim.stars().count);
    expect(Math.min(...stars)).toBeGreaterThanOrEqual(2);
    expect(stars.filter((count) => count === 3).length).toBeGreaterThanOrEqual(3);
  });

  it('needs a CDN in Africa, even with the one at home right next to it', () => {
    const closer = { waves: without('africa', 'cdn').waves.map((wave) => wave.map(atTheBorder)) };
    expect(lossesOf(closer)).toBeGreaterThanOrEqual(3);
  });

  it.each(Object.entries(CRIPPLED))('is usually lost without the %s', (_, script) => {
    expect(lossesOf(script)).toBeGreaterThanOrEqual(3);
  });
});
