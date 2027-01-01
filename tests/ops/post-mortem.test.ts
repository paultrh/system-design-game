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

it('says that a server died, when the other one could not carry the work of both', () => {
  const level = levelById('hug-of-death')!;
  const two: Script = {
    prebuilt: SOLUTIONS[level.id]!.prebuilt,
    waves: [
      [
        ['place', 'lb', 3, 4, 'lb'],
        ['link', 'www', 'lb'],
        ['link', 'lb', 's1'],
        ['place', 'server', 5, 2, 'second'],
        ['link', 'lb', 'second'],
        ['link', 'second', 'd'],
      ],
    ],
  };
  const { sim } = play(atDifficulty(level, 'normal'), two, { seed: 1 });
  expect(sim.phase).toBe('lost');
  expect(postMortem(sim).cause?.title).toMatch(/died, and .* could not carry/);
});

it('remembers what cost most, for a win that was not healthy', () => {
  const level = { ...levelById('hug-of-death')!, errorBudget: 1000 };
  const { sim } = play(atDifficulty(level, 'normal'), NAIVE[level.id]!, { seed: 1 });
  expect(sim.phase).toBe('won');
  expect(sim.worstWave!.spent).toBeGreaterThan(40);
  expect(sim.worstWave!.cause?.title).toContain('app-');
});

it('blames the work for a queue that burst, and not the lack of a second one', () => {
  const level = levelById('black-friday')!;
  const script = SOLUTIONS[level.id]!;
  const small = {
    ...script,
    waves: script.waves.map((wave) =>
      wave.filter(([verb, name]) => verb !== 'upgrade' || name === 's3'),
    ),
  };
  const { sim } = play(level, small);
  expect(sim.phase).toBe('lost');
  const { cause } = postMortem(sim);
  expect(cause!.advice).not.toContain('Place a second one');
  expect(cause!.id).toContain('queue-');
});

it('names the store that died, and not the one that had to stand in for it', () => {
  const level = levelById('people-you-know')!;
  const script = SOLUTIONS[level.id]!;
  const { sim } = play(level, { ...script, waves: [script.waves[0]!, script.waves[1]!, []] });
  expect(sim.phase).toBe('lost');
  const { cause } = postMortem(sim);
  expect(cause!.title).toBe('grph-1 died, and sql-1 had to answer in its place');
});

it('blames a copy that was too weak to replace a database without power', () => {
  const level = levelById('second-opinion')!;
  const script = SOLUTIONS[level.id]!;
  // Its queue is small, so the copy has to keep up.
  const waves = script.waves.map((wave) =>
    wave.filter(([verb, name]) => verb !== 'upgrade' || name !== 'q'),
  );
  const { sim } = play(level, { ...script, waves });
  expect(sim.worstWave!.cause!.title).toBe('repl-1 took over from sql-1, and could not keep up');
});

it('sees that a part and its double went dark together, in the same zone', () => {
  const level = levelById('typing')!;
  const script = SOLUTIONS[level.id]!;
  const sameZone = {
    ...script,
    waves: script.waves.map((wave) =>
      wave.map((step) =>
        step[0] === 'place' && step[1] === 'queue' && step[4] === 'q2'
          ? (['place', 'queue', 10, 3, 'q2'] as const)
          : step,
      ),
    ),
  } as Script;
  const { sim } = play(atDifficulty(level, 'normal'), sameZone);
  const { cause } = sim.phase === 'lost' ? postMortem(sim) : sim.worstWave!;
  expect(cause!.title).toMatch(/both stood in zone [AB]/);
});
