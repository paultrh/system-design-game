import { t } from '../shared/i18n';
import { idleParts } from '../ops/flows';
import { COMPONENTS } from '../ops/components';
import type { Incident, Scenario, Spawn } from '../ops/level';
import type { ComponentKind, TrafficKind } from '../ops/types';
import { Rng } from '../shared/rng';
import { rateEstimate } from './scoring';
import type { Answers, Interview, Verdict } from './types';

/** The whole catalogue. Parts that the traffic gives nothing to do are taken off the list afterwards. */
const CATALOGUE = (Object.keys(COMPONENTS) as ComponentKind[]).filter(
  (kind) => kind !== 'internet',
);

/** Money lost when the traffic was underestimated. */
const SHORTFALL: Record<Verdict, number> = { weak: 380, fair: 200, strong: 0 };
/** Money lost on machines that nobody needs. Less harmful, because the service stays up. */
const WASTE: Record<Verdict, number> = { weak: 160, fair: 80, strong: 0 };

/** `follows`: people react to the outage of this wave, whenever it comes. */
type LoadSpawn = Spawn & { follows?: true };

interface LoadWave {
  name: string;
  forecast: string;
  duration: number;
  spawns: readonly LoadSpawn[];
  incidents?: readonly Incident[];
  bonus: number;
}

/** A consequence of one answer, shown to the player and applied to the test. */
interface Effect {
  /** Decision and chosen option that trigger it. */
  when: readonly [decision: string, option: string];
  /** Plain explanation: “You chose X, so Y.” */
  because: string;
  cash?: number;
  /** Multiplies the rate of some traffic. */
  scale?: Partial<Record<TrafficKind, number>>;
  /** Extra traffic, by index of the wave. */
  add?: readonly (readonly [wave: number, spawn: Spawn])[];
  prebuilt?: Scenario['prebuilt'];
  /** Databases start as Safe, because the candidate said so. */
  safe?: true;
}

export interface LoadTest {
  /** On sale even if this traffic could do without them. */
  parts?: readonly ComponentKind[];
  cash: number;
  /** Defaults to 80 points. */
  errorBudget?: number;
  /** Databases have their Fast or Safe switch. */
  copiesLag?: true;
  /** Estimate that sizes the budget: too low, and money is missing. */
  sizedBy: string;
  /** Question that reveals the traffic figures in the forecast. */
  revealedBy: string;
  prebuilt?: Scenario['prebuilt'];
  waves: readonly [LoadWave, LoadWave, LoadWave];
  effects: readonly Effect[];
  /** Said in the forecast to those who asked the right question. */
  tips?: readonly { asked: string; wave: number; text: string }[];
}

/** What a wrong estimate costs, and in which direction it was wrong. */
function misjudged(interview: Interview, { estimates }: Answers) {
  const estimate = interview.estimates.find((e) => e.id === interview.loadTest.sizedBy)!;
  const guess = estimates[interview.loadTest.sizedBy] ?? 0;
  const tooLow = guess < estimate.answer;
  return { tooLow, cost: (tooLow ? SHORTFALL : WASTE)[rateEstimate(guess, estimate)] };
}

function effectsOf({ loadTest }: Interview, { choices }: Answers): Effect[] {
  return loadTest.effects.filter(({ when: [decision, option] }) => choices[decision] === option);
}

/** Seconds by which an outage may come earlier or later than written. */
const SURPRISE = 4;

/**
 * Murphy's law: the zone that fails is the one the design leans on, so a board
 * built in one zone is never spared by luck. A second outage hits the other
 * zone. The moment changes with the attempt, and what an outage causes moves
 * with it. The same attempt on the same board always gives the same outage.
 */
function surprise({ spawns, incidents = [] }: LoadWave, attempt: number | undefined) {
  const shift = attempt === undefined ? 0 : new Rng(attempt).int(2 * SURPRISE + 1) - SURPRISE;
  let struck = false;
  return {
    spawns: spawns.map((spawn) =>
      spawn.follows
        ? { ...spawn, from: (spawn.from ?? 0) + shift, to: spawn.to && spawn.to + shift }
        : spawn,
    ),
    incidents: incidents.map((incident): Incident => {
      if (incident.type === 'crash' || incident.type === 'badDeploy')
        return { ...incident, at: incident.at + shift };
      if (incident.type !== 'zoneOutage') return incident;
      const zone = struck ? 'other' : 'busiest';
      struck = true;
      return { ...incident, zone, at: incident.at + shift };
    }),
  };
}

/** The load test, shaped by everything answered before it. */
export function scenarioFor(interview: Interview, answers: Answers): Scenario {
  const scenario = fullScenario(interview, answers);
  // What a design can promise must be there to build.
  const promised = new Set([
    ...interview.promises.flatMap(({ part }) => part),
    ...(interview.loadTest.parts ?? []),
  ]);
  const idle = idleParts(scenario).filter((kind) => !promised.has(kind));
  return { ...scenario, unlocked: scenario.unlocked.filter((kind) => !idle.includes(kind)) };
}

/** Before removing the parts that this traffic gives nothing to do. */
function fullScenario(interview: Interview, answers: Answers): Scenario {
  const { loadTest: test, title } = interview;
  const effects = effectsOf(interview, answers);
  const factor = (kind: TrafficKind) =>
    effects.reduce((product, effect) => product * (effect.scale?.[kind] ?? 1), 1);
  const hidden = { rates: !answers.asked.includes(test.revealedBy), incidents: true };
  return {
    title,
    company: t('Load test'),
    introduces: [],
    unlocked: interview.covered ?? CATALOGUE,
    cash:
      test.cash -
      misjudged(interview, answers).cost +
      effects.reduce((sum, effect) => sum + (effect.cash ?? 0), 0),
    errorBudget: test.errorBudget ?? 80,
    zones: true,
    copiesLag: test.copiesLag,
    safe: effects.some((effect) => effect.safe),
    prebuilt: effects.find((effect) => effect.prebuilt)?.prebuilt ??
      test.prebuilt ?? { nodes: [{ kind: 'db', x: 15, y: 3 }], links: [] },
    waves: test.waves.map((wave, index) => {
      const tip = test.tips?.find((t) => t.wave === index && answers.asked.includes(t.asked));
      const extra = effects.flatMap((effect) => effect.add ?? []).filter(([w]) => w === index);
      const { spawns, incidents } = surprise(wave, answers.attempt);
      return {
        ...wave,
        incidents,
        forecast: tip ? `${wave.forecast} ${tip.text}` : wave.forecast,
        spawns: [
          ...spawns.map((s) => ({ ...s, rate: scaled(s.rate, factor(s.kind)) })),
          ...extra.map(([, spawn]) => spawn),
        ],
        hidden,
      };
    }),
    challenge: { type: 'availability', value: 0.99 },
  };
}

const scaled = (rate: number, by: number) => Math.round(rate * by * 10) / 10;

/** How the player's answers changed the test, in words. */
export function consequences(interview: Interview, answers: Answers): string[] {
  const { cost, tooLow } = misjudged(interview, answers);
  return [
    ...(cost > 0
      ? [
          tooLow
            ? t('You planned for too little traffic, so your budget is ${cost} smaller.', { cost })
            : t(
                'You planned for far more traffic than there is. ${cost} went into machines that nobody needs.',
                { cost },
              ),
        ]
      : []),
    ...effectsOf(interview, answers).map((effect) => effect.because),
    ...(answers.asked.includes(interview.loadTest.revealedBy)
      ? []
      : [t('You did not ask how much traffic to expect, so the forecast hides the figures.')]),
  ];
}
