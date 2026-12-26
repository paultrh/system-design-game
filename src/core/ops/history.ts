import { t } from '../shared/i18n';
import { OK, fail } from '../shared/result';
import type { Result } from '../shared/result';
import type { Checkpoint, OpsSim } from './sim';

/** More steps than anybody goes back. */
const LONGEST = 100;

/** Every state of the board since the last wave, to go back and forth between them. */
export class History {
  private past: Checkpoint[] = [];
  private future: Checkpoint[] = [];
  private now: Checkpoint | null = null;

  constructor(private readonly sim: OpsSim) {}

  get canUndo(): boolean {
    return this.sim.phase === 'build' && this.past.length > 0;
  }

  /** Looks at the board, and remembers it if something changed. Returns whether it did. Traffic cannot be undone, so a wave starts over. */
  note(): boolean {
    if (this.sim.phase !== 'build') {
      this.past = [];
      this.future = [];
      this.now = null;
      return false;
    }
    const seen = this.sim.checkpoint();
    if (this.now && isSame(this.now, seen)) return false;
    const isFirst = this.now === null;
    if (this.now) this.past = [...this.past, this.now].slice(-LONGEST);
    this.future = [];
    this.now = seen;
    return !isFirst;
  }

  undo(): Result {
    this.note();
    return this.travel(this.past, this.future, t('Nothing to undo.'));
  }

  redo(): Result {
    this.note();
    return this.travel(this.future, this.past, t('Nothing to do again.'));
  }

  private travel(from: Checkpoint[], to: Checkpoint[], nothing: string): Result {
    if (!this.now) return fail(t('Undo works between waves.'));
    const target = from.pop();
    if (!target) return fail(nothing);
    to.push(this.now);
    this.now = target;
    this.sim.restore(target);
    return OK;
  }
}

const isSame = (a: Checkpoint, b: Checkpoint): boolean => JSON.stringify(a) === JSON.stringify(b);
