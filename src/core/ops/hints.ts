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
    case 'upgraded':
      return [...sim.nodes].some((n) => n.kind === goal.kind && n.level > 1 && sim.isReachable(n));
    case 'waveStarted':
      return sim.phase !== 'build' || sim.waveIndex > 0;
  }
}

export interface CurrentHint {
  hint: Hint;
  index: number;
  total: number;
}

/** First tutorial step that is not done yet. */
export function currentHint(sim: OpsSim): CurrentHint | null {
  const hints = sim.level.hints ?? [];
  const index = hints.findIndex((hint) => !isMet(sim, hint.goal));
  const hint = hints[index];
  if (hint?.beforeWave && sim.waveIndex + 1 < hint.beforeWave) return null;
  return hint ? { hint, index, total: hints.length } : null;
}
