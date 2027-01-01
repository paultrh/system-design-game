import { describe, expect, it } from 'vitest';
import { distanceToWire, wireAround, wireCurve, wirePoints } from '../../src/core/ops/wires';

describe('wires', () => {
  const a = { x: 2, y: 3 };

  it('start and end at the centre of the components', () => {
    for (const b of [
      { x: 7, y: 3 },
      { x: 5, y: 6 },
      { x: 0, y: 9 },
      { x: 3, y: 3 },
    ]) {
      const curve = wireCurve(a, b);
      expect(curve[0]).toEqual(a);
      expect(curve.at(-1)).toEqual(b);
    }
  });

  it('stay close to the line that a click selects', () => {
    const b = { x: 8, y: 5 };
    for (const p of wireCurve(a, b)) {
      expect(distanceToWire(p, wirePoints(a, b))).toBeLessThan(0.05);
    }
  });

  it('keep their shape when nothing is in the way', () => {
    const b = { x: 8, y: 5 };
    expect(wireAround(a, b, [a, b, { x: 5, y: 9 }])).toEqual(wirePoints(a, b));
  });

  it.each([
    ['along a row', { x: 8, y: 3 }, { x: 5, y: 3 }],
    ['along a column', { x: 2, y: 8 }, { x: 2, y: 5 }],
    ['on a diagonal', { x: 6, y: 7 }, { x: 4, y: 5 }],
    ['at a turn', { x: 8, y: 5 }, { x: 5, y: 4 }],
  ])('go around a part %s', (_, b, part) => {
    expect(distanceToWire(part, wirePoints(a, b))).toBeLessThan(0.33);
    const wire = wireAround(a, b, [part]);
    expect(distanceToWire(part, wire)).toBeGreaterThanOrEqual(0.4);
    expect([wire[0], wire.at(-1)]).toEqual([a, b]);
  });

  it('go behind as few parts as they can', () => {
    const b = { x: 5, y: 3 };
    const wall = [2, 3, 4].flatMap((y) => [3, 4].map((x) => ({ x, y })));
    const hidden = (wire: typeof wall) => wall.filter((p) => distanceToWire(p, wire) < 0.4).length;
    expect(hidden(wireAround(a, b, wall))).toBeLessThanOrEqual(hidden(wirePoints(a, b)));
  });
});
