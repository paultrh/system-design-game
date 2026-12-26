import { flight, wayOfRequest } from './picture';
import type { City, Trip } from './atlas';
import type { Point } from './path';

/** Pixels per second. */
const SPEED = { boat: 22, car: 46, helicopter: 62, request: 60 } as const;

const shift = ({ x, y }: Point, more = '') =>
  `translate(${Math.round(x * 10) / 10}px, ${Math.round(y * 10) / 10}px) ${more}`;

/**
 * Sets the city in motion: boats, cars, requests, a helicopter and a plane. Only `transform` and `opacity` change, which the
 * browser does without painting, and only for what is on the screen. Returns how to stop.
 */
export function bringToLife(map: HTMLElement, city: City): () => void {
  const movers = new Map<Element, Animation>();
  const visible = new Set<Element>();
  const zones = (kind: string) => map.querySelectorAll<HTMLElement>(`[data-zone=${kind}]`);
  const start = (zone: Element, animation: Animation) => {
    animation.pause();
    movers.set(zone, animation);
  };

  for (const kind of ['boat', 'car', 'helicopter'] as const) {
    const trips = city.trips.filter((trip) => trip.kind === kind);
    zones(kind).forEach((zone, i) => start(zone, travel(zone.firstElementChild!, trips[i]!, i)));
  }
  zones('request').forEach((zone, i) => {
    const way = wayOfRequest(city, i);
    start(zone, along(zone.firstElementChild!, way, SPEED.request, true, i * -900));
  });
  zones('plane').forEach((zone) => start(zone, land(zone.firstElementChild!, city)));

  const refresh = () => {
    for (const [zone, animation] of movers)
      if (visible.has(zone) && !document.hidden) animation.play();
      else animation.pause();
  };
  const watcher = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries)
      if (isIntersecting) visible.add(target);
      else visible.delete(target);
    refresh();
  });
  for (const zone of movers.keys()) watcher.observe(zone);
  document.addEventListener('visibilitychange', refresh);
  return () => {
    watcher.disconnect();
    document.removeEventListener('visibilitychange', refresh);
    for (const animation of movers.values()) animation.cancel();
  };
}

function travel(mover: Element, { kind, way }: Trip, i: number): Animation {
  if (kind !== 'car') return along(mover, way, SPEED[kind], false, -7000 * (i + 1));
  const [from, to] = [way[0]!, way.at(-1)!];
  // It comes out of a side street, and goes into another.
  return mover.animate(
    [
      { transform: shift(from), opacity: 0 },
      { opacity: 1, offset: 0.08 },
      { opacity: 1, offset: 0.92 },
      { transform: shift(to), opacity: 0 },
    ],
    {
      duration: (Math.hypot(to.x - from.x, to.y - from.y) / SPEED.car) * 1000,
      delay: i * -1700,
      iterations: Infinity,
    },
  );
}

/** From one end of the way to the other at an even speed, again and again. */
function along(
  mover: Element,
  way: readonly Point[],
  speed: number,
  turns: boolean,
  delay: number,
): Animation {
  const far = [0];
  for (const [i, { x, y }] of way.slice(1).entries())
    far.push(far[i]! + Math.hypot(x - way[i]!.x, y - way[i]!.y));
  const length = far.at(-1)!;
  let heading = 0;
  const frames = way.map((point, i) => {
    const [a, b] = [way[Math.max(0, i - 1)]!, way[Math.min(way.length - 1, i + 1)]!];
    const next = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    // The short way round, rather than a somersault.
    heading = i === 0 ? next : heading + ((((next - heading) % 360) + 540) % 360) - 180;
    return {
      offset: far[i]! / length,
      transform: shift(point, turns ? `rotate(${Math.round(heading)}deg)` : ''),
    };
  });
  return mover.animate(frames, { duration: (length / speed) * 1000, delay, iterations: Infinity });
}

function land(mover: Element, city: City): Animation {
  const { sky, touch, stop } = flight(city.airport);
  return mover.animate(
    [
      { offset: 0, transform: shift(sky), opacity: 1 },
      {
        offset: 0.42,
        transform: shift(touch),
        opacity: 1,
        easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)',
      },
      { offset: 0.72, transform: shift(stop), opacity: 1 },
      { offset: 0.86, transform: shift(stop), opacity: 1 },
      { offset: 0.92, transform: shift(stop), opacity: 0 },
      { offset: 1, transform: shift(stop), opacity: 0 },
    ],
    { duration: 15_000, iterations: Infinity },
  );
}
