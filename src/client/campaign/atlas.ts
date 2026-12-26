import { t } from '../../core/shared/i18n';
import { EXPERT_ACT, interviewsOf } from '../../core/interview';
import type { Interview } from '../../core/interview/types';
import type { Level } from '../../core/ops/level';
import { ACTS, LEVELS } from '../../core/ops/levels';
import { layoutWorld } from './path';
import type { Curve, Layout } from './path';

/** One act of the campaign, as a place that the road goes through. */
export interface World {
  /** From 1. */
  act: number;
  title: string;
  /** None in the last world, where the road ends. */
  levels: readonly Level[];
  cases: readonly Interview[];
  /** Counted over the whole campaign: its first level, or the end of the road. */
  firstStop: number;
  layout: Layout;
}

/** The whole campaign. The road leaves each world where it enters the next. */
export function atlas(wide: boolean): World[] {
  const worlds: World[] = [];
  let from = wide ? 20 : 26;
  for (const [i, title] of [...ACTS, t('Act VII: Expert cases')].entries()) {
    const act = i + 1;
    const levels = LEVELS.filter((level) => level.act === title);
    const cases = interviewsOf(act);
    const layout = layoutWorld({
      stops: levels.length || 1,
      cases: cases.length > 0,
      wide,
      from,
      last: act === EXPERT_ACT,
    });
    const firstStop = levels[0] ? LEVELS.indexOf(levels[0]) : LEVELS.length;
    worlds.push({ act, title, levels, cases, firstStop, layout });
    from = layout.stops.at(-1)!.x;
  }
  return worlds;
}

export interface Leg {
  /** Index of the world. */
  world: number;
  curve: Curve;
}

/** The pieces of road between two stops. A world is left by one and entered by the next. */
export function route(worlds: readonly World[], from: number, to: number): Leg[] {
  return worlds.flatMap(({ firstStop, layout }, world) =>
    layout.road.flatMap((curve, i) =>
      firstStop + i > from && firstStop + i <= to ? [{ world, curve }] : [],
    ),
  );
}
