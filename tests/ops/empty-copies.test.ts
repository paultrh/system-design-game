import { expect, it } from 'vitest';
import { advise } from '../../src/core/ops/advisor';
import { costliest } from '../../src/core/ops/post-mortem';
import type { NodeId } from '../../src/core/ops/types';
import { run, sandbox } from './sandbox';

it('says that a search index is empty, when no database fills it', () => {
  const sim = sandbox({ spawns: [{ kind: 'search', rate: 8 }] });
  const place = (kind: 'server' | 'db' | 'index', x: number, y: number) =>
    (sim.place(kind, x, y) as { id: NodeId }).id;
  const [server, db, index] = [place('server', 4, 3), place('db', 7, 3), place('index', 7, 1)];
  sim.link(sim.internet.id, server);
  sim.link(server, db);
  sim.link(server, index);
  expect(advise(sim).map(({ title }) => title)).toContain('find-1 is empty');
  run(sim);
  expect(costliest(sim)[0]?.title).toBe('find-1 is empty');

  const fed = sandbox({ spawns: [{ kind: 'search', rate: 8 }] });
  const ids = (['server', 'db', 'index'] as const).map(
    (kind, i) => (fed.place(kind, 4 + i * 2, 3) as { id: NodeId }).id,
  ) as [NodeId, NodeId, NodeId];
  fed.link(fed.internet.id, ids[0]);
  fed.link(ids[0], ids[1]);
  fed.link(ids[0], ids[2]);
  fed.link(ids[1], ids[2]);
  expect(advise(fed).map(({ title }) => title)).not.toContain('find-1 is empty');
});

it('says the same of a graph database, which also holds a copy', () => {
  const sim = sandbox({ spawns: [{ kind: 'suggest', rate: 4 }] });
  const [server, db, graph] = (['server', 'db', 'graph'] as const).map(
    (kind, i) => (sim.place(kind, 4 + i * 2, 3) as { id: NodeId }).id,
  ) as [NodeId, NodeId, NodeId];
  sim.link(sim.internet.id, server);
  sim.link(server, db);
  sim.link(server, graph);
  expect(advise(sim).map(({ title }) => title)).toContain('grph-1 is empty');
  sim.link(db, graph);
  expect(advise(sim).map(({ title }) => title)).not.toContain('grph-1 is empty');
});
