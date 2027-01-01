import { describe, expect, it } from 'vitest';
import { interviewById } from '../../src/core/interview';
import { isFolded, unfold } from '../../src/core/ops/flat';
import type { Incident } from '../../src/core/ops/level';
import { LIBRARY, systemById } from '../../src/core/ops/library';
import { asExam, asLevel, boardOfSystem } from '../../src/core/ops/library/system';
import { REGION_LEFT } from '../../src/core/ops/regions';
import { OpsSim } from '../../src/core/ops/sim';
import {
  boardPrice,
  exportStage,
  importStage,
  reviewStage,
  stageFrom,
} from '../../src/core/ops/stage';
import { zoneOf, zonesOf } from '../../src/core/ops/types';
import { play } from './playthrough';

const SYSTEMS = LIBRARY.flatMap(({ systems }) => systems);
const SEEDS = [1, 2, 3];

it('gives every system its own id', () => {
  for (const system of SYSTEMS) expect(systemById(system.id)).toBe(system);
});

describe.each(SYSTEMS.map((system) => [system.id, system] as const))('%s', (_, system) => {
  const level = asLevel(system);

  it('has every wire that it describes', () => {
    const { links } = boardOfSystem(system);
    expect([...new OpsSim(level).topology.links]).toHaveLength(links.length);
  });

  it.each(SEEDS)('survives its worst hour and a power cut (seed %i)', (seed) => {
    const { sim } = play(level, { waves: [] }, { seed });
    expect(sim.phase).toBe('won');
    expect(sim.availability).toBeGreaterThan(0.98);
  });

  it.each(zonesOf(3))('goes on without zone %s in its worst hour', (zone) => {
    const waves = level.waves.map((wave) => ({
      ...wave,
      ...(wave.incidents && {
        incidents: wave.incidents.map((incident) => ({ ...incident, zone }) as Incident),
      }),
    }));
    const { sim } = play({ ...level, waves }, { waves: [] }, { seed: 1 });
    expect(sim.phase).toBe('won');
  });

  it('never keeps two copies of the same data in one zone', () => {
    const { topology } = new OpsSim(level);
    for (const db of [...topology.nodes.values()].filter(({ kind }) => kind === 'db')) {
      const copies = topology.targets(db.id).filter(({ kind }) => kind === 'replica');
      const zones = [db, ...copies].map(({ y }) => zoneOf(y, 3));
      expect(copies.length).toBeGreaterThan(0);
      expect(new Set(zones).size).toBe(zones.length);
    }
  });

  it('has machines in each of its three zones, under the hood', () => {
    const sim = new OpsSim(level);
    const tiles = unfold(sim);
    for (const node of sim.nodes) {
      if (!isFolded(sim, node)) continue;
      const zones = tiles.filter((tile) => tile.node === node).map(({ zone }) => zone);
      expect([...new Set(zones)].sort()).toEqual(['A', 'B', 'C']);
    }
    for (const { x, y, zone } of tiles) if (x >= REGION_LEFT) expect(zoneOf(y, 3)).toBe(zone);
  });

  it('can be rebuilt with the money of the exam', () => {
    const exam = asExam(system);
    expect(exam.prebuilt).toBeUndefined();
    expect(exam.cash).toBeGreaterThan(boardPrice(level.prebuilt!));
  });

  it('only shows paths of traffic that it receives', () => {
    const kinds = [...system.traffic, ...system.peak.traffic].map(({ kind }) => kind);
    for (const { traffic } of system.ideas) if (traffic) expect(kinds).toContain(traffic);
  });

  it('opens in the stage builder, where nothing is left to fix', () => {
    const stage = stageFrom(level);
    expect(importStage(exportStage(stage))).toEqual({ stage });
    expect(reviewStage(stage)).toEqual([]);
  });

  it('leads to an interview that exists', () => {
    if (system.interview) expect(interviewById(system.interview)).toBeDefined();
  });
});
