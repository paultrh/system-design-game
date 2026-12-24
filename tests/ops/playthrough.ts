import type { Scenario } from '../../src/core/ops/level';
import { namesOn, takeStep, tapeUp } from '../../src/core/ops/solution';
import type { Names, Script, Step } from '../../src/core/ops/solution';
import { OpsSim } from '../../src/core/ops/sim';
import { TICKS_PER_SECOND } from '../../src/core/ops/types';

/** A person clicks bugs a few times per second at best. */
const CLICK_INTERVAL = 8;

export interface WaveReport {
  wave: string;
  cashBefore: number;
  cashAfter: number;
  budgetLeft: number;
  failed: number;
  cost: number;
}

export function play(
  level: Scenario,
  script: Script,
  options: {
    seed?: number;
    clicks?: boolean;
    thrifty?: boolean;
    beforeWave?: (sim: OpsSim) => void;
  } = {},
): { sim: OpsSim; reports: WaveReport[] } {
  const sim = new OpsSim(level, options.seed ?? 1);
  const names = namesOn(sim, script);
  const reports: WaveReport[] = [];
  let postponed: Step[] = [];

  for (let wave = 0; wave < level.waves.length && !sim.finished; wave++) {
    const steps = [...postponed, ...(script.waves[wave] ?? [])];
    postponed = options.thrifty ? applyAffordable(sim, names, steps) : [];
    if (!options.thrifty) for (const step of steps) apply(sim, names, step);
    tapeUp(sim, names, script);
    options.beforeWave?.(sim);
    const cashBefore = sim.cash;
    const failedBefore = sim.totals.failed;
    const { cost } = sim;
    const started = sim.startWave();
    if (!started.ok) throw new Error(started.reason);
    while (sim.phase === 'wave') {
      sim.step();
      if (options.clicks !== false && sim.tick % CLICK_INTERVAL === 0) {
        const bug = sim.bugs.values().next().value;
        if (bug) sim.squash(bug.nodeId);
      }
      if (sim.waveTick > 300 * TICKS_PER_SECOND) throw new Error('Wave never ends');
    }
    reports.push({
      wave: level.waves[wave]!.name,
      cashBefore: Math.round(cashBefore),
      cashAfter: Math.round(sim.cash),
      budgetLeft: Math.round((100 * sim.errorBudget) / level.errorBudget),
      failed: sim.totals.failed - failedBefore,
      cost,
    });
  }
  return { sim, reports };
}

/** Buys what it can, in order, and returns what has to wait for more money. */
function applyAffordable(sim: OpsSim, names: Names, steps: readonly Step[]): Step[] {
  const waiting: Step[] = [];
  const missing = new Set<string>();
  for (const step of steps) {
    const isMissing =
      step[0] !== 'place' && step.slice(1).some((part) => missing.has(String(part)));
    try {
      if (isMissing) waiting.push(step);
      else apply(sim, names, step);
    } catch {
      waiting.push(step);
      if (step[0] === 'place') missing.add(step[4]);
    }
  }
  return waiting;
}

function apply(sim: OpsSim, names: Names, step: Step): void {
  const result = takeStep(sim, names, step);
  if (!result.ok) throw new Error(`${step.join(' ')}: ${result.reason} (cash ${sim.cash})`);
}
