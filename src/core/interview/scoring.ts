import { postMortem } from '../ops/post-mortem';
import { decimal, inSentence, listOf, t } from '../shared/i18n';
import { boardOf } from '../ops/board';
import type { Scenario } from '../ops/level';
import type { OpsSim } from '../ops/sim';
import { COMPONENTS } from '../ops/components';
import { zoneOf } from '../ops/types';
import { shuffled } from '../shared/rng';
import type { ComponentKind, OpsNode } from '../ops/types';
import { COMMON_FOLLOW_UPS, brokenPromise } from './authoring';
import type {
  Answers,
  Decision,
  Estimate,
  FollowUp,
  Interview,
  Option,
  ReferenceDesign,
  RunReport,
  Trace,
  Verdict,
} from './types';

/** An estimate counts when it is within this factor of the answer. */
const CLOSE = 3;
const FAR = 10;
const FOLLOW_UPS = 3;
/** Three seconds at full load: long enough to hold everything else up. */
const SATURATED_TICKS = 60;
/** Cash given to fix the design after the first load test. */
const REPAIR_CASH = 450;

export const MAX_POINTS = 3;
const AREAS = 7;
/** Slips allowed while tracing a request, for full and for half marks. */
const SLIPS = { strong: 1, fair: 3 } as const;
export const MAX_TOTAL = AREAS * MAX_POINTS;

/** An answer that could have been better, with what an interviewer hoped to hear. */
interface Review {
  question: string;
  said: string;
  reply: string;
  better: string;
}

interface Score {
  area: string;
  /** 0 to MAX_POINTS. */
  points: number;
  notes: string[];
}

export interface Scorecard {
  scores: Score[];
  total: number;
  outOf: number;
  verdict: string;
  /** The area without any point that keeps a good total from a pass. */
  blank?: string;
  review: Review[];
}

export function rateEstimate(
  guess: number,
  { answer, exact }: Pick<Estimate, 'answer' | 'exact'>,
): Verdict {
  if (!(guess > 0)) return 'weak';
  const factor = Math.max(guess / answer, answer / guess);
  if (exact) return guess === answer ? 'strong' : factor <= 2 ? 'fair' : 'weak';
  return factor <= CLOSE ? 'strong' : factor <= FAR ? 'fair' : 'weak';
}

/** The part that you would run yourself, for one that the provider sells in its place. */
const builtAs = (rented: ComponentKind) =>
  (['db', 'cache', 'worker'] as const).filter((kind) => COMPONENTS[kind].evolvesInto === rented);

export function reportOf(sim: OpsSim): RunReport {
  const components: RunReport['components'] = {};
  const dropped: RunReport['dropped'] = {};
  const zones = new Map<ComponentKind, Set<string>>();
  for (const node of sim.nodes) {
    if (node.kind === 'internet') continue;
    // Whoever rents a cache has a cache.
    for (const kind of [node.kind, ...builtAs(node.kind)])
      components[kind] = (components[kind] ?? 0) + 1;
    dropped[node.kind] = (dropped[node.kind] ?? 0) + node.stats.dropped;
    if (!COMPONENTS[node.kind].zonal) continue;
    // A database and its replica back each other up.
    const role = node.kind === 'replica' ? 'db' : node.kind;
    zones.set(role, (zones.get(role) ?? new Set()).add(zoneOf(node.y)));
  }
  const singleZone = [...zones].filter(([, seen]) => seen.size < 2).map(([kind]) => kind);
  // Two shards in two zones are not a backup: each one needs its own replica elsewhere.
  if (!singleZone.includes('db') && !everyDatabaseIsCopied(sim)) singleZone.push('db');
  return {
    survived: sim.phase === 'won',
    availability: sim.availability,
    wavesCleared: sim.waveIndex,
    budgetLeft: Math.max(0, sim.errorBudget / sim.level.errorBudget),
    cost: sim.totals.peakCost,
    components,
    dropped,
    bottleneck: bottleneckOf(sim),
    zoneLost: sim.totals.outages > 0,
    singleZone,
  };
}

/** Parts that wait on a saturated store look guilty too, so stores are judged first. */
function bottleneckOf(sim: OpsSim): ComponentKind | null {
  // After a defeat, only the phase that ended the test counts.
  const { cause } = sim.phase === 'lost' ? postMortem(sim) : { cause: null };
  // Bugs and the like are nobody's lack of room.
  if (cause && cause.nodeId === undefined) return null;
  const broken = [...sim.nodes].find(({ id }) => id === cause?.nodeId);
  if (broken && broken.kind !== 'internet') return broken.kind;
  const worst = (measure: (node: OpsNode) => number, least: number) =>
    [...sim.nodes].filter((n) => measure(n) > least).sort((a, b) => measure(b) - measure(a))[0];
  const saturated = (n: OpsNode) =>
    COMPONENTS[n.kind].role === 'compute' ? 0 : n.stats.saturatedTicks;
  const full = worst(saturated, SATURATED_TICKS);
  // What a dead part dropped says nothing about its size.
  const { overload, timeout } = sim.totals.failures;
  return (
    (full ?? (overload + timeout > 0 ? worst((n) => n.stats.dropped, 0) : undefined))?.kind ?? null
  );
}

/** Components the player's answers call for, and that are nowhere on the board. */
export function missingParts(
  interview: Interview,
  { choices }: Answers,
  { components }: Pick<RunReport, 'components'>,
): { said: string; parts: string[] } | null {
  const broken = interview.promises.flatMap(({ when, part }) => {
    const accepted = typeof part === 'string' ? [part] : part;
    const kept = choices[when[0]] !== when[1] || accepted.some((kind) => components[kind]);
    return kept ? [] : [{ when, name: listOf(accepted.map(nameOf), 'or') }];
  });
  if (broken.length === 0) return null;
  const [decision, option] = broken[0]!.when;
  const { options } = interview.decisions.find((d) => d.id === decision)!;
  const parts = broken.filter((b) => b.when[0] === decision).map((b) => b.name);
  return { said: chosen(options, option)!.label, parts };
}

/** Reference designs are alternatives: some rest on choices the player argued against. */
export function departure(
  interview: Interview,
  answers: Answers,
  { path, background = [] }: ReferenceDesign,
): { said: string; parts: string[] } | null {
  const components = Object.fromEntries([...path, ...background].map((kind) => [kind, 1]));
  return missingParts(interview, answers, { components });
}

const nameOf = (kind: ComponentKind) => inSentence(COMPONENTS[kind].label);

function everyDatabaseIsCopied(sim: OpsSim): boolean {
  const links = [...sim.topology.links.values()];
  const nodes = [...sim.nodes];
  return nodes
    .filter((node) => node.kind === 'db')
    .every((db) =>
      links.some(({ from, to }) => {
        const copy = from === db.id ? nodes.find((n) => n.id === to) : undefined;
        return copy?.kind === 'replica' && zoneOf(copy.y) !== zoneOf(db.y);
      }),
    );
}

/** The questions this run calls for, most telling first. */
export function followUpsFor(
  interview: Interview,
  report: RunReport,
  answers: Answers,
): FollowUp[] {
  const { attempt } = answers;
  const missing = missingParts(interview, answers, report);
  const own = [...COMMON_FOLLOW_UPS, ...interview.followUps].filter((f) => f.when?.(report));
  const general = interview.followUps.filter((f) => !f.when);
  const mixed = attempt === undefined ? general : shuffled(general, attempt);
  const promise = missing ? [brokenPromise(missing.said, missing.parts, report.survived)] : [];
  return [...promise, ...own, ...mixed].slice(0, FOLLOW_UPS);
}

/** Same board, and some money to fix what broke. The test goes on from there: a fix is proven by what stopped it. */
export function rematch(sim: OpsSim): Scenario {
  const { waves } = sim.level;
  return {
    ...sim.level,
    cash: Math.max(0, Math.round(sim.cash)) + REPAIR_CASH,
    prebuilt: boardOf(sim),
    waves: waves
      .slice(Math.min(sim.waveIndex, waves.length - 1))
      .map((wave) => ({ ...wave, hidden: undefined })),
  };
}

function chosen(options: readonly Option[], id: string | undefined): Option | undefined {
  return options.find((option) => option.id === id);
}

const WORTH: Record<Verdict, number> = { strong: 1, fair: 0.5, weak: 0 };

function average(verdicts: Verdict[]): number {
  if (verdicts.length === 0) return 0;
  return verdicts.reduce((sum, v) => sum + WORTH[v], 0) / verdicts.length;
}

/** Rounds down: the last point is for a complete answer. */
const toPoints = (share: number) => Math.floor(share * MAX_POINTS + 1e-9);

export function score(
  interview: Interview,
  answers: Answers,
  first: RunReport,
  rerun: RunReport | null,
): Scorecard {
  const scores = [
    scoreRequirements(interview, answers),
    scoreEstimates(interview, answers),
    scoreSketch(interview, answers),
    scoreArchitecture(first, missingParts(interview, answers, first)?.parts ?? []),
    scoreResilience(first, rerun),
    scoreCost(interview, rerun ?? first),
    scoreTradeOffs(interview, answers, first),
  ];
  const total = scores.reduce((sum, s) => sum + s.points, 0);
  const outOf = scores.length * MAX_POINTS;
  return {
    scores,
    total,
    outOf,
    verdict: verdictFor(total / outOf, scores, first.survived),
    blank: total / outOf >= 0.6 ? scores.find((s) => s.points === 0)?.area : undefined,
    review: reviewOf(interview, answers, first),
  };
}

function verdictFor(share: number, scores: Score[], held: boolean): string {
  // One blank area worries interviewers more than several average ones.
  const blank = scores.some((s) => s.points === 0);
  // Neither does a good repair hide that the first design went down.
  if (share >= 0.8 && !blank && held) return t('Strong pass');
  if (share >= 0.6) return blank ? t('Borderline') : t('Pass');
  return share >= 0.4 ? t('Borderline') : t('Not yet');
}

function scoreRequirements(interview: Interview, { asked }: Answers): Score {
  const values = interview.questions.map((q) => q.value).sort((a, b) => b - a);
  const best = values.slice(0, interview.picks).reduce<number>((sum, v) => sum + v, 0);
  const got = interview.questions.filter((q) => asked.includes(q.id));
  const missed = interview.questions.filter((q) => q.missed && !asked.includes(q.id));
  return {
    area: t('Requirements'),
    points: toPoints(got.reduce((sum, q) => sum + q.value, 0) / best),
    notes: missed.filter((q) => q.value === 2).map((q) => q.missed!),
  };
}

function scoreEstimates(interview: Interview, { estimates }: Answers): Score {
  const verdicts = interview.estimates.map((e) => rateEstimate(estimates[e.id] ?? 0, e));
  return {
    area: t('Estimation'),
    points: toPoints(average(verdicts)),
    notes: interview.estimates
      .filter((_, i) => verdicts[i] !== 'strong')
      .map((e) => `${e.working}`),
  };
}

/** Steps that may come next, once `done` of them are in place. */
export function nextSteps({ steps }: Trace, done: number): readonly string[] {
  let before = 0;
  for (const step of steps) {
    const group = typeof step === 'string' ? [step] : step;
    if (done < before + group.length) return group;
    before += group.length;
  }
  return [];
}

export function rateTrace(slips: number): Verdict {
  return slips <= SLIPS.strong ? 'strong' : slips <= SLIPS.fair ? 'fair' : 'weak';
}

function scoreSketch({ api, trace }: Interview, { choices, slips }: Answers): Score {
  const contract = chosen(api.options, choices[api.id])?.verdict ?? 'weak';
  const walk = slips === undefined ? 'weak' : rateTrace(slips);
  return {
    area: t('API and data flow'),
    points: toPoints((WORTH[contract] + 2 * WORTH[walk]) / 3),
    notes: [
      ...(contract === 'strong'
        ? []
        : [t('There is a better answer to the API question, see below.')]),
      ...(walk === 'strong' ? [] : [`${trace.prompt} ${trace.steps.flat().join('. ')}.`]),
    ],
  };
}

function scoreArchitecture(
  { availability, survived, wavesCleared, bottleneck }: RunReport,
  missing: readonly string[],
): Score {
  const held = !survived
    ? Math.min(1, wavesCleared)
    : availability >= 0.995
      ? 3
      : availability >= 0.98
        ? 2
        : 1;
  // A drawing that contradicts the words is never complete, however well it runs.
  const points = missing.length > 0 ? Math.min(2, held) : held;
  return {
    area: t('Architecture'),
    points,
    notes: [
      t(
        survived
          ? 'First load test: {availability}% of requests answered. Full marks start at 99.5%.'
          : 'First load test: {availability}% of requests answered, and the error budget ran out. Full marks start at 99.5%.',
        { availability: decimal(availability * 100, 2) },
      ),
      ...(bottleneck
        ? [
            t('The main bottleneck was the {label}.', {
              label: inSentence(COMPONENTS[bottleneck].label),
            }),
          ]
        : []),
      ...missing.map((part) => t('You spoke of a {part}, but your board had none.', { part })),
      ...(survived ? [] : [t('A strong pass needs a first design that holds.')]),
    ],
  };
}

function scoreResilience(first: RunReport, rerun: RunReport | null): Score {
  const last = rerun ?? first;
  const spread = last.singleZone.length === 0;
  const points = !last.survived ? 0 : (spread ? 2 : 1) + (first.survived ? 1 : 0);
  const names = last.singleZone.map((kind) => inSentence(COMPONENTS[kind].label));
  return {
    area: t('Resilience'),
    points,
    notes: [
      ...(spread
        ? [t('Nothing depends on a single zone.')]
        : [t('One zone only: {names}.', { names: names.join(', ') })]),
      ...(last.survived ? [] : [t('The design went down, so nothing else counts here.')]),
      ...(rerun
        ? [
            !rerun.survived
              ? t('The fix did not hold.')
              : first.survived
                ? t('It held again.')
                : t('Your fix held. The missing point is for the first design, which went down.'),
          ]
        : []),
    ],
  };
}

function scoreCost(interview: Interview, report: RunReport): Score {
  const [frugal, fair] = interview.cost;
  const { cost, survived } = report;
  const points = !survived ? 0 : cost <= frugal ? 3 : cost <= fair ? 2 : 1;
  return {
    area: t('Cost'),
    points,
    notes: [
      survived
        ? t('Your design costs ${cost}. Up to ${frugal} is frugal for this load.', {
            cost: decimal(cost),
            frugal: decimal(frugal),
          })
        : t('A cheap system that is down has no value, so cost is not credited.'),
    ],
  };
}

export function askedOf(interview: Interview, answers: Answers, first: RunReport): Decision[] {
  return [...interview.decisions, ...followUpsFor(interview, first, answers)];
}

function reviewOf(interview: Interview, answers: Answers, first: RunReport): Review[] {
  return [interview.api, ...askedOf(interview, answers, first)].flatMap(
    ({ id, question, options }) => {
      const said = chosen(options, answers.choices[id]);
      const best = options.find((option) => option.verdict === 'strong');
      if (!said || !best || said.verdict === 'strong') return [];
      return [{ question, said: said.label, reply: said.reply, better: best.label }];
    },
  );
}

function scoreTradeOffs(interview: Interview, answers: Answers, first: RunReport): Score {
  const picked = askedOf(interview, answers, first).map((d) =>
    chosen(d.options, answers.choices[d.id]),
  );
  const count = (verdict: Verdict) => picked.filter((o) => o?.verdict === verdict).length;
  return {
    area: t('Trade-offs'),
    points: toPoints(average(picked.map((option) => option?.verdict ?? 'weak'))),
    notes: [
      t('{strong} strong answers, {fair} fair, {weak} weak.', {
        strong: count('strong'),
        fair: count('fair'),
        weak: count('weak'),
      }),
    ],
  };
}
