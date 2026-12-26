import { expect, it } from 'vitest';
import { atDifficulty } from '../../src/core/ops/difficulty';
import { levelById } from '../../src/core/ops/levels';
import { postMortem } from '../../src/core/ops/post-mortem';
import type { Script, Step } from '../../src/core/ops/solution';
import { play } from './playthrough';
import { NAIVE, SOLUTIONS } from './solutions';

it('blames the bad release, and not the size of the servers that it slowed down', () => {
  const level = levelById('works-on-my-machine')!;
  const nothing: Script = { prebuilt: SOLUTIONS[level.id]!.prebuilt, waves: [] };
  for (let seed = 1; seed <= 10; seed++) {
    const { sim } = play(level, nothing, { seed, clicks: false });
    expect(sim.phase).toBe('lost');
    expect(postMortem(sim).cause?.id).toBe('bugs');
  }
});

it('does not blame bugs where there are none', () => {
  const level = levelById('read-heavy')!;
  const { sim } = play(level, NAIVE[level.id]!);
  expect(sim.phase).toBe('lost');
  expect(postMortem(sim).cause?.id).not.toBe('bugs');
});

it('calls a rush of orders writes, however much was read before it', () => {
  const level = levelById('black-friday')!;
  for (let seed = 1; seed <= 5; seed++) {
    const { sim } = play(level, NAIVE[level.id]!, { seed });
    expect(sim.phase).toBe('lost');
    expect(postMortem(sim).cause?.advice).toContain('Mostly writes');
  }
});

it('tells a firewall that stands before the rate limiter to change places', () => {
  const level = levelById('script-kiddies')!;
  const wrongOrder: Script = {
    prebuilt: SOLUTIONS[level.id]!.prebuilt,
    waves: [
      [
        ['link', 'www', 'waf'],
        ['place', 'limiter', 6, 2, 'rl'],
        ['link', 'waf', 'rl'],
        ['link', 'rl', 'lb'],
      ],
      [],
      [['upgrade', 'rl']],
    ],
  };
  for (let seed = 1; seed <= 5; seed++) {
    const { sim } = play(level, wrongOrder, { seed });
    expect(sim.phase).toBe('lost');
    expect(postMortem(sim).cause?.advice).toContain('Put the rate limiter in front of it');
  }
});

/** The solution of a level, without the steps that name one of these. */
const solutionWithout = (id: string, isLeftOut: (step: string) => boolean): Script => {
  const { prebuilt, waves } = SOLUTIONS[id]!;
  return { prebuilt, waves: waves.map((wave) => wave.filter((s) => !isLeftOut(s.join(' ')))) };
};

it.each([
  ['works-on-my-machine', 'the monitor', /\bm\b/, 'bugs in production'],
  ['second-opinion', 'a worker in the other zone', /\bw2\b/, 'nobody was left to empty'],
  ['pager', 'the managed database', /^evolve d$/, 'waited for somebody to promote it'],
])('names the real cause in %s without %s', (id, _, leftOut, cause) => {
  const script = solutionWithout(id, (step) => leftOut.test(step));
  for (let seed = 1; seed <= 5; seed++) {
    const { sim } = play(levelById(id)!, script, { seed });
    expect(sim.phase).toBe('lost');
    expect(postMortem(sim).cause?.title).toContain(cause);
  }
});

it('asks for transcoders when the videos are what waits', () => {
  const script = solutionWithout('prime-time', (step) => /\bt2\b/.test(step));
  const lost = [1, 2, 3, 4, 5, 6]
    .map((seed) => play(levelById('prime-time')!, script, { seed }).sim)
    .filter((sim) => sim.phase === 'lost');
  expect(lost.length).toBeGreaterThan(0);
  for (const sim of lost) expect(postMortem(sim).cause?.advice).toContain('transcoders');
});

/** A wrong design, made of the solution without some steps and with others, by wave. */
const instead = (id: string, leftOut: RegExp, added: Step[][] = []): Script => {
  const { prebuilt, waves } = solutionWithout(id, (step) => leftOut.test(step));
  return { prebuilt, waves: waves.map((wave, i) => [...wave, ...(added[i] ?? [])]) };
};

const MISTAKES: [string, string, Script, string][] = [
  [
    'a cache without the database',
    'read-heavy',
    instead('read-heavy', /^link c d$/, [
      [
        ['link', 's1', 'd'],
        ['link', 's2', 'd'],
      ],
      [['link', 's3', 'd']],
    ]),
    'has no way to the data',
  ],
  ['a zone without servers', 'lights-out', instead('lights-out', /\bs[24]\b/), 'all your servers'],
  ['a queue without workers', 'black-friday', instead('black-friday', /\bw2?\b/), 'Nobody empties'],
  [
    'a way around the rate limiter',
    'side-door',
    instead('side-door', /^link asia rl$/, [[['link', 'asia', 'waf']]]),
    'side door: Asia',
  ],
  [
    'a store that nobody reads',
    'home-timeline',
    instead('home-timeline', /^link a f$/),
    'No server reads',
  ],
  [
    'a worker without the database',
    'home-timeline',
    instead('home-timeline', /^link w d$/),
    'does not have all the data',
  ],
  ['a single gateway', 'typing', instead('typing', /\bg1\b/), 'no gateway was left'],
  [
    'two writes for each sale',
    'dashboard',
    instead('dashboard', /./, [
      [
        ['place', 'warehouse', 14, 7, 'dw'],
        ['link', 'a', 'dw'],
      ],
    ]),
    'waited for two stores',
  ],
  [
    'transcoders without a queue',
    'upload-complete',
    instead('upload-complete', /\bq\b/, [[['link', 'a', 't1']], [['link', 'a', 't2']]]),
    'Everybody waited for',
  ],
  [
    'more shards for one record',
    'hot-key',
    instead('hot-key', /./, [
      [
        ['link', 'a', 'sh'],
        ['place', 'db', 14, 1, 'x'],
        ['link', 'sh', 'x'],
      ],
      [['upgrade', 'a']],
    ]),
    'the other shards have little to do',
  ],
  [
    'a safe database with one copy',
    'two-truths',
    instead('two-truths', /\br2\b/),
    'refused writes, because no copy was up',
  ],
  [
    'a ceiling that is too low',
    'refresh',
    instead('refresh', /^ceiling/, [[['ceiling', 'rl', 20]]]),
    'were sent away',
  ],
];

it.each(MISTAKES)('explains %s, in %s', (_, id, script, cause) => {
  for (let seed = 1; seed <= 5; seed++) {
    const { sim } = play(atDifficulty(levelById(id)!, 'normal'), script, { seed });
    expect(sim.phase).toBe('lost');
    expect(postMortem(sim).cause?.title).toContain(cause);
  }
});

it('names shards, and not workers, when writes never pause', () => {
  const script = instead('shard-happens', /./, [
    [
      ['link', 'a', 'd1'],
      ['place', 'queue', 9, 6, 'q'],
      ['link', 'a', 'q'],
      ['place', 'worker', 11, 6, 'w'],
      ['link', 'q', 'w'],
      ['link', 'w', 'd1'],
    ],
    [
      ['upgrade', 'd1'],
      ['place', 'worker', 11, 7, 'w2'],
      ['link', 'q', 'w2'],
      ['link', 'w2', 'd1'],
    ],
    [
      ['upgrade', 'd1'],
      ['upgrade', 'q'],
      ['upgrade', 'a'],
    ],
  ]);
  for (let seed = 1; seed <= 5; seed++) {
    const { sim } = play(atDifficulty(levelById('shard-happens')!, 'normal'), script, { seed });
    expect(sim.phase).toBe('lost');
    expect(postMortem(sim).cause?.advice).toContain('Split the writes over shards');
  }
});
