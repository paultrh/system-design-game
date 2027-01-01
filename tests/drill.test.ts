import { describe, expect, it } from 'vitest';
import { CARDS, DRAWERS } from '../src/core/drill/cards';
import type { Drawer } from '../src/core/drill/cards';
import { DAILY, Drill, LIVES } from '../src/core/drill/drill';

const wrongFor = (drill: Drill): Drawer =>
  drill.drawers.find((d) => d !== drill.card!.answer && d !== drill.card!.also)!;

function answer(drill: Drill, right = true): void {
  drill.choose(right ? drill.card!.answer : wrongFor(drill));
  drill.next();
}

describe('the cards', () => {
  it('have an id of their own, and fill every drawer', () => {
    expect(new Set(CARDS.map(({ id }) => id)).size).toBe(CARDS.length);
    for (const drawer of DRAWERS)
      expect(CARDS.filter((card) => card.answer === drawer).length).toBeGreaterThanOrEqual(4);
  });

  it('can be read in a few seconds', () => {
    for (const { need, why } of CARDS) {
      expect(need.length, need).toBeLessThanOrEqual(90);
      expect(why.length, why).toBeLessThanOrEqual(110);
    }
  });
});

describe('a drill', () => {
  it('ends when every card is sorted', () => {
    const drill = new Drill(1);
    while (!drill.isOver) answer(drill);
    expect(drill.isCleared).toBe(true);
    expect(drill.sorted).toBe(CARDS.length);
    expect(drill.missed).toEqual([]);
  });

  it('deals only cards whose drawer is open, and opens more of them on the way', () => {
    const drill = new Drill(2);
    const seen = new Set<number>();
    while (!drill.isOver) {
      seen.add(drill.drawers.length);
      expect(drill.drawers).toContain(drill.card!.answer);
      answer(drill);
    }
    expect([...seen]).toEqual([4, 6, 8]);
  });

  it('is over after three mistakes, and remembers them', () => {
    const drill = new Drill(3);
    for (let i = 0; i < LIVES; i++) {
      expect(drill.isOver).toBe(false);
      answer(drill, false);
    }
    expect(drill.isOver).toBe(true);
    expect(drill.isCleared).toBe(false);
    expect(drill.missed.length).toBe(LIVES);
    expect(drill.score).toBe(0);
  });

  it('brings back what was missed', () => {
    const drill = new Drill(4);
    const missed = drill.card!;
    answer(drill, false);
    const next = Array.from({ length: 5 }, () => {
      const { card } = drill;
      answer(drill);
      return card;
    });
    expect(next).toContain(missed);
  });

  it('pays more for a streak and for a quick answer', () => {
    const drill = new Drill(5);
    const points = Array.from({ length: 4 }, () => {
      drill.choose(drill.card!.answer);
      const { points } = drill.verdict!;
      drill.next();
      return points;
    });
    expect(points[3]).toBe(points[0]! * 2);
    drill.pass(drill.limit / 2);
    drill.choose(drill.card!.answer);
    expect(drill.verdict!.points).toBeLessThan(points[3]!);
  });

  it('costs a life when time runs out, and none while an answer is explained', () => {
    const drill = new Drill(6);
    drill.pass(60_000);
    expect(drill.verdict).toMatchObject({ chosen: null, right: false });
    drill.pass(60_000);
    expect(drill.lives).toBe(LIVES - 1);
  });

  it('accepts the second answer that an interviewer would', () => {
    const card = CARDS.find(({ also }) => also)!;
    for (let seed = 0; seed < 200; seed++) {
      const drill = new Drill(seed);
      while (!drill.isOver && drill.card !== card) answer(drill);
      drill.choose(card.also!);
      expect(drill.verdict!.right).toBe(true);
      return;
    }
  });

  it('never asks for the same drawer twice in a row while there is a choice', () => {
    const drill = new Drill(5);
    let last: Drawer | null = null;
    let twins = 0;
    while (!drill.isOver) {
      if (drill.card!.answer === last) twins++;
      last = drill.card!.answer;
      answer(drill);
    }
    expect(twins).toBeLessThan(5);
  });

  it('marks the drawers that have just opened', () => {
    const drill = new Drill(6);
    expect(DRAWERS.some((drawer) => drill.isNew(drawer) && drill.drawers.includes(drawer))).toBe(
      false,
    );
    while (drill.drawers.length === 4) answer(drill);
    expect(drill.drawers.filter((drawer) => drill.isNew(drawer))).toEqual(DRAWERS.slice(4, 6));
  });
});

describe('the deck of the day', () => {
  it('is the same for everybody, has ten cards, and forgives mistakes', () => {
    const one = new Drill(20261231, true);
    const other = new Drill(20261231, true);
    for (let i = 0; i < DAILY; i++) {
      expect(one.isOver).toBe(false);
      expect(one.card).toBe(other.card);
      expect(one.drawers).toEqual(DRAWERS);
      answer(one, i % 2 === 0);
      answer(other);
    }
    expect(one.isOver).toBe(true);
    expect(one.answers.filter(Boolean).length).toBe(DAILY / 2);
    expect(new Drill(20270101, true).card).not.toBe(undefined);
  });
});
