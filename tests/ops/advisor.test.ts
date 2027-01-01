import { describe, expect, it } from 'vitest';
import { advise, healthOf, saturatedStore } from '../../src/core/ops/advisor';
import { postMortem } from '../../src/core/ops/post-mortem';
import type { Insight } from '../../src/core/ops/advisor';
import { COMPONENTS } from '../../src/core/ops/components';
import type { Incident, Level, Spawn } from '../../src/core/ops/level';
import { ACTS, LEVELS, levelById } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import { namesOn, takeStep } from '../../src/core/ops/solution';
import type { Step } from '../../src/core/ops/solution';
import type { ComponentKind } from '../../src/core/ops/types';
import { play } from './playthrough';
import { SOLUTIONS } from './solutions';

interface Case {
  /** 'lb 3 4' places a part, by the name of its kind. A second one of a kind is called 'db2'. */
  parts: string[];
  /** 'www > lb'. */
  wires: string[];
  steps?: Step[];
  traffic: Spawn[];
  incidents?: Incident[];
  change?: Partial<Level>;
}

const EVERYTHING = Object.keys(COMPONENTS).filter((kind) => kind !== 'internet') as ComponentKind[];

const NO_CDN = EVERYTHING.filter((kind) => kind !== 'cdn');
const NO_SHARDS = EVERYTHING.filter((kind) => kind !== 'shard');

function board({ parts, wires, steps = [], traffic, incidents = [], change }: Case): OpsSim {
  const sim = new OpsSim({
    ...LEVELS[0]!,
    own: [],
    unlocked: EVERYTHING,
    cash: Infinity,
    errorBudget: 1e6,
    waves: [{ name: 'Test', forecast: '', duration: 30, spawns: traffic, incidents, bonus: 0 }],
    ...change,
  });
  const names = namesOn(sim, { waves: [] });
  const script: Step[] = [
    ...parts.map((text): Step => {
      const [name = '', x, y] = text.split(' ');
      return ['place', name.replace(/\d$/, '') as ComponentKind, Number(x), Number(y), name];
    }),
    ...wires.map((text): Step => {
      const [from = '', to = ''] = text.split(' > ');
      return ['link', from, to];
    }),
    ...steps,
  ];
  for (const step of script)
    expect(takeStep(sim, names, step), String(step)).toMatchObject({ ok: true });
  return sim;
}

/** Everything that the advisor said during the wave. */
function heard(sim: OpsSim): Insight[] {
  const said = new Map<string, Insight>();
  expect(sim.startWave().ok).toBe(true);
  while (sim.phase === 'wave') {
    sim.step();
    for (const insight of advise(sim)) said.set(insight.id.replace(/\d+/, ''), insight);
  }
  return [...said.values()];
}

const CHAIN = { parts: ['server 5 3', 'db 9 3'], wires: ['www > server', 'server > db'] };
/** Servers that are never the problem, in front of a small database. */
const FLEET = {
  parts: ['lb 3 4', 'asg 5 4', 'db 9 4'],
  wires: ['www > lb', 'lb > asg', 'asg > db'],
  steps: [
    ['upgrade', 'asg'],
    ['upgrade', 'asg'],
    ['scale', 'asg', 8],
  ] as Step[],
};

describe('before a wave, the advisor', () => {
  it.each<[string, Case, id: string, advice: string]>([
    [
      'asks for a way in',
      { parts: ['lb 3 4'], wires: ['www > lb'], traffic: [{ kind: 'page', rate: 1 }] },
      'gap-static',
      'CDN with storage behind it',
    ],
    [
      'asks for a way to the data',
      { parts: ['server 5 4'], wires: ['www > server'], traffic: [{ kind: 'read', rate: 1 }] },
      'gap-get',
      'link to a database to answer reads',
    ],
    [
      'does not speak of queues to those who have none',
      {
        parts: ['server 5 4'],
        wires: ['www > server'],
        traffic: [{ kind: 'write', rate: 1 }],
        change: { unlocked: ['server', 'db'] },
      },
      'gap-put',
      'link to a database to store writes',
    ],
    [
      'announces injections',
      { ...CHAIN, traffic: [{ kind: 'inject', rate: 1 }] },
      'need-waf',
      'web firewall',
    ],
    [
      'announces a botnet',
      { ...CHAIN, traffic: [{ kind: 'flood', rate: 1 }] },
      'need-limiter',
      'rate limiter',
    ],
    [
      'wants a copy in another zone before a power cut',
      {
        ...CHAIN,
        traffic: [{ kind: 'read', rate: 1 }],
        incidents: [{ at: 5, type: 'zoneOutage', zone: 'A', duration: 5 }],
        change: { zones: true },
      },
      'spof-db',
      'replica in another zone',
    ],
    [
      'sees a part that nothing points to',
      { ...CHAIN, parts: [...CHAIN.parts, 'cache 7 7'], traffic: [{ kind: 'read', rate: 1 }] },
      'orphan-',
      'Nothing points to it',
    ],
  ])('%s', (_, scene, id, advice) => {
    const insight = advise(board(scene)).find((one) => one.id.startsWith(id));
    expect(insight?.advice).toContain(advice);
  });

  it('has nothing to say about a sound design', () => {
    expect(advise(board({ ...CHAIN, traffic: [{ kind: 'read', rate: 1 }] }))).toEqual([]);
  });

  it('starts with what matters most', () => {
    const scene = {
      parts: ['cache 7 7'],
      wires: [],
      traffic: [{ kind: 'read', rate: 1 } as const],
    };
    const severities = advise(board(scene)).map(({ severity }) => severity);
    expect(severities).toEqual([...severities].sort());
    expect(severities[0]).toBe('critical');
  });
});

describe('during a wave, the advisor', () => {
  it.each<[string, Case, id: string, advice: string]>([
    [
      'tells a full server from a slow database',
      {
        ...CHAIN,
        steps: [['upgrade', 'db']],
        traffic: [{ kind: 'page', rate: 40 }],
        change: { unlocked: NO_CDN },
      },
      'server-',
      'Add servers behind a load balancer',
    ],
    [
      'gives a group time to grow',
      {
        ...FLEET,
        steps: [],
        traffic: [{ kind: 'page', rate: 45 }],
        change: { unlocked: NO_CDN },
      },
      'server-',
      'scaling up, but slowly',
    ],
    [
      'names the bots',
      { ...CHAIN, traffic: [{ kind: 'flood', rate: 60 }] },
      'flood',
      'rate limiter',
    ],
    [
      'proposes copies for reads',
      { ...FLEET, traffic: [{ kind: 'read', rate: 60 }] },
      'store-',
      'add a cache in front of it, add a read replica or upgrade it',
    ],
    [
      'proposes only what is on sale',
      {
        ...FLEET,
        traffic: [{ kind: 'read', rate: 60 }],
        change: { unlocked: ['lb', 'asg', 'db', 'replica'] },
      },
      'store-',
      'Mostly reads: add a read replica or upgrade it.',
    ],
    [
      'does not propose copies for writes',
      { ...FLEET, traffic: [{ kind: 'write', rate: 50 }] },
      'store-',
      'Caches and replicas will not help',
    ],
    [
      'sends searches to an index',
      { ...FLEET, traffic: [{ kind: 'search', rate: 30 }] },
      'store-',
      'search index',
    ],
    [
      'sends timelines to a store of their own',
      { ...FLEET, traffic: [{ kind: 'feed', rate: 30 }] },
      'store-',
      'timeline store',
    ],
    [
      'sends carts to a key-value store',
      { ...FLEET, traffic: [{ kind: 'cart', rate: 60 }] },
      'store-',
      'key-value store',
    ],
    [
      'sends reports to a warehouse',
      { ...FLEET, traffic: [{ kind: 'report', rate: 20 }] },
      'store-',
      'data warehouse',
    ],
    [
      'sees that more shards will not cool a hot key',
      {
        parts: ['lb 3 4', 'asg 5 4', 'shard 8 4', 'db 11 3', 'db2 11 6'],
        wires: ['www > lb', 'lb > asg', 'asg > shard', 'shard > db', 'shard > db2'],
        steps: FLEET.steps,
        traffic: [{ kind: 'read', rate: 45, hot: 0.95 }],
      },
      'hot-',
      'put a cache between the servers and the shards',
    ],
    [
      'gives open connections a gateway',
      { ...CHAIN, traffic: [{ kind: 'chat', rate: 12 }] },
      'connections',
      'their own gateway',
    ],
    [
      'explains why zone A alone is not enough',
      {
        ...CHAIN,
        traffic: [{ kind: 'read', rate: 2 }],
        incidents: [{ at: 5, type: 'zoneOutage', zone: 'A', duration: 5 }],
        change: { zones: true },
      },
      'outage',
      'Link the database to a replica over there',
    ],
    [
      'waits for the power when the other zone has the data',
      {
        parts: ['lb 4 4', 'server 5 3', 'server2 5 6', 'db 9 3', 'replica 9 6'],
        wires: [
          'www > lb',
          'lb > server',
          'lb > server2',
          'server > db',
          'server2 > db',
          'db > replica',
          'server > replica',
          'server2 > replica',
        ],
        traffic: [{ kind: 'read', rate: 2 }],
        incidents: [{ at: 5, type: 'zoneOutage', zone: 'A', duration: 5 }],
        change: { zones: true },
      },
      'outage',
      'carry the load until power is back',
    ],
    [
      'sees a rush that feeds itself',
      { ...CHAIN, traffic: [{ kind: 'read', rate: 80 }], change: { retries: 3, ceilings: true } },
      'storm',
      'set a ceiling on a rate limiter',
    ],
    [
      'knows when workers can only wait',
      {
        parts: ['server 5 4', 'db 9 4', 'queue 7 6', 'worker 9 6'],
        wires: ['www > server', 'server > db', 'server > queue', 'queue > worker', 'worker > db'],
        traffic: [{ kind: 'write', rate: 3 }],
        incidents: [{ at: 5, type: 'stall', who: 'The bank', duration: 8 }],
      },
      'stall',
      'Workers can only wait',
    ],
    [
      'watches a queue that only grows',
      {
        parts: ['lb 3 4', 'asg 5 4', 'db 9 4', 'queue 7 6', 'worker 9 6'],
        wires: ['www > lb', 'lb > asg', 'asg > db', 'asg > queue', 'queue > worker', 'worker > db'],
        steps: [...FLEET.steps, ['upgrade', 'queue']],
        traffic: [{ kind: 'write', rate: 40 }],
      },
      'backlog-',
      'add consumers behind the queue',
    ],
    [
      'says what Safe costs when no copy is up',
      {
        ...CHAIN,
        steps: [['confirm', 'db', 'safe']],
        traffic: [{ kind: 'write', rate: 1 }],
        change: { copiesLag: true },
      },
      'alone-',
      'Keep two copies, in different zones',
    ],
    [
      'proposes a second server when the only one dies',
      {
        ...CHAIN,
        traffic: [{ kind: 'read', rate: 1 }],
        incidents: [{ at: 5, type: 'crash', target: 'server' }],
      },
      'down-',
      'It was the only server',
    ],
    [
      'proposes monitoring when another part dies',
      {
        ...CHAIN,
        traffic: [{ kind: 'read', rate: 1 }],
        incidents: [{ at: 5, type: 'crash', target: 'db' }],
      },
      'down-',
      'Monitoring nearby shortens recovery',
    ],
    [
      'shows how to remove a bug',
      {
        ...CHAIN,
        traffic: [{ kind: 'read', rate: 1 }],
        incidents: [{ at: 5, type: 'badDeploy', bugs: 1 }],
      },
      'bugs',
      'roll back',
    ],
  ])('%s', (_, scene, id, advice) => {
    const said = heard(board(scene));
    expect(said.filter((one) => one.id.startsWith(id)).map((one) => one.advice)).toEqual([
      expect.stringContaining(advice),
    ]);
  });

  it('never speaks of more than four problems at once, besides missing links', () => {
    const sim = board({
      ...CHAIN,
      traffic: [{ kind: 'read', rate: 80 }],
      incidents: [
        { at: 3, type: 'badDeploy', bugs: 5 },
        { at: 5, type: 'zoneOutage', zone: 'A', duration: 9 },
      ],
      change: { zones: true, retries: 3 },
    });
    sim.startWave();
    while (sim.phase === 'wave') {
      sim.step();
      const live = advise(sim).filter(({ id }) => !/^(gap|incomplete)/.test(id));
      expect(live.length).toBeLessThanOrEqual(4);
    }
  });
});

/** Plays one wave until it is lost, and asks why. */
function autopsy(scene: Case): Insight | null {
  const sim = board({ ...scene, change: { errorBudget: 20, ...scene.change } });
  expect(sim.startWave().ok).toBe(true);
  while (sim.phase === 'wave') sim.step();
  expect(sim.phase).toBe('lost');
  return postMortem(sim).cause;
}

const TWO_ZONES = {
  parts: ['lb 6 4', 'server 9 2', 'server2 9 7', 'db 13 2'],
  wires: ['www > lb', 'lb > server', 'lb > server2', 'server > db', 'server2 > db'],
  incidents: [{ at: 4, type: 'zoneOutage', zone: 'A', duration: 20 }] as Incident[],
};

describe('after a defeat, the post-mortem', () => {
  it.each<[string, Case, id: string, text: string]>([
    [
      'blames the slow database, not the servers that wait for it',
      { ...FLEET, traffic: [{ kind: 'search', rate: 30 }] },
      'store-',
      'search index',
    ],
    [
      'says when a full server was mostly waiting',
      {
        parts: ['server 5 4', 'db 15 4'],
        wires: ['www > server', 'server > db'],
        steps: [
          ['upgrade', 'db'],
          ['upgrade', 'db'],
        ],
        traffic: [{ kind: 'read', rate: 45 }],
      },
      'server-',
      'Shorter wires would free some',
    ],
    [
      'blames the slow store, when the servers were only full of people who waited for it',
      {
        parts: ['lb 3 4', 'server 5 3', 'server2 5 5', 'db 9 4'],
        wires: ['www > lb', 'lb > server', 'lb > server2', 'server > db', 'server2 > db'],
        steps: [
          ['upgrade', 'server'],
          ['upgrade', 'server2'],
        ],
        traffic: [{ kind: 'read', rate: 60 }],
      },
      'store-',
      'Mostly reads',
    ],
    [
      'does not ask a group to keep more servers than it has',
      {
        ...CHAIN,
        parts: ['asg 5 3', 'db 9 3'],
        wires: ['www > asg', 'asg > db'],
        steps: [['scale', 'asg', 4]],
        traffic: [{ kind: 'page', rate: 200 }],
        change: { unlocked: NO_CDN },
      },
      'server-',
      'Even all its servers together are too few',
    ],
    [
      'names the way in for injections',
      { ...CHAIN, traffic: [{ kind: 'inject', rate: 6 }] },
      'breach',
      'web firewall on every way in',
    ],
    [
      'sees data that lived in one zone',
      { ...TWO_ZONES, traffic: [{ kind: 'read', rate: 6 }], change: { zones: true } },
      'outage',
      'replica over there',
    ],
    [
      'sees that half a system must carry everything',
      {
        ...TWO_ZONES,
        parts: [...TWO_ZONES.parts, 'replica 13 7'],
        wires: [...TWO_ZONES.wires, 'db > replica', 'server > replica', 'server2 > replica'],
        traffic: [
          { kind: 'page', rate: 6 },
          { kind: 'page', rate: 60, from: 5 },
        ],
        change: { zones: true },
      },
      'outage',
      'must take all the traffic, not half of it',
    ],
    [
      'tells broken hardware from too much work',
      {
        ...CHAIN,
        traffic: [{ kind: 'read', rate: 6 }],
        incidents: [{ at: 4, type: 'crash', target: 'db' }],
      },
      'down-',
      'A second one would keep serving',
    ],
    [
      'recognises connections that stay open',
      { ...CHAIN, traffic: [{ kind: 'chat', rate: 25 }] },
      'connections',
      'their own gateway',
    ],
    [
      'sends the owner of a slow queue to its workers',
      {
        parts: [...FLEET.parts, 'queue 7 6', 'worker 9 6'],
        wires: ['www > lb', 'lb > asg', 'asg > queue', 'queue > worker', 'worker > db'],
        steps: FLEET.steps,
        traffic: [{ kind: 'write', rate: 50 }],
        change: { unlocked: NO_SHARDS },
      },
      'queue-',
      'only holds a longer line',
    ],
    [
      'sees that the workers wait for the database too',
      {
        parts: [...FLEET.parts, 'queue 7 6', 'worker 9 6', 'worker2 9 7'],
        wires: [
          ...['www > lb', 'lb > asg', 'asg > queue', 'asg > db'],
          ...['queue > worker', 'queue > worker2', 'worker > db', 'worker2 > db'],
        ],
        steps: [...FLEET.steps, ['upgrade', 'worker'], ['upgrade', 'worker2']],
        traffic: [
          { kind: 'write', rate: 50 },
          { kind: 'read', rate: 12 },
        ],
        change: { unlocked: NO_SHARDS },
      },
      'queue-',
      'More workers would only ask it for more',
    ],
    [
      'finds who was not linked to the copy',
      {
        ...TWO_ZONES,
        parts: [...TWO_ZONES.parts, 'replica 13 7'],
        wires: [...TWO_ZONES.wires, 'db > replica'],
        traffic: [{ kind: 'read', rate: 6 }],
        change: { zones: true },
      },
      'outage',
      'linked to it',
    ],
    [
      'does not sell a rate limiter to those who have one',
      {
        parts: ['limiter 3 4', 'server 5 4', 'db 9 4'],
        wires: ['www > limiter', 'limiter > server', 'server > db'],
        traffic: [
          { kind: 'flood', rate: 400 },
          { kind: 'read', rate: 4 },
        ],
      },
      'flood',
      'a few of very many is still a crowd',
    ],
    [
      'does not propose a size that is not for sale',
      {
        parts: ['lb 3 4', 'asg 5 4', 'db 6 4'],
        wires: ['www > lb', 'lb > asg', 'asg > db'],
        steps: [
          ['upgrade', 'asg'],
          ['upgrade', 'asg'],
        ],
        traffic: [{ kind: 'page', rate: 200 }],
        change: { unlocked: NO_CDN },
      },
      'server-',
      'the biggest on sale',
    ],
    [
      'recognises a record that everybody wants',
      {
        parts: ['lb 3 4', 'asg 5 4', 'shard 8 4', 'db 11 3', 'db2 11 6'],
        wires: ['www > lb', 'lb > asg', 'asg > shard', 'shard > db', 'shard > db2'],
        steps: FLEET.steps,
        traffic: [{ kind: 'read', rate: 45, hot: 0.95 }],
      },
      'hot-',
      'More shards will not divide it',
    ],
    [
      'finds the bug behind the crash',
      {
        ...CHAIN,
        traffic: [{ kind: 'read', rate: 5 }],
        incidents: [{ at: 1, type: 'badDeploy', bugs: 3 }],
      },
      'bugs',
      'three times to roll back',
    ],
  ])('%s', (_, scene, id, text) => {
    const cause = autopsy(scene);
    expect(cause?.id).toMatch(new RegExp(`^${id}`));
    expect(cause?.advice).toContain(text);
  });

  it('forgets the waves before', () => {
    const sim = board({ ...CHAIN, traffic: [{ kind: 'inject', rate: 6 }] });
    sim.startWave();
    while (sim.phase === 'wave') sim.step();
    expect(sim.diary.breached).toBeGreaterThan(0);
    sim.diary.startWave();
    expect(sim.diary).toMatchObject({ breached: 0, late: 0, failed: 0, worst: null });
  });
});

describe('where the player judges the risks', () => {
  const scene: Case = { ...CHAIN, traffic: [{ kind: 'inject', rate: 1 }] };

  it('the advisor keeps the forecast to itself', () => {
    expect(advise(board({ ...scene, change: { unwarned: true } }))).toEqual([]);
  });

  it('it still sees what is not connected', () => {
    const parts = [...CHAIN.parts, 'cache 7 7'];
    const [insight] = advise(board({ ...scene, parts, change: { unwarned: true } }));
    expect(insight?.id).toMatch(/^orphan-/);
  });

  it('these are the levels from the third act on', () => {
    for (const { act, unwarned } of LEVELS) expect(unwarned ?? false).toBe(ACTS.indexOf(act) >= 2);
  });
});

it('explains a defeat by its cause, and shows the busiest parts', () => {
  const sim = board({
    ...FLEET,
    traffic: [{ kind: 'read', rate: 60 }],
    change: { errorBudget: 20 },
  });
  sim.startWave();
  while (sim.phase === 'wave') sim.step();
  expect(sim.phase).toBe('lost');
  const { wave, cause, loads } = postMortem(sim);
  expect(wave).toBe('Test');
  expect(cause?.id).toMatch(/^(store|down)-/);
  expect(loads.length).toBeGreaterThan(0);
  expect(loads.map(({ load }) => load)).toEqual(
    loads.map(({ load }) => load).sort((a, b) => b - a),
  );
});

it('blames the queue that never kept its promise', () => {
  const sim = board({
    parts: [...FLEET.parts, 'queue 7 6', 'worker 9 6'],
    wires: [...FLEET.wires, 'asg > queue', 'queue > worker', 'worker > db'],
    steps: [...FLEET.steps, ['upgrade', 'queue'], ['upgrade', 'queue']],
    traffic: [{ kind: 'write', rate: 14 }],
    change: { errorBudget: 10 },
  });
  sim.startWave();
  while (sim.phase === 'wave') sim.step();
  expect(sim.phase).toBe('lost');
  expect(postMortem(sim).cause?.id).toBe('unfinished');
});

it('reads the health of a part from its load', () => {
  const [server] = [...board({ ...CHAIN, traffic: [] }).nodes].filter((n) => n.kind === 'server');
  const at = (change: object) => healthOf({ ...server!, ...change });
  expect(at({ load: 0 })).toBe('idle');
  expect(at({ load: 0.5 })).toBe('ok');
  expect(at({ load: 0.8 })).toBe('busy');
  expect(at({ load: 1 })).toBe('saturated');
  expect(at({ load: 0.5, downTicks: 10 })).toBe('down');
});

it('says first who is not connected, and does not blame the parts behind', () => {
  const titles = (id: string) => advise(new OpsSim(levelById(id)!, 1)).map(({ title }) => title);
  expect(titles('hug-of-death')).toEqual(['The internet is not connected yet']);
  expect(titles('second-opinion')).toEqual(['Asia is not connected yet']);
});

it('does not ask for a search index that already answers the searches', () => {
  const level = levelById('did-you-mean')!;
  const { sim } = play(level, SOLUTIONS[level.id]!);
  const db = [...sim.nodes].find(({ kind }) => kind === 'db')!;
  const asked = (kind: string) => (kind === 'search' ? 9 : kind === 'read' ? 5 : 0);
  expect(saturatedStore(sim, db, asked).advice).toContain('Mostly reads');
  // Without the index, every search is for the database again.
  const index = [...sim.nodes].find(({ kind }) => kind === 'index')!;
  sim.sell(index.id);
  for (const { id, kind } of sim.nodes) if (kind === 'asg') sim.link(id, db.id);
  expect(saturatedStore(sim, db, asked).advice).toContain('Searching scans every row');
});

it('explains that two firewalls in a row are a pair, and not a chain', () => {
  const sim = new OpsSim({ ...levelById('quote-unquote')!, cash: 1000 });
  const [first, second] = [sim.place('waf', 3, 1), sim.place('waf', 3, 8)].map(({ id }) => id!);
  const [balancer] = [...sim.nodes].filter(({ kind }) => kind === 'lb');
  sim.link(sim.internet.id, first!);
  sim.link(first!, second!);
  sim.link(second!, balancer!.id);
  expect(advise(sim)[0]).toMatchObject({ id: `pair-${first}`, title: 'waf-1 leads nowhere' });
  sim.link(first!, balancer!.id);
  expect(advise(sim).map(({ id }) => id)).not.toContain(`pair-${first}`);
});
