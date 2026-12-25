import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const fileSync: Interview = {
  id: 'file-sync',
  title: 'Design file storage and sync',
  company: 'As asked about Dropbox and Google Drive',
  act: 5,
  concepts: ['Splitting files in blocks', 'Metadata apart from data', 'Conflicts', 'Deduplication'],
  practice: ['pretty-pictures', 'shard-happens'],
  prompt:
    'People put files in a folder on their laptop, and find them on all their devices. Design the service behind it.',
  picks: 4,
  questions: [
    key(
      'sizes',
      'How large are the files, and how often do they change?',
      'Up to 10 GB. People often change a small part of a large file.',
      'You did not ask about file sizes. Sending 10 GB again for one changed slide is the problem to solve.',
    ),
    key(
      'users',
      'How many users, and how much do they store?',
      '100 million, with 10 GB each on average.',
      'You did not ask how much people store. It is the figure that rules out keeping files in a database.',
    ),
    key(
      'conflict',
      'What if two devices change the same file while offline?',
      'Never lose anybody’s work. Two copies are fine.',
      'You did not ask about conflicts. With offline devices they are certain, not rare.',
    ),
    key(
      'safe',
      'May we ever lose a file?',
      'No. People keep their wedding photos here. Being down for a while is less bad.',
      'You did not ask about durability. For this product, losing data is worse than being down.',
    ),
    useful('delay', 'How soon must a change reach other devices?', 'Within a few seconds.'),
    useful('versions', 'Can people go back to an older version?', 'Yes, for 30 days.'),
    useful('share', 'Can folders be shared?', 'Yes, with up to a few thousand people.'),
    wasted('icon', 'Should synced files get a green tick?', 'Yes, but not from you.'),
    wasted('office', 'Do we also edit documents online?', 'That is a different interview.'),
    wasted('linux', 'Do we support Linux?', 'Eleven people asked. Next question.'),
  ],
  estimates: [
    {
      id: 'changes',
      prompt:
        '50 million people are active each day and change 10 files each. How many changes per second?',
      blindPrompt: {
        without: 'users',
        prompt:
          'You did not ask about users. For 50 million active people changing 10 files a day, how many changes per second?',
      },
      unit: 'changes per second',
      answer: 5800,
      working: 'Changes: 500 million a day ÷ 86,400 seconds ≈ 5,800 per second.',
    },
    {
      id: 'total',
      prompt: '100 million users store 10 GB each. How much is that in petabytes?',
      unit: 'PB',
      answer: 1000,
      working:
        'Total: 100 million × 10 GB = 1 billion GB = 1,000 PB. That belongs in object storage.',
    },
    {
      id: 'blocks',
      prompt: 'You cut files into blocks of 4 MB. How many blocks does a 1 GB file have?',
      unit: 'blocks',
      answer: 250,
      working:
        'Blocks: 1,000 MB ÷ 4 MB = 250. Changing one slide sends about 4 MB instead of 1 GB.',
    },
  ],
  decisions: [
    {
      id: 'transfer',
      question: 'Somebody changes one slide in a 1 GB presentation. What do you upload?',
      options: [
        strong(
          'blocks',
          'Only the 4 MB blocks whose fingerprint changed',
          'Good. The fingerprint, a hash, also tells you when you already have a block. With fixed blocks, one inserted byte shifts all the later ones, so choose the cuts from the content itself.',
        ),
        weak(
          'whole',
          'The whole file, to be sure that every device has a complete version',
          'On hotel Wi-Fi that takes hours, and everybody else has to download it again too.',
        ),
        fair(
          'bytes',
          'Only the exact bytes that changed',
          'The smallest transfer, but somebody has to compare both versions, and the server must rebuild the file each time.',
        ),
      ],
    },
    {
      id: 'metadata',
      question: 'Where do names, folders and versions live?',
      options: [
        strong(
          'relational',
          'In a transactional database, apart from the blocks',
          'Right. Moving a folder must happen completely or not at all, and this data is small.',
        ),
        weak(
          'storage',
          'In object storage, next to the files, as small text files',
          'Listing a folder means reading thousands of objects, and two devices can overwrite each other.',
        ),
        fair(
          'keyvalue',
          'In a key-value store, with one entry per file',
          'It grows easily. But renaming a folder touches many entries, and you must handle being interrupted halfway.',
        ),
      ],
    },
    {
      id: 'conflict',
      question: 'A laptop and a tablet changed the same file on a plane. Both come back online.',
      options: [
        strong(
          'both',
          'Keep both of them: the second one becomes a “conflicted copy” next to the first',
          'Yes. You cannot know which one matters, and nobody loses work.',
        ),
        weak(
          'last',
          'The latest one replaces the other, as people expect',
          'You silently deleted a day of work. The user finds out on Monday, in front of a client.',
        ),
        fair(
          'merge',
          'Merge the two versions automatically, and tell both people about it',
          'Wonderful for text. You store photos, films and formats you have never heard of.',
        ),
      ],
    },
    {
      id: 'notify',
      question: 'How does a laptop learn that a file changed elsewhere?',
      options: [
        strong(
          'signal',
          'A signal says “something changed”, then it asks what',
          'Good. The signal may be lost or duplicated without harm, because the list of changes is the truth.',
        ),
        weak(
          'poll',
          'It asks for the full list of files every few seconds',
          'Millions of idle laptops would list their folders all day, to hear that nothing happened.',
        ),
        fair(
          'since',
          'It asks every minute what changed since last time',
          'Simple and robust, and a good fallback. A minute is a bit long when you wait for a file.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'A file changed. In what order does the laptop talk to you?',
    options: [
      {
        id: 'missing',
        label: 'It sends the list of block fingerprints, and you answer which ones are missing',
        verdict: 'strong',
        reply:
          'Blocks you already have are never sent again. Answer only for this account’s own blocks: across accounts, it would reveal who owns which file.',
      },
      {
        id: 'all',
        label: 'It uploads the changed blocks, then the new list of blocks',
        verdict: 'fair',
        reply: 'Safe, because the list comes last. It uploads some blocks that you already had.',
      },
      {
        id: 'first',
        label: 'It publishes the new list of blocks, then uploads them',
        verdict: 'weak',
        reply:
          'Other devices see a version whose blocks do not exist yet, and fail to download it.',
      },
    ],
  },
  trace: {
    prompt: 'One slide changes on a laptop, and the tablet must follow.',
    steps: [
      'The laptop cuts the file into blocks and computes their fingerprints',
      'The server says which blocks it does not have',
      'The missing block goes to object storage',
      'The new version is saved in the metadata, in one transaction',
      'The tablet gets a signal that something changed',
      'The tablet asks what is new, and downloads one block',
    ],
  },
  promises: [{ when: ['transfer', 'blocks'], part: 'storage' }],
  loadTest: {
    parts: ['storage', 'gateway'],
    cash: 1250,
    sizedBy: 'changes',
    revealedBy: 'users',
    prebuilt: {
      nodes: [
        { kind: 'db', x: 15, y: 3 },
        { kind: 'storage', x: 8, y: 4 },
      ],
      links: [],
    },
    waves: [
      {
        name: 'Early adopters',
        forecast: 'Blocks are downloaded as static files. Changes are written to the database.',
        duration: 26,
        spawns: [
          { kind: 'page', rate: 10, shape: 'ramp' },
          { kind: 'read', rate: 5 },
          { kind: 'write', rate: 2 },
        ],
        bonus: 240,
      },
      {
        name: 'Monday morning',
        forecast: 'Every laptop wakes up and catches up.',
        duration: 34,
        spawns: [
          { kind: 'page', rate: 45, shape: 'spike' },
          { kind: 'read', rate: 16, shape: 'spike' },
          { kind: 'write', rate: 8, shape: 'ramp' },
        ],
        bonus: 700,
      },
      {
        name: 'Deadline day',
        forecast: 'Everybody saves, all the time. Expect a surprise.',
        duration: 45,
        spawns: [
          { kind: 'page', rate: 65, shape: 'ramp' },
          { kind: 'read', rate: 18, shape: 'ramp' },
          { kind: 'write', rate: 6 },
          { kind: 'write', rate: 14, from: 6, to: 32, shape: 'spike' },
        ],
        incidents: [{ at: 24, type: 'zoneOutage', zone: 'A', duration: 10 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['transfer', 'whole'],
        because: 'You transfer whole files for each change: much more to download.',
        scale: { page: 1.8 },
      },
      {
        when: ['notify', 'poll'],
        because: 'Laptops list all their files every few seconds: half as many reads again.',
        scale: { read: 1.5 },
      },
      {
        when: ['notify', 'signal'],
        because: 'Devices ask only when something changed: a fifth fewer reads.',
        scale: { read: 0.8 },
      },
    ],
    tips: [{ asked: 'safe', wave: 2, text: 'A change you confirmed must survive.' }],
  },
  followUps: [
    deepDive(
      'half',
      'A laptop uploads three blocks out of five, then its battery dies.',
      'What do other devices see?',
      [
        strong(
          'commit',
          'The old version, until all new blocks are stored',
          'Right. Blocks first, metadata last. A clean-up job removes blocks that nobody refers to.',
        ),
        weak(
          'partial',
          'The new version, with missing parts filled in later',
          'They see a broken file, and may save it over the good one.',
        ),
        fair(
          'lock',
          'A message that somebody is still uploading this file',
          'Friendly, but the laptop may be gone for a week. The old version must stay usable.',
        ),
      ],
    ),
    deepDive(
      'dedupe',
      'A million people store the same installer.',
      'You keep one copy of each identical block. What can go wrong?',
      [
        strong(
          'probe',
          'By sending a fingerprint, somebody can learn that you already have a file',
          'Yes. The leak comes from skipping the upload. Within one account that is safe. Between accounts, always ask for the upload, then remove the duplicate on the server.',
        ),
        fair(
          'delete',
          'One user deletes the file, and it disappears for all others',
          'A real danger, with a known solution: count the references, and delete only the last one.',
        ),
        weak(
          'collision',
          'Two different blocks will soon have the same fingerprint',
          'With a 256-bit hash, you would sooner lose every data centre to meteorites.',
        ),
      ],
    ),
    deepDive(
      'cold',
      'Four files out of five are never opened again after a month.',
      'How do you make storage cheaper without risking anything?',
      [
        strong(
          'tiers',
          'Cheaper storage that spreads pieces over many disks',
          'Good. Erasure coding survives several failures with about 1.5 times the space, instead of 3 times for full copies.',
        ),
        weak(
          'fewer',
          'Keep a single copy of old files, since nobody opens them any more',
          'Disks fail every day at this size. Somebody’s wedding photos will be on one of them.',
        ),
        fair(
          'zip',
          'Compress old files as much as possible, and unpack them on demand',
          'It helps for text. Most of the volume is photos and films, which are already compressed.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Blocks and metadata apart',
      path: ['cdn', 'lb', 'server', 'cache', 'db'],
      background: ['storage'],
      text: 'Devices send blocks straight to object storage, then record the new version in a transactional database split by account. A small signal tells the other devices to look.',
      when: 'you want the usual answer. Each part does what it is good at.',
    },
    {
      name: 'A log of changes per account',
      path: ['lb', 'gateway', 'queue', 'worker', 'shard', 'db', 'replica'],
      background: ['storage'],
      text: 'Each account is an ordered list of changes. Devices remember their position in it, and ask for what follows.',
      when: 'sync is the heart of the product, with many devices and shared folders.',
    },
  ],
  cost: [2350, 3100],
  pitch:
    'I separate the bytes from the knowledge about them. Files are cut into blocks of about 4 MB, at points chosen from the content, named by their fingerprint and sent straight to object storage, so a small change is a small upload. Names, folders and versions live in a transactional database split by account, and a version exists only when all its blocks are stored. Other devices get a signal and ask what changed. If two of them changed the same file offline, I keep both.',
};
