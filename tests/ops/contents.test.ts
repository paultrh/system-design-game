import { describe, expect, it } from 'vitest';
import { advise } from '../../src/core/ops/advisor';
import { postMortem } from '../../src/core/ops/post-mortem';
import { levelById } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import { play } from './playthrough';
import type { Step } from '../../src/core/ops/solution';
import { SOLUTIONS } from './solutions';

/** The solution of a level, without some of its links and with a few more steps at the start. */
function playWith(id: string, missing: string[], extra: Step[] = []) {
  const level = levelById(id)!;
  const { waves, ...rest } = SOLUTIONS[id]!;
  const kept = waves.map((wave) =>
    wave.filter((step) => step[0] !== 'link' || !missing.includes(`${step[1]} > ${step[2]}`)),
  );
  kept[0]!.push(...extra);
  return play(level, { ...rest, waves: kept }, { thrifty: true }).sim;
}

describe('a level is lost when', () => {
  // Each of these used to be a win, or could have been one with enough money.
  it.each([
    ['one server of several cannot reach the database', 'lights-out', ['s4 > d']],
    ['posts never enter the queue that fills the timelines', 'home-timeline', ['a > q']],
    ['workers cannot store the posts', 'home-timeline', ['w > d', 'w2 > d']],
    ['one worker cannot fill the timelines', 'home-timeline', ['w2 > f']],
    ['nobody counts the sales', 'dashboard', ['w > dw', 'w2 > dw', 'w3 > dw']],
    ['nobody stores the sales', 'dashboard', ['w > d', 'w2 > d']],
    ['photos have no storage', 'pretty-pictures', ['s1 > st', 's2 > st']],
    ['finished videos are not saved', 'upload-complete', ['t1 > st', 't2 > st']],
  ])('%s', (_, id, missing) => {
    expect(playWith(id, missing).phase).toBe('lost');
  });

  it('videos are read from another storage than the one that gets them', () => {
    const wrong: Step[] = [
      ['place', 'storage', 15, 1, 'other'],
      ['link', 't1', 'other'],
    ];
    expect(playWith('upload-complete', ['t1 > st', 't2 > st'], wrong).phase).toBe('lost');
  });
});

it('says which component had no way to its data', () => {
  const sim = playWith('lights-out', ['s4 > d']);
  // Few requests failed, so the budget alone would not explain the defeat.
  expect(sim.errorBudget).toBeGreaterThan(0);
  expect(sim.openDeadEnds()).not.toHaveLength(0);
  const { cause } = postMortem(sim);
  expect(cause?.title).toMatch(/app-\d|write/i);
  expect(cause?.advice).toContain('database');
});

it('forgives a link that is repaired before the end of the wave', () => {
  const run = (repairs: boolean) => {
    const sim = new OpsSim({ ...levelById('hello-world')!, cash: 1000, errorBudget: 1000 }, 1);
    const server = sim.place('server', 4, 4).id!;
    const db = sim.place('db', 7, 4).id!;
    sim.link(sim.internet.id, server);
    const outcomes: boolean[] = [];
    while (!sim.finished) {
      sim.startWave();
      while (sim.phase === 'wave') {
        sim.step();
        if (repairs && sim.waveIndex === 1 && sim.waveTick === 200) sim.link(server, db);
      }
      outcomes.push(sim.phase !== 'lost');
    }
    return outcomes;
  };
  // The first wave only asks for pages, which need no data.
  expect(run(false)).toEqual([true, false]);
  expect(run(true)).toEqual([true, true, true]);
});

it('warns about a store that will not get its data, before anybody asks for it', () => {
  const sim = new OpsSim({ ...levelById('home-timeline')!, cash: 5000 }, 1);
  const [server, db] = ['asg', 'db'].map((kind) => [...sim.nodes].find((n) => n.kind === kind)!.id);
  const feeds = sim.place('feeds', 11, 3).id!;
  const queue = sim.place('queue', 9, 6).id!;
  const worker = sim.place('worker', 12, 6).id!;
  const warned = () => advise(sim).some(({ id }) => id === `incomplete-${feeds}`);
  sim.link(server!, feeds);
  sim.link(server!, queue);
  sim.link(queue, worker);
  sim.link(worker, feeds);
  expect(warned()).toBe(true);
  sim.link(worker, db!);
  expect(warned()).toBe(false);
});

it('does not trust a router that ignores a database in use', () => {
  const sim = new OpsSim({ ...levelById('shard-happens')!, cash: 5000 }, 1);
  const [server, db] = ['asg', 'db'].map((kind) => [...sim.nodes].find((n) => n.kind === kind)!.id);
  const router = sim.place('shard', 9, 4).id!;
  const second = sim.place('db', 11, 6).id!;
  // The old way to the first database is still there.
  sim.link(server!, db!);
  sim.link(server!, router);
  sim.link(router, second);
  const node = sim.topology.nodes.get(router)!;
  expect(sim.topology.canServe(node, 'get')).toBe(false);
  sim.link(router, db!);
  expect(sim.topology.canServe(node, 'get')).toBe(true);
});
