import { ACTS, LEVELS } from '../ops/levels';
import type { ComponentKind } from '../ops/types';
import type { Decision, Interview } from './types';

/** Every part that somebody has met at the end of an act, counted from 1. */
export function coveredBy(act: number): ReadonlySet<ComponentKind> {
  const played = LEVELS.filter((level) => ACTS.indexOf(level.act) < act);
  return new Set(
    played.flatMap(({ introduces, earns }) => [...introduces, ...(earns ? [earns] : [])]),
  );
}

/**
 * The same case, as it is asked on the way through the campaign: it is about what the player has covered,
 * and sells nothing else. In the list of interviews, each case is asked in full.
 */
export function onTheRoad(interview: Interview): Interview {
  const covered = coveredBy(interview.act);
  const known = ({ needs }: { needs?: ComponentKind }) => !needs || covered.has(needs);
  const asked = <T extends Decision>(decision: T): T => ({
    ...decision,
    options: decision.options.map((option) =>
      option.later && !covered.has(option.later.needs) ? option.later.until : option,
    ),
  });
  return {
    ...interview,
    covered: [...covered],
    decisions: interview.decisions.map(asked),
    followUps: interview.followUps.filter(known).map(asked),
    references: interview.references.filter(({ path, background = [] }) =>
      [...path, ...background].every((kind) => covered.has(kind)),
    ),
  };
}
