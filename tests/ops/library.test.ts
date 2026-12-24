import { describe, expect, it } from 'vitest';
import { interviewById } from '../../src/core/interview';
import { LIBRARY, systemById } from '../../src/core/ops/library';
import { asExam, asLevel, boardOfSystem } from '../../src/core/ops/library/system';
import { OpsSim } from '../../src/core/ops/sim';
import {
  boardPrice,
  exportStage,
  importStage,
  reviewStage,
  stageFrom,
} from '../../src/core/ops/stage';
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
