import { expect, it } from 'vitest';
import { offeredParts } from '../../src/core/ops/offer';
import { levelById } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';

const start = (id: string) => {
  const sim = new OpsSim({ ...levelById(id)!, cash: 1000 });
  const named = (name: string) => [...sim.nodes].find((node) => node.name === name)!;
  const around = (id: number) => {
    const links = [...sim.topology.links.values()];
    return {
      before: links.filter(({ to }) => to === id).map(({ from }) => from),
      after: links.filter(({ from }) => from === id).map(({ to }) => to),
    };
  };
  return { sim, named, around };
};

it('gives a server a twin with the same links, for the price of a new one', () => {
  const { sim, named, around } = start('read-heavy');
  const model = named('app-1');
  const result = sim.twin(model.id);
  expect(result.ok).toBe(true);
  const twin = sim.topology.nodes.get(result.id!)!;
  expect(around(twin.id)).toEqual(around(model.id));
  expect(sim.cash).toBe(900);
  // Room for its name, and for the wires.
  for (const other of sim.nodes)
    if (other !== twin)
      expect(Math.max(Math.abs(other.x - twin.x), Math.abs(other.y - twin.y))).toBeGreaterThan(1);
});

it('never takes the users away from the part that serves them', () => {
  const { sim, named, around } = start('hug-of-death');
  const model = named('app-1');
  const [users] = sim.sources;
  sim.link(users!.id, model.id);
  const { id } = sim.twin(model.id) as { id: number };
  expect(around(id).before).toEqual([]);
  expect(around(model.id).before).toEqual([users!.id]);
});

it('refuses a second database, and what the player cannot pay', () => {
  const { sim, named } = start('read-heavy');
  expect(sim.twin(named('sql-1').id).ok).toBe(false);
  sim.cash = 50;
  const before = [...sim.nodes].length;
  expect(sim.twin(named('app-1').id).ok).toBe(false);
  expect([...sim.nodes].length).toBe(before);
});

it('sells no more than the shop does', () => {
  const sim = new OpsSim({ ...levelById('right-drawer')!, cash: 1000 });
  const group = [...sim.nodes].find(({ kind }) => kind === 'asg')!;
  expect(offeredParts(sim)).not.toContain('asg');
  expect(sim.twin(group.id).ok).toBe(false);
});
