/** Prints how the reference (and naive) build orders fare on every level. */
import { LEVELS } from '../src/core/ops/levels';
import { play } from '../tests/ops/playthrough';
import { NAIVE, SOLUTIONS } from '../tests/ops/solutions';

const only = process.argv[2];

for (const level of LEVELS) {
  if (only && level.id !== only) continue;
  console.log(`\n■ ${level.id}`);
  for (const [label, scripts] of [
    ['reference', SOLUTIONS],
    ['naive', NAIVE],
  ] as const) {
    const script = scripts[level.id];
    if (!script) continue;
    try {
      const { sim, reports } = play(level, script);
      const stars = sim.stars();
      console.log(
        `  ${label}: ${sim.phase} ★${stars.count} (healthy ${stars.healthy}, challenge ${stars.challenge})`,
        `avail ${(sim.availability * 100).toFixed(1)}% cost ${sim.totals.peakCost}`,
        `crashes ${sim.totals.crashes} breaches ${sim.totals.breaches}`,
        JSON.stringify(sim.totals.failures),
        ...(sim.sources.length > 1 ? [`slow ${sim.totals.slow}`] : []),
      );
      const drops = [...sim.nodes].filter((n) => n.stats.dropped > 0);
      if (drops.length > 0) {
        console.log(`    drops: ${drops.map((n) => `${n.name}=${n.stats.dropped}`).join(' ')}`);
      }
      for (const r of reports) {
        console.log(
          `    ${r.wave.padEnd(24)} $${r.cashBefore} → $${r.cashAfter}  budget ${r.budgetLeft}%  failed ${r.failed}  cost ${r.cost}`,
        );
      }
    } catch (error) {
      console.log(`  ${label}: SCRIPT ERROR ${(error as Error).message}`);
    }
  }
}
