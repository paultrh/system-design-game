import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const distributedCache: Interview = {
  id: 'distributed-cache',
  title: 'Design a distributed cache',
  company: 'As in Redis and Memcached',
  act: 6,
  concepts: ['Expiry and eviction', 'Invalidation', 'Stampedes', 'Losing a machine'],
  practice: ['read-heavy', 'hot-key'],
  prompt:
    'Our database is drowning in reads. Design a cache in front of it, spread over several machines, that every application in the company can use.',
  picks: 4,
  questions: [
    key(
      'traffic',
      'How many reads, and how many writes?',
      '500,000 reads per second, and 5,000 writes.',
      'You did not ask about traffic. It tells you what reaches the database when the cache does not answer.',
    ),
    key(
      'stale',
      'How old may an answer be?',
      'A minute is fine for most things. After a change, people should see it within a second or so.',
      'You did not ask how old an answer may be. Everything about expiry and invalidation follows from it.',
    ),
    key(
      'loss',
      'What may happen when a cache machine dies?',
      'It may get slower. It must not take the database down.',
      'You did not ask what happens when a cache machine dies. Its reads all go to the database at once.',
    ),
    key(
      'popular',
      'Are some keys much more popular than others?',
      'Yes. On some days, one key gets a tenth of all reads.',
      'You did not ask about popular keys. One key lives on one machine, however many machines you have.',
    ),
    useful('value', 'How large are the values?', 'About 1 KB. Never more than 1 MB.'),
    useful('memory', 'How much data is popular?', 'About 200 GB, out of 10 TB.'),
    useful(
      'durable',
      'Is it the only place where some data lives?',
      'No. The database has it all.',
    ),
    wasted('colour', 'Will there be a button to empty it?', 'Somebody would press it.'),
    wasted(
      'disk',
      'Which brand of memory do we buy?',
      'The kind that forgets when it loses power.',
    ),
    wasted(
      'ai',
      'Could it guess what people will read?',
      'It could. Let us start with what they did read.',
    ),
  ],
  estimates: [
    {
      id: 'machines',
      prompt:
        '200 GB of popular data, kept twice, on machines with 50 GB of usable memory. How many machines do you need?',
      unit: 'machines',
      answer: 8,
      working: 'Machines: 200 GB × 2 ÷ 50 GB = 8. Popular data is small, which is why caches work.',
    },
    {
      id: 'misses',
      prompt:
        'Of 500,000 reads per second, the cache answers 98%. How many reads per second reach the database?',
      blindPrompt: {
        without: 'traffic',
        prompt:
          'You did not ask about traffic. It is 500,000 reads per second, and the cache answers 98%. How many reach the database?',
      },
      unit: 'reads per second',
      answer: 10_000,
      working: 'Misses: 500,000 × 2% = 10,000 per second. The database only ever sees the misses.',
    },
    {
      id: 'drop',
      prompt:
        'The hit rate falls from 98% to 90%. By how many times do the database reads multiply?',
      unit: 'times',
      answer: 5,
      exact: true,
      working:
        'Misses go from 2% to 10%: 5 times as many. A small change in hit rate is a large change for the database.',
    },
  ],
  decisions: [
    {
      id: 'partition',
      question: 'How does a client know which cache machine has a key?',
      options: [
        strong(
          'ring',
          'Consistent hashing on the key',
          'Good. When a machine comes or goes, only its share of the keys moves. The rest stays warm.',
        ),
        weak(
          'modulo',
          'The hash of the key, modulo the number of machines, which needs no coordination at all',
          'Add one machine and nearly every key belongs to another machine, which does not have it yet. Your cache is empty at the worst moment.',
        ),
        fair(
          'directory',
          'A small service that remembers where each key is, and that clients ask first',
          'Very flexible. But each read now takes two trips, and the directory must never be down.',
        ),
      ],
    },
    {
      id: 'change',
      question: 'An application changes a value in the database. What happens to the cached one?',
      options: [
        strong(
          'delete',
          'Delete it after the write. The next read loads the new value, and an expiry time catches what was missed',
          'The usual answer. Deleting twice does no harm, and the expiry limits how long a mistake can live.',
        ),
        fair(
          'update',
          'Write the new value to the cache as well',
          'Reads stay fast after a change. But two writers can finish in a different order in each place, and then the cache is wrong until it expires.',
        ),
        weak(
          'back',
          'Write to the cache first, and to the database a little later',
          'Fast, and some systems accept it for counters. Here, a cache machine that dies takes confirmed changes with it.',
        ),
      ],
    },
    {
      id: 'expired',
      question:
        'The most popular key expires. Thousands of requests miss it at the same moment. What do they do?',
      options: [
        strong(
          'one',
          'One of them loads it, and the others wait or take the old value',
          'Right. The database sees one query instead of thousands. This is often called request coalescing.',
        ),
        weak(
          'all',
          'They all ask the database, which is the only one with the right answer',
          'It gives the same right answer several thousand times, and then it falls over. This is a cache stampede.',
        ),
        fair(
          'early',
          'It should not come to that: reload popular keys in the background before they expire',
          'A good addition. It does not help when the key is deleted after a change, or when its machine dies.',
        ),
      ],
    },
    {
      id: 'full',
      question: 'Memory is full, and a new value arrives. What do you do?',
      options: [
        fair(
          'oldest',
          'Remove the value that was stored first, whatever its use',
          'Simple and cheap. But the first value stored may well be the one that everybody reads.',
        ),
        strong(
          'lru',
          'Remove the value that nobody has read for the longest time',
          'Least recently used, a sensible default. If a nightly job reads everything once, count how often values are read as well.',
        ),
        weak(
          'refuse',
          'Refuse the new value until others expire, so that nothing useful is lost',
          'The cache then holds what was popular when it filled up. Today’s news is never in it.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'What does an application send when it stores a value?',
    options: [
      {
        id: 'forever',
        label: 'The key and the value. It stays until somebody deletes it',
        verdict: 'weak',
        reply: 'One forgotten delete, and a wrong value may stay for months. Always set a limit.',
      },
      {
        id: 'ttl',
        label: 'The key, the value and how long it may live',
        verdict: 'strong',
        reply:
          'Only the application knows how old its data may be. Add a little randomness, so that keys stored together do not expire together.',
      },
      {
        id: 'global',
        label: 'The key and the value. The cache keeps everything for one minute',
        verdict: 'fair',
        reply:
          'Safe and simple. But a list of countries is reloaded every minute, and prices may still be too old.',
      },
    ],
  },
  trace: {
    prompt: 'An application reads a value that is not in the cache yet.',
    steps: [
      'The client hashes the key and picks a cache machine',
      'The cache machine looks in its memory and finds nothing',
      'One request asks the database, and the others wait',
      'The value is stored in the cache, with an expiry time',
      'Everybody who waited gets the value',
      'The next reader gets it from memory',
    ],
  },
  promises: [{ when: ['partition', 'ring'], part: 'cache' }],
  loadTest: {
    cash: 900,
    errorBudget: 100,
    sizedBy: 'machines',
    revealedBy: 'traffic',
    waves: [
      {
        name: 'First application',
        forecast: 'One team tries it. Many reads, few writes.',
        duration: 26,
        spawns: [
          { kind: 'read', rate: 16, shape: 'ramp' },
          { kind: 'write', rate: 1.5 },
        ],
        bonus: 480,
      },
      {
        name: 'Everybody wants one',
        forecast: 'All teams move in, and machines are only machines. One of them will die.',
        duration: 38,
        spawns: [
          { kind: 'read', rate: 34, shape: 'ramp', hot: 0.1 },
          { kind: 'write', rate: 2 },
        ],
        incidents: [{ at: 24, type: 'crash', target: 'cache' }],
        bonus: 1010,
      },
      {
        name: 'The front page',
        forecast:
          'One story gets a large share of all reads, and something bigger than a machine fails.',
        duration: 48,
        spawns: [
          { kind: 'read', rate: 44, shape: 'ramp', hot: 0.3 },
          { kind: 'write', rate: 3 },
        ],
        incidents: [
          { at: 12, type: 'crash', target: 'cache' },
          { at: 28, type: 'zoneOutage', zone: 'A', duration: 10 },
        ],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['partition', 'modulo'],
        because:
          'You added a cache machine in the second phase, and nearly every key changed place. For a few seconds, reads find nothing.',
        add: [[1, { kind: 'read', rate: 14, from: 12, to: 18, cold: 1 }]],
      },
      {
        when: ['expired', 'all'],
        because:
          'When a popular key expires, everybody asks the database at once. Expect bursts of reads that no cache answers.',
        add: [
          [1, { kind: 'read', rate: 14, from: 8, to: 11, cold: 1 }],
          [2, { kind: 'read', rate: 16, from: 20, to: 23, cold: 1 }],
        ],
      },
      {
        when: ['change', 'back'],
        because:
          'A cache machine died with changes that were never written to the database. Putting them back by hand costs $150.',
        cash: -150,
      },
      {
        when: ['full', 'refuse'],
        because: 'A full cache refuses new values, so more reads go through to the database.',
        add: [[2, { kind: 'read', rate: 5, cold: 1 }]],
      },
    ],
    tips: [
      {
        asked: 'loss',
        wave: 1,
        text: 'With a single cache, that machine is the cache. Keep a second one warm, in the other zone.',
      },
    ],
  },
  followUps: [
    deepDive(
      'dead',
      'One of your eight cache machines dies at the busiest hour.',
      'What protects the database?',
      [
        strong(
          'copy',
          'A copy of its keys on another machine, and a limit on how many reads the database accepts at once',
          'Good. The copy takes over while it is warm. If that fails too, the limit keeps the database alive while the cache fills up.',
        ),
        fair(
          'spare',
          'An empty spare machine that takes its place',
          'You need one anyway. But it starts cold, and without a copy of its keys, an eighth of all reads goes to the database.',
        ),
        weak(
          'longer',
          'Longer expiry times on all machines, so that values stay available when one is lost',
          'They stay available on the machines that are still there. The lost ones were in memory, and memory is gone.',
        ),
      ],
    ),
    deepDive(
      'popular',
      'One key gets a tenth of all reads. The machine that holds it is at its limit, and the others are bored.',
      'What do you do?',
      [
        weak(
          'more',
          'Add machines to the ring until the load per machine is low enough',
          'The other keys spread out. This one still lives on a single machine, which stays at its limit.',
        ),
        strong(
          'near',
          'Keep it for a second in the memory of each application server',
          'Good. A hundred servers then ask once per second each. Copies of the key on several cache machines work too.',
        ),
        fair(
          'big',
          'Move it to a larger machine of its own',
          'It buys time, if you can see it coming. Next week it is another key.',
        ),
      ],
    ),
    deepDive(
      'absent',
      'A script asks for millions of keys that do not exist.',
      'The cache never has them, so each request reaches the database. How do you stop that?',
      [
        fair(
          'limit',
          'Limit the number of requests per client',
          'Do it. But a broken application that asks politely from many machines passes under the limit.',
        ),
        strong(
          'remember',
          'Remember “does not exist” too, for a short time',
          'Right, if keys repeat. If they are all different, a Bloom filter of existing keys can say no without the database.',
        ),
        weak(
          'load',
          'Load the complete database into the cache, so that a missing key is really missing',
          'That is 10 TB of memory to answer “no”. You would have a second database, without the durability.',
        ),
      ],
    ),
    deepDive(
      'race',
      'A reader misses and loads the old value. Before it stores it, a writer changes the database and deletes the key. Then the reader stores the old value.',
      'The cache is now wrong. What do you do about it?',
      [
        strong(
          'version',
          'Let the cache refuse a value that was loaded before the last delete',
          'Good. The cache hands out a token with each miss, and a delete cancels it. Some call this a lease.',
        ),
        fair(
          'expiry',
          'Accept it: it is rare, and a short expiry time repairs it',
          'Honest, and often enough. Say how long the value may be wrong, and ask whether that is fine for prices.',
        ),
        weak(
          'before',
          'Delete the key before writing to the database, so that readers cannot find the old value',
          'This makes it worse. A reader now has the whole duration of the write to load the old value and store it.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'A cache beside the database',
      path: ['lb', 'server', 'cache', 'db', 'replica'],
      text: 'Applications ask the cache first, load what is missing from the database, and store it with an expiry time. After a write, they delete the key. Keys are spread by consistent hashing, with a copy in the other zone.',
      when: 'reads far outnumber writes, and an answer may be a little old. Start here.',
    },
    {
      name: 'Two layers of cache',
      path: ['lb', 'server', 'cache', 'shard', 'db', 'replica'],
      text: 'Each application server also keeps the few most popular values in its own memory for a second. The shared cache behind it holds the rest, and the database is split once misses alone are too many for it.',
      when: 'a few keys are so popular that one cache machine cannot serve them.',
    },
  ],
  cost: [2950, 3700],
  pitch:
    'The popular data is about 200 GB, so kept twice it fits in the memory of eight machines. Consistent hashing spreads the keys, and losing a machine moves only its share. Applications ask the cache first, and delete a key after changing it, and an expiry time limits any mistake. When a popular key is missing, one request loads it while the others wait. The real danger is the database: it only survives because the cache answers 98%, so I keep a warm copy and limit what gets through.',
};
