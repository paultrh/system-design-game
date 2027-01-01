import { describe, expect, it } from 'vitest';
import { PALETTE_KEYS } from '../../src/client/ops/palette';
import { COMPONENTS, evolveCost, slotsOf } from '../../src/core/ops/components';
import type { Scenario } from '../../src/core/ops/level';
import { LEVELS } from '../../src/core/ops/levels';
import { mayCall } from '../../src/core/ops/routing';
import { OpsSim } from '../../src/core/ops/sim';
import type { ComponentKind, Op } from '../../src/core/ops/types';

const ALL = Object.keys(COMPONENTS) as ComponentKind[];
const PARTS = ALL.filter((kind) => kind !== 'internet');

/** What the compiler cannot see when somebody adds a part. The messages are for them. */
describe.each(PARTS)('component %s', (kind) => {
  const spec = COMPONENTS[kind];
  const wired = spec.role !== 'passive';

  it('can be reached from the internet', () => {
    const seen = new Set<ComponentKind>(['internet']);
    for (const from of seen) for (const to of ALL) if (mayCall(from, to)) seen.add(to);
    const hint = `Nothing can be wired to ${kind}. Say who calls it in its \`calledBy\`.`;
    expect(!wired || seen.has(kind), hint).toBe(true);
  });

  it('has a place on the level cards', () => {
    const hint = `Say who calls ${kind} in a sensible design, in its \`drawnAfter\`.`;
    expect(!wired || spec.drawnAfter.length > 0, hint).toBe(true);
    for (const caller of spec.drawnAfter.flat()) {
      expect(mayCall(caller, kind), `${caller} is drawn before ${kind}, but may not call it.`).toBe(
        true,
      );
    }
  });

  it('declares each link once', () => {
    const twice = (spec.calledBy ?? []).filter((from) => COMPONENTS[from].calls.includes(kind));
    expect(twice, `Already in the \`calls\` of these parts: remove them from \`calledBy\``).toEqual(
      [],
    );
  });

  it('has something to do', () => {
    const works = Object.keys(spec.service).length > 0 || spec.forward !== undefined || !wired;
    expect(works, `${kind} answers nothing: give it a \`service\`, or \`forward\`.`).toBe(true);
    const ranked = Object.keys(spec.rank ?? {}) as Op[];
    const idle = ranked.filter((op) => spec.role !== 'proxy' && spec.service[op] === undefined);
    expect(idle, `${kind} has a \`rank\` for work that is not in its \`service\``).toEqual([]);
    const filters = spec.role === 'proxy' || !spec.blocks;
    expect(filters, `${kind} has \`blocks\`, but only a proxy filters requests.`).toBe(true);
  });

  it('has a size for every level', () => {
    expect(spec.slots, 'One number of `slots` per level').toHaveLength(3);
    if (spec.instances) expect(spec.instances, 'One maximum per level').toHaveLength(3);
  });

  it('is introduced by one level', () => {
    const teachers = LEVELS.filter(({ introduces }) => introduces.includes(kind));
    const prizes = LEVELS.filter(({ earns }) => earns === kind);
    const hint = `Add ${kind} to the \`introduces\` or the \`earns\` of one level.`;
    expect(teachers.length || prizes.length, hint).toBe(1);
  });
});

it('leaves a keyboard key for every part', () => {
  expect(PALETTE_KEYS.length, 'Add a free key to PALETTE_KEYS').toBeGreaterThanOrEqual(
    PARTS.length,
  );
  expect(new Set(PALETTE_KEYS).size).toBe(PALETTE_KEYS.length);
});

const EVOLVING = PARTS.filter((kind) => COMPONENTS[kind].evolvesInto);

it.each(EVOLVING)('%s keeps its links when it evolves, and costs more', (kind) => {
  const into = COMPONENTS[kind].evolvesInto!;
  const lost = [
    ...ALL.filter((to) => mayCall(kind, to) && !mayCall(into, to)),
    ...ALL.filter((from) => mayCall(from, kind) && !mayCall(from, into)),
  ];
  expect(lost, `${into} may not have these links, which ${kind} may have`).toEqual([]);
  expect(COMPONENTS[into].maxOut).toBeGreaterThanOrEqual(COMPONENTS[kind].maxOut);
  for (const level of [1, 2, 3]) expect(evolveCost(kind, into, level)).toBeGreaterThan(0);
});

describe('evolving', () => {
  const board = (changes: Partial<Scenario> = {}) => {
    const sim = new OpsSim({
      ...LEVELS.find((level) => level.id === 'surge-pricing')!,
      ...changes,
    });
    return { sim, server: [...sim.nodes].find((node) => node.kind === 'server')! };
  };

  it('turns a server into a group in the same place, for the difference', () => {
    const { sim, server } = board();
    const { id, x, y } = server;
    const links = [...sim.topology.links.values()];
    const { cash } = sim;
    expect(sim.evolve(id).ok).toBe(true);
    expect(cash - sim.cash).toBe(COMPONENTS.asg.price - COMPONENTS.server.price);
    expect(sim.topology.nodes.get(id)).toMatchObject({ kind: 'asg', name: 'asg-1', x, y });
    expect([...sim.topology.links.values()]).toEqual(links);
    expect(sim.evolve(id).ok).toBe(false);
  });

  it('never leaves less room than before', () => {
    for (const level of [1, 2, 3]) {
      const { sim, server } = board({ cash: 5000 });
      server.level = level;
      const before = slotsOf(server);
      sim.evolve(server.id);
      expect(server.level).toBe(level);
      expect(slotsOf(server)).toBeGreaterThanOrEqual(before);
    }
  });

  it('earns nothing: selling gives back less than was paid', () => {
    const { sim, server } = board();
    const { cash } = sim;
    sim.evolve(server.id);
    sim.sell(server.id);
    const { sim: other, server: same } = board();
    other.sell(same.id);
    expect(cash - sim.cash).toBeGreaterThan(cash - other.cash);
  });

  it('waits for the level that teaches it, and for the money', () => {
    const locked = board({ unlocked: ['server'] });
    expect(locked.sim.evolutionOf(locked.server)).toBeNull();
    expect(locked.sim.evolve(locked.server.id).ok).toBe(false);
    const poor = board({ cash: 10 });
    expect(poor.sim.evolve(poor.server.id)).toMatchObject({ ok: false });
    expect(poor.server.kind).toBe('server');
  });

  it('is undone by going back to before the wave', () => {
    const { sim, server } = board({ errorBudget: 1 });
    const { id } = server;
    sim.startWave();
    sim.evolve(id);
    sim.topology.links.clear();
    sim.topology.rebuild();
    while (sim.phase === 'wave') sim.step();
    expect(sim.rewind().ok).toBe(true);
    expect(sim.topology.nodes.get(id)?.kind).toBe('server');
  });
});
