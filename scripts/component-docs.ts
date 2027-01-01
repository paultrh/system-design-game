import { COMPONENTS } from '../src/core/ops/components';
import { FLOW_INFO } from '../src/core/ops/flows';
import { earnedIn, LEVELS } from '../src/core/ops/levels';
import { spansZones } from '../src/core/ops/regions';
import { mayCall } from '../src/core/ops/routing';
import type { ComponentKind } from '../src/core/ops/types';

const KINDS = Object.keys(COMPONENTS) as ComponentKind[];
const list = (kinds: readonly ComponentKind[]) => kinds.map((kind) => `\`${kind}\``).join(', ');

/** `docs/COMPONENTS.md`, from the data of the game, so that it cannot be out of date. */
export function componentDocs(): string {
  return `# Components

<!-- Made by \`npm run docs\` from src/core/ops/components.ts. Edit that file, not this one. -->

Every component of the game. The names in \`code\` are those to use in a [diagram](../AGENTS.md#draw-an-architecture), in
a stage and in the source. A link goes from the one that asks to the one that answers, and the lists
below are the links that the game allows. Real systems have a few more.

${KINDS.map(describe).join('\n\n')}
`;
}

function describe(kind: ComponentKind): string {
  const { label, helps, tagline, lesson, realWorld, zonal, managed, evolvesInto } =
    COMPONENTS[kind];
  const calls = KINDS.filter((to) => mayCall(kind, to));
  const callers = KINDS.filter((from) => mayCall(from, kind));
  const level = LEVELS.find(({ introduces, earns }) => introduces.includes(kind) || earns === kind);
  const facts = [
    helps && `For: ${FLOW_INFO[helps].label.toLowerCase()}`,
    calls.length > 0 && `Calls: ${list(calls)}`,
    callers.length > 0 && `Called by: ${list(callers)}`,
    calls.length + callers.length === 0 && 'Needs no links',
    zonal && 'Goes down with its availability zone, so a design needs one in each',
    spansZones(kind) && 'Runs in every zone of a region',
    managed && 'Your cloud provider looks after it',
    managed && `In the campaign, for rent once you have won “${earnedIn(kind)?.title}”`,
    evolvesInto && `Can evolve into: \`${evolvesInto}\``,
    `In real life: ${realWorld}`,
    level && `Taught by the level “${level.title}”`,
  ].filter(Boolean);
  return `## \`${kind}\`: ${label}

${tagline} ${lesson}

${facts.map((fact) => `- ${fact}`).join('\n')}`;
}
