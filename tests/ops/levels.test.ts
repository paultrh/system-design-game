import { describe, expect, it } from 'vitest';
import { COMPONENTS } from '../../src/core/ops/components';
import { idleParts } from '../../src/core/ops/flows';
import type { Level } from '../../src/core/ops/level';
import { currentHint } from '../../src/core/ops/hints';
import { atDifficulty } from '../../src/core/ops/difficulty';
import { ACTS, LEVELS, levelById } from '../../src/core/ops/levels';
import { postMortem } from '../../src/core/ops/post-mortem';
import { OpsSim } from '../../src/core/ops/sim';
import type { ComponentKind } from '../../src/core/ops/types';
import { playWithoutTheLesson } from './bypass';
import { play } from './playthrough';
import { buildsOf } from '../../src/core/ops/solution';
import type { Change, Script, Step } from '../../src/core/ops/solution';
import { NAIVE, SOLUTIONS } from './solutions';

/** An exam: no briefing, no roles, no hints. */
const isExam = (level: Level) => level === LEVELS.at(-1);
const taught = (level: Level) => [...level.introduces, ...(level.revisits ?? [])];

const EVOLVED = new Set(Object.values(COMPONENTS).flatMap(({ evolvesInto = [] }) => evolvesInto));

/** On sale only because the player has earned it. */
const isRented = ({ id, unlocked }: Level, kind: ComponentKind) =>
  kind !== 'asg' &&
  EVOLVED.has(kind) &&
  COMPONENTS[kind].managed !== undefined &&
  LEVELS.findIndex(({ earns }) => earns === kind) < LEVELS.findIndex((level) => level.id === id) &&
  unlocked.some((simple) => COMPONENTS[simple].evolvesInto === kind);

/** The same build order, had the player never bought this kind of component. */
function without(script: Script, kind: ComponentKind): Script {
  const missing = new Set(
    script.waves.flat().flatMap((step) => (step[0] === 'place' && step[1] === kind ? step[4] : [])),
  );
  // A part that replaces a simpler one: the player kept the old one.
  if (EVOLVED.has(kind) && missing.size === 0)
    return { ...script, waves: script.waves.map((w) => w.filter(([verb]) => verb !== 'evolve')) };
  expect(missing.size).toBeGreaterThan(0);
  const waves = script.waves.map((wave) =>
    wave.filter((step) => !step.slice(1).some((part) => missing.has(String(part)))),
  );
  return { ...script, waves };
}

const bought = (changes: Change[]) =>
  changes.flatMap((change) =>
    change.type === 'place' || change.type === 'evolve' ? [change.part.kind] : [],
  );

/** A design that cannot even start its wave does not win either. */
function outcome(level: Level, script: Script, seed: number): string {
  try {
    return play(level, script, { seed }).sim.phase;
  } catch (error) {
    expect((error as Error).message).toMatch(/^Connect .+ to something first/);
    return 'not started';
  }
}

describe('the first level', () => {
  const level = levelById('hello-world')!;
  const [chain] = SOLUTIONS['hello-world']!.waves;
  const lazy = { waves: [chain!] };

  it('is lost in its last wave by whoever does not upgrade the server, and says so', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { sim } = play(level, lazy, { seed });
      expect([sim.phase, sim.waveIndex]).toEqual(['lost', 2]);
      expect(postMortem(sim).cause?.advice).toContain('Upgrade it');
    }
  });

  it('says what to upgrade, just before that wave', () => {
    const shown: (string | undefined)[] = [];
    const beforeWave = (sim: OpsSim) => void shown.push(currentHint(sim)?.hint.goal.type);
    play(level, lazy, { beforeWave });
    expect(shown).toEqual(['waveStarted', undefined, 'upgraded']);
  });
});

describe.each(LEVELS.map((level) => [level.id, level] as const))('level %s', (id, level) => {
  it('can be won with the architecture it teaches', () => {
    const { sim } = play(level, SOLUTIONS[id]!);
    expect(sim.phase).toBe('won');
    expect(sim.stars().count).toBeGreaterThanOrEqual(2);
  });

  // Losing for a reason the briefing never mentions teaches nothing. The finale has no briefing.
  it.runIf(NAIVE[id] && !isExam(level))('rewards building what it teaches', () => {
    // Some boards have nothing to add at first: the lesson comes with the first thing that is built.
    const first = SOLUTIONS[id]!.waves.findIndex((steps) => steps.length > 0);
    const script = { ...SOLUTIONS[id]!, waves: SOLUTIONS[id]!.waves.slice(0, first + 1) };
    const { sim } = play(level, script);
    expect(sim.phase === 'won' || sim.waveIndex >= 2).toBe(true);
  });

  it.runIf(NAIVE[id])('is lost if nothing is built', () => {
    expect(play(level, NAIVE[id]!).sim.phase).toBe('lost');
  });

  // The first level introduces everything it has, the last one introduces nothing.
  it.runIf(NAIVE[id])('cannot be mastered without the components it is about', () => {
    const runs = Array.from({ length: 60 }, (_, seed) => playWithoutTheLesson(level, seed + 1));
    const wins = runs.filter((sim) => sim.phase === 'won');
    expect(wins.filter((sim) => sim.stars().count === 3).length).toBeLessThanOrEqual(2);
    expect(wins.length).toBeLessThanOrEqual(20);
  });

  // A level can need its lesson as a whole and still have a part that nobody misses.
  it.each(taught(level))('is lost without its %s', (kind) => {
    const script = without(SOLUTIONS[id]!, kind);
    for (let seed = 1; seed <= 3; seed++) expect(outcome(level, script, seed)).not.toBe('won');
  });

  it('sells the answer and believable mistakes, and nothing else', () => {
    expect(idleParts(level)).toEqual([]);
    // The finale is an exam, and gives no hints.
    if (isExam(level)) return;
    const { given = [], unlocked, prebuilt } = level;
    const came = given.filter((kind) => !isRented(level, kind));
    for (const kind of came) expect(prebuilt?.nodes.map((node) => node.kind)).toContain(kind);
    const onSale = unlocked.filter((kind) => !given.includes(kind));
    const needed = new Set(
      buildsOf(level, SOLUTIONS[id]!).flatMap(({ changes }) => bought(changes)),
    );
    // One idea that does not work is a lesson. A queue comes with its worker, and what was earned stays on sale.
    const decoys = onSale.filter((kind) => !needed.has(kind) && !isRented(level, kind));
    expect(decoys.length).toBeLessThanOrEqual(decoys.includes('queue') ? 2 : 1);
  });

  it('says what each part and each kind of traffic is there for', () => {
    const { roles, requests, tempting, unlocked, prebuilt, waves } = level;
    const asked = new Set(waves.flatMap(({ spawns }) => spawns.map(({ kind }) => kind)));
    expect(new Set(Object.keys(requests))).toEqual(asked);
    // The finale is an exam: finding out who does what is the question.
    if (isExam(level)) return;
    const onBoard = prebuilt?.nodes.map(({ kind }) => kind) ?? [];
    // Workers are sold with a queue, even where the queue is the mistake.
    const useful = unlocked.filter(
      (kind) =>
        !isRented(level, kind) &&
        kind !== tempting?.kind &&
        !(kind === 'worker' && tempting?.kind === 'queue'),
    );
    for (const kind of [...onBoard, ...useful, ...taught(level)])
      expect(roles).toHaveProperty(kind);
    if (tempting) expect(unlocked).toContain(tempting.kind);
  });

  it('gives less help as the campaign goes on', () => {
    const act = ACTS.indexOf(level.act) + 1;
    // First step by step, then a question, and the approach only for those who ask.
    if (act <= 2) expect(level.hints?.length).toBeGreaterThan(0);
    else {
      expect(level.hints).toBeUndefined();
    }
  });

  it('is written in short paragraphs', () => {
    for (const part of [level.story, ...level.lesson.split('\n\n')]) {
      expect(part.split(/\s+/).length).toBeLessThanOrEqual(75);
    }
  });

  it('starts with gaps to fill, not with links to undo', () => {
    const start = new OpsSim(level, 1);
    const { sim } = play(level, SOLUTIONS[id]!);
    const kept = [...sim.topology.links.values()].map(({ from, to }) => `${from} > ${to}`);
    for (const { from, to } of start.topology.links.values())
      expect(kept).toContain(`${from} > ${to}`);
  });

  it('leaves the place of a new part free, instead of a link that goes around it', () => {
    const start = new OpsSim(level, 1);
    const { sim } = play(level, SOLUTIONS[id]!);
    const { nodes } = start.topology;
    for (const part of sim.nodes) {
      if (nodes.has(part.id) || !taught(level).includes(part.kind)) continue;
      const next = sim.topology.targets(part.id);
      for (const { from, to } of start.topology.links.values()) {
        const between = sim.topology.hasLink(from, part.id) && next.some((n) => n.id === to);
        expect(between, `${nodes.get(from)!.name} > ${nodes.get(to)!.name}`).toBe(false);
      }
    }
  });

  it('has hints that lead to the solution', () => {
    const { sim } = play(level, SOLUTIONS[id]!);
    expect(currentHint(sim)).toBeNull();
  });

  it('has coherent content', () => {
    expect(level.quiz.options[level.quiz.answer]).toBeDefined();
    for (const kind of taught(level)) expect(level.unlocked).toContain(kind);
    // The board may hold a part that cannot be bought again, but never one that nobody has met.
    const met = LEVELS.slice(0, LEVELS.indexOf(level) + 1).flatMap(({ unlocked }) => unlocked);
    for (const node of level.prebuilt?.nodes ?? []) expect(met).toContain(node.kind);
    for (const wave of level.waves) {
      for (const spawn of wave.spawns) {
        expect(spawn.to ?? wave.duration).toBeLessThanOrEqual(wave.duration);
      }
    }
  });
});

const SMALL = ['pager', 'count-together'];

it('starts each act with its smallest build', () => {
  const size = (level: Level) =>
    SOLUTIONS[level.id]!.waves[0]!.filter(([verb]) => ['place', 'link', 'evolve'].includes(verb))
      .length;
  // The last two acts are about hard questions, not about big builds, until their finales.
  for (const act of ACTS.slice(1, 5)) {
    // To double a part that is there, or to change it for another, takes a few steps wherever it comes.
    const levels = LEVELS.filter((level) => level.act === act);
    const [first, ...rest] = levels.filter(({ id }) => !SMALL.includes(id)).map(size);
    expect(first).toBeLessThanOrEqual(Math.min(...rest));
    // And ends with it, or with a new way to pay for it.
    if (act !== ACTS[2]) expect(rest.at(-1)).toBe(Math.max(first!, ...rest));
  }
});

it('level ids are unique and no component is taught twice', () => {
  expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
  const taught = LEVELS.flatMap((l) => l.introduces);
  expect(new Set(taught).size).toBe(taught.length);
});

it('two versions of the truth asks for safe writes and two copies', () => {
  const level = LEVELS.find((l) => l.id === 'two-truths')!;
  const solution = SOLUTIONS[level.id]!;
  const without = (word: string): Script => ({
    ...solution,
    waves: solution.waves.map((wave) => wave.filter((step) => !step.includes(word as never))),
  });
  for (let seed = 1; seed <= 5; seed++) {
    expect(play(level, solution, { seed }).sim.phase).toBe('won');
    for (const word of ['safe', 'r1', 'r2']) {
      expect(play(level, without(word), { seed }).sim.phase).toBe('lost');
    }
  }
});

it('everybody presses refresh asks for a ceiling, neither too low nor too high', () => {
  const level = LEVELS.find((l) => l.id === 'refresh')!;
  const solution = SOLUTIONS[level.id]!;
  const phaseWith = (ceiling: number, seed: number) => {
    const waves = solution.waves.map((wave) =>
      wave.map((step) => (step[0] === 'ceiling' ? ([step[0], step[1], ceiling] as const) : step)),
    );
    return play(level, { ...solution, waves } as Script, { seed }).sim.phase;
  };
  for (let seed = 1; seed <= 5; seed++) {
    expect([0, 15, 60, 100, 200].map((ceiling) => phaseWith(ceiling, seed))).toEqual([
      'lost',
      'lost',
      'won',
      'won',
      'lost',
    ]);
  }
});

/** Money is no limit at the normal difficulty. */
const rich = (level: Level) => atDifficulty(level, 'normal');

it('surge pricing cannot be mastered with fixed servers, however many', () => {
  const level = LEVELS.find((l) => l.id === 'surge-pricing')!;
  const servers = (count: number): Script => ({
    prebuilt: ['lb', 's1', 'c', 'd'],
    waves: [
      Array.from({ length: count }, (_, i): Step[] => [
        ['place', 'server', 8, i < 4 ? i : i + 1, `x${i}`],
        ['link', 'lb', `x${i}`],
        ['link', `x${i}`, 'c'],
        ['link', `x${i}`, 'd'],
      ]).flat(),
    ],
  });
  for (const count of [5, 6, 7]) {
    const stars = [1, 2, 3, 4, 5].map(
      (seed) => play(rich(level), servers(count), { seed }).sim.stars().count,
    );
    expect(stars.filter((n) => n === 3).length, `${count + 1} servers`).toBeLessThanOrEqual(1);
  }
});

it('the ticket sale cannot be saved by servers alone', () => {
  const level = LEVELS.find((l) => l.id === 'refresh')!;
  const script: Script = {
    prebuilt: SOLUTIONS[level.id]!.prebuilt,
    waves: [
      [
        ['link', 'www', 'lb'],
        ['upgrade', 'a'],
        ['scale', 'a', 10],
        ['place', 'asg', 8, 6, 'b'],
        ['link', 'lb', 'b'],
        ['link', 'b', 'c'],
        ['link', 'b', 'd'],
        ['upgrade', 'b'],
        ['upgrade', 'b'],
        ['scale', 'b', 10],
      ],
    ],
  };
  for (let seed = 1; seed <= 5; seed++) {
    expect(play(rich(level), script, { seed }).sim.phase).toBe('lost');
  }
});
