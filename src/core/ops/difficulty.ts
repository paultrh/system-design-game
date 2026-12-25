import { localised } from '../shared/i18n';
import { COMPONENTS } from './components';
import type { Challenge, Scenario } from './level';
import type { Difficulty } from './types';

interface Rules {
  label: string;
  /** What changes, for the player. */
  summary: string;
  /** Without it, everything can be bought. What the board costs still counts for a star. */
  money: boolean;
  monkey: boolean;
  /** Hints and the on-call advisor. */
  help: boolean;
}

export const DIFFICULTY: Record<Difficulty, Rules> = localised({
  normal: {
    label: 'Normal',
    summary: 'Unlimited money, and an advisor on call. Learn what to build.',
    money: false,
    monkey: false,
    help: true,
  },
  hard: {
    label: 'Hard',
    summary: 'Money is short, and nobody advises you. Learn what is worth its price.',
    money: true,
    monkey: false,
    help: false,
  },
  chaos: {
    label: 'Chaos monkey',
    summary:
      'Money is short, and from the second wave on a monkey kills a random part. In the last wave, two. You get a little extra for spares.',
    money: true,
    monkey: true,
    help: false,
  },
});

/** What the monkey breaks has to be paid for. */
const SPARES = { cash: 1.15, errorBudget: 1.25, limit: 1.4 };

/** The same level, as it is played at this difficulty. The levels are written for real money. */
export function atDifficulty<T extends Scenario>(level: T, difficulty: Difficulty): T {
  const rules = DIFFICULTY[difficulty];
  const played = {
    ...level,
    cash: rules.money ? level.cash : Infinity,
    hints: rules.help ? level.hints : undefined,
  };
  return rules.monkey ? withMonkey(played) : played;
}

function withMonkey<T extends Scenario>(level: T): T {
  const money = (amount: number) => Math.round((amount * SPARES.cash) / 5) * 5;
  return {
    ...level,
    cash: money(level.cash),
    errorBudget: Math.round(level.errorBudget * SPARES.errorBudget),
    waves: level.waves.map((wave) => ({ ...wave, bonus: money(wave.bonus) })),
    challenge: withRoom(level.challenge, SPARES.limit),
    // The monkey makes a spare worth having. A second database would be a second truth, though.
    given: level.given?.filter((kind) => kind === 'db' || !COMPONENTS[kind].zonal),
    monkey: true,
  };
}

function withRoom(challenge: Challenge, factor: number): Challenge {
  switch (challenge.type) {
    case 'maxCost':
    case 'maxNodes':
      return { ...challenge, value: Math.ceil(challenge.value * factor) };
    case 'availability':
      return { ...challenge, value: moreFailures(challenge.value, factor) };
    default:
      return challenge;
  }
}

/** From 99% of requests answered to 98.6%, for example. */
const moreFailures = (availability: number, factor: number): number =>
  Math.round((1 - (1 - availability) * factor) * 1000) / 1000;
