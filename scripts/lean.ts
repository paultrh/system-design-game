/**
 * Looks for the cheapest design that still wins each level and teaches its lesson: `npm run lean`, or
 * `npm run lean hello-world` for one level. It starts from our solution, leaves things out for as long as the design
 * keeps winning, then writes what it found to the tables of `par.ts` and to the designs that the tests replay.
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { COMPONENTS } from '../src/core/ops/components';
import { atDifficulty } from '../src/core/ops/difficulty';
import type { Level } from '../src/core/ops/level';
import { LEVELS, levelById } from '../src/core/ops/levels';
import type { OpsSim } from '../src/core/ops/sim';
import type { Names, Script, Step } from '../src/core/ops/solution';
import { SOLUTIONS } from '../src/core/ops/solutions';
import { BOARD_COLS, BOARD_ROWS } from '../src/core/ops/types';
import type { ComponentKind } from '../src/core/ops/types';
import { LEAN_DESIGNS } from '../tests/ops/lean-designs';
import { keepsTheLesson } from '../tests/ops/lesson';
import { play } from '../tests/ops/playthrough';
import { buildFromShop } from '../tests/ops/shop';

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
/** A medal for less than this would reward luck, not thought. */
const MEANINGFUL = 0.03;
/** Room above the cheapest design that we know, for one that is as good and built another way. */
const ROOM = 1.02;

/**
 * How long to look from one starting point, in milliseconds. There are six of them at most, so a level can take
 * eight minutes. The finale needs hours to try everything: what it has found by then is good enough.
 */
const PATIENCE = 80_000;

interface Found {
  id: string;
  par: number;
  cost: number;
  script: Script;
  /** Cheaper, and won without a part that the level teaches: a hole in the level. */
  hole?: { cost: number; script: Script };
}

type Edit = (script: Script) => Script;

// ------------------------------------------------------------------ judging

/** The board with everything on it, or null when a player cannot take one of the steps. */
function built(level: Level, script: Script): { sim: OpsSim; names: Names } | null {
  const { refused, ...board } = buildFromShop(level, script);
  return refused ? null : board;
}

const costOf = (level: Level, script: Script): number | null =>
  built(level, script)?.sim.cost ?? null;

/** How many runs end without the star for a healthy budget, or `Infinity` if one is lost or cannot start. */
function misses(level: Level, script: Script, allowed = Infinity): number {
  let count = 0;
  try {
    for (const seed of SEEDS) {
      const { survived, healthy } = play(level, script, { seed }).sim.stars();
      if (!survived) return Infinity;
      if (!healthy) count += 1;
      if (count > allowed) return Infinity;
    }
  } catch {
    return Infinity;
  }
  return count;
}

// ------------------------------------------------------------------ changing

const placed = ({ waves }: Script) =>
  waves.flat().flatMap((step) => (step[0] === 'place' ? [{ kind: step[1], name: step[4] }] : []));

const mentions = (step: Step, name: string) => step.slice(1).includes(name);

const edited = (script: Script, change: (step: Step) => readonly Step[]): Script => ({
  ...script,
  waves: script.waves.map((wave) => wave.flatMap(change)),
});

const without =
  (name: string): Edit =>
  (script) =>
    edited(script, (step) => (mentions(step, name) ? [] : [step]));

/** Leaves out the last step of this kind for a part. */
const withoutLast =
  (verb: Step[0], name: string): Edit =>
  (script) => {
    const last = script.waves.flat().findLast((step) => step[0] === verb && step[1] === name);
    return edited(script, (step) => (step === last ? [] : [step]));
  };

const first =
  (...steps: Step[]): Edit =>
  (script) => ({ ...script, waves: script.waves.map((w, i) => (i === 0 ? [...w, ...steps] : w)) });

/** The size comes last, whenever the part itself was bought. */
const bigger =
  (name: string): Edit =>
  (script) => {
    const at = script.waves.findIndex((wave) => wave.some((step) => mentions(step, name)));
    const wave = Math.max(at, 0);
    return {
      ...script,
      waves: script.waves.map((w, i): readonly Step[] =>
        i === wave ? [...w, ['upgrade', name]] : w,
      ),
    };
  };

/** The last word on how many servers a group keeps ready. */
const keeping =
  (name: string, minimum: number): Edit =>
  (script) => {
    const at = script.waves.findLastIndex((wave) =>
      wave.some((step) => ['place', 'evolve', 'scale'].includes(step[0]) && mentions(step, name)),
    );
    const waves = script.waves.map((wave, i): readonly Step[] => [
      ...wave.filter((step) => step[0] !== 'scale' || step[1] !== name),
      ...(i === Math.max(at, 0) ? [['scale', name, minimum] as const] : []),
    ]);
    return { ...script, waves };
  };

/** The simpler part that this one can grow out of. */
const simpler = (kind: ComponentKind) =>
  (Object.keys(COMPONENTS) as ComponentKind[]).find(
    (other) => COMPONENTS[other].evolvesInto === kind,
  );

const replaced =
  (name: string, kind: ComponentKind): Edit =>
  (script) =>
    edited(script, (step) =>
      step[0] === 'place' && step[4] === name
        ? [['place', kind, step[2], step[3], name]]
        : step[0] === 'scale' && step[1] === name
          ? []
          : [step],
    );

/** Another one of the same size as new, with the same links, in the free square that is closest in either zone. */
function twice(level: Level, script: Script, name: string): Edit[] {
  const { sim, names } = built(level, script)!;
  const model = sim.topology.nodes.get(names.get(name)!);
  if (!model || model.kind === 'internet') return [];
  const nameOf = new Map([...names].map(([known, id]) => [id, known]));
  const links = [...sim.topology.links.values()]
    .filter(({ from, to }) => from === model.id || to === model.id)
    .map(({ from, to }): Step => [
      'link',
      from === model.id ? `${name}+` : nameOf.get(from)!,
      to === model.id ? `${name}+` : nameOf.get(to)!,
    ]);
  const squares = Array.from({ length: BOARD_COLS * BOARD_ROWS }, (_, i) => ({
    x: i % BOARD_COLS,
    y: Math.floor(i / BOARD_COLS),
  }))
    .filter(({ x, y }) => sim.canPlace(model.kind, x, y).ok)
    .sort((a, b) => distance(a, model) - distance(b, model));
  const above = squares.find(({ y }) => y < BOARD_ROWS / 2);
  const below = squares.find(({ y }) => y >= BOARD_ROWS / 2);
  return [above, below].flatMap((square): Edit[] => {
    if (!square) return [];
    const place = first(['place', model.kind, square.x, square.y, `${name}+`]);
    return [(other) => last(place(other), links)];
  });
}

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** Links wait until both ends are there. */
const last = (script: Script, steps: readonly Step[]): Script => {
  const ends = steps.flatMap((step) => step.slice(1).map(String));
  const at = script.waves.findLastIndex((wave) =>
    wave.some((step) => step[0] === 'place' && ends.includes(step[4])),
  );
  return { ...script, waves: script.waves.map((w, i) => (i === at ? [...w, ...steps] : w)) };
};

/** Everything that could be done differently, one thing at a time. */
function edits(level: Level, script: Script): Edit[] {
  const { sim, names } = built(level, script)!;
  const parts = placed(script);
  const given = script.prebuilt ?? [];
  const all = [...given, ...parts.map(({ name }) => name)];
  const steps = script.waves.flat();
  const has = (verb: Step[0], name: string) =>
    steps.some((step) => step[0] === verb && step[1] === name);
  return [
    ...parts.map(({ name }) => without(name)),
    ...parts.flatMap(({ kind, name }) => {
      const other = simpler(kind);
      return other ? [replaced(name, other)] : [];
    }),
    ...(['upgrade', 'scale', 'evolve'] as const).flatMap((verb) =>
      all.filter((name) => has(verb, name)).map((name) => withoutLast(verb, name)),
    ),
    // What is on the board at the start stays there, but a group may keep fewer servers ready.
    ...[...names].flatMap(([name, id]) => {
      const { minimum } = sim.topology.nodes.get(id)!;
      return minimum > 1 ? [keeping(name, minimum - 1)] : [];
    }),
    ...all.map((name) => bigger(name)),
    ...all
      .filter((name) => !all.includes(`${name}+`))
      .flatMap((name) => twice(level, script, name)),
  ];
}

// ----------------------------------------------------------------- searching

/** One change at a time, then two at once, the cheapest result first, until nothing cheaper wins or time is up. */
function cheapest(level: Level, start: Script, isGood: (script: Script) => boolean): Script {
  let best = start;
  const tried = new Set<string>();
  const deadline = Date.now() + PATIENCE;
  const better = (changes: readonly Edit[]): Script | undefined => {
    const price = costOf(level, best)!;
    return changes
      .flatMap((change) => {
        if (Date.now() > deadline) return [];
        const script = change(best);
        const key = JSON.stringify(script.waves);
        const cost = tried.has(key) ? null : costOf(level, script);
        if (cost === null || cost >= price) return [];
        return [{ script, cost, key }];
      })
      .sort((a, b) => a.cost - b.cost)
      .find(({ script, key }) => {
        if (Date.now() > deadline) return false;
        tried.add(key);
        return isGood(script);
      })?.script;
  };
  for (;;) {
    const single = edits(level, best);
    const pairs = single.flatMap((a, i) =>
      single.slice(i + 1).map(
        (b): Edit =>
          (script) =>
            b(a(script)),
      ),
    );
    const next = better(single) ?? better(pairs);
    if (!next) return best;
    best = next;
  }
}

/** Money is no limit, so all of it can be bought before the first wave. That helps, and costs nothing. */
const atOnce = (script: Script): Script => ({
  ...script,
  waves: script.waves.map((_, i) => (i === 0 ? script.waves.flat() : [])),
});

/**
 * The same design with shorter wires, since answers that come a long way keep the servers busy. No two parts touch and
 * all stay in their zone, so nobody is asked for a board that cannot be read.
 */
function closer(level: Level, script: Script): Script {
  let best = script;
  for (const { name } of [...placed(script), ...placed(script)]) {
    const { sim, names } = built(level, best)!;
    const { nodes, links } = sim.topology;
    const part = nodes.get(names.get(name) ?? -1);
    if (!part) continue;
    const friends = [...links.values()].flatMap(({ from, to }) =>
      from === part.id ? [nodes.get(to)!] : to === part.id ? [nodes.get(from)!] : [],
    );
    const others = [...nodes.values()].filter(({ id }) => id !== part.id);
    const length = (at: { x: number; y: number }) =>
      friends.reduce((sum, friend) => sum + distance(at, friend), 0);
    const isTidy = ({ x, y }: { x: number; y: number }) =>
      others.every((other) => Math.max(Math.abs(other.x - x), Math.abs(other.y - y)) >= 2);
    const [square] = Array.from({ length: BOARD_COLS * BOARD_ROWS }, (_, i) => ({
      x: i % BOARD_COLS,
      y: Math.floor(i / BOARD_COLS),
    }))
      .filter((at) => at.y < BOARD_ROWS / 2 === part.y < BOARD_ROWS / 2 && isTidy(at))
      .sort((a, b) => length(a) - length(b));
    if (!square || length(square) >= length(part)) continue;
    const moved = edited(best, (step) =>
      step[0] === 'place' && step[4] === name
        ? [['place', step[1], square.x, square.y, name]]
        : [step],
    );
    if (built(level, moved)) best = moved;
  }
  return best;
}

function search(level: Level): Found {
  const rich = atDifficulty(level, 'normal');
  const { prebuilt, waves } = SOLUTIONS[level.id]!;
  const solution: Script = { prebuilt, waves };
  const price = (script: Script) => costOf(rich, script)!;
  const cheaper = (a: Script, b: Script) => (price(b) < price(a) ? b : a);

  // Bad luck costs our own solution a star now and then. A cheaper design must be at least as safe.
  const allowed = misses(rich, solution);
  const wins = (script: Script) => misses(rich, script, allowed) <= allowed;
  const keeps = (script: Script) => keepsTheLesson(rich, built(rich, script)!.sim);
  // What an earlier search found is never lost, even if this one runs out of time.
  const known = LEAN_DESIGNS[level.id];
  const starts = [solution, atOnce(solution), closer(rich, atOnce(solution))];
  const script = [...starts, ...(known ? [known, closer(rich, known)] : [])]
    .filter(wins)
    .map((start) => cheapest(rich, start, (other) => keeps(other) && wins(other)))
    .reduce(cheaper, solution);
  const free = cheapest(rich, script, (other) => !keeps(other) && wins(other));
  return {
    id: level.id,
    par: price(solution),
    cost: price(script),
    script,
    ...(free !== script && { hole: { cost: price(free), script: free } }),
  };
}

// ------------------------------------------------------------------- writing

const PAR_FILE = 'src/core/ops/par.ts';
const DESIGNS_FILE = 'tests/ops/lean-designs.ts';

/** The target for the medal, or null when the level leaves no room for one. */
function target({ par, cost }: Found): number | null {
  const goal = Math.ceil((cost * ROOM) / 10) * 10;
  return goal <= par * (1 - MEANINGFUL) ? goal : null;
}

async function save(path: string, text: string): Promise<void> {
  const options = await resolveConfig(path);
  writeFileSync(path, await format(text, { ...options, filepath: path }));
}

/** Puts new numbers into a table of `par.ts`, in the order of the campaign. */
function withTable(text: string, name: string, news: ReadonlyMap<string, number | null>): string {
  const table = new RegExp(`(const ${name}: [^=]+= )\\{([^}]*)\\}`);
  const [, , body] = table.exec(text)!;
  const known = new Map<string, number | null>(
    [...body!.matchAll(/'?([\w-]+)'?: (\d+)/g)].map(([, id, value]) => [id!, Number(value)]),
  );
  for (const [id, value] of news) known.set(id, value);
  const rows = LEVELS.flatMap(({ id }) => (known.get(id) ? [`'${id}': ${known.get(id)}`] : []));
  return text.replace(table, `$1{${rows.join(',')}}`);
}

const designs: Record<string, Script | undefined> = { ...LEAN_DESIGNS };

async function write(found: readonly Found[]): Promise<void> {
  const text = readFileSync(PAR_FILE, 'utf8');
  const pars = new Map(found.map(({ id, par }) => [id, par]));
  const targets = new Map(found.map((one) => [one.id, target(one)]));
  await save(PAR_FILE, withTable(withTable(text, 'PAR', pars), 'LEAN', targets));

  for (const one of found) designs[one.id] = target(one) ? one.script : undefined;
  const rows = LEVELS.flatMap(({ id }) =>
    designs[id] ? [`${JSON.stringify(id)}: ${JSON.stringify(designs[id])}`] : [],
  );
  await save(
    DESIGNS_FILE,
    `import type { Script } from '../../src/core/ops/solution';

/** The cheapest design that we know for each level. Written by \`npm run lean\`, and replayed by the tests. */
export const LEAN_DESIGNS: Readonly<Record<string, Script>> = {${rows.join(',')}};`,
  );
}

/** Each level has a process of its own, since they take minutes. */
function searchApart(id: string): Promise<Found> {
  return new Promise((resolve, reject) => {
    const [node, ...args] = [...process.execArgv, fileURLToPath(import.meta.url), '--one', id];
    const child = spawn(process.execPath, [node!, ...args], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let text = '';
    child.stdout.on('data', (chunk) => (text += String(chunk)));
    child.on('close', () => {
      try {
        resolve(JSON.parse(text) as Found);
      } catch {
        reject(new Error(`No result for ${id}`));
      }
    });
  });
}

const args = process.argv.slice(2);
if (args[0] === '--one') console.log(JSON.stringify(search(levelById(args[1]!)!)));
else {
  const waiting = LEVELS.map(({ id }) => id).filter((id) => !args.length || args.includes(id));
  let written = Promise.resolve();
  const work = async () => {
    for (let id = waiting.shift(); id; id = waiting.shift()) {
      const one = await searchApart(id);
      // One after the other: they all change the same two files.
      written = written.then(() => write([one]));
      console.log(
        `${id.padEnd(22)} par $${one.par}  cheapest $${one.cost}  medal ${target(one) ?? 'none'}`,
      );
      if (one.hole) console.log(`  HOLE $${one.hole.cost}: ${JSON.stringify(one.hole.script)}`);
    }
  };
  const hands = Math.min(waiting.length, Math.max(1, availableParallelism() - 2));
  await Promise.all(Array.from({ length: hands }, work));
  await written;
}
