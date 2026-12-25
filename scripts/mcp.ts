/**
 * Lets an assistant such as Claude Code write exercises, "make me a stage about hot keys, for juniors",
 * and draw architectures.
 * It speaks MCP on its standard input and output. See "Ask for an exercise" in the README.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import type { PostMortem } from '../src/core/ops/post-mortem';
import { LEVELS, levelById } from '../src/core/ops/levels';
import {
  STAGE_HEADER,
  boardPrice,
  exportStage,
  importStage,
  rehearse,
  reviewStage,
  stageFrom,
} from '../src/core/ops/stage';
import { systemById, LIBRARY } from '../src/core/ops/library';
import { asLevel } from '../src/core/ops/library/system';
import type { Stage } from '../src/core/ops/stage';
import { stageGuide } from '../src/core/ops/stage-guide';
import { drawDiagram } from './diagram';

const FOLDER = new URL('../public/stages/', import.meta.url);
const DIAGRAMS = new URL('../diagrams/', import.meta.url);
const GAME = process.env.GAME_URL ?? 'http://localhost:5173';
const SEEDS = [1, 2, 3];

const json = z.record(z.string(), z.unknown());
const readDoc = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const say = (text: string, isError = false) => ({
  content: [{ type: 'text' as const, text }],
  isError,
});
const fileName = z.string().regex(/^[a-z0-9-]{1,60}$/);
const read = (stage: object) => importStage(JSON.stringify({ ...stage, ...STAGE_HEADER }));

/** How a board fares with nobody at the controls. */
function outcome(stage: Stage): string {
  const runs = SEEDS.map((seed) => rehearse(stage, seed));
  const results = runs
    .map((run) => {
      if ('problem' in run) return run.problem;
      const left = `${Math.round(run.budget * 100)}% of the error budget left`;
      return run.won ? `wins, with ${left}` : `loses in “${run.wave}”`;
    })
    .join('; ');
  const lost = runs.find((run) => 'postMortem' in run);
  return lost && 'postMortem' in lost && lost.postMortem
    ? `${results} (${causeOf(lost.postMortem)})`
    : results;
}

function causeOf({ cause, loads }: PostMortem): string {
  const busiest = loads.map(({ name, load }) => `${name} ${Math.round(load * 100)}%`).join(', ');
  return `${cause ? `${cause.title}. ${cause.advice} ` : ''}Fullest during the wave: ${busiest}`;
}

function verdict(stage: Stage, solution?: Stage): string {
  const lines = [`Starting board, left alone in three runs: ${outcome(stage)}. It should lose.`];
  if (solution) {
    const price = boardPrice(solution.prebuilt) - boardPrice(stage.prebuilt);
    const money = stage.waves.slice(0, -1).reduce((sum, { bonus }) => sum + bonus, stage.cash);
    lines.push(
      `Solution, standing from the first wave: ${outcome(solution)}. It should win.`,
      `The solution costs $${price}. Before the last wave players get $${money}.`,
      'Nobody fixes bugs in these runs, so a stage with bad deploys is easier than this says.',
    );
  } else lines.push('No solution was given, so nobody knows whether this stage can be won.');
  return [...lines, ...reviewStage(stage).map((note) => `To fix: ${note}`)].join('\n');
}

serveStdio(() => {
  const server = new McpServer({ name: 'system-design-game', version: '1.0.0' });

  server.registerTool(
    'stage_guide',
    { description: 'How to write a stage: format, parts, traffic and advice. Read it first.' },
    () => say(stageGuide()),
  );

  server.registerTool(
    'example_stage',
    {
      description:
        'A campaign level or a famous system as a stage, to start from. Without an id, lists them.',
      inputSchema: z.object({ id: z.string().optional() }),
    },
    ({ id }) => {
      if (!id) {
        const systems = LIBRARY.flatMap((group) => group.systems);
        return say(
          [
            ...LEVELS.map((level) => `${level.id}: ${level.title}. ${level.concept}`),
            ...systems.map((system) => `${system.id}: the architecture of ${system.company}`),
          ].join('\n'),
        );
      }
      const system = systemById(id);
      const level = system ? asLevel(system) : levelById(id);
      return level
        ? say(exportStage(stageFrom(level)))
        : say(`There is no example called “${id}”.`, true);
    },
  );

  server.registerTool(
    'save_stage',
    {
      description:
        'Checks a stage, plays it, saves it, and gives the link to open it. Always send your own solution too, and correct the stage until its starting board loses and the solution wins.',
      inputSchema: z.object({
        name: fileName.describe(
          'For the file and the link, such as ticket-sale. Replaces a stage of that name.',
        ),
        stage: json.describe('The stage, as stage_guide says.'),
        solution: json
          .optional()
          .describe('A whole board that wins, in the format of `prebuilt`. Players never see it.'),
      }),
    },
    ({ name, stage, solution }) => {
      const checked = read(stage);
      if ('problem' in checked) return say(checked.problem, true);
      const solved = solution && read({ ...stage, prebuilt: solution });
      if (solved && 'problem' in solved) return say(`In the solution: ${solved.problem}`, true);
      mkdirSync(FOLDER, { recursive: true });
      writeFileSync(new URL(`${name}.stage.json`, FOLDER), exportStage(checked.stage));
      return say(
        `${verdict(checked.stage, solved?.stage)}\n\nSaved. Open ${GAME}/#/import/${name} (needs \`npm run dev\`).`,
      );
    },
  );

  server.registerTool(
    'diagram_guide',
    { description: 'How to write an architecture diagram, and every component. Read it first.' },
    () => say(`${readDoc('AGENTS.md')}\n${readDoc('docs/COMPONENTS.md')}`),
  );

  server.registerTool(
    'draw_diagram',
    {
      description:
        'Draws an architecture as an SVG file, and explains any link that makes no sense in a real system.',
      inputSchema: z.object({
        name: fileName.describe(
          'For the file, such as url-shortener. Replaces a diagram of that name.',
        ),
        diagram: json.describe('The diagram, as diagram_guide says.'),
      }),
    },
    ({ name, diagram }) => {
      const drawn = drawDiagram(diagram);
      if ('problems' in drawn) return say(drawn.problems.join('\n'), true);
      mkdirSync(DIAGRAMS, { recursive: true });
      const picture = new URL(`${name}.svg`, DIAGRAMS);
      writeFileSync(new URL(`${name}.json`, DIAGRAMS), `${JSON.stringify(diagram, null, 2)}\n`);
      writeFileSync(picture, drawn.svg);
      return say([`Drawn in ${fileURLToPath(picture)}`, ...drawn.notes].join('\n'));
    },
  );

  return server;
});
