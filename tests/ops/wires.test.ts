import { describe, expect, it } from 'vitest';
import { distanceToWire, wireCurve, wirePoints } from '../../src/client/ops/wires';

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
});
