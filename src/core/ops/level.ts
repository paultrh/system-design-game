import type { ComponentKind, TrafficKind, Zone, Zones } from './types';

/** Content model for campaign levels. Levels are plain data: no code required. */

export interface Spawn {
  kind: TrafficKind;
  /** Requests per second at the peak. */
  rate: number;
  /** Seconds from the start of the wave. Defaults to the whole wave. */
  from?: number;
  to?: number;
  /** `ramp` climbs to the rate, `spike` rises and falls, `flat` is constant. */
  shape?: 'flat' | 'ramp' | 'spike';
  /** Share of these requests that ask for one and the same record: a hot key. */
  hot?: number;
  /** Share that asks for something no cache holds: very old, or only just written. */
  cold?: number;
}

export type Incident =
  | { at: number; type: 'badDeploy'; bugs: number }
  /** Murphy's law: `busiest` has more that stands alone, then more parts at work, `other` is the zone that did not fail last. */
  | { at: number; type: 'zoneOutage'; zone: Zone | 'busiest' | 'other'; duration: number }
  | { at: number; type: 'crash'; target: ComponentKind }
  /** Something outside your system does not answer, and workers wait for it. */
  | { at: number; type: 'stall'; who: string; duration: number }
  /** The zones are up, but cannot reach each other. */
  | { at: number; type: 'split'; duration: number };

export interface Wave {
  name: string;
  /** Shown before the wave, so the player can prepare. */
  forecast: string;
  duration: number;
  spawns: readonly Spawn[];
  incidents?: readonly Incident[];
  /** You are on call, and asleep: seconds between a crash and the moment you can act. */
  asleep?: number;
  /** Cash granted once the wave is cleared. */
  bonus: number;
  /** What the forecast keeps from the player. */
  hidden?: { rates?: boolean; incidents?: boolean };
}

/** Optional third-star objective. */
export type Challenge =
  /** Dollars, for everything on the board. */
  | { type: 'maxCost'; value: number }
  | { type: 'maxNodes'; value: number }
  | { type: 'noBreach' }
  | { type: 'noCrash' }
  | { type: 'availability'; value: number };

/** Condition that completes a tutorial step. */
export type HintGoal =
  | { type: 'has'; kind: ComponentKind; count: number }
  | { type: 'linked'; from: ComponentKind; to: ComponentKind; count?: number }
  /** The game points at the part, then at its button. */
  | { type: 'upgraded'; kind: ComponentKind; press: string }
  | { type: 'waveStarted' };

export interface Hint {
  text: string;
  goal: HintGoal;
  /** The wave before which it is shown, counted from 1. Without it, right after the step before. */
  beforeWave?: number;
}

export interface Quiz {
  question: string;
  options: readonly string[];
  answer: number;
  explanation: string;
}

/** A part of the world that users come from, with its own internet entry. */
export interface Region {
  name: string;
  /** Part of the traffic that starts here. The shares of a board add up to 1. */
  share: number;
  /** Round trip to the home region, in milliseconds. */
  ping: number;
  /** Cells that stand for this region. The home region has none: it is the rest of the board. */
  area?: { x: number; y: number; width: number; height: number };
}

/** A board and the traffic it must survive. */
export interface Scenario {
  title: string;
  company: string;
  /** What each part is there for, in the words of this story. */
  roles?: Partial<Record<ComponentKind, string>>;
  /** What each kind of traffic means to the people of this story, and which data it needs. */
  requests?: Partial<Record<TrafficKind, string>>;
  /** Components first available here. */
  introduces: readonly ComponentKind[];
  unlocked: readonly ComponentKind[];
  /** On the board already, and enough: only offered again to those who removed theirs. */
  given?: readonly ComponentKind[];
  cash: number;
  /** Error-budget points: the run is lost when they run out. */
  errorBudget: number;
  /** Copies lag behind: every database has a switch, Fast or Safe. Elsewhere this is not shown. */
  copiesLag?: boolean;
  /** Databases start as Safe. */
  safe?: boolean;
  /** How often people try again after a failure, before they give up for good. */
  retries?: number;
  /** Rate limiters have a ceiling: beyond it, people are asked to come back later. */
  ceilings?: boolean;
  /** The advisor does not say before a wave what the design will lack. */
  unwarned?: boolean;
  /** A chaos monkey kills a random part in every wave, and two in the last one. */
  monkey?: boolean;
  /** A copy takes over only once somebody promotes it. */
  byHand?: boolean;
  /** Parts that go on sale later: the index of the first wave before which they can be bought. */
  arrives?: Partial<Record<ComponentKind, number>>;
  /**
   * Parts that a provider could run, and that you still run yourself: one machine in one zone, and no
   * cloud. In the campaign this follows from `earns`. Elsewhere, the provider runs all it can.
   */
  own?: readonly ComponentKind[];
  /** Whoever wins has built this by hand. From the next level on, the provider may run it. */
  earns?: ComponentKind;
  /** Availability zones are drawn and matter: two of them, or three. */
  zones?: Zones;
  /** Home first. Without regions, everybody comes from one internet entry nearby. */
  regions?: readonly Region[];
  prebuilt?: {
    nodes: readonly {
      kind: ComponentKind;
      x: number;
      y: number;
      level?: number;
      /** Autoscaling groups only: see `OpsNode`. */
      minimum?: number;
      scaleAt?: number;
      /** Rate limiters only, and databases only. */
      ceiling?: number;
      safe?: boolean;
    }[];
    /**
     * Pairs of indexes into `nodes`; -1 is the internet, -2 that of the second region, and so on.
     * Leave a gap where the level has something to add: nobody should have to undo a link first.
     */
    links: readonly (readonly [number, number])[];
    /** Bundles of links: each part in `from` is linked to each in `to`. Indexes, as in `links`. */
    tapes?: readonly { x: number; y: number; from: readonly number[]; to: readonly number[] }[];
  };
  waves: readonly Wave[];
  challenge: Challenge;
  hints?: readonly Hint[];
}

/** A scenario with a briefing: a campaign level, or a stage that somebody built. */
export interface Lesson extends Scenario {
  id: string;
  act: string;
  concept: string;
  /** Parts that the player knows already, and that this level gives a new use. */
  revisits?: readonly ComponentKind[];
  /** The situation, in two or three sentences. */
  story: string;
  /** What the level teaches. An empty line starts a new paragraph. */
  lesson: string;
  /** What the provider does for its parts, and what stays your job. */
  bargain?: { theirs: readonly string[]; yours: readonly string[] };
  /** The question that the level asks. Where the approach is not explained up front, it points to it. */
  clue?: string;
  /** The part on sale that does not solve the problem, and why not. Told afterwards. */
  tempting?: { kind: ComponentKind; why: string };
  /** Post-mortem: how this plays out in real systems. */
  debrief: readonly string[];
  /** Sizing on the back of an envelope, before anything is built. From the smallest number to the biggest. */
  estimate?: Quiz;
  quiz?: Quiz;
}

/** A campaign level. */
export interface Level extends Lesson {
  estimate: Quiz;
  quiz: Quiz;
  /** Its answer is in the solution. */
  clue: string;
  roles: Partial<Record<ComponentKind, string>>;
  requests: Partial<Record<TrafficKind, string>>;
}
