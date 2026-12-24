import type { Hint, HintGoal } from './level';
import type { OpsSim } from './sim';

function isMet(sim: OpsSim, goal: HintGoal): boolean {
  switch (goal.type) {
    case 'has':
      return [...sim.nodes].filter((n) => n.kind === goal.kind).length >= goal.count;
    case 'linked': {
      const matches = [...sim.topology.links.values()].filter((link) => {
        const from = sim.topology.nodes.get(link.from);
        const to = sim.topology.nodes.get(link.to);
        return from?.kind === goal.from && to?.kind === goal.to;
      });
      return matches.length >= (goal.count ?? 1);
    }
    case 'waveStarted':
      return sim.phase !== 'build' || sim.waveIndex > 0;
  }
}

/** First tutorial step that is not done yet. */
export function currentHint(sim: OpsSim): { hint: Hint; index: number; total: number } | null {
  const hints = sim.level.hints ?? [];
  const index = hints.findIndex((hint) => !isMet(sim, hint.goal));
  const hint = hints[index];
  return hint ? { hint, index, total: hints.length } : null;
}
