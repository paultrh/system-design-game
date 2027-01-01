import type { Rng } from '../shared/rng';
import type { Region, Scenario, Spawn, Wave } from './level';
import { TRAFFIC } from './traffic';
import { TICKS_PER_SECOND } from './types';

/** Decides who comes, when, and from where. */
export class Arrivals {
  /** Fractions of a request that are still to come, for each spawn of the wave. */
  private debts: number[] = [];

  constructor(
    private readonly rng: Rng,
    private readonly regions: readonly Region[] = [],
  ) {}

  startWave(): void {
    this.debts = [];
  }

  /** One entry for each request that arrives now. */
  *at(wave: Wave, waveTick: number): Generator<Spawn> {
    if (waveTick > wave.duration * TICKS_PER_SECOND) return;
    const seconds = waveTick / TICKS_PER_SECOND;
    for (const [i, spawn] of wave.spawns.entries()) {
      const jitter = 0.5 + this.rng.next();
      const rate = spawnRate(spawn, wave, seconds) * jitter;
      const debt = (this.debts[i] ?? 0) + rate / TICKS_PER_SECOND;
      this.debts[i] = debt - Math.floor(debt);
      for (let n = Math.floor(debt); n > 0; n--) yield spawn;
    }
  }

  /** The region of the next person, by its position. The first is home. */
  region(): number {
    if (this.regions.length < 2) return 0;
    let left = this.rng.next();
    return Math.max(
      0,
      this.regions.findIndex(({ share }) => (left -= share) < 0),
    );
  }
}

export function spawnRate(spawn: Spawn, wave: Wave, seconds: number): number {
  const from = spawn.from ?? 0;
  const to = spawn.to ?? wave.duration;
  if (seconds < from || seconds >= to) return 0;
  const progress = (seconds - from) / (to - from);
  switch (spawn.shape ?? 'flat') {
    case 'ramp':
      return spawn.rate * (0.25 + 0.75 * progress);
    case 'spike':
      return spawn.rate * (progress < 0.5 ? progress : 1 - progress) * 2;
    case 'flat':
      return spawn.rate;
  }
}

/** The most that these bring together in one second, to one decimal. */
/** What a level asks for at its busiest, all honest traffic together. */
export const busiest = ({ waves }: Pick<Scenario, 'waves'>): number =>
  Math.max(
    ...waves.map((wave) =>
      peakRate(
        wave.spawns.filter(({ kind }) => !TRAFFIC[kind].threat),
        wave,
      ),
    ),
  );

export function peakRate(spawns: readonly Spawn[], wave: Wave): number {
  let peak = 0;
  // Just before the end of each second, where a ramp is at its highest.
  for (let second = 0; second < wave.duration; second += 0.5) {
    const now = second + 0.499;
    peak = Math.max(
      peak,
      spawns.reduce((sum, spawn) => sum + spawnRate(spawn, wave, now), 0),
    );
  }
  // A ramp never quite gets there, so the figure that the level was written with is the honest one.
  const written = spawns.map(({ rate }) => rate).find((rate) => Math.abs(rate - peak) < rate / 40);
  return written ?? Math.round(peak * 10) / 10;
}
