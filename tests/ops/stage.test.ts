import { describe, expect, it } from 'vitest';
import { boardOf } from '../../src/core/ops/board';
import { LEVELS } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';
import {
  GEOGRAPHIES,
  asScenario,
  exportStage,
  fitBoard,
  importStage,
  newStage,
  rehearse,
  reviewStage,
  stageFrom,
} from '../../src/core/ops/stage';
import type { Stage } from '../../src/core/ops/stage';
import { play } from './playthrough';
import { SOLUTIONS } from './solutions';

const reopen = (stage: Stage): Stage => {
  const read = importStage(exportStage(stage));
  if ('problem' in read) throw new Error(read.problem);
  return read.stage;
};
const problemWith = (change: (stage: Stage) => object): string => {
  const stage = { ...newStage(), ...change(newStage()) } as Stage;
  const read = importStage(exportStage(stage));
  return 'problem' in read ? read.problem : '';
};

describe.each(LEVELS.map((level) => [level.id, level] as const))('as a stage, %s', (id, level) => {
  it('survives a trip through a file, and plays the same', () => {
    const stage = reopen(stageFrom(level));
    expect(stage).toEqual(stageFrom(level));
    expect(reviewStage(stage)).toEqual([]);
    expect(boardOf(new OpsSim(asScenario(stage)))).toEqual(stage.prebuilt);
    const played = play(asScenario(stage), SOLUTIONS[id]!).sim;
    const original = play(level, SOLUTIONS[id]!).sim;
    expect(played.totals).toEqual(original.totals);
    expect(played.stars()).toEqual(original.stars());
  });
});

describe('stage files', () => {
  it('starts from a stage that is valid', () => {
    expect(reopen(newStage())).toEqual(newStage());
    expect(reviewStage(newStage())).toEqual([]);
  });

  it.each([
    ['', 'not valid JSON'],
    ['[]', 'not a stage file'],
    ['{"title":"x"}', 'not a stage file'],
    ['{"format":"five-nines-stage","version":99}', 'newer version'],
    ['{"format":"five-nines-stage","version":1}', 'Problem in “title”'],
    [`"${'x'.repeat(300_000)}"`, 'too large'],
  ])('refuses %.40s', (file, reason) => {
    const read = importStage(file);
    expect('problem' in read && read.problem).toContain(reason);
  });

  it('says where the mistake is', () => {
    const waves = [{ ...newStage().waves[0]!, spawns: [{ kind: 'read' as const, rate: 1e9 }] }];
    expect(problemWith(() => ({ waves }))).toContain('waves.0.spawns.0.rate');
  });

  it('refuses boards that cannot exist', () => {
    const db = { kind: 'db', x: 5, y: 5 } as const;
    const board = (nodes: object[], links: number[][] = []) =>
      problemWith(() => ({ prebuilt: { nodes, links } }));
    expect(board([db, db])).toContain('column 5, row 5');
    expect(board([{ ...db, x: 1, y: 4 }])).toContain('column 1, row 4');
    expect(board([db], [[-1, 0]])).toContain('connections');
    expect(board([db], [[0, 7]])).toContain('connections');
    const [home, asia] = GEOGRAPHIES[1]!.regions!;
    expect(problemWith(() => ({ regions: [home, home] }))).toContain('first region');
    expect(problemWith(() => ({ regions: [home, { ...asia, share: 0.9 }] }))).toContain('add up');
  });
});

it('clears the board where a new region lets people in', () => {
  const stage: Stage = {
    ...newStage(),
    regions: GEOGRAPHIES[1]!.regions,
    prebuilt: {
      nodes: [
        { kind: 'server', x: 1, y: 8 },
        { kind: 'server', x: 5, y: 4, level: 2 },
        { kind: 'db', x: 8, y: 4 },
      ],
      links: [
        [-1, 1],
        [0, 2],
        [1, 2],
      ],
    },
  };
  const { prebuilt } = fitBoard(stage);
  expect(prebuilt.nodes.map(({ kind }) => kind)).toEqual(['server', 'db']);
  expect(prebuilt.links).toEqual([
    [-1, 0],
    [0, 1],
  ]);
  expect(prebuilt.nodes[0]!.level).toBe(2);
});

it('notices what nobody could survive', () => {
  const [wave] = newStage().waves;
  const notes = reviewStage({
    ...newStage(),
    unlocked: ['server'],
    waves: [
      {
        ...wave!,
        incidents: [
          { type: 'crash', at: 5, target: 'cache' },
          { type: 'zoneOutage', at: 99, zone: 'A', duration: 5 },
        ],
      },
    ],
  });
  expect(notes).toHaveLength(4);
});

it('tells whether the starting board survives alone', () => {
  expect(rehearse(newStage())).toMatchObject({ problem: expect.stringContaining('Connect') });
  const news = stageFrom(LEVELS.find(({ id }) => id === 'read-heavy')!);
  const alone = rehearse(news);
  expect(alone).toHaveProperty('postMortem.cause.advice');
  expect(alone).toMatchObject({ won: false });
  const quiet = { ...newStage().waves[0]!, spawns: [{ kind: 'read' as const, rate: 1 }] };
  const whole = stageFrom(LEVELS.find(({ id }) => id === 'works-on-my-machine')!);
  const easy = { ...whole, waves: [quiet] };
  expect(rehearse(easy)).toMatchObject({ won: true });
});

it('keeps tape in the file, and refuses it where it cannot stick', () => {
  const nodes = [
    { kind: 'server' as const, x: 5, y: 3 },
    { kind: 'server' as const, x: 5, y: 5 },
    { kind: 'db' as const, x: 9, y: 4 },
  ];
  const links: [number, number][] = [
    [0, 2],
    [1, 2],
  ];
  const tapes = [{ x: 7, y: 4, from: [0, 1], to: [2] }];
  const stage = { ...newStage(), prebuilt: { nodes, links, tapes } };
  expect(boardOf(new OpsSim(asScenario(reopen(stage)))).tapes).toEqual(tapes);
  expect(problemWith(() => ({ prebuilt: { nodes, links: [[0, 2]], tapes } }))).toContain('tape');
  // From the first version, where tape went around parts.
  const old = [{ x: 5, y: 3, width: 1, height: 3 }] as unknown as typeof tapes;
  const opened = reopen({ ...stage, prebuilt: { nodes, links, tapes: old } });
  expect(opened.prebuilt.tapes).toEqual([]);
});

it('opens stages from when parts had running costs', () => {
  const old = { type: 'maxBill', value: 10 } as unknown as Stage['challenge'];
  expect(reopen({ ...newStage(), challenge: old }).challenge).toEqual({
    type: 'maxCost',
    value: 1500,
  });
});
