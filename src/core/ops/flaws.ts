import { t } from '../shared/i18n';
import type { Insight } from './advisor';
import { COMPONENTS } from './components';
import type { OpsSim } from './sim';
import type { ComponentKind, NodeId, OpsNode } from './types';

/** Flaws that show in the drawing itself: parts that do nothing, and ways around the guards. */

const all = (sim: OpsSim, kind: ComponentKind) => [...sim.nodes].filter((n) => n.kind === kind);
const runsCode = ({ kind }: OpsNode) => COMPONENTS[kind].runsCode === true;

/** Stores that servers must be linked to, or nobody reads them. */
/** Made from what is in the database, and of no use without it. */
const COPIES: readonly ComponentKind[] = ['index', 'graph'];
const READ_BY_SERVERS: readonly ComponentKind[] = ['feeds', 'index', 'warehouse', 'graph'];

/** Parts that are linked, but not enough to be of any use. Requests go around them without a word. */
export function unusedParts(sim: OpsSim): Insight[] {
  const servers = [...sim.nodes].filter(runsCode);
  return [...sim.nodes].flatMap((node) => {
    if (node.kind === 'internet' || !sim.isReachable(node)) return [];
    const flaw = whyUnused(sim, node, servers);
    return flaw ? [{ id: `unused-${node.id}`, severity: 'warning', nodeId: node.id, ...flaw }] : [];
  });
}

function whyUnused(
  { topology, level }: OpsSim,
  node: OpsNode,
  servers: readonly OpsNode[],
): Pick<Insight, 'title' | 'advice'> | null {
  const { id, kind, name } = node;
  if (COPIES.includes(kind) && !topology.primaryOf(node)) {
    return {
      title: t('{name} is empty', { name }),
      advice: t(
        'It only holds a copy, and nothing fills it. Link the database to it, so that each change gets there.',
      ),
    };
  }
  const next = topology.targets(id);
  if (COMPONENTS[kind].role === 'queue' && !next.some((n) => topology.targets(n.id).length > 0)) {
    return {
      title: t('Nobody empties {name}', { name }),
      advice: t(
        'So nothing goes through it. Link it to a worker, and the worker to where the work must end.',
      ),
    };
  }
  if (kind === 'cache' && next.length === 0) {
    return {
      title: t('{name} has no way to the data', { name }),
      advice: level.unlocked.includes('shard')
        ? t(
            'So nobody asks it. Here the cache itself fetches what it does not have yet: link it to the database, or to the shard router if there is one.',
          )
        : t(
            'So nobody asks it. Here the cache itself fetches what it does not have yet: link it to the database.',
          ),
    };
  }
  const isRead = servers.some((server) => topology.hasLink(server.id, id));
  if (READ_BY_SERVERS.includes(kind) && servers.length > 0 && !isRead) {
    return {
      title: t('No server reads from {name}', { name }),
      advice: t('It is filled for nothing. Link the servers to it.'),
    };
  }
  return null;
}

type Guard = 'waf' | 'limiter';

const AROUND: Record<Guard, string> = {
  waf: t(
    'It has a way to your servers that goes around the web firewall. Link that way in to the guards, not to what stands behind them.',
  ),
  limiter: t(
    'It has a way to your servers that goes around the rate limiter. Link that way in to the first guard, not to what stands behind it.',
  ),
};

/** Entrances from which an attack reaches a server without meeting this guard. */
export function sideDoors(sim: OpsSim, guard: Guard): Insight[] {
  if (all(sim, guard).length === 0) return [];
  const getsIn = (id: NodeId): boolean =>
    sim.topology
      .targets(id)
      .some((next) => next.kind !== guard && (runsCode(next) || getsIn(next.id)));
  return sim.sources
    .filter(({ id }) => getsIn(id))
    .map(({ id, name }) => ({
      id: `side-door-${id}`,
      severity: 'critical',
      nodeId: id,
      title: t('Attackers came in through a side door: {name}', { name }),
      advice: AROUND[guard],
    }));
}

/** Servers that tell the database and the warehouse about each sale, one after the other. */
export function dualWrite(sim: OpsSim): Insight[] {
  if (!sim.level.unlocked.includes('log') || all(sim, 'log').length > 0) return [];
  const writer = [...sim.nodes].find((node) => {
    const kinds = sim.topology.targets(node.id).map(({ kind }) => kind);
    return runsCode(node) && kinds.includes('db') && kinds.includes('warehouse');
  });
  if (!writer) return [];
  return [
    {
      id: 'dual-write',
      severity: 'critical',
      nodeId: writer.id,
      title: t('Each sale waited for two stores'),
      advice: t(
        'When one is slow or down, the sale fails with it. Write each sale once, to an event log, and let workers pass it on to both.',
      ),
    },
  ];
}

/** All gateways stood in the zone that lost power, so every phone called the servers. */
export function lostGateways(sim: OpsSim, dark: string): Insight[] {
  const gateways = all(sim, 'gateway');
  if (gateways.length === 0 || gateways.some((gateway) => sim.zoneOf(gateway) !== dark)) return [];
  return [
    {
      id: 'outage',
      severity: 'critical',
      nodeId: gateways[0]!.id,
      title: t('Zone {zone} was dark, and no gateway was left', { zone: dark }),
      advice: t(
        'All the phones called your servers instead. Keep a gateway in each zone, and make each one big enough for everybody.',
      ),
    },
  ];
}
