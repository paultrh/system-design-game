import { Rng, shuffled } from '../shared/rng';
import { CARDS, DRAWERS } from './cards';
import type { Card, Drawer } from './cards';

export const LIVES = 3;
/** Cards answered in a row for each step of the multiplier. */
const STEP = 3;
const MAX_MULTIPLIER = 5;
const POINTS = 100;
/** Milliseconds for the first cards, and for the last ones. */
const SLOWEST = 14_000;
const FASTEST = 7_000;
const FASTER_EACH = 250;
/** A card that was missed comes back after this many others. */
const COMES_BACK = 4;
/** Cards of a day. The same ones for everybody, and just enough for a coffee. */
export const DAILY = 10;

/** A drawer is new for this many cards. */
const FRESH = 4;

/** Drawers that are open once this many cards were sorted. Four first, then two at a time. */
const opened = (sorted: number): number => (sorted < 8 ? 4 : sorted < 18 ? 6 : DRAWERS.length);

export interface Verdict {
  card: Card;
  /** `null` when time ran out. */
  chosen: Drawer | null;
  right: boolean;
  points: number;
}

/**
 * Sorting needs into data stores against the clock. What was missed comes back a little later, because
 * that is how people remember. The same seed deals the same cards.
 */
export class Drill {
  score = 0;
  streak = 0;
  bestStreak = 0;
  lives = LIVES;
  /** Cards sorted right. */
  sorted = 0;
  /** The last answer, until the next card is dealt. */
  verdict: Verdict | null = null;
  readonly missed: Card[] = [];
  /** Every answer so far, right or wrong. */
  readonly answers: boolean[] = [];
  /** Milliseconds left for this card. */
  left = SLOWEST;

  private readonly rng: Rng;
  private deck: Card[];
  private again: { card: Card; after: number }[] = [];
  private dealt = 0;
  private current: Card | null = null;

  constructor(
    seed: number,
    /** Ten cards, every drawer open, and no lives to lose. */
    readonly isDaily = false,
  ) {
    this.rng = new Rng(seed);
    this.deck = shuffled(CARDS, seed).slice(0, isDaily ? DAILY : undefined);
    this.deal();
  }

  get card(): Card | null {
    return this.current;
  }

  get drawers(): readonly Drawer[] {
    return this.isDaily ? DRAWERS : DRAWERS.slice(0, opened(this.sorted));
  }

  /** Did this drawer open only just now? */
  isNew(drawer: Drawer): boolean {
    const before = opened(Math.max(0, this.sorted - FRESH));
    return !this.isDaily && DRAWERS.indexOf(drawer) >= before;
  }

  get multiplier(): number {
    return Math.min(MAX_MULTIPLIER, 1 + Math.floor(this.streak / STEP));
  }

  /** Time for this card, which gets shorter. */
  get limit(): number {
    return Math.max(FASTEST, SLOWEST - FASTER_EACH * this.sorted);
  }

  get isOver(): boolean {
    return this.verdict === null && (this.lives === 0 || this.current === null);
  }

  /** Every card has found its drawer. */
  get isCleared(): boolean {
    return this.isOver && this.lives > 0;
  }

  /** The clock stands still while an answer is explained. */
  pass(ms: number): void {
    if (this.verdict || this.isOver) return;
    this.left = Math.max(0, this.left - ms);
    if (this.left === 0) this.judge(null);
  }

  choose(drawer: Drawer): void {
    if (this.verdict || this.isOver || !this.drawers.includes(drawer)) return;
    this.judge(drawer);
  }

  next(): void {
    if (!this.verdict) return;
    this.verdict = null;
    if (this.lives > 0) this.deal();
  }

  private judge(chosen: Drawer | null): void {
    const card = this.current!;
    const right = chosen !== null && (chosen === card.answer || chosen === card.also);
    const points = right
      ? Math.round((POINTS * (1 + this.left / this.limit) * this.multiplier) / 5) * 5
      : 0;
    this.verdict = { card, chosen, right, points };
    this.answers.push(right);
    this.score += points;
    if (right) {
      this.sorted++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      return;
    }
    this.streak = 0;
    if (!this.missed.includes(card)) this.missed.push(card);
    if (this.isDaily) return;
    this.lives--;
    this.again.push({ card, after: this.dealt + COMES_BACK });
  }

  private deal(): void {
    this.current = this.pick();
    this.dealt++;
    this.left = this.limit;
  }

  private pick(): Card | null {
    const due = this.again.findIndex(({ after }) => after <= this.dealt);
    if (due >= 0) return this.again.splice(due, 1)[0]!.card;
    const isOpen = ({ answer }: Card) => this.drawers.includes(answer);
    // The same answer twice in a row needs no thinking.
    const last = this.current?.answer;
    const open = this.deck.filter(isOpen);
    const others = open.filter(({ answer }) => answer !== last);
    const fits = others.length > 0 ? others : open;
    // A drawer that has just opened is worth showing at once.
    const newest = this.drawers.slice(-2);
    const fresh = fits.filter(({ answer }) => newest.includes(answer));
    const card = fresh.length > 0 && this.rng.chance(0.4) ? fresh[0]! : fits[0];
    if (!card) return this.again.shift()?.card ?? null;
    this.deck = this.deck.filter((other) => other !== card);
    return card;
  }
}
