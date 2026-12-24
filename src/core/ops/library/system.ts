import { t } from '../../shared/i18n';
import type { Lesson, Region, Spawn } from '../level';
import { boardPrice } from '../stage';
import { tapeIn } from '../tape';
import type { ComponentKind, TrafficKind } from '../types';

/** A part of the architecture, and why it is there. */
export interface Idea {
  title: string;
  text: string;
  /** Lights up the path of this traffic on the board. */
  traffic?: TrafficKind;
}

type Part = readonly [kind: ComponentKind, x: number, y: number, size?: number, minimum?: number];

/** A famous system, simplified from what its engineers have published. */
export interface FamousSystem {
  id: string;
  company: string;
  title: string;
  /** How large it is, in one line. Only public figures. */
  scale: string;
  /** Why it is hard, in two or three sentences. */
  story: string;
  ideas: readonly Idea[];
  /** What the board leaves out, or shows in another way. */
  simplified: string;
  reading: readonly { title: string; url: string }[];
  /** The case that asks for this system. */
  interview?: string;
  parts: Readonly<Record<string, Part>>;
  /** One line for each group of links: 'web > cache queue'. `www` is the internet at home, and `www2` that of the second region. */
  wires: readonly string[];
  /** Tape around links that would cross, as `tapeIn` reads it. */
  tapes: readonly string[];
  regions?: readonly Region[];
  /** Databases wait for a copy before they confirm. */
  safe?: boolean;
  /** An ordinary day, in requests per second. */
  traffic: readonly Spawn[];
  /** The worst hour of the year. Half of it comes in the second wave, without the power cut. */
  peak: { name: string; forecast: string; traffic: readonly Spawn[] };
}

/** Home, and two places that are too far away for files. */
export const WORLD: readonly Region[] = [
  { name: 'Americas', share: 0.5, ping: 0 },
  { name: 'Europe', share: 0.25, ping: 80, area: { x: 0, y: 0, width: 4, height: 3 } },
  { name: 'Asia', share: 0.25, ping: 200, area: { x: 0, y: 7, width: 4, height: 3 } },
];

/** For those who want to change something in the finished system. */
const SPARE_CASH = 2000;
/** Money for an exam, as a share of what our version costs. */
const EXAM_BUDGET = 1.25;

const POWER_CUT = { at: 15, type: 'zoneOutage', zone: 'busiest', duration: 12 } as const;

/** 'web > cache queue' stands for two links, by name. */
export function linksIn(wires: readonly string[]): [from: string, to: string][] {
  return wires.flatMap((wire) => {
    const [from = [], to = []] = wire.split('>').map((side) => side.trim().split(/\s+/));
    return from.flatMap((a) => to.map((b): [string, string] => [a, b]));
  });
}

/** The board as levels store it: parts by position in a list. */
export function boardOfSystem({ parts, wires, tapes }: FamousSystem) {
  const names = Object.keys(parts);
  const indexOf = (name: string): number => {
    const region = /^www(\d*)$/.exec(name);
    if (region) return -Number(region[1] || 1);
    const index = names.indexOf(name);
    if (index === -1) throw new Error(`Nothing is called ${name}`);
    return index;
  };
  return {
    nodes: Object.values(parts).map(([kind, x, y, level = 1, minimum]) => ({
      kind,
      x,
      y,
      ...(level > 1 && { level }),
      ...(minimum && { minimum }),
    })),
    links: linksIn(wires).map(([from, to]): [number, number] => [indexOf(from), indexOf(to)]),
    tapes: tapes.map((text) => {
      const { from, to, ...spot } = tapeIn(text);
      return { ...spot, from: from.map(indexOf), to: to.map(indexOf) };
    }),
  };
}

const half = (traffic: readonly Spawn[]): Spawn[] =>
  traffic.map((spawn) => ({ ...spawn, rate: spawn.rate / 2 }));

/** The system as a level, with everything in place. */
export function asLevel(system: FamousSystem): Lesson {
  const { id, title, company, story, regions, safe, ideas, traffic, peak } = system;
  const prebuilt = boardOfSystem(system);
  return {
    id,
    act: t('Library'),
    title,
    company,
    concept: t('How the real one works'),
    story,
    lesson: ideas.map((idea) => idea.title).join('. ') + '.',
    debrief: ideas.map(({ title: idea, text }) => t('{idea}: {text}', { idea, text })),
    introduces: [],
    unlocked: [...new Set(prebuilt.nodes.map(({ kind }) => kind))],
    cash: SPARE_CASH,
    errorBudget: 150,
    zones: true,
    ...(regions && { regions }),
    ...(safe && { copiesLag: true, safe }),
    prebuilt,
    waves: [
      {
        name: t('An ordinary day'),
        forecast: t('Every kind of request, and nothing special.'),
        duration: 25,
        spawns: traffic,
        bonus: 0,
      },
      {
        name: t('Rush hour'),
        forecast: t('Half of what is coming. A good time to look for what is almost full.'),
        duration: 30,
        spawns: half(peak.traffic),
        bonus: 0,
      },
      {
        name: peak.name,
        forecast: t('{forecast} In the middle of it, a zone loses power.', {
          forecast: peak.forecast,
        }),
        duration: 40,
        spawns: peak.traffic,
        incidents: [POWER_CUT],
        bonus: 0,
      },
    ],
    challenge: { type: 'availability', value: 0.98 },
  };
}

/** The same traffic, and an empty board. */
export function asExam(system: FamousSystem): Lesson {
  const { prebuilt, ...level } = asLevel(system);
  return {
    ...level,
    concept: t('How the real one does it'),
    story: t(
      '{story} The board is empty: build it from memory. Your money covers our version of it, and a little more.',
      { story: system.story },
    ),
    cash: Math.ceil((boardPrice(prebuilt!) * EXAM_BUDGET) / 100) * 100,
  };
}
