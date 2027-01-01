import { decimal, percentage, t } from '../shared/i18n';
import type { Challenge } from './level';
import { budgetToKeep, shownBudget } from './outcome';
import { SLOW_PENALTY } from './regions';
import type { OpsSim } from './sim';
import { BREACH_PENALTY } from './traffic';

/** After a win: how near each missing star was, and what kept it away. */
export function nearMisses(sim: OpsSim): string[] {
  const { healthy, challenge } = sim.stars();
  const missed: string[] = [];
  if (!healthy) missed.push(budgetSpent(sim));
  if (!challenge) missed.push(shortOf(sim, sim.level.challenge));
  return missed;
}

function budgetSpent({ level, errorBudget, totals }: OpsSim): string {
  const all = level.errorBudget;
  const breaches = totals.breaches * BREACH_PENALTY;
  const late = totals.slow * SLOW_PENALTY;
  const failed = all - errorBudget - breaches - late;
  const spent = {
    share: percentage(shownBudget(errorBudget / all)),
    needed: percentage(budgetToKeep(level)),
  };
  if (breaches > Math.max(late, failed))
    return t(
      '{share} of your error budget was left, and the star takes {needed}. Most of it went on breaches ({count}).',
      { ...spent, count: totals.breaches },
    );
  if (late > failed)
    return t(
      '{share} of your error budget was left, and the star takes {needed}. Most of it went on files that came late.',
      spent,
    );
  const { refused } = totals.failures;
  if (refused > totals.failed / 2)
    return t(
      '{share} of your error budget was left, and the star takes {needed}. Most of it went on people who were asked to come back later ({count}).',
      { ...spent, count: decimal(refused) },
    );
  return t(
    '{share} of your error budget was left, and the star takes {needed}. Most of it went on failed requests ({count}).',
    { ...spent, count: decimal(totals.failed) },
  );
}

function shortOf({ totals, topology, sources, availability }: OpsSim, goal: Challenge): string {
  switch (goal.type) {
    case 'maxCost':
      return t('Your board cost ${cost}: ${over} too much for a star.', {
        cost: decimal(totals.peakCost),
        over: decimal(totals.peakCost - goal.value),
      });
    case 'maxNodes':
      return t('Parts too many for a star: {count}.', {
        count: topology.nodes.size - sources.length - goal.value,
      });
    case 'noBreach':
      return t('Breaches that stood between you and a star: {count}.', { count: totals.breaches });
    case 'noCrash':
      return t('Crashes that stood between you and a star: {count}.', { count: totals.crashes });
    case 'availability':
      return t('You answered {share} of the requests, and the star takes {needed}.', {
        share: percentage(availability, 2),
        needed: percentage(goal.value, 2),
      });
  }
}
