import { describe, expect, it } from 'vitest';
import { levelById } from '../../src/core/ops/levels';
import { copiesBetween, handlerOf, unfold, wiresBetween } from '../../src/core/ops/flat';
import type { Level } from '../../src/core/ops/level';
import { COMPONENTS } from '../../src/core/ops/components';
import { OpsSim } from '../../src/core/ops/sim';
import { namesOn, takeSteps } from '../../src/core/ops/solution';
import { SOLUTIONS } from '../../src/core/ops/solutions';
import { PARTS } from '../../src/core/ops/stage';
import { TICKS_PER_SECOND } from '../../src/core/ops/types';

/** The board of the level as its solution has it before this wave, with this wave alone to play. */
function night(wave: number, managed: boolean): OpsSim {
  const level = levelById('pager')!;
  const alone: Level = {
    ...level,
    cash: Infinity,
    arrives: undefined,
    waves: [level.waves[wave]!],
  };
  const sim = new OpsSim(alone, 1);
  const names = namesOn(sim, SOLUTIONS.pager!);
  takeSteps(sim, names, SOLUTIONS.pager!, 0);
  if (managed) takeSteps(sim, names, SOLUTIONS.pager!, 1);
  sim.startWave();
  return sim;
}
const until = (sim: OpsSim, second: number) => {
  while (sim.waveTick < second * TICKS_PER_SECOND) sim.step();
};
const part = (sim: OpsSim, kind: string) => [...sim.nodes].find((node) => node.kind === kind)!;

describe('on call', () => {
  it('nobody writes until the copy is promoted, and the primary comes back', () => {
    const sim = night(0, false);
    until(sim, 9);
    expect(sim.waitingForYou).toBeNull();
    expect(sim.promote().ok).toBe(false);
    until(sim, 11);
    const copy = part(sim, 'replica');
    expect(sim.waitingForYou).toMatchObject({ copy, ticks: 0 });
    expect(sim.topology.canServe(copy, 'put')).toBe(false);
    expect(sim.topology.canServe(copy, 'get')).toBe(true);
    expect(sim.promote().ok).toBe(true);
    expect(sim.topology.canServe(copy, 'put')).toBe(true);
    until(sim, 23);
    expect(sim.topology.duty(copy)).toBe('copy');
    expect(copy.standsIn).toBe(false);
  });

  it('you have to wake up first', () => {
    const sim = night(1, false);
    until(sim, 12);
    expect(sim.waitingForYou!.ticks).toBeGreaterThan(0);
    expect(sim.promote().ok).toBe(false);
    until(sim, 15.5);
    expect(sim.promote().ok).toBe(true);
  });

  it('a managed database changes over by itself, and stays there', () => {
    const sim = night(1, true);
    const pair = part(sim, 'manageddb');
    expect(pair.activeZone).toBe('A');
    until(sim, 10.5);
    expect(pair.downTicks).toBeGreaterThan(0);
    expect(sim.waitingForYou).toBeNull();
    until(sim, 12);
    expect(pair).toMatchObject({ downTicks: 0, activeZone: 'B' });
    until(sim, 25);
    expect(pair.activeZone).toBe('B');
  });

  it('is on sale from the second wave on', () => {
    const sim = new OpsSim({ ...levelById('pager')!, cash: Infinity }, 1);
    expect(sim.place('manageddb', 10, 5).ok).toBe(false);
    expect(sim.evolutionOf(part(sim, 'db'))).toBeNull();
  });
});

describe('under the hood', () => {
  const of = (sim: OpsSim, kind: string) => unfold(sim).filter(({ node }) => node.kind === kind);

  it('puts every machine in its zone, each on a square of its own', () => {
    const sim = night(1, true);
    const tiles = unfold(sim);
    expect(of(sim, 'manageddb').map(({ zone, half, look }) => [zone, half, look])).toEqual([
      ['A', 'active', 'db'],
      ['B', 'standby', 'db'],
    ]);
    expect(of(sim, 'lb').map(({ zone }) => zone)).toEqual(['A', 'B']);
    const servers = of(sim, 'asg');
    expect(servers).toHaveLength(part(sim, 'asg').instances);
    expect(servers.every(({ look }) => look === 'server')).toBe(true);
    expect(of(sim, 'replica')).toMatchObject([part(sim, 'replica')].map(({ x, y }) => ({ x, y })));
    expect(new Set(tiles.map(({ x, y }) => `${x},${y}`)).size).toBe(tiles.length);
    for (const { y, zone } of tiles) expect(zone).toBe(y < 5 ? 'A' : 'B');
  });

  it('draws every server of a group, whatever its size', () => {
    const sim = night(1, true);
    const group = part(sim, 'asg');
    for (let size = 1; size <= 10; size++) {
      group.instances = size;
      const servers = of(sim, 'asg');
      expect(servers.reduce((sum, { count }) => sum + count, 0)).toBe(size);
    }
  });

  it('calls the active half only, which copies to the other', () => {
    const sim = night(1, true);
    const tiles = unfold(sim);
    const wires = wiresBetween(tiles, sim.topology.links.values());
    expect(wires.some(({ to }) => to.half === 'standby')).toBe(false);
    // Each of two balancers may call the servers in both zones.
    const calls = wires.filter(({ from, to }) => from.look === 'lb' && to.look === 'server');
    expect(calls).toHaveLength(2 * part(sim, 'asg').instances);
    expect(copiesBetween(tiles)).toHaveLength(1);
  });

  it('shows what goes dark, and sends requests to what is left', () => {
    const sim = night(1, true);
    until(sim, 12);
    expect(sim.outage?.zone).toBe('A');
    for (const kind of ['lb', 'asg', 'manageddb'])
      for (const { zone, downTicks } of of(sim, kind)) expect(downTicks > 0).toBe(zone === 'A');
    const lit = of(sim, 'asg').filter(({ zone }) => zone === 'B');
    expect(lit.reduce((sum, { count }) => sum + count, 0)).toBe(part(sim, 'asg').instances);
    const { id } = part(sim, 'lb');
    for (let request = 0; request < 9; request++)
      expect(handlerOf(unfold(sim), id, request)!.zone).toBe('B');
  });

  it('invents nothing on a board without zones, and before the cloud has been explained', () => {
    const level = { ...levelById('pager')!, cash: Infinity, zones: false, own: PARTS };
    const sim = new OpsSim(level, 1);
    expect(unfold(sim).map(({ name }) => name)).toEqual([...sim.nodes].map(({ name }) => name));
  });
});

it('says what stays your job for each part that the provider runs', () => {
  for (const { managed } of Object.values(COMPONENTS))
    if (managed) expect(managed).toMatch(/ But /);
});
