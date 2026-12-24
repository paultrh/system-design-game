import { describe, expect, it } from 'vitest';
import { DEMO_LEVEL } from '../../src/client/demo-level';
import { crossing, distanceToWire, wirePoints } from '../../src/client/ops/wires';
import { INTERVIEWS } from '../../src/core/interview';
import type { Scenario } from '../../src/core/ops/level';
import { LEVELS } from '../../src/core/ops/levels';
import { LIBRARY } from '../../src/core/ops/library';
import { asLevel } from '../../src/core/ops/library/system';
import { OpsSim } from '../../src/core/ops/sim';
import { buildsOf } from '../../src/core/ops/solution';
import type { Build } from '../../src/core/ops/solution';
import { SOLUTIONS } from '../../src/core/ops/solutions';
import { tapeIn } from '../../src/core/ops/tape';

/** Crossings for each arrow. Untaped, our largest systems had two or more. */
const TANGLED = 0.6;
/** Half of a part, in squares. */
const PART = 0.33;

type Board = Pick<Build, 'parts' | 'arrows'>;

const startOf = (level: Scenario): Board => buildsOf(level, { waves: [] })[0]!;

const SYSTEMS = LIBRARY.flatMap(({ systems }) => systems);

/** Every board that we drew, whatever the mode. */
const BOARDS: [string, Board][] = [
  ...LEVELS.flatMap((level) =>
    buildsOf(level, SOLUTIONS[level.id]!).map((build, wave): [string, Board] => [
      `${level.id}, ${wave ? `ready for wave ${wave}` : 'at the start'}`,
      build,
    ]),
  ),
  ...SYSTEMS.map((system): [string, Board] => [system.id, startOf(asLevel(system))]),
  ...INTERVIEWS.flatMap(({ id, loadTest }): [string, Board][] =>
    [loadTest, ...(loadTest.effects ?? [])].flatMap(({ prebuilt }) =>
      prebuilt ? [[`interview ${id}`, startOf({ ...LEVELS[0]!, prebuilt })]] : [],
    ),
  ),
  ['the home page', startOf(DEMO_LEVEL)],
];

const isAt = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  a.x === b.x && a.y === b.y;

/** Arrows that meet at one end belong together. The others should not touch. */
function crossingsOf({ arrows }: Board): number {
  const lines = arrows.map(({ from, to }) => ({ from, to, points: wirePoints(from, to) }));
  return lines.reduce((count, a, i) => {
    const crossed = lines.slice(i + 1).filter((b) => {
      const apart = ![a.from, a.to].some((end) => isAt(end, b.from) || isAt(end, b.to));
      return apart && b.points.slice(1).some((p, k) => crossing(b.points[k]!, p, a.points));
    });
    return count + crossed.length;
  }, 0);
}

describe.each(BOARDS)('the board of %s', (_, board) => {
  it('has no arrow behind a part that it does not serve', () => {
    const hidden = board.arrows.flatMap(({ from, to }) =>
      board.parts
        .filter((part) => !isAt(part, from) && !isAt(part, to))
        .filter((part) => distanceToWire(part, wirePoints(from, to)) < PART)
        .map(({ name }) => name),
    );
    expect(hidden).toEqual([]);
  });

  it('is not a tangle', () => {
    expect(crossingsOf(board)).toBeLessThanOrEqual(board.arrows.length * TANGLED);
  });
});

describe('tape that we wrote', () => {
  it('is read from one line', () => {
    expect(tapeIn('web api > cache queue @ 9 5')).toEqual({
      x: 9,
      y: 5,
      from: ['web', 'api'],
      to: ['cache', 'queue'],
    });
  });

  it.each(LEVELS.map(({ id }) => id))('sticks where it says in the solution of %s', (id) => {
    const level = LEVELS.find((one) => one.id === id)!;
    const solution = SOLUTIONS[id]!;
    const builds = buildsOf(level, solution);
    const spots = (solution.tapes ?? []).map(tapeIn).map(({ x, y }) => `${x} ${y}`);
    expect(
      builds
        .at(-1)!
        .tapes.map(({ x, y }) => `${x} ${y}`)
        .sort(),
    ).toEqual(spots.sort());
    // Tape changes the drawing, never the design.
    const bare = buildsOf(level, { ...solution, tapes: [] });
    const linksOf = ({ parts, links }: Build) =>
      links.map((link) => link.map((end) => parts.find(({ id }) => id === end)!.name));
    builds.forEach((build, i) => {
      expect(linksOf(build)).toEqual(linksOf(bare[i]!));
      expect(build.cost).toBe(bare[i]!.cost);
    });
  });

  it.each(SYSTEMS.map((system) => [system.id, system] as const))(
    'sticks where it says in %s',
    (_, system) => {
      const sim = new OpsSim(asLevel(system));
      const spots = [...sim.tapes.values()].map(({ x, y }) => `${x} ${y}`);
      const written = system.tapes.map(tapeIn).map(({ x, y }) => `${x} ${y}`);
      expect(spots.sort()).toEqual(written.sort());
    },
  );
});
