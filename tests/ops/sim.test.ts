import { describe, expect, it } from 'vitest';
import { advise } from '../../src/core/ops/advisor';
import { postMortem } from '../../src/core/ops/post-mortem';
import type { Wave } from '../../src/core/ops/level';
import { atDifficulty } from '../../src/core/ops/difficulty';
import { LEVELS, levelById } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import type { ComponentKind, NodeId } from '../../src/core/ops/types';
import { play } from './playthrough';
import { chain, node, run, sandbox } from './sandbox';
import { SOLUTIONS } from './solutions';

describe('wiring rules', () => {
  it('refuses to expose a database to the internet', () => {
    const sim = sandbox({});
    const { id } = sim.place('db', 3, 3);
    const result = sim.link(sim.internet.id, id!);
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.reason).toMatch(/data store/);
  });

  it('refuses cycles', () => {
    const sim = sandbox({});
    const waf = sim.place('waf', 3, 3).id!;
    const limiter = sim.place('limiter', 5, 3).id!;
    expect(sim.link(waf, limiter).ok).toBe(true);
    expect(sim.link(limiter, waf).ok).toBe(false);
  });

  it('re-points a component that has a single output', () => {
    const sim = sandbox({});
    const a = sim.place('server', 3, 3).id!;
    const b = sim.place('server', 3, 5).id!;
    sim.link(sim.internet.id, a);
    sim.link(sim.internet.id, b);
    expect(sim.topology.targets(sim.internet.id).map((n) => n.id)).toEqual([b]);
  });

  it('refunds part of the price, upgrades included', () => {
    const sim = sandbox({});
    const { id } = sim.place('server', 3, 3);
    sim.upgrade(id!);
    const before = sim.cash;
    sim.sell(id!);
    expect(sim.cash - before).toBe(Math.floor((100 + 140) * 0.7));
  });
});

describe('traffic', () => {
  it('answers reads through server and database', () => {
    const sim = sandbox({ spawns: [{ kind: 'read', rate: 2 }] });
    chain(sim, 'server', 'db');
    run(sim);
    expect(sim.totals.success).toBeGreaterThan(20);
    expect(sim.totals.failed).toBe(0);
  });

  it('never leaks slots, even when requests fail en masse', () => {
    const sim = sandbox({
      spawns: [
        { kind: 'read', rate: 40, to: 10 },
        { kind: 'write', rate: 20, to: 10 },
      ],
      incidents: [
        { at: 3, type: 'crash', target: 'server' },
        { at: 5, type: 'crash', target: 'db' },
      ],
    });
    const [lb, server, cache, db] = chain(sim, 'lb', 'server', 'cache', 'db');
    sim.link(server!, db!);
    run(sim, () => {
      for (const n of sim.nodes) {
        expect(n.busy).toBeGreaterThanOrEqual(0);
        expect(n.inbound).toBeGreaterThanOrEqual(0);
      }
      if (sim.requests.size === 0) {
        for (const id of [lb, server, cache, db]) expect(node(sim, id).busy).toBe(0);
      }
    });
    expect(sim.totals.failed).toBeGreaterThan(50);
  });

  it('spares the database once the cache is warm', () => {
    const sim = sandbox({ spawns: [{ kind: 'read', rate: 6 }] });
    const [, cache, db] = chain(sim, 'server', 'cache', 'db');
    let reads = 0;
    run(sim, () => (reads = node(sim, db).stats.reads));
    expect(node(sim, cache).stats.hits).toBeGreaterThan(reads);
  });

  it('accepts writes during a database outage when they are queued', () => {
    const incident = { at: 4, type: 'crash', target: 'db' } as const;
    const wave = { spawns: [{ kind: 'write', rate: 3 }], incidents: [incident] } as const;

    const direct = sandbox(wave);
    chain(direct, 'server', 'db');
    run(direct);

    const queued = sandbox(wave);
    chain(queued, 'server', 'queue', 'worker', 'db');
    run(queued);

    expect(direct.totals.failed).toBeGreaterThan(5);
    expect(queued.totals.failed).toBe(0);
  });

  it('promotes a replica when the primary is down', () => {
    const sim = sandbox({
      spawns: [{ kind: 'write', rate: 2 }],
      incidents: [{ at: 4, type: 'zoneOutage', zone: 'A', duration: 10 }],
    });
    const server = sim.place('server', 4, 7).id!;
    const db = sim.place('db', 8, 2).id!;
    const replica = sim.place('replica', 8, 7).id!;
    for (const [a, b] of [
      [sim.internet.id, server],
      [server, db],
      [db, replica],
      [server, replica],
    ] as const) {
      expect(sim.link(a, b).ok).toBe(true);
    }
    run(sim);
    expect(node(sim, replica).stats.writes).toBeGreaterThan(5);
    expect(sim.totals.failed).toBeLessThan(5);
  });

  it('filters attacks before they reach the data', () => {
    const wave = { spawns: [{ kind: 'inject', rate: 3 }] } as const;
    const open = sandbox(wave);
    chain(open, 'server', 'db');
    run(open);
    const guarded = sandbox(wave);
    chain(guarded, 'waf', 'server', 'db');
    run(guarded);
    expect(open.totals.breaches).toBeGreaterThan(30);
    expect(guarded.totals.breaches).toBeLessThan(5);
  });

  it('scales groups out under load and back in afterwards', () => {
    const sim = sandbox({ duration: 60, spawns: [{ kind: 'read', rate: 22, to: 25 }] });
    const [asg] = chain(sim, 'asg', 'cache', 'db');
    let peak = 0;
    let last = 0;
    run(sim, () => {
      last = node(sim, asg).instances;
      peak = Math.max(peak, last);
    });
    expect(peak).toBeGreaterThan(1);
    expect(last).toBeLessThan(peak);
  });
});

describe('a hot key', () => {
  const reads = (hot: number, shards: number) => {
    const sim = sandbox({ duration: 14, spawns: [{ kind: 'read', rate: 20, hot }] });
    const [server, router] = chain(sim, 'server', 'shard');
    // Room for everybody, so that only the databases can be too small.
    Object.assign(node(sim, server), { level: 3, instances: 4 });
    const dbs = Array.from({ length: shards }, (_, i) => sim.place('db', 9, 2 * i).id!);
    for (const db of dbs) sim.link(router!, db);
    return { sim, server: server!, dbs };
  };
  const served = (sim: OpsSim, dbs: NodeId[]) => dbs.map((id) => node(sim, id).stats.reads);

  it('stays on one shard, however many there are', () => {
    const { sim, dbs } = reads(1, 4);
    const advice: string[] = [];
    run(sim, () => {
      if (sim.waveTick % 40 === 0) advice.push(...advise(sim).map(({ id }) => id));
    });
    const [first, ...others] = served(sim, dbs);
    expect(first).toBeGreaterThan(50);
    expect(others).toEqual([0, 0, 0]);
    expect(sim.totals.failed).toBeGreaterThan(20);
    expect(advice).toContain(`hot-${dbs[0]}`);
  });

  it('is no problem when everybody wants something else', () => {
    const { sim, dbs } = reads(0, 4);
    run(sim);
    expect(Math.min(...served(sim, dbs))).toBeGreaterThan(30);
    expect(sim.totals.failed).toBe(0);
  });

  it('is not found in the copy of another shard', () => {
    const { sim, server, dbs } = reads(1, 2);
    const copy = sim.place('replica', 11, 2).id!;
    sim.link(dbs[1]!, copy);
    sim.link(server, copy);
    run(sim);
    expect(node(sim, copy).stats.reads).toBe(0);
  });
});

describe('promises', () => {
  const orders = { duration: 14, spawns: [{ kind: 'write', rate: 25 }] } as const;
  const shop = (workers: number, errorBudget = 10_000) => {
    const sim = sandbox(orders, { errorBudget });
    const [server, queue, first, db] = chain(sim, 'server', 'queue', 'worker', 'db');
    for (const id of [server, queue, db]) node(sim, id).level = 3;
    for (let i = 1; i < workers; i++) {
      const id = sim.place('worker', 7, 4 + i).id!;
      sim.link(queue!, id);
      sim.link(id, db!);
    }
    node(sim, first).level = workers > 1 ? 3 : 1;
    run(sim);
    return sim;
  };

  it('counts accepted jobs that nobody finished as failures', () => {
    const slow = shop(1);
    expect(slow.totals.failures.unfinished).toBeGreaterThan(20);
    expect(slow.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'announce', tone: 'danger' }),
    );
    expect(shop(3).totals.failures.unfinished).toBe(0);
  });

  it('can lose a wave that way, and says so', () => {
    const sim = shop(1, 20);
    expect(sim.phase).toBe('lost');
    expect(postMortem(sim).cause?.title).toMatch(/never finished/);
  });
});

describe('people who press refresh', () => {
  const sale = (retries: number, ceiling = 0) => {
    const sim = sandbox(
      {
        duration: 30,
        spawns: [
          { kind: 'read', rate: 8 },
          { kind: 'read', rate: 80, from: 5, to: 8 },
        ],
      },
      { retries, ceilings: true },
    );
    const [limiter] = chain(sim, 'limiter', 'server', 'db');
    expect(sim.setCeiling(limiter!, ceiling).ok).toBe(true);
    let last = 0;
    run(sim, () => {
      if (sim.drainEvents().some((e) => e.type === 'fail')) last = sim.waveTick / 20;
    });
    return { totals: sim.totals, last };
  };

  it('keep a system down after the rush that broke it', () => {
    expect(sale(3).last).toBeGreaterThan(sale(0).last + 8);
  });

  it('count as one failure, not as many', () => {
    const { success, failed } = sale(3).totals;
    const calm = sale(0).totals;
    expect(Math.abs(success + failed - calm.success - calm.failed)).toBeLessThan(15);
  });

  it('are spared the wait by a ceiling, unless it is set too high', () => {
    const { failures } = sale(3, 15).totals;
    expect(failures.refused).toBeGreaterThan(50);
    expect(failures.timeout + failures.overload + failures.down).toBe(0);
    expect(sale(3, 500).totals.failures.refused).toBe(0);
  });

  it('are asked to come back only by a rate limiter, in levels that say so', () => {
    const sim = sandbox({});
    expect(sim.setCeiling(sim.place('limiter', 3, 3).id!, 20).ok).toBe(false);
  });
});

describe('copies that lag', () => {
  /** Writes to a database in zone A, which goes dark after 8 seconds. */
  const bank = (safe: boolean, copyRows: number[], zone: 'A' | 'B' = 'A') => {
    const sim = sandbox(
      {
        spawns: [{ kind: 'write', rate: 6 }],
        incidents: [{ at: 8, type: 'zoneOutage', zone, duration: 6 }],
      },
      { copiesLag: true },
    );
    const server = sim.place('asg', 3, 7).id!;
    const db = sim.place('db', 7, 2).id!;
    sim.link(sim.internet.id, server);
    sim.link(server, db);
    for (const row of copyRows) {
      const copy = sim.place('replica', 9, row).id!;
      sim.link(db, copy);
      sim.link(server, copy);
    }
    Object.assign(node(sim, server), { level: 3, instances: 4 });
    expect(sim.setSafe(db, safe).ok).toBe(true);
    run(sim);
    return sim;
  };

  it('lose the last seconds in a fast failover, and nothing in a safe one', () => {
    expect(bank(false, [7]).totals.failures.lost).toBeGreaterThan(8);
    expect(bank(true, [7]).totals.failures.lost).toBe(0);
  });

  it('lose nothing when no copy takes over: the disk survives', () => {
    expect(bank(false, []).totals.failures.lost).toBe(0);
    expect(bank(false, [3]).totals.failures.lost).toBe(0);
  });

  it('make a safe database refuse writes when none is up', () => {
    expect(bank(true, [7], 'B').totals.failures.down).toBeGreaterThan(20);
    expect(bank(true, [7, 3], 'B').totals.failures.down).toBeLessThan(5);
    expect(bank(false, [7], 'B').totals.failures.down).toBeLessThan(5);
  });

  it('are a matter for the levels that say so', () => {
    const sim = sandbox({});
    const db = sim.place('db', 7, 2).id!;
    expect(sim.setSafe(db, true).ok).toBe(false);
  });
});

describe('trouble that is not yours', () => {
  it('a provider that hangs stops the workers, not the queue', () => {
    const sim = sandbox({
      duration: 14,
      spawns: [{ kind: 'write', rate: 5 }],
      incidents: [{ at: 2, type: 'stall', who: 'The bank', duration: 6 }],
    });
    const [, queue, worker] = chain(sim, 'server', 'queue', 'worker', 'db');
    let parked = 0;
    let working = 0;
    run(sim, () => {
      if (sim.waveTick !== 7 * 20) return;
      parked = node(sim, queue).jobs.length;
      working = node(sim, worker).busy;
      expect(advise(sim).map(({ id }) => id)).toContain('stall');
    });
    expect(parked).toBeGreaterThan(15);
    expect(working).toBe(0);
    expect(sim.stall).toBeNull();
    expect(sim.totals.failed).toBe(0);
  });

  it('zones without contact: only a copy in the same zone can confirm', () => {
    const refused = (copyRow: number) => {
      const sim = sandbox(
        {
          spawns: [{ kind: 'write', rate: 5 }],
          incidents: [{ at: 5, type: 'split', duration: 6 }],
        },
        { copiesLag: true, safe: true },
      );
      const [, db] = chain(sim, 'server', 'db');
      sim.link(db!, sim.place('replica', 9, copyRow).id!);
      run(sim);
      return sim.totals.failures.down;
    };
    expect(refused(2)).toBe(0);
    expect(refused(8)).toBeGreaterThan(15);
  });

  it('no cache answers what is new', () => {
    const hits = (cold: number) => {
      const sim = sandbox({ spawns: [{ kind: 'read', rate: 5, cold }] });
      const [, cache] = chain(sim, 'server', 'cache', 'db');
      run(sim);
      return node(sim, cache).stats.hits;
    };
    expect(hits(1)).toBe(0);
    expect(hits(0)).toBeGreaterThan(30);
  });
});

it('says so when the only copy of the data is in the dark zone', () => {
  const titleWith = (copy: boolean) => {
    const sim = sandbox({
      spawns: [{ kind: 'read', rate: 4 }],
      incidents: [{ at: 4, type: 'zoneOutage', zone: 'A', duration: 6 }],
    });
    const [, db] = chain(sim, 'server', 'db');
    if (copy) sim.link(db!, sim.place('replica', 9, 8).id!);
    let title = '';
    run(sim, () => {
      if (sim.outage) title = advise(sim).find(({ id }) => id === 'outage')!.title;
    });
    return title;
  };
  expect(titleWith(false)).toContain('nothing outside it has the data');
  expect(titleWith(true)).toBe('Zone A is dark');
});

describe('Murphy’s law', () => {
  const struck = (rows: number[], seed = 1, idle = 0) => {
    const sim = sandbox(
      {
        duration: 14,
        spawns: [{ kind: 'read', rate: 2 }],
        incidents: [
          { at: 2, type: 'zoneOutage', zone: 'busiest', duration: 2 },
          { at: 6, type: 'zoneOutage', zone: 'other', duration: 2 },
        ],
      },
      {},
      seed,
    );
    const lb = sim.place('lb', 4, 4).id!;
    sim.link(sim.internet.id, lb);
    rows.forEach((row, i) => sim.link(lb, sim.place('server', 7 + i, row).id!));
    for (let i = 0; i < idle; i++) sim.place('server', 12 + i, 9);
    const zones: string[] = [];
    run(sim, () => {
      const zone = sim.outage?.zone;
      if (zone && zones.at(-1) !== zone) zones.push(zone);
    });
    return zones.join('');
  };

  it('strikes the zone with more parts at work, then the other one', () => {
    expect(struck([1, 2, 7])).toBe('AB');
    expect(struck([1, 7, 8])).toBe('BA');
  });

  it('is not fooled by parts that receive no traffic', () => {
    expect(struck([1, 2], 1, 4)).toBe('AB');
  });

  it('leaves a tie to the seed', () => {
    const seen = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => struck([1, 7], seed));
    expect(new Set(seen)).toEqual(new Set(['AB', 'BA']));
    expect(struck([1, 7], 3)).toBe(seen[2]);
  });
});

describe('a group in a zone outage', () => {
  const survivors = (instances: number, y: number) => {
    const sim = sandbox({
      spawns: [{ kind: 'read', rate: 4 }],
      incidents: [{ at: 2, type: 'zoneOutage', zone: 'A', duration: 10 }],
    });
    const group = sim.place('asg', 4, y).id!;
    const db = sim.place('db', 7, 8).id!;
    sim.link(sim.internet.id, group);
    sim.link(group, db);
    node(sim, group).instances = instances;
    let after = 0;
    run(sim, () => {
      if (sim.waveTick === 40)
        after = node(sim, group).downTicks > 0 ? 0 : node(sim, group).instances;
      for (const n of sim.nodes) expect(n.busy).toBeGreaterThanOrEqual(0);
    });
    return after;
  };

  it('loses half of its servers, wherever it is drawn', () => {
    expect(survivors(6, 2)).toBe(3);
    expect(survivors(6, 7)).toBe(3);
  });

  it('is gone when its only server stood in that zone', () => {
    expect(survivors(1, 2)).toBe(0);
    expect(survivors(1, 7)).toBe(1);
  });
});

describe('bugs', () => {
  const wave = {
    duration: 30,
    spawns: [{ kind: 'page', rate: 1 }],
    incidents: [{ at: 1, type: 'badDeploy', bugs: 1 }],
  } as const;

  it('are squashed by monitoring in range, and only in range', () => {
    const near = sandbox(wave);
    chain(near, 'server');
    near.place('monitor', 4, 5);
    let seen = 0;
    run(near, () => {
      seen = Math.max(seen, near.bugs.size);
      if (near.waveTick === 200) expect(near.bugs.size).toBe(0);
    });
    expect(seen).toBe(1);

    const far = sandbox(wave);
    chain(far, 'server');
    far.place('monitor', 15, 9);
    run(far, () => {
      if (far.waveTick === 200) expect(far.bugs.size).toBeGreaterThan(0);
    });
  });
});

describe('advisor', () => {
  it('names the missing path before the wave starts', () => {
    const sim = sandbox({ spawns: [{ kind: 'write', rate: 1 }] });
    chain(sim, 'server');
    expect(advise(sim)[0]).toMatchObject({ id: 'gap-put', severity: 'critical' });
  });

  it('blames the saturated database rather than the servers waiting on it', () => {
    const sim = sandbox({ spawns: [{ kind: 'write', rate: 12 }] });
    const [server, db] = chain(sim, 'server', 'db');
    node(sim, server).level = 3;
    let title = '';
    run(sim, () => {
      if (sim.waveTick === 200) title = advise(sim).find((i) => i.nodeId === db)?.advice ?? '';
    });
    expect(title).toMatch(/Mostly writes/);
  });
});

it('is deterministic', () => {
  const level = LEVELS.at(-1)!;
  const summary = () => {
    const { sim } = play(level, SOLUTIONS[level.id]!, { seed: 42 });
    return [sim.tick, sim.cash, sim.errorBudget, JSON.stringify(sim.totals)];
  };
  expect(summary()).toEqual(summary());
});

describe('one source of truth', () => {
  it('refuses a second independent database, but lets a shard router own several', () => {
    const sim = sandbox({});
    const [server] = chain(sim, 'server', 'db');
    const other = sim.place('db', 9, 6).id!;
    expect(sim.link(server!, other)).toMatchObject({ ok: false });
    const router = sim.place('shard', 9, 2).id!;
    expect(sim.link(server!, router).ok).toBe(true);
    expect(sim.link(router, other).ok).toBe(true);
  });
});

describe('product features', () => {
  const answered = (sim: OpsSim) => {
    run(sim);
    return sim.availability;
  };

  it('searches slowly in a database and quickly in an index fed by it', () => {
    const wave: Partial<Wave> = { spawns: [{ kind: 'search', rate: 12 }] };
    const scan = sandbox(wave);
    const [bare] = chain(scan, 'server', 'db');
    node(scan, bare).level = 3;
    expect(answered(scan)).toBeLessThan(0.6);

    const sim = sandbox(wave);
    const [server, db] = chain(sim, 'server', 'db');
    node(sim, server).level = 3;
    const index = sim.place('index', 7, 6).id!;
    sim.link(server!, index);
    expect(sim.topology.canServe(node(sim, index), 'find')).toBe(false);
    sim.link(db!, index);
    expect(answered(sim)).toBe(1);
  });

  it('serves timelines from the store only when queue workers keep it fresh', () => {
    const sim = sandbox({
      spawns: [
        { kind: 'feed', rate: 8 },
        { kind: 'post', rate: 2 },
      ],
    });
    const [server, queue, worker] = chain(sim, 'server', 'queue', 'worker');
    node(sim, server).level = 3;
    const db = sim.place('db', 9, 2).id!;
    const feeds = sim.place('feeds', 9, 6).id!;
    for (const id of [db, feeds]) sim.link(server!, id);
    sim.link(worker!, db);
    expect(sim.topology.canServe(node(sim, feeds), 'feed')).toBe(false);
    sim.link(worker!, feeds);
    expect(answered(sim)).toBe(1);
    // Every post was copied into the timelines, and none gathered from the database.
    expect(node(sim, feeds).stats.served).toBeGreaterThan(node(sim, queue).stats.served);
    expect(node(sim, db).stats.served).toBe(node(sim, queue).stats.served);
  });

  it('holds more live connections on a gateway than on a server', () => {
    const build = (kind: ComponentKind) => {
      const sim = sandbox({ spawns: [{ kind: 'chat', rate: 14 }] });
      const [host] = chain(sim, kind, 'db');
      const db = [...sim.nodes].find((n) => n.kind === 'db')!;
      db.level = 3;
      expect(host).toBeDefined();
      return answered(sim);
    };
    expect(build('server')).toBeLessThan(0.7);
    expect(build('gateway')).toBe(1);
  });

  it('makes cut connections dial again at the surviving gateway', () => {
    const sim = sandbox({
      spawns: [{ kind: 'chat', rate: 10 }],
      incidents: [{ at: 10, type: 'zoneOutage', zone: 'B', duration: 30 }],
    });
    const lb = sim.place('lb', 3, 4).id!;
    const db = sim.place('db', 9, 2).id!;
    node(sim, db).level = 3;
    sim.link(sim.internet.id, lb);
    for (const y of [2, 7]) {
      const gateway = sim.place('gateway', 6, y).id!;
      sim.link(lb, gateway);
      sim.link(gateway, db);
    }
    expect(answered(sim)).toBeGreaterThan(0.97);
    expect(sim.totals.failures.crash).toBe(0);
  });
});

it('fails over to the replica of the shard that is down', () => {
  const survive = (withReplicas: boolean) => {
    const sim = sandbox({
      spawns: [{ kind: 'write', rate: 6 }],
      incidents: [{ at: 5, type: 'zoneOutage', zone: 'A', duration: 10 }],
    });
    const server = sim.place('server', 4, 7).id!;
    node(sim, server).level = 3;
    const router = sim.place('shard', 6, 7).id!;
    sim.link(sim.internet.id, server);
    sim.link(server, router);
    for (const x of [9, 11]) {
      const db = sim.place('db', x, 3).id!;
      sim.link(router, db);
      if (withReplicas) sim.link(db, sim.place('replica', x, 8).id!);
    }
    run(sim);
    return sim.availability;
  };
  expect(survive(false)).toBeLessThan(0.7);
  expect(survive(true)).toBeGreaterThan(0.95);
});

it('promotes one copy only, however many there are', () => {
  const sim = sandbox({
    spawns: [{ kind: 'write', rate: 5 }],
    incidents: [{ type: 'crash', at: 5, target: 'db' }],
  });
  const server = sim.place('server', 5, 4).id!;
  const db = sim.place('db', 8, 2).id!;
  const copies = [sim.place('replica', 8, 5).id!, sim.place('replica', 8, 7).id!];
  sim.link(sim.sources[0]!.id, server);
  sim.link(server, db);
  for (const copy of copies) {
    sim.link(db, copy);
    sim.link(server, copy);
  }
  const duties = () => [db, ...copies].map((id) => sim.topology.duty(node(sim, id)));
  expect(duties()).toEqual(['primary', 'copy', 'copy']);
  sim.startWave();
  for (let i = 0; i < 6 * 20; i++) sim.step();
  expect(duties()).toEqual(['primary', 'promoted', 'copy']);
  for (let i = 0; i < 3 * 20; i++) sim.step();
  expect(node(sim, copies[0]!).stats.writes).toBeGreaterThan(5);
  expect(node(sim, copies[1]!).stats.writes).toBe(0);
});

it('never makes a search index the primary', () => {
  const sim = sandbox({
    spawns: [{ kind: 'write', rate: 5 }],
    incidents: [{ type: 'crash', at: 3, target: 'db' }],
  });
  const server = sim.place('server', 5, 4).id!;
  const db = sim.place('db', 8, 2).id!;
  const index = sim.place('index', 8, 5).id!;
  const replica = sim.place('replica', 8, 7).id!;
  sim.link(sim.sources[0]!.id, server);
  for (const store of [db, index, replica]) sim.link(server, store);
  // The index comes first, so it would be first in line.
  sim.link(db, index);
  sim.link(db, replica);
  sim.startWave();
  for (let i = 0; i < 4 * 20; i++) sim.step();
  expect(sim.topology.duty(node(sim, index))).toBeNull();
  expect(sim.topology.duty(node(sim, replica))).toBe('promoted');
});

it('shrinks groups back once the wave is over', () => {
  const wave = { name: 't', forecast: '', duration: 20, bonus: 0 };
  const waves = [
    { ...wave, spawns: [{ kind: 'read' as const, rate: 25 }] },
    { ...wave, spawns: [] },
  ];
  const sim = sandbox({}, { waves });
  const [group, db] = chain(sim, 'asg', 'db');
  sim.upgrade(db!);
  sim.upgrade(db!);
  expect(sim.upgrade(group!).ok).toBe(true);
  let peak = 0;
  run(sim, () => (peak = Math.max(peak, node(sim, group).instances)));
  expect(peak).toBeGreaterThan(2);
  expect(node(sim, group).instances).toBe(1);
});

it('lets players choose the size and the patience of a group', () => {
  const peakOf = (minimum: number, scaleAt: number) => {
    const sim = sandbox({ spawns: [{ kind: 'read', rate: 14 }] });
    const [group, db] = chain(sim, 'asg', 'db');
    sim.upgrade(db!);
    sim.upgrade(db!);
    expect(sim.setScaling(group!, minimum, scaleAt).ok).toBe(true);
    const first = node(sim, group).instances;
    let peak = 0;
    let least = Infinity;
    run(sim, () => {
      peak = Math.max(peak, node(sim, group).instances);
      least = Math.min(least, node(sim, group).instances);
    });
    return { first, least, peak };
  };
  expect(peakOf(3, 0.9)).toMatchObject({ first: 3, least: 3 });
  // Eager groups grow more, on the same traffic.
  expect(peakOf(1, 0.3).peak).toBeGreaterThan(peakOf(1, 0.9).peak);
  // Never beyond what its size allows.
  expect(peakOf(99, 0.75).first).toBe(4);
  const sim = sandbox({});
  expect(sim.setScaling(sim.place('server', 4, 4).id!, 2, 0.5).ok).toBe(false);
});

it('does not waste bad luck on parts that nobody uses', () => {
  const sim = sandbox({
    spawns: [{ kind: 'read', rate: 2 }],
    incidents: [{ at: 3, type: 'crash', target: 'server' }],
  });
  const [server] = chain(sim, 'server', 'db');
  for (let x = 1; x < 9; x++) sim.place('server', x, 9);
  let died = false;
  run(sim, () => {
    died ||= node(sim, server).downTicks > 0;
  });
  expect(died).toBe(true);
});

it('only spends money on what is bought, and earns none from traffic', () => {
  const sim = new OpsSim({ ...LEVELS[0]!, cash: 1000 }, 1);
  const server = sim.place('server', 4, 4).id!;
  const db = sim.place('db', 7, 4).id!;
  sim.link(sim.internet.id, server);
  sim.link(server, db);
  const { cash, cost } = sim;
  expect(cash + cost).toBe(1000);
  sim.startWave();
  while (sim.phase === 'wave') sim.step();
  expect(sim.cash).toBe(cash + sim.level.waves[0]!.bonus);
  expect(sim.totals.peakCost).toBe(cost);
});

it('remembers what the latest wave cost, and why', () => {
  const level = levelById('prime-time')!;
  const script = SOLUTIONS[level.id]!;
  const waves = script.waves.map((wave, i) =>
    i === 2 ? wave.filter(([verb]) => verb !== 'upgrade') : wave,
  );
  const costs: (number | undefined)[] = [];
  let reason: string | undefined;
  play(
    atDifficulty(level, 'normal'),
    { ...script, waves },
    {
      beforeWave: ({ lastWave }) => {
        costs.push(lastWave?.share);
        reason = lastWave?.cause?.title;
      },
    },
  );
  expect(costs[0]).toBeUndefined();
  expect(costs.at(-1)).toBeGreaterThan(0.1);
  expect(reason).toMatch(/could not keep up/);
});
