import { expect, it } from 'vitest';
import type { Wave } from '../../src/core/ops/level';
import { levelById } from '../../src/core/ops/levels';
import type { Step } from '../../src/core/ops/solution';
import { OpsSim } from '../../src/core/ops/sim';
import { namesOn, takeStep } from '../../src/core/ops/solution';

it('a crowd of workers in one zone does not draw the blackout away from the only gateway', () => {
  const level = { ...levelById('typing')!, cash: Infinity };
  const linked = (worker: string): Step[] =>
    ['d', 'r'].map((store) => ['link', worker, store] as Step);
  const crowd = ['w1', 'w2', 'w3', 'w4'].flatMap((worker, i): Step[] => [
    ['place', 'worker', 11 + i, 7, worker],
    ['link', 'q', worker],
    ['link', 'q2', worker],
    ...linked(worker),
  ]);
  const steps: Step[] = [
    ['place', 'gateway', 7, 2, 'g1'],
    ['link', 'lb', 'g1'],
    ['upgrade', 'g1'],
    ['upgrade', 'g1'],
    ['place', 'queue', 10, 7, 'q'],
    ['upgrade', 'q'],
    ['link', 'g1', 'q'],
    ['place', 'queue', 10, 2, 'q2'],
    ['upgrade', 'q2'],
    ['link', 'q', 'q2'],
    ['link', 'g1', 'q2'],
    ['place', 'worker', 12, 2, 'w0'],
    ['link', 'q', 'w0'],
    ['link', 'q2', 'w0'],
    ...linked('w0'),
    ...crowd,
    ['upgrade', 'a'],
  ];
  const night: Wave = {
    ...level.waves[2]!,
    spawns: [{ kind: 'chat', rate: 3 }],
    incidents: [{ at: 4, type: 'zoneOutage', zone: 'busiest', duration: 5 }],
  };
  for (let seed = 1; seed <= 6; seed++) {
    const sim = new OpsSim({ ...level, waves: [night] }, seed);
    const names = namesOn(sim, { prebuilt: ['lb', 'a', 'd', 'r'], waves: [] });
    for (const step of steps)
      expect(takeStep(sim, names, step), String(step)).toMatchObject({ ok: true });
    sim.startWave();
    while (sim.phase === 'wave' && !sim.outage) sim.step();
    expect(sim.outage?.zone, `seed ${seed}`).toBe('A');
  }
});
