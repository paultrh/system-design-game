import { z } from 'zod';
import { LANGUAGES, currentLanguage } from '../shared/i18n';
import { COMPONENTS } from './components';
import { entryOf, LANE, REGION_LEFT, spansZones, zonesBesideLane } from './regions';
import { PARTS, STAGE_HEADER, StageSchema, TRAFFIC_KINDS, stageFrom } from './stage';
import { LEVELS } from './levels';
import { TRAFFIC } from './traffic';
import { BOARD_COLS, BOARD_ROWS, TICKS_PER_SECOND } from './types';
import type { ComponentKind, Op } from './types';

/**
 * Teaches a language model to write stages. It is made from the same data as the game, so that a
 * new part or a new price is in it at once.
 */
export function stageGuide(): string {
  const entry = entryOf({ name: '', share: 1, ping: 0 });
  const [a, b, c] = zonesBesideLane(3).map(({ from, to }) => `${from} to ${to - 1}`);
  return `# How to write a stage

A stage is an exercise for a system design game: a tower defense where the towers are servers and the
monsters are requests. Players buy parts, wire them together, and start each wave of traffic. Every failed
request costs error budget, and the stage is lost when that runs out.

A stage is one JSON object. It starts with ${JSON.stringify(STAGE_HEADER).slice(1, -1)}, and follows the schema at the end.

## What makes a good stage

- One idea. The first wave is easy, the second one hurts, and the last one cannot be won without the idea.
- \`story\` is the situation, in two or three sentences. \`lesson\` explains the idea, in plain words.
- \`forecast\` says what is coming, so that players can prepare. It does not give the answer away.
- \`unlocked\` is what players may buy: what the solution needs, and one tempting mistake. Nothing else.
- \`cash\`, and the \`bonus\` after each wave, pay for the solution with about a third to spare.
- Two to four waves of 20 to 40 seconds, and an error budget of 40 to 60.
- Everything said is true in real systems.

## The board

${BOARD_COLS} columns (x from 0) and ${BOARD_ROWS} rows (y from 0). The internet stands at x ${entry.x}, y ${entry.y}, and nothing else may.
Requests flow from left to right. \`prebuilt\` is what stands there at the start. It may be empty, or a system
that works today and will not survive tomorrow. \`links\` are pairs [from, to] of positions in \`nodes\`, and -1 is
the internet. Links go one way, towards the part that is asked. Leave \`tapes\` out.
With \`zones\`, your region starts at x ${REGION_LEFT}: zone A is rows 0 to ${LANE.top - 1}, and zone B rows ${LANE.bottom + 1} to ${BOARD_ROWS - 1}.
With \`zones\` set to 3 instead of true, zone A is rows ${a}, zone B rows ${b}, and zone C rows ${c}.
Rows ${LANE.top} and ${LANE.bottom}, between them, are for what runs in every zone, and for nothing else: ${PARTS.filter((kind) => spansZones(kind)).join(', ')}.
Parts in \`own\` are single machines that the player runs: they stand in one zone, and die with it. Two of the same
kind, linked, are twins: one takes over from the other. Leave \`own\` out, and the provider runs them.
Only cdn, limiter and waf may stand further left, next to the users.
With \`regions\`, the first one is home and has no \`area\`, and the shares add up to 1.

## Parts

What each does, with how many a second one of the smallest size can do. A server is busy for as long as it waits for
others, so in practice it does less.

${PARTS.map(describePart).join('\n')}

## Traffic

Each kind needs parts for all of its steps.

${TRAFFIC_KINDS.map((kind) => {
  const { label, description, route, asyncRoute, threat } = TRAFFIC[kind];
  const later = asyncRoute ? ` Or, behind a queue: ${asyncRoute.join(', ')}.` : '';
  const steps = threat ? 'An attack: stop it.' : `Steps: ${route.join(', ')}.${later}`;
  return `- \`${kind}\` (${label}): ${description} ${steps}`;
}).join('\n')}

## An example

${JSON.stringify({ ...STAGE_HEADER, ...stageFrom(LEVELS[2]!) })}

## The schema

${JSON.stringify(z.toJSONSchema(StageSchema))}
`;
}

function describePart(kind: ComponentKind): string {
  const { label, tagline, price, slots, service, zonal } = COMPONENTS[kind];
  const does = Object.entries(service).map(([op, ticks]) => {
    const rate = Math.round((slots[0]! * TICKS_PER_SECOND) / Math.max(1, ticks));
    return `${op as Op} ${rate}/s`;
  });
  const calls = PARTS.filter(
    (to) => COMPONENTS[kind].calls.includes(to) || COMPONENTS[to].calledBy?.includes(kind),
  );
  return [
    `- \`${kind}\` (${label}, $${price}): ${tagline}`,
    does.length > 0 && `Does ${does.join(', ')}.`,
    calls.length > 0 && `Links to ${calls.join(', ')}.`,
    COMPONENTS.internet.calls.includes(kind) && 'The internet links to it.',
    zonal && 'Dies with its zone.',
    spansZones(kind) && 'Runs in every zone.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** What to send to an assistant that has never heard of this game. */
export function stageRequest(wish: string): string {
  return `${stageGuide()}
# Your task

Write a stage for the wish below. Answer with the JSON object only. The language of its texts:
${LANGUAGES[currentLanguage()]}.

${wish.trim()}
`;
}

/** The stage file inside the answer of an assistant, which likes to add a few words around it. */
export function fileInAnswer(answer: string): string {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  return start < end ? answer.slice(start, end + 1) : answer;
}
