import { scenarioFor } from '../../src/core/interview/load-test';
import type { Interview } from '../../src/core/interview/types';
import { OpsSim } from '../../src/core/ops/sim';
import { strongAnswers } from './answers';
import { buy, wire } from './architect';
import type { Plan } from './architect';

/** A decent design for no question in particular, in order of priority. */
const SHOPPING_LIST: Plan = [
  [
    ['lb', 5, 4],
    ['server', 9, 3],
    ['server', 9, 6],
    ['queue', 10, 5],
    ['worker', 12, 6],
    ['replica', 15, 6],
    ['limiter', 2, 4],
    ['cache', 11, 7],
  ],
  [
    ['up', 'server', 0],
    ['up', 'server', 1],
    ['worker', 12, 3],
    ['waf', 3, 4],
    ['up', 'queue', 0],
    ['replica', 15, 1],
  ],
  [
    ['server', 9, 8],
    ['server', 9, 1],
    ['up', 'server', 2],
    ['up', 'server', 3],
    ['up', 'replica', 0],
    ['up', 'db', 0],
    ['cache', 11, 2],
    ['up', 'limiter', 0],
    ['up', 'db', 1],
    ['up', 'waf', 0],
  ],
];

/** A candidate who learned one architecture by heart, and buys what money allows. */
export function recite(interview: Interview, attempt: number): OpsSim {
  const scenario = scenarioFor(interview, { ...strongAnswers(interview), attempt });
  const sim = new OpsSim(scenario, attempt);
  for (const purchases of SHOPPING_LIST) {
    if (sim.finished) break;
    for (const purchase of purchases) buy(sim, purchase);
    wire(sim);
    if (!sim.startWave().ok) break;
    while (sim.phase === 'wave') sim.step();
  }
  return sim;
}
