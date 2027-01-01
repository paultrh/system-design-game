import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  exportSave,
  importSave,
  loadSave,
  recordWin,
  updateSave,
} from '../../src/client/ui/storage';

beforeEach(() => {
  const items = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  });
});
afterEach(() => void vi.unstubAllGlobals());

it('carries progress to another browser', () => {
  const progress = {
    stars: { a: 2 },
    ranks: { a: 1 },
    grades: { a: 2 },
    costs: { a: 390 },
    interviews: { chat: 71.5 },
  };
  updateSave(progress);
  const file = exportSave();
  updateSave({ stars: {}, ranks: {}, grades: {}, costs: {}, interviews: {} });
  expect(importSave(file)).toBe(true);
  expect(loadSave()).toMatchObject(progress);
});

it('keeps the better result of each, and the settings of this browser', () => {
  updateSave({ stars: { a: 3, b: 1 } });
  const file = exportSave();
  updateSave({ stars: { a: 1, b: 2 }, muted: true });
  importSave(file);
  expect(loadSave()).toMatchObject({ stars: { a: 3, b: 2 }, muted: true });
});

it('keeps the best grade and the lowest price of a level', () => {
  const win = (grade: number, cost: number) =>
    recordWin('a', { stars: 2, difficulty: 'normal', thrift: { grade, cost } });
  win(1, 500);
  win(3, 300);
  win(2, 400);
  expect(loadSave()).toMatchObject({ grades: { a: 3 }, costs: { a: 300 } });
});

it('gives no grade to a board that lost most of its error budget', () => {
  recordWin('a', { stars: 1, difficulty: 'normal' });
  expect(loadSave()).toMatchObject({ stars: { a: 1 }, grades: {}, costs: {} });
});

it('opens a file from the time when the game had a versus mode', () => {
  const versus = { xp: 40, wins: 1 };
  importSave(JSON.stringify({ game: 'five-nines', stars: { a: 2 }, interviews: {}, versus }));
  expect(loadSave().stars).toEqual({ a: 2 });
});

it.each(['', 'hello', '{}', '{"game":"five-nines","stars":{"a":99},"interviews":{}}'])(
  'refuses a file that is not progress: %s',
  (text) => {
    updateSave({ stars: { a: 1 } });
    expect(() => importSave(text)).toThrow();
    expect(loadSave().stars).toEqual({ a: 1 });
  },
);
