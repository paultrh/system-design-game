/** Prints how the reference plan of each interview fares, with and without its key component. */
import { INTERVIEWS } from '../src/core/interview';
import { scenarioFor } from '../src/core/interview/load-test';
import { strongAnswers } from '../tests/interview/answers';
import { run } from '../tests/interview/architect';
import type { Plan } from '../tests/interview/architect';
import { PLANS } from '../tests/interview/plans';

const SEEDS = 10;
const only = process.argv[2];

for (const interview of INTERVIEWS) {
  if (only && interview.id !== only) continue;
  const { plan, essential } = PLANS[interview.id]!;
  const without: Plan = plan.map((wave) =>
    wave.filter((p) => !p.some((word) => word === essential)),
  );
  const attempt = (seed: number) =>
    scenarioFor(interview, { ...strongAnswers(interview), attempt: seed });
  for (const [label, tried] of [
    ['plan', plan],
    [`no ${essential}`, without],
  ] as const) {
    try {
      const sims = Array.from({ length: SEEDS }, (_, i) => run(attempt(i + 1), tried, i + 1));
      const won = sims.filter((s) => s.phase === 'won').length;
      const mean = (f: (s: (typeof sims)[number]) => number) =>
        sims.reduce((sum, s) => sum + f(s), 0) / SEEDS;
      const sim = sims[0]!;
      const drops = [...sim.nodes]
        .filter((n) => n.stats.dropped > 0)
        .map((n) => `${n.name}=${n.stats.dropped}`);
      console.log(
        interview.id.padEnd(16),
        label.padEnd(12),
        `won ${won}/${SEEDS}`.padEnd(10),
        `waves ${mean((s) => s.waveIndex).toFixed(1)}`,
        `avail ${(mean((s) => s.availability) * 100).toFixed(1)}%`,
        `budget ${mean((s) => s.errorBudget).toFixed(0)}`,
        `cost ${mean((s) => s.totals.peakCost).toFixed(0)}`,
        `cash ${Math.round(sim.cash)}`,
        JSON.stringify(sim.totals.failures),
        drops.join(' '),
      );
    } catch (error) {
      console.log(interview.id.padEnd(16), label.padEnd(12), (error as Error).message);
    }
  }
}
