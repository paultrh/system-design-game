import { walkAlong } from './path';
import type { Curve } from './path';

/** Pixels per second. */
const PACE = 260;
const LONGEST = 3200;
/** On the road rather than on top of a stop. */
const DOWN = 14;

/** The founder walks to where the page has put them already, along the way that led there. Returns how long it takes. */
export function walk(founder: HTMLElement, way: readonly Curve[]): number {
  const points = walkAlong(way);
  const goal = points.at(-1);
  if (!goal) return 0;

  const far = points.map(() => 0);
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    far[i] = far[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const length = far.at(-1)!;
  const timing = {
    delay: 300,
    duration: Math.min(LONGEST, (length / PACE) * 1000),
    fill: 'backwards',
  } as const;
  const offset = (i: number) => far[i]! / length;

  founder.classList.add('is-walking');
  const trip = founder.animate(
    points.map(({ x, y }, i) => ({
      offset: offset(i),
      transform: `translate(${x - goal.x}px, ${y - goal.y + (i === 0 || i === points.length - 1 ? 0 : DOWN)}px)`,
    })),
    timing,
  );
  let facing = 1;
  founder.firstElementChild!.animate(
    points.map(({ x }, i) => {
      const ahead = (points[i + 1]?.x ?? x) - x;
      if (Math.abs(ahead) > 1) facing = Math.sign(ahead);
      return { offset: offset(i), transform: `scaleX(${facing})`, easing: 'steps(1)' };
    }),
    timing,
  );
  trip.onfinish = trip.oncancel = () => founder.classList.remove('is-walking');
  return timing.delay + timing.duration;
}
