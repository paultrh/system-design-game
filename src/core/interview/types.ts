import type { ComponentKind } from '../ops/types';
import type { LoadTest } from './load-test';

/** Content model of an interview question. */

/** How an interviewer would rate an answer. */
export type Verdict = 'strong' | 'fair' | 'weak';

export interface ClarifyingQuestion {
  id: string;
  ask: string;
  /** What the interviewer replies. */
  reply: string;
  /** 2: changes the design, 1: useful, 0: wastes a pick. */
  value: 0 | 1 | 2;
  /** Told in the scorecard if a valuable question was not asked. */
  missed?: string;
}

export interface Estimate {
  id: string;
  prompt: string;
  /** Prompt used when the player did not ask for the figure it relies on. */
  blindPrompt?: { without: string; prompt: string };
  unit: string;
  answer: number;
  /** A small number to count, not an order of magnitude. */
  exact?: true;
  working: string;
}

export interface Option {
  id: string;
  label: string;
  verdict: Verdict;
  /** The interviewer's reaction: the trade-off that was just made. */
  reply: string;
  /** It talks about a part that the campaign teaches later. Until then, another answer stands here. */
  later?: { needs: ComponentKind; until: Option };
}

export interface Decision {
  id: string;
  question: string;
  options: readonly Option[];
}

/** What happens to one request, from start to end. */
export interface Trace {
  prompt: string;
  /** In order. Steps in a group of their own may come in any order. */
  steps: readonly (string | readonly string[])[];
}

/** An answer that commits the player to a component, or to one of several. */
interface Commitment {
  when: readonly [decision: string, option: string];
  part: ComponentKind | readonly ComponentKind[];
}

export interface FollowUp {
  id: string;
  /** The mistake it is about. Without it, it suits any design, and each attempt asks some of these. */
  when?: (report: RunReport) => boolean;
  /** Said before the question. */
  context: string;
  /** Not asked in the campaign before this part is covered. */
  needs?: ComponentKind;
  question: string;
  options: readonly Option[];
}

/** Facts about one load test. */
export interface RunReport {
  survived: boolean;
  availability: number;
  wavesCleared: number;
  /** Error budget left, 0 to 1. */
  budgetLeft: number;
  /** What the design cost, in dollars. */
  cost: number;
  components: Partial<Record<ComponentKind, number>>;
  /** Requests refused, by the kind of component that refused them. */
  dropped: Partial<Record<ComponentKind, number>>;
  /** What held everything else up, if anything did. */
  bottleneck: ComponentKind | null;
  /** The test went as far as cutting the power of a zone. */
  zoneLost: boolean;
  /** Kinds that would leave no survivor if one availability zone failed. */
  singleZone: readonly ComponentKind[];
}

export interface ReferenceDesign {
  name: string;
  /** Main request path, drawn as a chain. */
  path: readonly ComponentKind[];
  background?: readonly ComponentKind[];
  text: string;
  when: string;
}

export interface Answers {
  asked: readonly string[];
  /** By estimate id. */
  estimates: Readonly<Record<string, number>>;
  /** Chosen option, by decision or follow-up id. */
  choices: Readonly<Record<string, string>>;
  /** Wrong steps taken while tracing a request. */
  slips?: number;
  /** Seed of this attempt: it varies the general questions. */
  attempt?: number;
}

export interface Interview {
  id: string;
  title: string;
  prompt: string;
  company: string;
  /** Act of the campaign that prepares for it, from 1. Cases come after its levels. */
  act: number;
  /** In the campaign, the parts met so far: no others are on sale. */
  covered?: readonly ComponentKind[];
  /** What it is really about, in a few words each. */
  concepts: readonly string[];
  /** Campaign levels worth replaying before or after it. */
  practice: readonly string[];
  picks: number;
  questions: readonly ClarifyingQuestion[];
  estimates: readonly Estimate[];
  decisions: readonly Decision[];
  /** The contract with the client. */
  api: Decision;
  trace: Trace;
  promises: readonly Commitment[];
  loadTest: LoadTest;
  /** Specific to this case. Mistakes seen in the load test are asked about first. */
  followUps: readonly FollowUp[];
  references: readonly ReferenceDesign[];
  /** What a design may cost, in dollars, and the design counts as frugal, then as acceptable. */
  cost: readonly [number, number];
  /** What a strong candidate would say to justify the design. */
  pitch: string;
}
