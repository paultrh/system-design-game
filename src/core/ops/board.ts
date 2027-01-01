import { SCALING } from './components';
import type { OpsSim } from './sim';
import type { Stage } from './stage';

type Board = Stage['prebuilt'];

/** The board of a simulation, as the starting board of another one. */
export function boardOf(sim: OpsSim): Board {
  const sources = sim.sources.map(({ id }) => id);
  const nodes = [...sim.nodes].filter(({ id }) => !sources.includes(id));
  const indexOf = (id: number) => {
    const source = sources.indexOf(id);
    return source === -1 ? nodes.findIndex((node) => node.id === id) : -1 - source;
  };
  return {
    nodes: nodes.map(({ kind, x, y, level, minimum, scaleAt, ceiling, safe }) => ({
      kind,
      x,
      y,
      ...(level > 1 && { level }),
      ...(minimum > 1 && { minimum }),
      ...(scaleAt !== SCALING.usual && { scaleAt }),
      ...(ceiling > 0 && { ceiling }),
      ...(kind === 'db' && safe !== (sim.level.safe === true) && { safe }),
    })),
    links: [...sim.topology.links.values()].map((l) => [indexOf(l.from), indexOf(l.to)]),
    ...(sim.tapes.size > 0 && {
      tapes: [...sim.tapes.values()].map(({ x, y, from, to }) => ({
        x,
        y,
        from: from.map(indexOf),
        to: to.map(indexOf),
      })),
    }),
  };
}
