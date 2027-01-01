import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const keyValueStore: Interview = {
  id: 'key-value-store',
  title: 'Design a key-value store',
  company: 'As in the Dynamo paper',
  act: 8,
  concepts: ['Consistent hashing', 'Quorums', 'CAP in practice', 'Repairing copies'],
  practice: ['right-drawer', 'shard-happens', 'lights-out'],
  prompt:
    'Design a store with two operations: save a value under a key, and get it back. It must hold more than one machine can, and survive losing machines.',
  picks: 4,
  questions: [
    key(
      'size',
      'How much data, and how many requests?',
      '100 TB, and one million requests per second.',
      'You did not ask about size. It tells you how many machines there are, and so how often one fails.',
    ),
    key(
      'partition',
      'When machines cannot talk to each other, do we answer or refuse?',
      'Answer. It holds shopping baskets: an old basket is better than an error.',
      'You did not ask what to do when the network splits. This is the CAP choice, and it shapes everything.',
    ),
    key(
      'fresh',
      'Must a read always see the latest write?',
      'Usually, but let each application choose.',
      'You did not ask how consistent reads must be. That is what quorums let you tune.',
    ),
    key(
      'failures',
      'How many machines may we lose without losing data?',
      'Two at the same time, even in different racks.',
      'You did not ask about failures. It decides how many copies you keep.',
    ),
    useful('value', 'How large are the values?', 'Less than 10 KB.'),
    useful('range', 'Do we need to read keys in order?', 'No. Always one exact key.'),
    useful('grow', 'How often do we add machines?', 'Every month, without stopping.'),
    wasted('sql', 'Do we support SQL?', 'Two operations. That was the good news.'),
    wasted('name', 'What do we call it?', 'Something with a large animal on the logo.'),
    wasted('gpu', 'Can it use graphics cards?', 'Impressive. No.'),
  ],
  estimates: [
    {
      id: 'nodes',
      prompt:
        '100 TB of data, 3 copies of each value, and 4 TB per machine. How many machines do you need?',
      blindPrompt: {
        without: 'size',
        prompt:
          'You did not ask about size. It is 100 TB. With 3 copies and 4 TB per machine, how many machines?',
      },
      unit: 'machines',
      answer: 75,
      working:
        'Machines: 100 TB × 3 ÷ 4 TB = 75, before any spare room. With so many, one of them is often broken.',
    },
    {
      id: 'load',
      prompt:
        'One million requests per second, half reads and half writes. A read asks 2 machines, a write goes to 3. How many requests does each of the 75 machines handle per second?',
      unit: 'requests per second',
      answer: 33_000,
      working: 'Load: 1 million × 2.5 ÷ 75 ≈ 33,000 per second for each machine.',
    },
    {
      id: 'rebuild',
      prompt:
        'A machine dies. Its 4 TB are copied to one new machine at 100 MB per second. How many hours does it take?',
      unit: 'hours',
      answer: 11,
      working:
        'Rebuild: 4 million MB ÷ 100 = 40,000 seconds, about 11 hours. If 50 machines each take a part, it takes minutes.',
    },
  ],
  decisions: [
    {
      id: 'partition',
      question: 'How do you decide which machine holds a key?',
      options: [
        strong(
          'ring',
          'Consistent hashing, with many small parts per machine',
          'Good. Adding one machine moves only its share of the keys, taken a little from everybody.',
        ),
        weak(
          'modulo',
          'The hash of the key, modulo the number of machines, which is always balanced',
          'Going from 75 to 76 machines changes the place of nearly every key. You would move nearly all the data for one machine.',
        ),
        fair(
          'range',
          'Ranges of keys in alphabetical order',
          'Right when you read keys in order. Here nobody does, and popular ranges become hot spots.',
        ),
      ],
    },
    {
      id: 'copies',
      question: 'You keep 3 copies. When do you tell the writer that it is saved?',
      options: [
        strong(
          'quorum',
          'When 2 of the 3 have it, and reads also ask 2',
          'Right for normal days: the two groups share a machine, so reads find the latest confirmed write. During a split, other machines must stand in to keep answering, and a read may then be old. This is a sloppy quorum. One risk remains: if both machines that confirmed die at once, a write from a moment ago is lost.',
        ),
        fair(
          'one',
          'When 1 has it, and the others follow in the background',
          'The fastest. If that machine dies in the next second, you confirmed something that no longer exists.',
        ),
        weak(
          'all',
          'When all 3 have it, so that every later read finds the new value',
          'The most careful, so one broken machine stops all writes to its keys. With 75 machines, that is most days.',
        ),
      ],
    },
    {
      id: 'conflict',
      question: 'During a network split, two sides changed the same basket. Which one do you keep?',
      options: [
        strong(
          'both',
          'Both, marked with version vectors, and the application merges them',
          'Good for a basket: keep all the items. Version vectors tell real conflicts from old values. A removed item may come back, which is the known price.',
        ),
        fair(
          'last',
          'The one with the latest time, according to the machines’ clocks',
          'Simple, and many stores do it. Clocks differ, so sometimes a newer change disappears without a trace.',
        ),
        weak(
          'first',
          'The one that reaches a majority again first',
          'That depends on which cable was repaired first. It is a coin toss with extra steps.',
        ),
      ],
    },
    {
      id: 'disk',
      question: 'How does each machine write to its disk?',
      options: [
        strong(
          'lsm',
          'Append to a log, sort in memory, then write sorted files and merge them later',
          'A log-structured tree: writes are always sequential. Reads may check several files, so each has a Bloom filter.',
        ),
        fair(
          'btree',
          'Update a B-tree in place, after writing to a log',
          'Excellent for reads, and most relational databases do it. Many small writes cost more.',
        ),
        weak(
          'files',
          'One file for each key, in folders named after the start of its hash',
          'File systems slow down with billions of tiny files, and each takes 4 KB for a 100-byte value.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'What does get(key) return besides the value?',
    options: [
      {
        id: 'version',
        label: 'A version, which the client sends back with its next put',
        verdict: 'strong',
        reply:
          'The store can then tell an update from a conflict, and never loses a change in silence.',
      },
      {
        id: 'time',
        label: 'The time of the last write',
        verdict: 'fair',
        reply:
          'Good for people and for caches. It cannot tell you whether two writes knew about each other.',
      },
      {
        id: 'nothing',
        label: 'Nothing. The value is all the client needs',
        verdict: 'weak',
        reply:
          'Two clients read, both change, both write, and one change disappears without a trace.',
      },
    ],
  },
  trace: {
    prompt: 'A client saves a value, with 3 copies and a quorum of 2.',
    steps: [
      'Any machine receives the request and becomes its coordinator',
      'The hash of the key points to a place on the ring',
      'The value goes to the three machines that follow it',
      'Each one adds it to a log on disk, then to memory',
      'Two of them confirm, and the client gets its answer',
      'The third one catches up, or is repaired later',
    ],
  },
  promises: [
    { when: ['partition', 'ring'], part: 'shard' },
    { when: ['copies', 'quorum'], part: 'replica' },
  ],
  loadTest: {
    cash: 1600,
    errorBudget: 100,
    copiesLag: true,
    sizedBy: 'nodes',
    revealedBy: 'size',
    prebuilt: {
      nodes: [
        { kind: 'shard', x: 11, y: 4 },
        { kind: 'db', x: 14, y: 2 },
        { kind: 'db', x: 14, y: 7 },
      ],
      links: [
        [0, 1],
        [0, 2],
      ],
    },
    waves: [
      {
        name: 'First application',
        forecast: 'One team moves in. Reads and writes in equal parts.',
        duration: 26,
        spawns: [
          { kind: 'read', rate: 6, shape: 'ramp' },
          { kind: 'write', rate: 5, shape: 'ramp' },
        ],
        bonus: 300,
      },
      {
        name: 'All the applications',
        forecast: 'Word spreads. Writes will exceed what two databases can take.',
        duration: 36,
        spawns: [
          { kind: 'read', rate: 9, shape: 'ramp' },
          { kind: 'write', rate: 11, shape: 'ramp' },
        ],
        incidents: [{ at: 16, type: 'split', duration: 6 }],
        bonus: 840,
      },
      {
        name: 'Holiday sales',
        forecast: 'Baskets fill up everywhere. Expect more than one surprise.',
        duration: 48,
        spawns: [
          { kind: 'read', rate: 12, shape: 'ramp' },
          { kind: 'write', rate: 14, shape: 'ramp' },
        ],
        incidents: [
          { at: 8, type: 'split', duration: 8 },
          { at: 30, type: 'zoneOutage', zone: 'A', duration: 10 },
        ],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['copies', 'quorum'],
        because:
          'You want two machines to confirm each write, so your databases start as Safe. They refuse writes when no copy can answer.',
        safe: true,
      },
      {
        when: ['partition', 'modulo'],
        because: 'Each new machine moves nearly all keys. You paid $200 for the extra transfers.',
        cash: -200,
      },
      {
        when: ['copies', 'all'],
        because:
          'Writes wait for every copy. Impatient applications repeat them, and your databases start as Safe.',
        scale: { write: 1.25 },
        safe: true,
      },
      {
        when: ['copies', 'one'],
        because:
          'One machine is enough to confirm a write, so your databases start as Fast. What dies with a machine was already confirmed.',
      },
      {
        when: ['disk', 'files'],
        because: 'Billions of tiny files waste your disks, which costs $120.',
        cash: -120,
      },
    ],
    tips: [
      {
        asked: 'failures',
        wave: 2,
        text: 'Every value needs three machines, with one of them in the other zone, and one still in reach when the zones lose contact.',
      },
    ],
  },
  followUps: [
    deepDive(
      'hint',
      'One of the three machines for a key restarts, and is away for two minutes.',
      'What happens to writes meant for it?',
      [
        strong(
          'neighbour',
          'Another machine keeps them with a note, and hands them over later',
          'Yes. This is hinted handoff: a short absence should not start a large copy.',
        ),
        weak(
          'rebuild',
          'A new machine starts copying its 4 TB at once',
          'It would need hours for an absence of two minutes. Wait before you declare a machine dead.',
        ),
        fair(
          'skip',
          'They are skipped, and repaired when somebody reads the key',
          'Read repair is useful too. But keys that nobody reads stay wrong, and you find out at the next failure.',
        ),
      ],
    ),
    deepDive(
      'compare',
      'Two copies of 4 TB should be the same, and perhaps are not.',
      'How do you find the differences without sending 4 TB?',
      [
        strong(
          'merkle',
          'Compare two trees of hashes, from the top down',
          'Right. If the top matches, you are done after one message. This is a Merkle tree.',
        ),
        weak(
          'scan',
          'Send all keys and values in the background, and compare them',
          'You would copy everything to learn that almost nothing changed.',
        ),
        fair(
          'keys',
          'Send only each key, with a hash of its value instead of the value',
          'Much smaller. It is still billions of entries, each time you check.',
        ),
      ],
    ),
    deepDive(
      'deleted',
      'Somebody deletes a key while one of its copies is unreachable.',
      'That copy comes back with the old value. How do you stop it from returning?',
      [
        strong(
          'tombstone',
          'Write a marker that says “deleted”, and keep it for some days',
          'Good. The marker is newer, so it wins. Remove it only once all copies have surely seen it.',
        ),
        weak(
          'erase',
          'Erase it at once on every machine we can reach, and forget that it existed',
          'The returning copy is the only one that still has this key, so it is copied to the others again. Deleted items come back to life.',
        ),
        fair(
          'refuse',
          'Refuse to delete until all copies are reachable',
          'Correct, but one machine that never returns blocks deletions for good.',
        ),
      ],
    ),
    deepDive(
      'gossip',
      'A machine stops answering. There is no leader in this design.',
      'How do the others learn that it is dead?',
      [
        strong(
          'gossip',
          'Machines exchange what they know with a few others each second',
          'Good. This is a gossip protocol: news reaches everybody in a few rounds, and nothing central can fail.',
        ),
        fair(
          'central',
          'A small central service tracks everybody',
          'Common and easy to reason about. It needs its own copies, because everything now depends on it.',
        ),
        weak(
          'client',
          'Clients report a machine after a timeout',
          'A client with a bad connection would declare the whole store dead.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'A ring without a leader',
      path: ['lb', 'server', 'shard', 'db', 'replica'],
      text: 'Keys are spread on a ring, each stored on three machines in different zones. Reads ask two of the three. Writes go to all three, and two must confirm. Any machine can take any request.',
      when: 'staying available matters more than strict order, as in Dynamo and Cassandra.',
    },
    {
      name: 'A leader for each partition',
      path: ['lb', 'server', 'cache', 'shard', 'db', 'replica'],
      text: 'Each group of keys elects a leader that orders the writes, and copies follow it. If the leader dies, a majority elects another.',
      when: 'applications need the latest value or conditional updates, and accept a short pause.',
    },
  ],
  cost: [3150, 3900],
  pitch:
    'With 75 machines, one is always failing, so I design for that. Consistent hashing with many small parts spreads keys, and adding a machine moves only its share. Each value has three copies in different zones. Writes and reads each need two of them, which normally finds the latest value and tolerates a dead machine. During a split, other machines stand in, so reads may be old. Conflicts are kept and merged by the application, and copies are repaired in the background.',
};
