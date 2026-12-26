import { describe, expect, it } from 'vitest';
import { COMPONENTS } from '../../src/core/ops/components';
import { LEVELS, levelById } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import { TICKS_PER_SECOND } from '../../src/core/ops/types';
import type { ComponentKind, Op, TrafficKind } from '../../src/core/ops/types';

const seconds = (kind: ComponentKind, op: Op) => COMPONENTS[kind].service[op]! / TICKS_PER_SECOND;
const small = (kind: ComponentKind) => COMPONENTS[kind].slots[0]!;
const biggest = (kind: ComponentKind) => COMPONENTS[kind].slots.at(-1)!;
const missed = (kind: ComponentKind, op: Op) => 1 - COMPONENTS[kind].hitRate![op]!;

/** The highest rate that the forecast of a wave shows for this traffic. */
const peak = (id: string, wave: number, kind: TrafficKind): number =>
  Math.max(
    ...levelById(id)!
      .waves[wave]!.spawns.filter((spawn) => spawn.kind === kind)
      .map(({ rate }) => rate),
  );

/** How long a server keeps a slot for one of these, in a server with a database behind it. */
function heldByServer(kind: TrafficKind): number {
  const waves = [{ name: '', forecast: '', duration: 60, spawns: [{ kind, rate: 4 }], bonus: 0 }];
  const level = { ...levelById('hello-world')!, waves, cash: 1e6, errorBudget: 1e6 };
  const sim = new OpsSim(level, 1);
  const server = sim.place('server', 5, 4).id!;
  const db = sim.place('db', 9, 4).id!;
  sim.link(sim.internet.id, server);
  sim.link(server, db);
  for (const id of [server, server, db, db]) sim.upgrade(id);
  sim.startWave();
  let busy = 0;
  for (let tick = 0; tick < 1100; tick++) {
    sim.step();
    if (tick >= 100) busy += sim.topology.nodes.get(server)!.busy;
  }
  return busy / 1000 / 4;
}

/** What the texts say about the board. A change on either side has to be made on the other. */
const FACTS: Record<string, [name: string, onBoard: number, inText: number][]> = {
  'hello-world': [
    ['slots of a small database', small('db'), 5],
    ['seconds for a write', seconds('db', 'put'), 0.5],
  ],
  'hug-of-death': [
    ['pages', peak('hug-of-death', 1, 'page'), 14],
    ['reads', peak('hug-of-death', 1, 'read'), 8],
    ['seconds for a page', seconds('server', 'static'), 0.3],
    ['slots of a small server', small('server'), 8],
  ],
  'read-heavy': [
    ['misses', missed('cache', 'get'), 0.15],
    ['reads of a small database', small('db') / seconds('db', 'get'), 14],
  ],
  'quote-unquote': [
    ['injections', peak('quote-unquote', 2, 'inject'), 6],
    ['stopped', COMPONENTS.waf.blocks!.inject!, 0.98],
    ['seconds', levelById('quote-unquote')!.waves[2]!.duration, 40],
  ],
  'side-door': [
    ['bots', peak('side-door', 2, 'flood'), 300],
    ['stopped', COMPONENTS.limiter.blocks!.flood!, 0.92],
  ],
  'script-kiddies': [
    ['bots', peak('script-kiddies', 2, 'flood'), 480],
    ['seconds for a bot', seconds('server', 'compute'), 0.35],
  ],
  'pretty-pictures': [
    ['images', peak('pretty-pictures', 2, 'page'), 170],
    ['misses', missed('cdn', 'static'), 0.07],
  ],
  'works-on-my-machine': [['requests', peak('works-on-my-machine', 2, 'read'), 15]],
  'black-friday': [
    ['orders stored', small('db') / seconds('db', 'put'), 10],
    ['calm orders', levelById('black-friday')!.waves[2]!.spawns.at(-1)!.rate, 3],
  ],
  'right-drawer': [
    ['carts', peak('right-drawer', 2, 'cart'), 42],
    ['seconds in SQL', seconds('db', 'item'), 0.5],
    ['seconds in a key-value store', seconds('keyval', 'item'), 0.1],
    ['slots of the biggest database', biggest('db'), 15],
  ],
  typing: [['slots of a small gateway', small('gateway'), 70]],
  'upload-complete': [
    ['videos', peak('upload-complete', 2, 'upload'), 5],
    ['seconds to convert', seconds('transcoder', 'transcode'), 3.5],
    ['slots of a small transcoder', small('transcoder'), 4],
  ],
  'shard-happens': [['writes', peak('shard-happens', 2, 'write'), 31]],
  'hot-key': [
    ['reads', peak('hot-key', 2, 'read'), 38],
    ['for the cat', levelById('hot-key')!.waves[2]!.spawns[0]!.hot!, 0.7],
  ],
  'two-truths': [['transfers', peak('two-truths', 2, 'write'), 12]],
  refresh: [
    ['fans', peak('refresh', 2, 'read') + peak('refresh', 2, 'write'), 120],
    ['more tries', levelById('refresh')!.retries!, 3],
  ],
  'prime-time': [
    ['segments', peak('prime-time', 3, 'stream'), 360],
    ['misses', missed('cdn', 'video'), 0.08],
  ],
};

describe('estimates', () => {
  it.each(Object.entries(FACTS))('of %s use the numbers of the board', (_, facts) => {
    // Within 3%: people round.
    for (const [name, onBoard, inText] of facts)
      expect(Math.abs(onBoard / inText - 1), name).toBeLessThan(0.03);
  });

  it('know how long a server waits for its database', () => {
    expect(heldByServer('read')).toBeCloseTo(1.2, 1);
  });

  it('have one right answer among three, and it is not always in the same place', () => {
    const places = LEVELS.map(({ estimate }) => estimate.answer);
    for (const { estimate } of LEVELS) {
      expect(new Set(estimate.options).size).toBe(3);
      expect(estimate.options[estimate.answer]).toBeDefined();
    }
    for (const place of [0, 1, 2])
      expect(places.filter((p) => p === place).length).toBeGreaterThanOrEqual(4);
  });
});
