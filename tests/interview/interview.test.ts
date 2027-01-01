import { describe, expect, it } from 'vitest';
import { EXPERT_ACT, INTERVIEWS, interviewsOf } from '../../src/core/interview';
import { scenarioFor } from '../../src/core/interview/load-test';
import {
  followUpsFor,
  departure,
  missingParts,
  nextSteps,
  rateEstimate,
  rematch,
  reportOf,
  score,
} from '../../src/core/interview/scoring';
import type { Answers } from '../../src/core/interview/types';
import { urlShortener } from '../../src/core/interview/cases/url-shortener';
import { levelById } from '../../src/core/ops/levels';
import { shuffled } from '../../src/core/shared/rng';
import { OpsSim } from '../../src/core/ops/sim';
import { play } from '../ops/playthrough';
import type { Script } from '../../src/core/ops/solution';
import { DESIGNS } from './designs';
import { run } from './architect';
import { PLANS } from './plans';
import { strongAnswers } from './answers';
import { recite } from './shopping-list';

const STRONG: Answers = {
  asked: ['scale', 'ratio', 'priority', 'analytics'],
  estimates: { writes: 40, redirects: 4000, storage: 3 },
  slips: 0,
  choices: {
    store: 'table',
    codes: 'random',
    redirect: 'temporary',
    clicks: 'async',
    api: 'post',
  },
};
/** Promises nothing that the plain designs do not draw. */
const QUIET: Answers = { ...STRONG, choices: { ...STRONG.choices, clicks: 'skip' } };
const choosing = (choices: Record<string, string>): Answers => ({
  ...STRONG,
  choices: { ...STRONG.choices, ...choices },
});
const SEEDS = [1, 2, 3, 4, 5];
const test = (design: Script, answers = STRONG, seed = 1) =>
  play(scenarioFor(urlShortener, answers), design, { seed }).sim;

describe.each(INTERVIEWS.map((i) => [i.id, i] as const))('interview %s', (_, interview) => {
  it('always offers a strong answer, and unique ids', () => {
    const questions = [...interview.decisions, interview.api, ...interview.followUps];
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
    for (const { options } of questions) {
      expect(options.some((o) => o.verdict === 'strong')).toBe(true);
      expect(new Set(options.map((o) => o.id)).size).toBe(options.length);
    }
  });

  it('refers only to things that exist', () => {
    const { loadTest, decisions, estimates, questions } = interview;
    const choice = ([decision, option]: readonly [string, string]) =>
      decisions.find((d) => d.id === decision)?.options.find((o) => o.id === option);
    for (const { when, part } of interview.promises) {
      expect(choice(when)).toBeDefined();
      expect(scenarioFor(interview, strongAnswers(interview)).unlocked).toEqual(
        expect.arrayContaining([...(typeof part === 'string' ? [part] : part)]),
      );
    }
    for (const effect of loadTest.effects) expect(choice(effect.when)).toBeDefined();
    expect(estimates.map((e) => e.id)).toContain(loadTest.sizedBy);
    const asked = [loadTest.revealedBy, ...(loadTest.tips ?? []).map((tip) => tip.asked)];
    for (const id of asked) expect(questions.map((q) => q.id)).toContain(id);
    for (const { blindPrompt } of estimates) {
      if (blindPrompt) expect(questions.map((q) => q.id)).toContain(blindPrompt.without);
    }
    for (const id of interview.practice) expect(levelById(id)).toBeDefined();
    expect(interview.act).toBeGreaterThanOrEqual(1);
    expect(interview.act).toBeLessThanOrEqual(EXPERT_ACT);
  });

  it('can be passed with a sound design, and not without its key component', () => {
    const { plan, essential } = PLANS[interview.id]!;
    const without = plan.map((wave) => wave.filter((p) => !p.some((word) => word === essential)));
    for (const seed of [1, 2, 7, 8]) {
      const scenario = scenarioFor(interview, { ...strongAnswers(interview), attempt: seed });
      const sound = run(scenario, plan, seed);
      expect(sound.phase).toBe('won');
      expect(missingParts(interview, strongAnswers(interview), reportOf(sound))).toBeNull();
      expect(run(scenario, without, seed).phase).toBe('lost');
    }
  });

  it('leaves room for a bad choice of questions', () => {
    expect(interview.questions.length).toBeGreaterThan(interview.picks);
    expect(interview.questions.some((q) => q.value === 0)).toBe(true);
  });
});

it('a distributed cache needs a second machine: one alone is a single point of failure', () => {
  const interview = INTERVIEWS.find(({ id }) => id === 'distributed-cache')!;
  const plan = PLANS[interview.id]!.plan.map((wave) =>
    wave.filter((p) => String(p) !== 'cache,11,6'),
  );
  for (const attempt of [1, 2, 7, 8]) {
    const scenario = scenarioFor(interview, { ...strongAnswers(interview), attempt });
    expect(run(scenario, plan, attempt).phase).toBe('lost');
  }
});

describe('an expert case', () => {
  const experts = interviewsOf(EXPERT_ACT);
  const ATTEMPTS = [1, 2, 7, 8, 10];

  it('is not passed by reciting one architecture, whatever the question', () => {
    const passed = experts.filter((interview) =>
      ATTEMPTS.some((attempt) => recite(interview, attempt).phase === 'won'),
    );
    expect(experts.length - passed.length).toBeGreaterThanOrEqual(4);
  });

  it('is not hopeless for the reciter elsewhere: the list itself is sound', () => {
    const easier = INTERVIEWS.filter(({ id }) => id === 'rate-limiter' || id === 'ride-hailing');
    for (const interview of easier) {
      expect(ATTEMPTS.every((attempt) => recite(interview, attempt).phase === 'won')).toBe(true);
    }
  });

  // What each case is really about, as a purchase that its plan cannot do without.
  it.each([
    ['payments', ['safe', 0]],
    ['payments', ['up', 'queue', 0]],
    ['key-value-store', ['replica', 16, 3]],
    ['key-value-store', ['replica', 16, 8]],
    ['ad-clicks', ['up', 'db', 0]],
  ] as const)('%s needs %j', (id, needed) => {
    const interview = INTERVIEWS.find((i) => i.id === id)!;
    const plan = PLANS[id]!.plan.map((wave) => wave.filter((p) => String(p) !== String(needed)));
    for (const attempt of ATTEMPTS) {
      const scenario = scenarioFor(interview, { ...strongAnswers(interview), attempt });
      expect(run(scenario, plan, attempt).phase).toBe('lost');
    }
  });
});

describe('the outage of a load test', () => {
  const outage = (attempt?: number) =>
    scenarioFor(urlShortener, { ...strongAnswers(urlShortener), attempt })
      .waves.flatMap((wave) => wave.incidents ?? [])
      .find((incident) => incident.type === 'zoneOutage')!;

  it('comes at a moment that nobody can learn by heart', () => {
    const seen = Array.from({ length: 30 }, (_, i) => outage(i + 1));
    expect(new Set(seen.map(({ at }) => at)).size).toBeGreaterThan(4);
  });

  it('is the same for the same attempt', () => {
    expect(outage(7)).toEqual(outage(7));
  });
});

describe('url shortener load test', () => {
  it('rewards a sound design and punishes the classic mistakes', () => {
    for (const seed of SEEDS) {
      expect(test(DESIGNS.sensible, STRONG, seed).phase).toBe('won');
      expect(test(DESIGNS.singleZone, STRONG, seed).phase).toBe('lost');
      expect(test(DESIGNS.noCache, STRONG, seed).phase).toBe('lost');
    }
  });

  it('is passed by the sensible design, whenever the zone fails', () => {
    for (let attempt = 1; attempt <= 20; attempt++) {
      expect(test(DESIGNS.sensible, { ...STRONG, attempt }, attempt).phase).toBe('won');
    }
  });

  it('never spares a board in one zone by luck', () => {
    for (let attempt = 1; attempt <= 20; attempt++) {
      expect(test(DESIGNS.singleZone, { ...STRONG, attempt }, attempt).phase).toBe('lost');
    }
  });

  it('lets earlier choices shape the traffic', () => {
    const peak = (answers: Answers, kind: string) =>
      scenarioFor(urlShortener, answers)
        .waves.flatMap((w) => w.spawns)
        .filter((s) => s.kind === kind)
        .reduce((sum, s) => sum + s.rate, 0);
    expect(peak(choosing({ codes: 'counter' }), 'flood')).toBeGreaterThan(0);
    expect(peak(STRONG, 'flood')).toBe(0);
    expect(peak(choosing({ clicks: 'sync' }), 'write')).toBeGreaterThan(peak(STRONG, 'write'));
    expect(peak(choosing({ redirect: 'permanent' }), 'read')).toBeLessThan(peak(STRONG, 'read'));
  });

  it('gives less money after an estimate that was too low, and hides what was not asked', () => {
    const low = scenarioFor(urlShortener, { ...STRONG, estimates: { redirects: 50 } });
    expect(low.cash).toBeLessThan(scenarioFor(urlShortener, STRONG).cash);
    const blind = scenarioFor(urlShortener, { ...STRONG, asked: ['scale'] });
    expect(blind.waves[0]!.hidden?.rates).toBe(true);
    expect(scenarioFor(urlShortener, STRONG).waves[0]!.hidden?.rates).toBe(false);
  });
});

it('cannot be passed by looking at the length of the answers', () => {
  const ranks = [0, 0, 0];
  const questions = INTERVIEWS.flatMap((i) => [...i.decisions, i.api, ...i.followUps]);
  for (const { options } of questions) {
    const byLength = [...options].sort((a, b) => a.label.length - b.label.length);
    ranks[byLength.findIndex((option) => option.verdict === 'strong')]!++;
  }
  for (const count of ranks) expect(count / questions.length).toBeLessThan(0.45);
});

describe('promises', () => {
  it('asks about a part that was announced and never drawn', () => {
    const report = reportOf(test(DESIGNS.sensible));
    const talk = choosing({ clicks: 'async' });
    expect(missingParts(urlShortener, talk, report)?.parts).toEqual(['message queue']);
    expect(followUpsFor(urlShortener, report, talk)[0]!.id).toBe('promise');
    const architecture = score(urlShortener, talk, report, null).scores.find(
      (s) => s.area === 'Architecture',
    )!;
    expect(architecture.points).toBeLessThanOrEqual(2);
    expect(missingParts(urlShortener, choosing({ clicks: 'skip' }), report)).toBeNull();
  });
});

describe('the scorecard', () => {
  it('explains every point that was not earned', () => {
    const report = reportOf(test(DESIGNS.sensible));
    for (const { verdict, id } of urlShortener.api.options) {
      const card = score(urlShortener, choosing({ [urlShortener.api.id]: id }), report, null);
      const sketch = card.scores.find((s) => s.area === 'API and data flow')!;
      if (verdict !== 'strong') expect(sketch.notes.join(' ')).toContain('API question');
    }
  });
});

describe('reference designs', () => {
  it('say when they rest on another choice than the player made', () => {
    const chat = INTERVIEWS.find((i) => i.id === 'chat')!;
    const single = chat.references.find((r) => r.name === 'Start with one database')!;
    expect(departure(chat, strongAnswers(chat), single)?.parts).toEqual(['shard router']);
    expect(departure(chat, strongAnswers(chat), chat.references[0]!)).toBeNull();
  });
});

describe('tracing a request', () => {
  it('accepts steps of one group in any order, and nothing too early', () => {
    const trace = { prompt: '', steps: ['a', ['b', 'c'], 'd'] };
    expect(nextSteps(trace, 0)).toEqual(['a']);
    expect(nextSteps(trace, 1)).toEqual(['b', 'c']);
    expect(nextSteps(trace, 2)).toEqual(['b', 'c']);
    expect(nextSteps(trace, 3)).toEqual(['d']);
  });
});

describe('scoring', () => {
  it('never calls a first design that went down a strong pass', () => {
    const good = reportOf(test(DESIGNS.sensible));
    const best = followUpsFor(urlShortener, good, QUIET).map((f) => [
      f.id,
      f.options.find((o) => o.verdict === 'strong')!.id,
    ]);
    const answers = choosing({ ...Object.fromEntries(best), clicks: 'skip' });
    const failed = { ...good, survived: false, wavesCleared: 2 };
    expect(score(urlShortener, answers, failed, good).verdict).toBe('Pass');
  });

  it('accepts the right order of magnitude', () => {
    expect(rateEstimate(100, { answer: 40 })).toBe('strong');
    expect(rateEstimate(5, { answer: 40 })).toBe('fair');
    expect(rateEstimate(4000, { answer: 40 })).toBe('weak');
    expect(rateEstimate(0, { answer: 40 })).toBe('weak');
    expect(rateEstimate(1, { answer: 3, exact: true })).toBe('weak');
  });

  it('asks about what went wrong in this very run', () => {
    const ids = (design: Script) =>
      followUpsFor(urlShortener, reportOf(test(design)), QUIET).map((f) => f.id);
    expect(ids(DESIGNS.singleZone)).toContain('zone');
    expect(ids(DESIGNS.noCache)).toContain('nocache');
    expect(ids(DESIGNS.sensible)).not.toContain('zone');
    expect(ids(DESIGNS.sensible)).toHaveLength(3);
  });

  it('asks other general questions on another attempt', () => {
    const report = reportOf(test(DESIGNS.sensible));
    const interview = INTERVIEWS.find((i) => i.id === 'ticket-booking')!;
    const seen = new Set<string>();
    for (let attempt = 1; attempt <= 20; attempt++)
      for (const { id } of followUpsFor(interview, report, { ...QUIET, attempt })) seen.add(id);
    expect(seen.size).toBe(interview.followUps.length);
  });

  it('does not take shards in two zones for a backup', () => {
    const interview = INTERVIEWS.find((i) => i.id === 'key-value-store')!;
    const sim = new OpsSim(scenarioFor(interview, strongAnswers(interview)));
    expect([...sim.nodes].filter((n) => n.kind === 'db').length).toBeGreaterThan(1);
    expect(reportOf(sim).singleZone).toContain('db');
  });

  it('separates a strong interview from a weak one', () => {
    const good = reportOf(test(DESIGNS.sensible));
    const best = followUpsFor(urlShortener, good, QUIET).map((f) => [
      f.id,
      f.options.find((o) => o.verdict === 'strong')!.id,
    ]);
    const strong = score(
      urlShortener,
      choosing({ ...Object.fromEntries(best), clicks: 'skip' }),
      good,
      null,
    );
    expect(strong.verdict).toBe('Strong pass');

    const poor: Answers = {
      asked: ['language', 'dashboard', 'kubernetes', 'latency'],
      estimates: { writes: 1e6, redirects: 1, storage: 1e6 },
      choices: { store: 'graph', codes: 'counter', redirect: 'script', clicks: 'sync' },
    };
    const weak = score(urlShortener, poor, reportOf(test(DESIGNS.noCache, poor)), null);
    expect(weak.verdict).toBe('Not yet');
  });

  it('hands the same board back for the second attempt', () => {
    const sim = test(DESIGNS.singleZone);
    const again = new OpsSim(rematch(sim));
    const board = (s: OpsSim) =>
      [...s.nodes].map((n) => `${n.kind}${n.x},${n.y}:${n.level}`).sort();
    expect(board(again)).toEqual(board(sim));
    expect(again.topology.links.size).toBe(sim.topology.links.size);
  });

  it('hands the settings back as well', () => {
    const sim = new OpsSim({
      ...test(DESIGNS.singleZone).level,
      ceilings: true,
      copiesLag: true,
      prebuilt: {
        nodes: [
          { kind: 'asg', x: 4, y: 2, minimum: 3, scaleAt: 0.5 },
          { kind: 'limiter', x: 2, y: 2, ceiling: 60 },
          { kind: 'db', x: 8, y: 2, safe: true },
        ],
        links: [[-1, 1]],
      },
    });
    const settings = (s: OpsSim) =>
      [...s.nodes].map(({ kind, minimum, scaleAt, ceiling, safe }) => [
        kind,
        minimum,
        scaleAt,
        ceiling,
        safe,
      ]);
    expect(settings(sim)).toContainEqual(['asg', 3, 0.5, 0, false]);
    expect(settings(new OpsSim(rematch(sim)))).toEqual(settings(sim));
  });

  it('does not give the answer away by its position', () => {
    const { options } = urlShortener.decisions[0]!;
    const first = new Set(
      Array.from({ length: 40 }, (_, seed) => shuffled(options, seed + 1)[0]!.id),
    );
    expect(first.size).toBe(options.length);
  });
});
