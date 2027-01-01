import type { Solution } from '../solution';

export const act6: Readonly<Record<string, Solution>> = {
  'no-two-alike': {
    answer:
      'No. They only have to be found by their number, and shown as a whole. So each one can be a document with fields of its own. Orders all look alike, and stay in a table.',
    why: [
      'Servers save products in the document store and read them there. The database keeps the orders, and gets its evenings back.',
      'More visitors, so the group may grow further. The document store hardly notices them.',
      'The biggest group for the crowd. One small document store is still enough: one read for each page, whatever the product is.',
    ],
    prebuilt: ['lb', 'a', 'd'],
    waves: [
      [
        ['place', 'document', 12, 1, 'doc'],
        ['link', 'a', 'doc'],
      ],
      [['upgrade', 'a']],
      [['upgrade', 'a']],
    ],
  },
  'people-you-know': {
    answer:
      'Two hundred times and once more, for one visitor. A graph database looks you up once, then follows links that lead straight to the next person.',
    why: [
      'The database tells the graph about each new friendship, and servers ask the graph for suggestions. The database stays the truth.',
      'More visitors, so the group may grow further.',
      'A second graph, since one of them will die. The database feeds both, so either can answer alone.',
    ],
    prebuilt: ['lb', 'a', 'd'],
    waves: [
      [
        ['place', 'graph', 12, 2, 'g'],
        ['link', 'd', 'g'],
        ['link', 'a', 'g'],
      ],
      [['upgrade', 'a']],
      [
        ['place', 'graph', 12, 8, 'g2'],
        ['link', 'd', 'g2'],
        ['link', 'a', 'g2'],
      ],
    ],
  },
  'every-second': {
    answer:
      'One that sorts by time. A time-series database writes each measurement next to the one before, so an hour is one piece on the disk.',
    why: [
      'Servers send measurements to the time-series database, and ask it for the charts. Both, or the charts would look in the wrong place.',
      'More turbines, so the group may grow further. The new store takes a measurement in no time.',
      'Seven servers stay ready. While the line is cut there is nothing to do, and a group left alone would keep one server for the flood that follows.',
    ],
    prebuilt: ['lb', 'a', 'd'],
    waves: [
      [
        ['place', 'timeseries', 12, 1, 'ts'],
        ['link', 'a', 'ts'],
      ],
      [['upgrade', 'a']],
      [['scale', 'a', 7]],
    ],
  },
  'one-drawer-each': {
    answer:
      'Heartbeats, sessions and friends grow until everybody notices. Orders belong in SQL anyway. And if a page about shoes took a second longer, nobody would write to you.',
    why: [
      'Nothing to add. Twelve runners fit in one small database, whatever they ask.',
      'Heartbeats are the first to hurt. They never stop, and charts read them by the hour, so they move to a time-series database.',
      'Sessions are found by their key, and friends by following links. Each gets the store that was made for it.',
      'The biggest group for the big day. The smallest database is enough, now that it only keeps what belongs there. The shoes are still in it, and nobody has noticed.',
    ],
    prebuilt: ['lb', 'a', 'd'],
    waves: [
      [],
      [
        ['place', 'timeseries', 12, 1, 'ts'],
        ['link', 'a', 'ts'],
        ['upgrade', 'a'],
      ],
      [
        ['place', 'keyval', 9, 1, 'kv'],
        ['link', 'a', 'kv'],
        ['place', 'graph', 12, 7, 'g'],
        ['link', 'a', 'g'],
        ['link', 'd', 'g'],
      ],
      [['upgrade', 'a']],
    ],
  },
};
