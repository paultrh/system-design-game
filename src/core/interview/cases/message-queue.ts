import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const messageQueue: Interview = {
  id: 'message-queue',
  title: 'Design a message queue',
  company: 'As asked about Kafka',
  act: 6,
  concepts: ['Append-only logs', 'Partitions and order', 'Acknowledgements', 'Consumer offsets'],
  practice: ['black-friday', 'dashboard', 'lights-out', 'shard-happens'],
  prompt:
    'Services should talk to each other without waiting for each other. Producers send messages, and several consumers read them, each at its own speed. Design the queue itself.',
  picks: 4,
  questions: [
    key(
      'volume',
      'How many messages, and how large?',
      'One million per second at peak, 1 KB each.',
      'You did not ask about volume. One machine can do a lot with a log, but not this much.',
    ),
    key(
      'order',
      'Must messages stay in order?',
      'For the same customer, yes. Between customers, it does not matter.',
      'You did not ask about order. Order for everybody and speed do not go together.',
    ),
    key(
      'keep',
      'What happens to a message after it was read?',
      'Keep it for a week. Other teams read it later, or read it again.',
      'You did not ask how long messages stay. If they stay, this is a log rather than a classic queue.',
    ),
    key(
      'loss',
      'May we lose a message?',
      'Payments never. Page views, a few. Let the producer choose.',
      'You did not ask about loss. It decides when you tell the producer “I have it”.',
    ),
    useful('readers', 'How many consumers read the same messages?', 'Often five or six teams.'),
    useful('delay', 'How fast must messages arrive?', 'Well below a second.'),
    wasted('kafka', 'Can we just use Kafka?', 'In real life, please do. Today you build it.'),
    wasted('size', 'Can a message be a video?', 'No. Send the address of the video.'),
    wasted('name', 'Who names the queues?', 'Whoever comes first. It is a sad story.'),
  ],
  estimates: [
    {
      id: 'throughput',
      prompt:
        'One million messages of 1 KB per second. How many MB per second does the system take in?',
      blindPrompt: {
        without: 'volume',
        prompt:
          'You did not ask about volume. It is one million messages per second, 1 KB each. How many MB per second?',
      },
      unit: 'MB per second',
      answer: 1000,
      working:
        'Traffic: 1 million × 1 KB = 1,000 MB, or 1 GB, per second. Six teams reading everything take out 6 GB per second.',
    },
    {
      id: 'partitions',
      prompt: 'One partition takes 10 MB per second. How many do you need for 1 GB per second?',
      unit: 'partitions',
      answer: 100,
      working:
        'Partitions: 1,000 ÷ 10 = 100. Take more than you need today, because changing the number later moves keys.',
    },
    {
      id: 'disk',
      prompt: '1 GB per second, kept for 7 days, in 3 copies. How many TB is that?',
      unit: 'TB',
      answer: 1800,
      working: 'Disk: 1 GB × 604,800 seconds × 3 ≈ 1,800 TB, if the peak lasted all week.',
    },
  ],
  decisions: [
    {
      id: 'store',
      question: 'How do you store messages?',
      options: [
        strong(
          'log',
          'Add them to the end of a file on disk',
          'Yes. Writing in order is fast even on simple disks, and reading is mostly from memory anyway.',
        ),
        weak(
          'memory',
          'In memory only, since disks are too slow for a million messages per second',
          'A restart loses everything, and a week of messages does not fit. Disks are fast when you write in order.',
        ),
        fair(
          'table',
          'In a database table, and delete rows once they were read',
          'Fine for a small company, and simple to run. Here, deleting would cost as much as writing.',
        ),
      ],
    },
    {
      id: 'order',
      question: 'You have 100 partitions. How do you keep the order for each customer?',
      options: [
        strong(
          'key',
          'Choose the partition by a hash of the customer id',
          'Right. One customer is always in one partition, and a partition is always in order.',
        ),
        weak(
          'global',
          'Number all messages with one global counter, and let consumers sort them',
          'Everybody waits for the counter, and then waits for the missing numbers.',
        ),
        fair(
          'random',
          'Choose any partition, and put the time of sending in each message',
          'It spreads evenly. Consumers must then wait and sort, and clocks do not agree.',
        ),
      ],
    },
    {
      id: 'ack',
      question: 'When do you tell the producer that its message is safe?',
      options: [
        strong(
          'copies',
          'When a majority of the copies have it, or earlier if the producer accepts the risk',
          'Good. Losing one machine then loses nothing. Page views can choose speed instead. Kafka does it slightly differently: it waits for all copies on its list of up-to-date ones.',
        ),
        weak(
          'arrive',
          'As soon as it arrives, before writing it anywhere',
          'You just said “safe” about something that exists only in the memory of one machine.',
        ),
        fair(
          'leader',
          'When the leader of the partition has written it',
          'A common choice. If the leader dies before the others copy it, the message is gone.',
        ),
      ],
    },
    {
      id: 'read',
      question: 'How do consumers get messages?',
      options: [
        strong(
          'offset',
          'They ask for the next ones, and remember how far they have read',
          'Yes. Each reader has a position, the offset. A slow one disturbs nobody, and anybody can go back.',
        ),
        weak(
          'delete',
          'The first consumer that reads a message removes it',
          'Six teams want it. Five of them will be disappointed.',
        ),
        fair(
          'push',
          'The queue sends each message to every consumer',
          'Fast when all is well. A slow consumer gets flooded, so you must track the speed of each one.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'What does a consumer send when it asks for messages?',
    options: [
      {
        id: 'offset',
        label: 'The partition, the position to read from, and how many it wants',
        verdict: 'strong',
        reply: 'The consumer controls its own speed, and can go back to read again after a bug.',
      },
      {
        id: 'next',
        label: '“The next one, please”, and the queue remembers the rest',
        verdict: 'fair',
        reply:
          'Easier for the consumer, but the queue now keeps the state of each of them, and replaying is hard.',
      },
      {
        id: 'since',
        label: 'The time of the last message it saw',
        verdict: 'weak',
        reply:
          'Clocks differ between machines, and two messages can share a time. Some would be skipped, or read twice.',
      },
    ],
  },
  trace: {
    prompt: 'A producer sends one message about customer 42.',
    steps: [
      'The producer hashes the customer id to choose the partition',
      'The leader of that partition adds it to the end of its log',
      'Other machines copy it',
      'The producer is told that the message is safe',
      'A consumer asks for messages after its last position',
      'It does its work, then saves the new position',
    ],
  },
  promises: [
    { when: ['ack', 'copies'], part: 'replica' },
    { when: ['order', 'key'], part: 'shard' },
  ],
  loadTest: {
    cash: 1450,
    sizedBy: 'throughput',
    revealedBy: 'volume',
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
        name: 'The first producer',
        forecast: 'Messages come in and are read. Here, databases play the partitions.',
        duration: 26,
        spawns: [
          { kind: 'write', rate: 6, shape: 'ramp' },
          { kind: 'read', rate: 5, shape: 'ramp' },
        ],
        bonus: 200,
      },
      {
        name: 'Six teams subscribe',
        forecast: 'Each message is written once and read many times.',
        duration: 34,
        spawns: [
          { kind: 'write', rate: 13, shape: 'ramp' },
          { kind: 'read', rate: 12, shape: 'ramp' },
        ],
        bonus: 980,
      },
      {
        name: 'Everything is an event',
        forecast:
          'All services now talk through you. If a group of consumers stops, it will come back and read everything it missed.',
        duration: 48,
        spawns: [
          { kind: 'write', rate: 16, shape: 'ramp' },
          { kind: 'read', rate: 6 },
          { kind: 'read', rate: 10, to: 14, follows: true },
          { kind: 'read', rate: 26, from: 24, to: 44, cold: 0.9, follows: true },
        ],
        incidents: [{ at: 14, type: 'zoneOutage', zone: 'A', duration: 8 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['read', 'push'],
        because: 'Slow consumers are flooded and ask again: more reads.',
        scale: { read: 1.2 },
      },
      {
        when: ['ack', 'arrive'],
        because: 'Producers noticed lost messages, and now send important ones twice.',
        scale: { write: 1.25 },
      },
      {
        when: ['order', 'global'],
        because: 'The global counter needs a large machine of its own: $150 less.',
        cash: -150,
      },
    ],
    tips: [{ asked: 'loss', wave: 2, text: 'Every partition needs a copy elsewhere.' }],
  },
  followUps: [
    deepDive(
      'leader',
      'The machine that leads a partition dies. Two other machines hold copies.',
      'Which copy takes over?',
      [
        strong(
          'sync',
          'One that has every confirmed message',
          'Right. The system keeps a list of copies that are up to date, and chooses only from it.',
        ),
        weak(
          'fast',
          'The one that answers first, so that producers wait as little as possible',
          'It may miss the last messages. You confirmed them, and now they are gone.',
        ),
        fair(
          'wait',
          'None: wait until the old leader is back, since it has everything',
          'Nothing is lost, but the partition stands still. If the disk is broken, it stands still for good.',
        ),
      ],
    ),
    deepDive(
      'slow',
      'One team reads slower than messages arrive. It is six days behind, and you keep seven.',
      'What do you do?',
      [
        strong(
          'scale',
          'Warn the team, and let it add consumers, up to one per partition',
          'Good. Measure the distance to the end of the log, called consumer lag, and warn long before day six.',
        ),
        weak(
          'stop',
          'Slow down the producers until this team has caught up',
          'One slow report now stops the payments. The queue exists to prevent exactly that.',
        ),
        fair(
          'longer',
          'Keep messages for two weeks instead',
          'It buys time, and costs disk. The team falls behind at the same speed.',
        ),
      ],
    ),
    deepDive(
      'poison',
      'A consumer crashes on one message, restarts, reads the same message, and crashes again.',
      'How do you get out of this circle?',
      [
        strong(
          'aside',
          'After a few attempts, move the message aside and continue',
          'Yes. A dead-letter queue keeps it for a person to look at, and the rest moves on. If order matters, hold back this customer’s later messages too.',
        ),
        weak(
          'skip',
          'Catch all errors and continue with the next message, without saving anything',
          'The circle ends, and so does your knowledge of what was lost.',
        ),
        fair(
          'fix',
          'Stop this partition until somebody has fixed the code',
          'Right when order matters more than time. All other customers in the partition wait with it.',
        ),
      ],
    ),
    deepDive(
      'double',
      'A consumer handles a message, and dies before it saves its position.',
      'What happens, and who takes care of it?',
      [
        strong(
          'repeat',
          'It gets the message again, so its work must be safe to repeat',
          'Right. At least once is the usual promise. Consumers use the id of the message to skip repeats.',
        ),
        weak(
          'never',
          'Nothing, because the queue delivers each message exactly once',
          'The queue cannot know what the consumer did before it died.',
        ),
        fair(
          'before',
          'It should save its position before the work, so that nothing happens twice',
          'Then a crash loses the message. That is at most once, fine for page views only.',
        ),
      ],
    ),
    deepDive(
      'group',
      'A team reads 100 partitions with four consumers. One of them dies.',
      'Who reads its partitions?',
      [
        strong(
          'coordinator',
          'A coordinator notices, and gives them to the other three',
          'Right. This is a consumer group. The others continue from the last saved positions.',
        ),
        fair(
          'spare',
          'A spare consumer that waits for this',
          'It works, but you pay for a machine that usually does nothing.',
        ),
        weak(
          'all',
          'Nobody needs to: all consumers read all partitions, so nothing is missed',
          'Then each message is handled four times.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'A partitioned log',
      path: ['lb', 'server', 'shard', 'db', 'replica'],
      text: 'Topics are split into partitions, each an append-only file with a leader and two copies in other zones. Consumers keep their own position.',
      when: 'many teams read the same messages, or read them again. This is how Kafka works.',
    },
    {
      name: 'A classic queue',
      path: ['lb', 'server', 'db', 'replica'],
      background: ['worker'],
      text: 'Each message is given to one worker, which confirms it. Unconfirmed messages come back after a while.',
      when: 'each message is one task for one worker, and needs its own delay or retry. This is how SQS and RabbitMQ are used.',
    },
  ],
  cost: [3150, 3900],
  pitch:
    'I store messages in an append-only log, because writing in order is fast and reading does not remove anything. One million messages per second need about a hundred partitions, chosen by a hash of the customer id, which keeps the order for each customer. A message is confirmed when a majority of the copies have it, unless the producer prefers speed. Consumers ask for messages and remember their own position, so a slow team disturbs nobody. Delivery is at least once, so work must be safe to repeat.',
};
