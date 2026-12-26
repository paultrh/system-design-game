import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { INTERVIEWS } from '../../src/core/interview';
import {
  forgetUnfinished,
  keepUnfinished,
  unfinishedOf,
} from '../../src/client/interview/unfinished';
import type { Unfinished } from '../../src/client/interview/unfinished';

const items = new Map<string, string>();
beforeEach(() => {
  items.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  });
});
afterEach(() => void vi.unstubAllGlobals());

const [first, second] = INTERVIEWS as [(typeof INTERVIEWS)[0], (typeof INTERVIEWS)[0]];
const state: Unfinished = {
  ...{ stage: 'sketch', position: 1, asked: ['scale'], estimates: { a: 40 }, choices: { b: 'c' } },
  ...{ traced: [first.trace.steps.flat()[0]!], slips: 1, strict: true, drafts: { d: 'e' } },
  ...{ timed: true, secondsLeft: -3, seed: 7 },
};

it('keeps an unfinished interview, for its own case only, until it is forgotten', () => {
  expect(unfinishedOf(first)).toBeNull();
  keepUnfinished(first, state);
  expect(unfinishedOf(first)).toEqual(state);
  expect(unfinishedOf(second)).toBeNull();
  forgetUnfinished();
  expect(unfinishedOf(first)).toBeNull();
});

it('drops what no longer fits the case', () => {
  keepUnfinished(first, { ...state, traced: ['A step in another language'] });
  expect(unfinishedOf(first)?.traced).toEqual([]);
  keepUnfinished(first, { ...state, stage: 'decide', position: 99 });
  expect(unfinishedOf(first)).toBeNull();
  items.set([...items.keys()][0]!, 'not json');
  expect(unfinishedOf(first)).toBeNull();
});
