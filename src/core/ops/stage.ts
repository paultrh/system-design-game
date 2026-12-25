import { inSentence, t } from '../shared/i18n';
import { z } from 'zod';
import { postMortem } from './post-mortem';
import type { PostMortem } from './post-mortem';
import { SCALING, COMPONENTS, MAX_LEVEL, priceOf } from './components';
import { idleParts } from './flows';
import type { Region, Scenario } from './level';
import { canStand, entryOf, nearestSpot } from './regions';
import { OpsSim } from './sim';
import { TRAFFIC, jobsOf } from './traffic';
import { BOARD_COLS, BOARD_ROWS, TICKS_PER_SECOND } from './types';
import type { ComponentKind, Op, TrafficKind } from './types';

/**
 * Stages are levels made by players, in the stage builder or by hand. They are
 * plain data in a file, so everything in them is checked before it is used.
 */

const STAGE_FORMAT = 'five-nines-stage';
const STAGE_VERSION = 1;
/** How a stage file starts. The format keeps the first name of the game, so that old files open. */
export const STAGE_HEADER = { format: STAGE_FORMAT, version: STAGE_VERSION };
/** Far more than a good stage needs, and little enough for any browser. */
export const LIMITS = {
  nodes: 80,
  links: 300,
  waves: 12,
  spawns: 12,
  incidents: 12,
  rate: 500,
  bugs: 30,
} as const;
export const MAX_STAGE_BYTES = 200_000;

/** Every part that can be bought, in the order of the palette. */
export const PARTS = (Object.keys(COMPONENTS) as ComponentKind[]).filter((k) => k !== 'internet');
export const TRAFFIC_KINDS = Object.keys(TRAFFIC) as TrafficKind[];

const line = z.string().trim().max(80);
const text = z.string().max(2000);
const part = z.enum(PARTS as [ComponentKind, ...ComponentKind[]]);
const seconds = z.number().min(0).max(180);
const column = z
  .number()
  .int()
  .min(0)
  .max(BOARD_COLS - 1);
const row = z
  .number()
  .int()
  .min(0)
  .max(BOARD_ROWS - 1);
const share = z.number().min(0).max(1);

const SpawnSchema = z.object({
  kind: z.enum(TRAFFIC_KINDS as [TrafficKind, ...TrafficKind[]]),
  rate: z.number().positive().max(LIMITS.rate),
  from: seconds.optional(),
  to: seconds.optional(),
  shape: z.enum(['flat', 'ramp', 'spike']).optional(),
  hot: share.optional(),
  cold: share.optional(),
});

const IncidentSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('badDeploy'),
    at: seconds,
    bugs: z.number().int().min(1).max(LIMITS.bugs),
  }),
  z.object({
    type: z.literal('zoneOutage'),
    at: seconds,
    zone: z.enum(['A', 'B', 'busiest', 'other']),
    duration: seconds,
  }),
  z.object({ type: z.literal('crash'), at: seconds, target: part }),
  z.object({ type: z.literal('stall'), at: seconds, who: line.min(1), duration: seconds }),
  z.object({ type: z.literal('split'), at: seconds, duration: seconds }),
]);

const WaveSchema = z.object({
  name: line.min(1),
  forecast: text,
  duration: z.number().min(5).max(180),
  spawns: z.array(SpawnSchema).min(1).max(LIMITS.spawns),
  incidents: z.array(IncidentSchema).max(LIMITS.incidents).optional(),
  asleep: seconds.optional(),
  bonus: z.number().min(0).max(100_000),
});

const RegionSchema = z.object({
  name: line.min(1),
  share,
  ping: z.number().min(0).max(400),
  area: z
    .object({
      x: column,
      y: row,
      width: z.number().int().min(2).max(BOARD_COLS),
      height: z.number().int().min(2).max(BOARD_ROWS),
    })
    .optional(),
});

/** In files from when parts had running costs, a dollar per second stood for about $150 of parts. */
function fromBill(challenge: unknown): unknown {
  const { type, value } = Object(challenge) as { type?: unknown; value?: unknown };
  return type === 'maxBill' ? { type: 'maxCost', value: Number(value) * 150 } : challenge;
}

const ChallengeSchema = z.preprocess(
  fromBill,
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('maxCost'), value: z.number().positive() }),
    z.object({ type: z.literal('maxNodes'), value: z.number().int().positive() }),
    z.object({ type: z.literal('noBreach') }),
    z.object({ type: z.literal('noCrash') }),
    z.object({ type: z.literal('availability'), value: share }),
  ]),
);

export const StageSchema = z.object({
  title: line.min(1),
  company: line,
  story: text,
  lesson: text,
  unlocked: z.array(part).min(1),
  cash: z.number().min(0).max(1_000_000),
  errorBudget: z.number().min(1).max(100_000),
  zones: z.boolean().optional(),
  copiesLag: z.boolean().optional(),
  safe: z.boolean().optional(),
  byHand: z.boolean().optional(),
  retries: z.number().int().min(0).max(5).optional(),
  ceilings: z.boolean().optional(),
  monkey: z.boolean().optional(),
  regions: z.array(RegionSchema).min(1).max(4).optional(),
  prebuilt: z.object({
    nodes: z
      .array(
        z.object({
          kind: part,
          x: column,
          y: row,
          level: z.number().int().min(1).max(MAX_LEVEL).optional(),
          minimum: z.number().int().min(1).max(20).optional(),
          scaleAt: z.number().min(SCALING.lowest).max(SCALING.highest).optional(),
        }),
      )
      .max(LIMITS.nodes),
    links: z.array(z.tuple([z.number().int(), z.number().int()])).max(LIMITS.links),
    // Files from when tape held parts instead of arrows open without it.
    tapes: z.preprocess(
      (tapes) =>
        Array.isArray(tapes) ? tapes.filter((tape) => !('width' in Object(tape))) : tapes,
      z
        .array(
          z.object({
            x: z
              .number()
              .min(0)
              .max(BOARD_COLS - 1),
            y: z
              .number()
              .min(0)
              .max(BOARD_ROWS - 1),
            from: z.array(z.number().int()).min(1).max(LIMITS.nodes),
            to: z.array(z.number().int()).min(1).max(LIMITS.nodes),
          }),
        )
        .max(LIMITS.nodes)
        .optional(),
    ),
  }),
  waves: z.array(WaveSchema).min(1).max(LIMITS.waves),
  challenge: ChallengeSchema,
});

export type Stage = z.infer<typeof StageSchema>;
export type StageWave = Stage['waves'][number];
export type StageSpawn = StageWave['spawns'][number];
export type StageIncident = NonNullable<StageWave['incidents']>[number];

/** Where people live. The first choice is a board without geography. */
export const GEOGRAPHIES: readonly { label: string; regions?: Region[] }[] = [
  { label: t('One place') },
  {
    label: t('Two regions'),
    regions: [
      { name: t('Americas'), share: 0.6, ping: 0 },
      { name: t('Asia'), share: 0.4, ping: 200, area: { x: 0, y: 7, width: 4, height: 3 } },
    ],
  },
  {
    label: t('Three regions'),
    regions: [
      { name: t('Americas'), share: 0.4, ping: 0 },
      { name: t('Europe'), share: 0.3, ping: 80, area: { x: 0, y: 0, width: 4, height: 3 } },
      { name: t('Asia'), share: 0.3, ping: 200, area: { x: 0, y: 7, width: 4, height: 3 } },
    ],
  },
];

export function newWave(number: number): StageWave {
  return {
    name: t('Wave {number}', { number }),
    forecast: '',
    duration: 30,
    spawns: [{ kind: 'read', rate: 4 * number, shape: 'ramp' }],
    bonus: 150,
  };
}

export function newStage(): Stage {
  return {
    title: t('My stage'),
    company: t('Acme'),
    story: '',
    lesson: '',
    unlocked: ['server', 'lb', 'cache', 'db', 'replica'],
    cash: 500,
    errorBudget: 50,
    prebuilt: { nodes: [], links: [] },
    waves: [newWave(1), newWave(2), newWave(3)],
    challenge: { type: 'availability', value: 0.99 },
  };
}

/** A campaign level as a starting point. What a stage cannot say is left out. */
export function stageFrom(level: Scenario): Stage {
  return StageSchema.parse({
    ...structuredClone(level),
    prebuilt: structuredClone(level.prebuilt ?? { nodes: [], links: [] }),
  });
}

export function exportStage(stage: Stage): string {
  return JSON.stringify({ ...STAGE_HEADER, ...stage }, null, 2);
}

/** Reads a stage file. The message says what is wrong, in words for the player. */
export function importStage(file: string): { stage: Stage } | { problem: string } {
  if (file.length > MAX_STAGE_BYTES) return { problem: t('This file is too large for a stage.') };
  let data: unknown;
  try {
    data = JSON.parse(file);
  } catch {
    return { problem: t('This is not a stage file: it is not valid JSON.') };
  }
  const header = z.object({ format: z.literal(STAGE_FORMAT), version: z.number() }).safeParse(data);
  if (!header.success) return { problem: t('This is not a stage file.') };
  if (header.data.version > STAGE_VERSION) {
    return { problem: t('This stage was made with a newer version of the game.') };
  }
  const parsed = StageSchema.safeParse(data);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    return {
      problem: t('Problem in “{path}”: {message}.', {
        path: issue!.path.join('.') || 'stage',
        message: issue!.message,
      }),
    };
  }
  const stage = intoZones(parsed.data);
  const problem = boardProblem(stage);
  return problem ? { problem } : { stage };
}

/** What the shape of the data cannot tell: does the starting board make sense? */
function boardProblem({ regions, prebuilt, ...rest }: Stage): string | null {
  const { nodes, links, tapes = [] } = prebuilt;
  const taken = new Set((regions ?? []).map((region) => cell(entryOf(region))));
  if (taken.size === 0) taken.add(cell(entryOf({ name: '', share: 1, ping: 0 })));
  if (regions) {
    const [home, ...away] = regions;
    if (home!.area || away.some(({ area }) => !area)) {
      return t('The first region is home and has no area. Every other region needs one.');
    }
    const total = regions.reduce((sum, region) => sum + region.share, 0);
    if (Math.abs(total - 1) > 0.01) return t('The shares of the regions must add up to 1.');
    if (taken.size < regions.length) return t('Two regions overlap.');
    const outside = away.some(
      ({ area }) => area!.x + area!.width > BOARD_COLS || area!.y + area!.height > BOARD_ROWS,
    );
    if (outside) return t('A region reaches beyond the board.');
  }
  for (const node of nodes) {
    if (taken.has(cell(node)))
      return t('Two things stand at column {x}, row {y}.', { x: node.x, y: node.y });
    taken.add(cell(node));
  }
  const sim = new OpsSim(asScenario({ regions, prebuilt, ...rest }));
  if (sim.topology.links.size < links.length) return t('The board has connections that cannot be.');
  return sim.tapes.size < tapes.length ? t('The board has tape where it cannot stick.') : null;
}

const cell = ({ x, y }: { x: number; y: number }) => `${x},${y}`;

export function asScenario(stage: Stage): Scenario {
  return { ...stage, introduces: [] };
}

/** The board of a simulation, as the starting board of a stage. */
export function boardOf(sim: OpsSim): Stage['prebuilt'] {
  const sources = sim.sources.map(({ id }) => id);
  const nodes = [...sim.nodes].filter(({ id }) => !sources.includes(id));
  const indexOf = (id: number) => {
    const source = sources.indexOf(id);
    return source === -1 ? nodes.findIndex((node) => node.id === id) : -1 - source;
  };
  return {
    nodes: nodes.map(({ kind, x, y, level, minimum, scaleAt }) => ({
      kind,
      x,
      y,
      ...(level > 1 && { level }),
      ...(minimum > 1 && { minimum }),
      ...(scaleAt !== SCALING.usual && { scaleAt }),
    })),
    links: [...sim.topology.links.values()].map((l) => [indexOf(l.from), indexOf(l.to)]),
    ...(sim.tapes.size > 0 && {
      tapes: [...sim.tapes.values()].map(({ x, y, from, to }) => ({
        x,
        y,
        from: from.map(indexOf),
        to: to.map(indexOf),
      })),
    }),
  };
}

/** What it costs to buy all of this. */
export function boardPrice({ nodes }: NonNullable<Scenario['prebuilt']>): number {
  return nodes.reduce((sum, node) => sum + priceOf(node), 0);
}

/** With zones, each part has its place. Those that stand elsewhere move to the nearest free square. */
function intoZones(stage: Stage): Stage {
  const { nodes } = stage.prebuilt;
  const taken = new Set(nodes.map(cell));
  const moved = nodes.map((node) => {
    if (canStand(stage, node.kind, node).ok) return node;
    const spot = nearestSpot(stage, node.kind, node, (at) => !taken.has(cell(at)));
    if (!spot) return node;
    taken.add(cell(spot));
    return { ...node, ...spot };
  });
  return { ...stage, prebuilt: { ...stage.prebuilt, nodes: moved } };
}

/** After a change of geography: drops what stands where people now come in, and its links. */
export function fitBoard(changed: Stage): Stage {
  const stage = intoZones(changed);
  const entries = new Set((stage.regions ?? []).map((region) => cell(entryOf(region))));
  const { nodes, links, tapes } = stage.prebuilt;
  const kept = nodes.filter((node) => !entries.has(cell(node)));
  const indexOf = (i: number) => (i < 0 ? i : kept.indexOf(nodes[i]!));
  const prebuilt = {
    nodes: kept,
    links: links
      .filter(
        ([from, to]) => (from < 0 || kept.includes(nodes[from]!)) && kept.includes(nodes[to]!),
      )
      .map(([from, to]): [number, number] => [indexOf(from), indexOf(to)]),
    tapes: tapes
      ?.map((tape) => ({
        ...tape,
        from: tape.from.filter((i) => i < 0 || kept.includes(nodes[i]!)).map(indexOf),
        to: tape.to.filter((i) => kept.includes(nodes[i]!)).map(indexOf),
      }))
      .filter(({ from, to }) => from.length > 0 && to.length > 0),
  };
  return { ...stage, prebuilt: boardOf(new OpsSim(asScenario({ ...stage, prebuilt }))) };
}

/** What would keep players from having a fair chance. */
export function reviewStage(stage: Stage): string[] {
  const notes: string[] = [];
  const available = [...stage.unlocked, ...stage.prebuilt.nodes.map(({ kind }) => kind)];
  const does = (op: Op) => available.some((kind) => COMPONENTS[kind].service[op] !== undefined);
  const kinds = new Set(stage.waves.flatMap((wave) => wave.spawns.map(({ kind }) => kind)));
  for (const kind of kinds) {
    const { label, route, threat } = TRAFFIC[kind];
    if (threat || route.every(does)) continue;
    // Some steps can also be left to the background.
    const later = jobsOf(kind).some((job) => job.every(does));
    if (!later || !does(route[0]!))
      notes.push(t('No available part can answer: {label}.', { label: inSentence(label) }));
  }
  stage.waves.forEach((wave) => {
    const late = [
      ...(wave.incidents ?? []).map(({ at }) => at),
      ...wave.spawns.map(({ from }) => from ?? 0),
    ].some((at) => at >= wave.duration);
    if (late)
      notes.push(t('“{name}” ends before everything in it has started.', { name: wave.name }));
    for (const incident of wave.incidents ?? []) {
      if (incident.type === 'crash' && !available.includes(incident.target)) {
        const { label } = COMPONENTS[incident.target];
        notes.push(
          t('“{name}” breaks a {label}, which nobody can have.', {
            name: wave.name,
            label: inSentence(label),
          }),
        );
      }
      if ((incident.type === 'zoneOutage' || incident.type === 'split') && !stage.zones) {
        notes.push(
          t('“{name}” strikes a zone, but the board does not show zones.', { name: wave.name }),
        );
      }
    }
  });
  const idle = idleParts(asScenario(stage)).map((kind) => inSentence(COMPONENTS[kind].label));
  if (idle.length > 0)
    notes.push(t('On sale, with nothing to do here: {parts}.', { parts: idle.join(', ') }));
  return [...new Set(notes)];
}

export interface Rehearsal {
  won: boolean;
  /** The wave that ended the run, or the last one. */
  wave: string;
  /** Share of the error budget that is left. */
  budget: number;
  /** Why it was lost. */
  postMortem?: PostMortem;
}

/** Plays the starting board as it is, with nobody at the controls. */
export function rehearse(stage: Stage, seed = 1): Rehearsal | { problem: string } {
  const sim = new OpsSim(asScenario(stage), seed);
  let wave = '';
  // A wave ends by itself, long before this.
  const limit = stage.waves.length * 400 * TICKS_PER_SECOND;
  while (!sim.finished && sim.tick < limit) {
    wave = sim.wave?.name ?? wave;
    const started = sim.startWave();
    if (!started.ok) return { problem: started.reason };
    while (sim.phase === 'wave' && sim.tick < limit) sim.step();
  }
  return {
    won: sim.phase === 'won',
    wave,
    budget: Math.max(0, sim.errorBudget / stage.errorBudget),
    ...(sim.phase === 'lost' && { postMortem: postMortem(sim) }),
  };
}
