import { expect, it } from 'vitest';
import { History } from '../../src/core/ops/history';
import { levelById } from '../../src/core/ops/levels';
import { OpsSim } from '../../src/core/ops/sim';

/** The board as the player sees it. */
const board = (sim: OpsSim) => ({
  cash: sim.cash,
  parts: [...sim.nodes].map(({ name, x, y, level }) => `${name} ${x} ${y} ${level}`),
  links: [...sim.topology.links.values()].map(({ from, to }) => `${from} > ${to}`),
});

function start() {
  const sim = new OpsSim(levelById('hug-of-death')!, 1);
  const history = new History(sim);
  history.note();
  return { sim, history };
}

it('goes back one step at a time, with the money, and forth again', () => {
  const { sim, history } = start();
  const states = [board(sim)];
  const act = (change: () => unknown) => {
    change();
    history.note();
    states.push(board(sim));
  };
  const [server] = [...sim.nodes].filter(({ kind }) => kind === 'server');
  act(() => sim.place('lb', 3, 4));
  const lb = [...sim.nodes].at(-1)!.id;
  act(() => sim.link(lb, server!.id));
  act(() => sim.move(lb, 3, 6));
  act(() => sim.upgrade(server!.id));
  act(() => sim.sell(server!.id));

  for (const before of states.slice(0, -1).reverse()) {
    expect(history.undo().ok).toBe(true);
    expect(board(sim)).toEqual(before);
  }
  expect(history.undo().ok).toBe(false);
  for (const after of states.slice(1)) {
    expect(history.redo().ok).toBe(true);
    expect(board(sim)).toEqual(after);
  }
  expect(history.redo().ok).toBe(false);
});

it('forgets what was undone once something else is built, and gives its name away', () => {
  const { sim, history } = start();
  sim.place('server', 5, 7);
  history.undo();
  sim.place('server', 5, 1);
  history.note();
  expect(history.redo().ok).toBe(false);
  expect(board(sim).parts).toContain('app-2 5 1 1');
});

it('does not reach behind a wave', () => {
  const { sim, history } = start();
  const lb = sim.place('lb', 3, 4).id!;
  sim.link(sim.internet.id, lb);
  sim.link(lb, [...sim.nodes].find(({ kind }) => kind === 'server')!.id);
  history.note();
  sim.startWave();
  expect(history.canUndo).toBe(false);
  expect(history.undo()).toMatchObject({ ok: false });
  while (sim.phase === 'wave') sim.step();
  history.note();
  expect(sim.phase).toBe('build');
  expect(history.undo().ok).toBe(false);
});
