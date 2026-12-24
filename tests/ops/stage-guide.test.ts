import { expect, it } from 'vitest';
import { COMPONENTS } from '../../src/core/ops/components';
import { LEVELS } from '../../src/core/ops/levels';
import {
  PARTS,
  TRAFFIC_KINDS,
  boardPrice,
  exportStage,
  importStage,
  stageFrom,
} from '../../src/core/ops/stage';
import { fileInAnswer, stageGuide, stageRequest } from '../../src/core/ops/stage-guide';

it('names every part and every kind of traffic', () => {
  const guide = stageGuide();
  for (const name of [...PARTS, ...TRAFFIC_KINDS]) expect(guide).toContain(`- \`${name}\``);
});

it('gives an example that the game opens', () => {
  const example = stageGuide().split('## An example')[1]!.split('## The schema')[0]!;
  expect(importStage(example)).toHaveProperty('stage');
});

it('asks for what the player wants, in a text that fits any assistant', () => {
  expect(stageRequest('  Hot keys, for juniors ')).toMatch(/Hot keys, for juniors\n$/);
  expect(stageRequest('x').length).toBeLessThan(30_000);
});

it('finds the stage among the words around it', () => {
  const file = exportStage(stageFrom(LEVELS[0]!));
  const answer = `Here is your stage!\n\n\`\`\`json\n${file}\n\`\`\`\nHave fun.`;
  expect(importStage(fileInAnswer(answer))).toHaveProperty('stage');
  expect(importStage(fileInAnswer('Sorry, I cannot.'))).toHaveProperty('problem');
});

it('adds up the price of a board, sizes included', () => {
  const server = { kind: 'server' as const, x: 3, y: 3 };
  const { price } = COMPONENTS.server;
  expect(boardPrice({ nodes: [server], links: [] })).toBe(price);
  expect(boardPrice({ nodes: [{ ...server, level: 3 }], links: [] })).toBeGreaterThan(price * 2);
});
