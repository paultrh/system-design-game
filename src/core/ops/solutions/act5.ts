import type { Solution } from '../solution';

export const act5: Readonly<Record<string, Solution>> = {
  'right-drawer': {
    answer:
      'For a cart, only its number. So it belongs in a key-value store, which does nothing else, and does it very fast. An order needs totals, stock and payment to agree, and that is the work of a database.',
    why: [
      'Servers now have two places to ask. Carts go to the key-value store, and the database keeps the orders to itself.',
      'A second store takes half of the carts. The two are linked, so each has a copy of the other half.',
      'More shoppers need more servers. A bigger size lets the group grow further, and the two stores have room left.',
    ],
    prebuilt: ['lb', 'a', 'd'],
    waves: [
      [
        ['place', 'keyval', 12, 1, 'kv'],
        ['link', 'a', 'kv'],
      ],
      [
        ['place', 'keyval', 12, 3, 'kv2'],
        ['link', 'a', 'kv2'],
        ['link', 'kv', 'kv2'],
      ],
      [['upgrade', 'a']],
    ],
  },
  'did-you-mean': {
    answer:
      'No, you open the index at the back. A search index lists the pages for each word, so a search reads a few lines instead of every recipe.',
    why: [
      'The database feeds the index, and the servers search in it. The database stays the truth: if the index is lost, it can be built again.',
      'Nothing to add. Searches no longer read the whole database, so it has time for everything else.',
      'A bigger index for more searches, and a cache for the recipes that everybody opens. Two kinds of reads, and a different shortcut for each.',
    ],
    prebuilt: ['lb', 'a', 'd'],
    waves: [
      [
        ['place', 'index', 12, 2, 'i'],
        ['link', 'd', 'i'],
        ['link', 'a', 'i'],
      ],
      [],
      [
        ['place', 'cache', 9, 5, 'c'],
        ['link', 'a', 'c'],
        ['link', 'c', 'd'],
        ['upgrade', 'i'],
      ],
    ],
  },
  'home-timeline': {
    answer:
      'When the post is written. That happens once, while the timeline is opened hundreds of times. So workers put each post in the lists of its followers in advance, and opening the app is one quick look.',
    why: [
      'A new post goes to a queue. A worker stores it in the database, then adds it to every follower’s list. Servers read the finished lists.',
      'Nothing to add. Reading is cheap now, even in the evening.',
      'More posts mean more lists to fill, so a second worker helps. If it is late, a post appears some seconds later, and nobody gets an error.',
    ],
    prebuilt: ['lb', 'a', 'd'],
    waves: [
      [
        ['place', 'queue', 9, 6, 'q'],
        ['link', 'a', 'q'],
        ['place', 'worker', 12, 6, 'w'],
        ['link', 'q', 'w'],
        ['link', 'w', 'd'],
        ['place', 'feeds', 11, 3, 'f'],
        ['link', 'w', 'f'],
        ['link', 'a', 'f'],
      ],
      [],
      [
        ['place', 'worker', 12, 7, 'w2'],
        ['link', 'q', 'w2'],
        ['link', 'w2', 'd'],
        ['link', 'w2', 'f'],
      ],
    ],
    tapes: ['w2 w > d f @ 13 6', 'a > d f @ 11 2'],
  },
  typing: {
    answer:
      'A whole place on the server, for hours. And no: a silent phone only needs somebody to hold the line. A connection gateway holds many of them, and wakes the rest of the system when there is something to say.',
    why: [
      'The gateway holds the open lines, and the servers are free for real work. Messages go through a queue to a worker, which stores them.',
      'A second gateway, a second queue and a second worker, in the other zone. The two queues are linked, so that each message is in both. If one gateway dies, its phones call the other one.',
      'At midnight the busiest zone fails, and that can be either of them. One gateway then has to hold every phone, so both grow. The servers, the queue and the workers grow with them. The design was right, and only the numbers changed.',
    ],
    prebuilt: ['lb', 'a', 'd', 'r'],
    waves: [
      [
        ['place', 'gateway', 7, 2, 'g1'],
        ['link', 'lb', 'g1'],
        ['place', 'queue', 10, 2, 'q'],
        ['link', 'g1', 'q'],
        ['place', 'worker', 12, 2, 'w1'],
        ['link', 'q', 'w1'],
        ['link', 'w1', 'd'],
        ['link', 'w1', 'r'],
      ],
      [
        ['place', 'gateway', 7, 7, 'g2'],
        ['link', 'lb', 'g2'],
        ['link', 'g2', 'q'],
        ['place', 'queue', 10, 7, 'q2'],
        ['link', 'q', 'q2'],
        ['link', 'q2', 'w1'],
        ['link', 'g2', 'q2'],
        ['link', 'g1', 'q2'],
        ['place', 'worker', 12, 7, 'w2'],
        ['link', 'q', 'w2'],
        ['link', 'q2', 'w2'],
        ['link', 'w2', 'd'],
        ['link', 'w2', 'r'],
      ],
      [
        ['upgrade', 'q'],
        ['upgrade', 'q2'],
        ['upgrade', 'a'],
        ['upgrade', 'g1'],
        ['upgrade', 'g2'],
        ['upgrade', 'w1'],
        ['upgrade', 'w2'],
      ],
    ],
    tapes: ['a w1 w2 > d r @ 12 4'],
  },
  dashboard: {
    answer:
      'Then the two disagree, and nobody notices. So the server writes each sale once, in an event log. The database and the warehouse both read that log, each at its own pace.',
    why: [
      'The worker brings each event to the database for the shop, and to the warehouse for the charts. Servers ask the warehouse for reports, so a chart no longer slows a sale.',
      'The log gets a twin, linked to the same workers: when one dies, the other goes on from the same bookmark. A second worker reads along. Each event is still handled once for each store.',
      'More sales, so the workers grow, and a third one only feeds the warehouse. If they fall behind, the log keeps the events until they are done.',
    ],
    prebuilt: ['lb', 'a', 'd'],
    waves: [
      [
        ['place', 'log', 10, 5, 'log'],
        ['link', 'a', 'log'],
        ['place', 'worker', 12, 5, 'w'],
        ['link', 'log', 'w'],
        ['link', 'w', 'd'],
        ['place', 'warehouse', 14, 7, 'dw'],
        ['link', 'w', 'dw'],
        ['link', 'a', 'dw'],
      ],
      [
        ['place', 'log', 10, 7, 'log2'],
        ['link', 'a', 'log2'],
        ['link', 'log', 'log2'],
        ['link', 'log2', 'w'],
        ['place', 'worker', 12, 7, 'w2'],
        ['link', 'log', 'w2'],
        ['link', 'log2', 'w2'],
        ['link', 'w2', 'dw'],
        ['link', 'w2', 'd'],
      ],
      [
        ['upgrade', 'w'],
        ['upgrade', 'w2'],
        ['place', 'worker', 12, 8, 'w3'],
        ['link', 'log', 'w3'],
        ['link', 'log2', 'w3'],
        ['link', 'w3', 'dw'],
      ],
    ],
    tapes: ['a w > dw d @ 13 4', 'log > w2 w3 @ 11 7'],
  },
  'upload-complete': {
    answer:
      'Not at all: the server says thank you, and the conversion happens later, behind a queue. The viewer in Asia gets the result from a CDN in Asia.',
    why: [
      'Raw videos go to storage, and a job goes to the queue. The transcoder takes it when it is free, and puts the result back in storage. Europe and Asia each get a CDN of their own, which keeps the result close to the viewers.',
      'A second transcoder halves the wait. And a second file server is linked to the first, to the servers, the CDNs and the transcoders: when one dies, every video is still there.',
      'Nothing to add. More uploads arrive at once, and they may wait in the queue, which is what it is for.',
    ],
    prebuilt: ['cdn', 'lb', 'a', 'd', 'st'],
    waves: [
      [
        ['link', 'a', 'st'],
        ['place', 'queue', 11, 3, 'q'],
        ['link', 'a', 'q'],
        ['place', 'transcoder', 13, 2, 't1'],
        ['link', 'q', 't1'],
        ['link', 't1', 'st'],
        ['place', 'cdn', 3, 8, 'asia'],
        ['link', 'www3', 'asia'],
        ['link', 'asia', 'st'],
        ['link', 'asia', 'lb'],
        ['place', 'cdn', 3, 1, 'europe'],
        ['link', 'www2', 'europe'],
        ['link', 'europe', 'st'],
        ['link', 'europe', 'lb'],
      ],
      [
        ['place', 'transcoder', 13, 4, 't2'],
        ['link', 'q', 't2'],
        ['link', 't2', 'st'],
        ['place', 'storage', 7, 2, 'st2'],
        ['link', 'st', 'st2'],
        ['link', 'a', 'st2'],
        ['link', 't1', 'st2'],
        ['link', 't2', 'st2'],
        ['link', 'cdn', 'st2'],
        ['link', 'asia', 'st2'],
        ['link', 'europe', 'st2'],
      ],
      [],
    ],
    tapes: ['t1 t2 > st @ 13 3', 'cdn asia europe > lb st @ 5 4'],
  },
};
