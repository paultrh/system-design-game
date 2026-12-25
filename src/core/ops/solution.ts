import { t } from '../shared/i18n';
import { fail } from '../shared/result';
import type { Result } from '../shared/result';
import { SCALING } from './components';
import type { Scenario } from './level';
import { OpsSim } from './sim';
import { arrowsOf, tapeIn } from './tape';
import type { Tape } from './tape';
import type { ComponentKind, NodeId, OpsNode, Point } from './types';

/**
 * One step of a build order. Parts have a name of their own; `www` is the internet at home,
 * `www2` that of the second region, and so on.
 */
export type Step =
  | readonly ['place', ComponentKind, x: number, y: number, name: string]
  | readonly ['link', from: string, to: string]
  | readonly ['unlink', from: string, to: string]
  | readonly ['upgrade', string]
  | readonly ['evolve', string]
  | readonly ['confirm', string, 'fast' | 'safe']
  | readonly ['ceiling', string, number]
  | readonly ['scale', string, minimum: number]
  | readonly ['sell', string];

/** What to build, and when. */
export interface Script {
  /** Names for the parts on the board at the start, in order. */
  prebuilt?: readonly string[];
  /** Steps before each wave. */
  waves: readonly (readonly Step[])[];
  /** Tape around the links that would cross, as `tapeIn` reads it. It grows with the board. */
  tapes?: readonly string[];
}

/** One good way to win a level. The tests play it, exactly as it is shown. */
export interface Solution extends Script {
  /** Answers the question that the level asks. */
  answer: string;
  /** What each wave asks for, and why these steps are the reply. */
  why: readonly string[];
}

export type Names = Map<string, NodeId>;

/** The names that a script may use on a new board. */
export function namesOn(sim: OpsSim, { prebuilt = [] }: Script): Names {
  const sources = sim.sources.map(({ id }, i): [string, NodeId] => [`www${i ? i + 1 : ''}`, id]);
  const parts = [...sim.nodes].filter(({ kind }) => kind !== 'internet');
  return new Map([
    ...sources,
    ...prebuilt.map((name, i): [string, NodeId] => [name, parts[i]!.id]),
  ]);
}

/** Takes one step, and remembers the name of a new part. */
export function takeStep(sim: OpsSim, names: Names, step: Step): Result {
  // An unknown name is no part, which every command refuses.
  const id = (name: string): NodeId => names.get(name) ?? -1;
  switch (step[0]) {
    case 'place': {
      const placed = sim.place(step[1], step[2], step[3]);
      if (placed.ok && placed.id !== undefined) names.set(step[4], placed.id);
      return placed;
    }
    case 'link':
      return sim.link(id(step[1]), id(step[2]));
    case 'unlink': {
      const link = [...sim.topology.links.values()].find(
        ({ from, to }) => from === id(step[1]) && to === id(step[2]),
      );
      return link ? sim.unlinkAll([link.id]) : fail(t('Pick two different components.'));
    }
    case 'upgrade':
      return sim.upgrade(id(step[1]));
    case 'evolve':
      return sim.evolve(id(step[1]));
    case 'confirm':
      return sim.setSafe(id(step[1]), step[2] === 'safe');
    case 'ceiling':
      return sim.setCeiling(id(step[1]), step[2]);
    case 'scale':
      return sim.setScaling(id(step[1]), step[2], SCALING.usual);
    case 'sell':
      return sim.sell(id(step[1]));
  }
}

/** Takes every step before a wave, tape included. */
export function takeSteps(sim: OpsSim, names: Names, script: Script, wave: number): void {
  for (const step of script.waves[wave] ?? []) takeStep(sim, names, step);
  tapeUp(sim, names, script);
}

/** Tapes the links that are there by now. */
export function tapeUp(sim: OpsSim, names: Names, { tapes = [] }: Script): void {
  for (const text of tapes) {
    const tape = tapeIn(text);
    const here = (side: string[]) => side.flatMap((name) => names.get(name) ?? []);
    const [from, to] = [here(tape.from), here(tape.to)];
    // One arrow alone needs no tape.
    if (from.length * to.length > 1) sim.tapes.stick({ x: tape.x, y: tape.y, from, to });
  }
}

/** What a player does before a wave, in the words of the board. */
export type Change =
  | { type: 'place'; part: Part; from: string[]; to: string[] }
  | { type: 'link'; from: string; to: string[] }
  | { type: 'unlink'; from: string[]; to: string }
  | { type: 'upgrade'; names: string[]; size: number }
  | { type: 'scale'; part: Part }
  | { type: 'ceiling'; part: Part }
  | { type: 'safe'; part: Part }
  | { type: 'evolve'; part: Part; before: string }
  | { type: 'tape' };

export type Part = Pick<
  OpsNode,
  'id' | 'kind' | 'name' | 'x' | 'y' | 'level' | 'minimum' | 'ceiling' | 'safe'
>;

/** One arrow, and the links that it stands for. */
export interface Drawn {
  from: Point;
  to: Point;
  links: string[];
}

/** The board of a solution, ready for a wave. */
export interface Build {
  parts: Part[];
  links: [from: NodeId, to: NodeId][];
  tapes: Tape[];
  /** What to draw: links that share tape share an arrow. */
  arrows: Drawn[];
  changes: Change[];
  cost: number;
}

/** The board of a solution before each wave. The first item is the board that the level starts with. */
export function buildsOf(level: Scenario, solution: Script): Build[] {
  const sim = new OpsSim({ ...level, cash: Infinity, arrives: undefined });
  const names = namesOn(sim, solution);
  const start = snapshot(sim);
  const builds = [{ ...start, changes: [] as Change[] }];
  for (const wave of solution.waves.keys()) {
    takeSteps(sim, names, solution, wave);
    const now = snapshot(sim);
    builds.push({ ...now, changes: changesBetween(builds.at(-1)!, now) });
  }
  return builds;
}

type Board = Omit<Build, 'changes'>;

function snapshot(sim: OpsSim): Board {
  return {
    parts: [...sim.nodes].map((node) => ({ ...node })),
    links: [...sim.topology.links.values()].map(({ from, to }) => [from, to]),
    tapes: structuredClone([...sim.tapes.values()]),
    arrows: arrowsOf(sim.topology, sim.tapes.values()).map(({ from, to, links }) => ({
      from: { x: from.x, y: from.y },
      to: { x: to.x, y: to.y },
      links: links.map((link) => `${link.from},${link.to}`),
    })),
    cost: sim.cost,
  };
}

function changesBetween(before: Board, now: Board): Change[] {
  const old = new Map(before.parts.map((part) => [part.id, part]));
  const nameOf = (id: NodeId) => now.parts.find((part) => part.id === id)!.name;
  const has = ({ links }: Board, [from, to]: [NodeId, NodeId]) =>
    links.some(([a, b]) => a === from && b === to);
  const added = now.links.filter((link) => !has(before, link));
  const isNew = (id: NodeId) => !old.has(id);
  const news = now.parts.filter(({ id }) => isNew(id));

  const places = news.map((part): Change => ({
    type: 'place',
    part,
    from: added.filter(([, to]) => to === part.id).map(([from]) => nameOf(from)),
    // A link between two new parts is told once, where it arrives.
    to: added.filter(([from, to]) => from === part.id && !isNew(to)).map(([, to]) => nameOf(to)),
  }));
  const links = added.filter(([from, to]) => !isNew(from) && !isNew(to));
  // The internet has one way in, and drops the old one by itself.
  const removed = before.links.filter(
    (link) => !has(now, link) && now.parts.find(({ id }) => id === link[0])?.kind !== 'internet',
  );
  const wires = [
    ...[...Map.groupBy(links, ([from]) => from)].map(([from, group]): Change => ({
      type: 'link',
      from: nameOf(from),
      to: group.map(([, to]) => nameOf(to)),
    })),
    ...[...Map.groupBy(removed, ([, to]) => to)].map(([to, group]): Change => ({
      type: 'unlink',
      from: group.map(([from]) => nameOf(from)),
      to: nameOf(to),
    })),
  ];
  const grown = now.parts.filter(({ id, level }) => level > (old.get(id)?.level ?? 1));
  const upgrades = [...Map.groupBy(grown, ({ level }) => level)].map(([size, parts]): Change => ({
    type: 'upgrade',
    names: parts.map(({ name }) => name),
    size,
  }));
  const evolved = now.parts.flatMap((part): Change[] => {
    const was = old.get(part.id);
    return was && was.kind !== part.kind ? [{ type: 'evolve', part, before: was.name }] : [];
  });
  const settings = now.parts.flatMap((part): Change[] => {
    const { minimum = 1, ceiling = 0, safe = false } = old.get(part.id) ?? {};
    return [
      ...(part.minimum !== minimum ? [{ type: 'scale' as const, part }] : []),
      ...(part.ceiling !== ceiling ? [{ type: 'ceiling' as const, part }] : []),
      ...(part.safe && !safe ? [{ type: 'safe' as const, part }] : []),
    ];
  });
  const shape = ({ tapes }: Board) =>
    String(tapes.map(({ x, y, from, to }) => [x, y, ...from, '>', ...to]).sort());
  const taped: Change[] = shape(now) === shape(before) ? [] : [{ type: 'tape' }];
  return [...evolved, ...places, ...wires, ...upgrades, ...settings, ...taped];
}
