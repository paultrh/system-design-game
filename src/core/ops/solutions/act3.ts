import type { Solution } from '../solution';

export const act3: Readonly<Record<string, Solution>> = {
  'works-on-my-machine': {
    answer:
      'How long each one stays. You cannot stop every bug, but monitoring finds them within seconds, and a healthy fleet carries on without the broken server.',
    why: [
      'Monitoring comes before anything else, close to all the servers: it finds bugs and rolls them back faster than you can click.',
      'Two more servers. Each bad deploy takes some away for a moment, and the others must have room for their visitors.',
      'The same again, twice, and a bigger database for the busiest day. Spare room is what turns a bug into a detail.',
    ],
    prebuilt: ['lb', 's1', 's2', 's3', 'd'],
    waves: [
      [['place', 'monitor', 7, 4, 'm']],
      [
        ['place', 'server', 8, 3, 's4'],
        ['link', 'lb', 's4'],
        ['link', 's4', 'd'],
        ['place', 'server', 8, 5, 's5'],
        ['link', 'lb', 's5'],
        ['link', 's5', 'd'],
      ],
      [
        ['place', 'server', 8, 1, 's6'],
        ['link', 'lb', 's6'],
        ['link', 's6', 'd'],
        ['place', 'server', 8, 7, 's7'],
        ['link', 'lb', 's7'],
        ['link', 's7', 'd'],
        ['upgrade', 'd'],
      ],
    ],
    tapes: ['lb > s2 s3 s5 s7 @ 6 6'],
  },
  'black-friday': {
    answer:
      'Only to know that it will not be lost. So accept the order, park it in a queue, and store it when the database has time. The rush becomes a line.',
    why: [
      'Servers drop orders in the queue, and a worker brings them to the database at its own pace. Reads still go straight to the database.',
      'The queue takes orders fast, but a server must still receive each one. A third server, in a bigger size, opens the door wider.',
      'A longer line needs a bigger queue. A second worker and a bigger database empty it before the shop closes. A worker without a database that can follow would only move the crowd.',
    ],
    prebuilt: ['lb', 's1', 's2', 'd'],
    waves: [
      [
        ['place', 'queue', 10, 6, 'q'],
        ['link', 's1', 'q'],
        ['link', 's2', 'q'],
        ['place', 'worker', 13, 6, 'w'],
        ['link', 'q', 'w'],
        ['link', 'w', 'd'],
      ],
      [
        ['place', 'server', 7, 6, 's3'],
        ['link', 'lb', 's3'],
        ['link', 's3', 'q'],
        ['link', 's3', 'd'],
        ['upgrade', 's3'],
      ],
      [
        ['place', 'worker', 13, 7, 'w2'],
        ['link', 'q', 'w2'],
        ['link', 'w2', 'd'],
        ['upgrade', 'q'],
        ['upgrade', 'd'],
      ],
    ],
    tapes: ['s3 s1 s2 > q d @ 8 5', 'w2 w > d @ 14 6'],
  },
  'surge-pricing': {
    answer:
      'Before you need it. A group that grows at 75% load still has a quarter of its places left while the next servers start.',
    why: [
      'The server becomes a group, in the same place and with the same links. At 4 a.m. it is still one server, and in the evening it is several.',
      'A second group. Two groups start new servers side by side, so together they grow twice as fast. You pay for the right to grow, not for idle machines.',
      'At midnight the groups send their whole crowd to what is behind them. The cache takes the reads, but each ride is a write, so the database grows as well.',
    ],
    prebuilt: ['lb', 's1', 'c', 'd'],
    waves: [
      [['evolve', 's1']],
      [
        ['place', 'asg', 8, 5, 'a'],
        ['link', 'lb', 'a'],
        ['link', 'a', 'c'],
        ['link', 'a', 'd'],
      ],
      [['upgrade', 'd']],
    ],
    tapes: ['s1 a > c d @ 10 5'],
  },
  pager: {
    answer:
      'By hand, as long as it takes you to wake up, find the computer and promote the copy. So hand that job over: with a managed database the standby takes over by itself, in seconds here, and you sleep.',
    why: [
      'The copy was there, but nobody was linked to it. The database feeds it, the servers can reach it, and when the primary goes dark you promote it.',
      'The provider offers its managed database, and the ledger moves into the lane. The replica stays: it shares the reads, which the standby does not do.',
      'Failover is no longer your job, but the size still is. With three times as many transfers, the managed database grows. Its active half is in zone B since last night, so the power cuts in zone A do not touch it.',
    ],
    prebuilt: ['lb', 's', 'd', 'r'],
    waves: [
      [
        ['link', 'd', 'r'],
        ['link', 's', 'r'],
      ],
      [['evolve', 'd']],
      [['upgrade', 'd']],
    ],
  },
};
