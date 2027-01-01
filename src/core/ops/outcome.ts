import type { Challenge, Scenario } from './level';
import type { OpsSim } from './sim';
import type { FailReason } from './types';

/** Part of the error budget that must be left for the second star. No design stops a monkey from costing some of it. */
export const budgetToKeep = ({ monkey }: Pick<Scenario, 'monkey'>): number => (monkey ? 0.5 : 0.7);

export interface Totals {
  success: number;
  failed: number;
  /** Answered, but later than people are willing to wait for a file. */
  slow: number;
  blocked: number;
  breaches: number;
  crashes: number;
  /** Zones that lost power. */
  outages: number;
  /** The most that the board has cost while traffic was live. */
  peakCost: number;
  failures: Record<FailReason, number>;
}

export const noTotals = (): Totals => ({
  success: 0,
  failed: 0,
  slow: 0,
  blocked: 0,
  breaches: 0,
  crashes: 0,
  outages: 0,
  peakCost: 0,
  failures: {
    timeout: 0,
    overload: 0,
    down: 0,
    noroute: 0,
    crash: 0,
    unfinished: 0,
    lost: 0,
    refused: 0,
  },
});

export interface Stars {
  survived: boolean;
  healthy: boolean;
  challenge: boolean;
  count: number;
}

export function starsOf(sim: OpsSim): Stars {
  const survived = sim.phase === 'won';
  const healthy = survived && sim.errorBudget >= sim.level.errorBudget * budgetToKeep(sim.level);
  const challenge = survived && meets(sim, sim.level.challenge);
  return { survived, healthy, challenge, count: +survived + +healthy + +challenge };
}

function meets({ totals, topology, sources, availability }: OpsSim, challenge: Challenge): boolean {
  switch (challenge.type) {
    case 'maxCost':
      return totals.peakCost <= challenge.value;
    case 'maxNodes':
      return topology.nodes.size - sources.length <= challenge.value;
    case 'noBreach':
      return totals.breaches === 0;
    case 'noCrash':
      return totals.crashes === 0;
    case 'availability':
      return availability >= challenge.value;
  }
}

/** Rounds down, or a board would read 70% while the star for 70% is missed. Zero is only for those who lost. */
export const shownBudget = (share: number): number =>
  share <= 0 ? 0 : Math.max(0.01, Math.floor(share * 100 + 1e-9) / 100);
