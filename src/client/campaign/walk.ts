import { route } from './atlas';
import type { World } from './atlas';
import { pointOn } from './path';
import type { Point } from './path';

/** Pixels per second. */
const PACE = 260;
const LONGEST = 3200;
/** Behind a picture nobody sees them, so they run. */
const HIDDEN = 0.25;
const STEPS = 14;
/** On the road rather than on top of a stop. */
const DOWN = 24;

/** The founder walks to where the page has put them already, from an earlier stop. Returns how long it takes. */
export function walk(
  founder: HTMLElement,
  worlds: readonly World[],
  from: number,
  to: number,
): number {
  const lands = [...document.querySelectorAll<HTMLElement>('.land')].map((land) =>
    land.getBoundingClientRect(),
  );
  const points = route(worlds, from, to).flatMap(({ world, curve }) => {
    const land = lands[world]!;
    return Array.from({ length: STEPS + 1 }, (_, i): Point => {
      const { x, y } = pointOn(curve, i / STEPS);
      return { x: land.left + (x * land.width) / 100, y: land.top + y };
    });
  });
  const goal = points.at(-1);
  if (!goal) return 0;

  const far = points.map(() => 0);
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const hidden = i % (STEPS + 1) === 0;
    far[i] = far[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y) * (hidden ? HIDDEN : 1);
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
