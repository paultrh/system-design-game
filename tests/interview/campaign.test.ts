import { describe, expect, it } from 'vitest';
import { EXPERT_ACT, INTERVIEWS } from '../../src/core/interview';
import { coveredBy, onTheRoad } from '../../src/core/interview/campaign';
import { scenarioFor } from '../../src/core/interview/load-test';
import { LEVELS } from '../../src/core/ops/levels';
import type { ComponentKind } from '../../src/core/ops/types';
import { strongAnswers } from './answers';
import { run } from './architect';
import { PLANS } from './plans';

/** Words that give away a part which the player may not have met yet. */
const WORDS: [RegExp, ComponentKind][] = [
  [/\bshard|partitioned|split the data/i, 'shard'],
  [/\bqueues?\b/i, 'queue'],
  [/\bworkers?\b/i, 'worker'],
  [/\bkey-value/i, 'keyval'],
  [/\bevent log/i, 'log'],
  [/\bsearch index|inverted index/i, 'index'],
  [/\bwarehouse/i, 'warehouse'],
  [/\brate limit/i, 'limiter'],
  [/\bfirewall/i, 'waf'],
  [/\btranscod/i, 'transcoder'],
];

describe.each(INTERVIEWS.map((i) => [i.id, i] as const))('%s, on the campaign road', (id, full) => {
  const covered = coveredBy(full.act);
  const interview = onTheRoad(full);

  it('asks only about what was covered', () => {
    const { questions, estimates, decisions, api, trace, followUps } = interview;
    const text = JSON.stringify(
      { questions, estimates, decisions, api, trace, followUps },
      (key, v) => (key === 'later' || key === 'needs' ? undefined : (v as unknown)),
    );
    for (const [word, kind] of WORDS) if (!covered.has(kind)) expect(text).not.toMatch(word);
    for (const { part } of interview.promises)
      expect([part].flat().some((k) => covered.has(k))).toBe(true);
    expect(interview.references.length).toBeGreaterThan(0);
    for (const { path, background = [] } of interview.references)
      for (const kind of [...path, ...background]) expect(covered).toContain(kind);
  });

  it('sends nobody to a level that comes later', () => {
    const acts = [...new Set(LEVELS.map(({ act }) => act))];
    for (const level of interview.practice)
      expect(acts.indexOf(LEVELS.find((one) => one.id === level)!.act)).toBeLessThan(full.act);
  });

  it('sells only what was covered, whatever was answered', () => {
    for (const { id: decision, options } of interview.decisions) {
      for (const option of options) {
        const strong = strongAnswers(interview);
        const answers = { ...strong, choices: { ...strong.choices, [decision]: option.id } };
        const { unlocked, prebuilt } = scenarioFor(interview, answers);
        for (const kind of [...unlocked, ...(prebuilt?.nodes ?? []).map((node) => node.kind)])
          expect(covered).toContain(kind);
      }
    }
  });

  it('can be passed', () => {
    for (const seed of [1, 7]) {
      const scenario = scenarioFor(interview, { ...strongAnswers(interview), attempt: seed });
      expect(run(scenario, PLANS[id]!.plan, seed).phase).toBe('won');
    }
  });

  it('still offers three answers, one of them strong', () => {
    for (const { options } of [...interview.decisions, interview.api, ...interview.followUps]) {
      expect(options).toHaveLength(3);
      expect(options.some(({ verdict }) => verdict === 'strong')).toBe(true);
      expect(new Set(options.map((option) => option.id)).size).toBe(3);
    }
  });
});

it('asks the last cases in full', () => {
  for (const interview of INTERVIEWS.filter(({ act }) => act >= EXPERT_ACT - 1))
    expect({ ...onTheRoad(interview), covered: undefined }).toEqual({
      ...interview,
      covered: undefined,
    });
});

it('sells everything that the traffic can use, away from the campaign', () => {
  for (const interview of INTERVIEWS) {
    const { unlocked, own, waves } = scenarioFor(interview, strongAnswers(interview));
    expect(own).toBeUndefined();
    expect(unlocked).toEqual(expect.arrayContaining(['lb', 'asg', 'manageddb']));
    // Only many writes give shards something to do.
    const writes = waves.some(({ spawns }) => spawns.some(({ kind }) => kind === 'write'));
    if (writes) expect(unlocked).toContain('shard');
  }
});
