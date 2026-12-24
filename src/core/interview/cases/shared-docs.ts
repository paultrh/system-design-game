import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const sharedDocs: Interview = {
  id: 'shared-docs',
  title: 'Design a shared text editor',
  company: 'As asked about Google Docs',
  act: 6,
  concepts: ['Merging edits', 'Live connections', 'Event log and snapshots', 'Working offline'],
  practice: ['typing', 'shard-happens'],
  prompt:
    'Several people write in the same document at the same time, and see each other’s cursors move. Design it.',
  picks: 4,
  questions: [
    key(
      'editors',
      'How many people edit one document at the same time?',
      'Usually 2 or 3, and at most 100. Many more may be reading.',
      'You did not ask how many edit together. A hundred is few enough for one server to put their edits in order.',
    ),
    key(
      'scale',
      'How many documents are open at the same time?',
      'One million at peak, with 3 people in each.',
      'You did not ask how many documents are open. The load is many small groups, not one large one.',
    ),
    key(
      'offline',
      'Can people write without a connection?',
      'Yes. On a plane, for hours, and nothing they wrote may be lost.',
      'You did not ask about working offline. Merging a few hours of edits is harder than merging a second.',
    ),
    key(
      'result',
      'Must everybody end up with the same text?',
      'Always. For a second it may differ, but not for longer.',
      'You did not ask what must be true at the end. “Everybody converges to the same text” is the rule to protect.',
    ),
    useful('delay', 'How fast must others see a change?', 'Within 200 ms, if the network allows.'),
    useful('history', 'Can people see older versions?', 'Yes, all of them.'),
    useful('rights', 'Can access be removed?', 'Yes, and it must work at once.'),
    wasted('fonts', 'How many fonts are there?', 'Too many, and people use Comic Sans.'),
    wasted('sheets', 'Does it handle spreadsheets?', 'Text is hard enough for 45 minutes.'),
    wasted('spell', 'Do we correct spelling?', 'The browser does.'),
  ],
  estimates: [
    {
      id: 'connections',
      prompt: 'One million documents are open, with 3 people each. How many open connections?',
      blindPrompt: {
        without: 'scale',
        prompt: 'You did not ask about scale. How many open connections will you plan for?',
      },
      unit: 'connections',
      answer: 3_000_000,
      working: 'Connections: 1 million × 3 = 3 million.',
    },
    {
      id: 'edits',
      prompt:
        'A third of them are typing, and each sends one group of edits per second. How many messages per second reach you?',
      unit: 'messages per second',
      answer: 1_000_000,
      working:
        'Edits: 3 million ÷ 3 = 1 million per second. Each one goes to two other people, so you send 2 million.',
    },
    {
      id: 'log',
      prompt:
        'A long document has 100,000 saved edits of 200 bytes. How much must be read to rebuild it?',
      unit: 'MB',
      answer: 20,
      working:
        'Log: 100,000 × 200 bytes = 20 MB. Far too much to open a letter, so save snapshots.',
    },
  ],
  decisions: [
    {
      id: 'merge',
      question:
        'Ana inserts a word at position 5 while Ben deletes position 3. How do both end up with the same text?',
      options: [
        strong(
          'ot',
          'One server puts edits in order, and adjusts positions to match',
          'This is operational transformation, and Google Docs does it. The central order keeps the rules manageable.',
        ),
        strong(
          'crdt',
          'Each letter has its own identity, so the order does not matter',
          'This is a CRDT. It needs no central order, which suits offline work, and costs more memory per letter.',
        ),
        weak(
          'last',
          'The last version saved replaces the other',
          'Every second, somebody’s sentence would vanish while they watch.',
        ),
      ],
    },
    {
      id: 'route',
      question: 'Three people open the same document. Where do they connect?',
      options: [
        strong(
          'same',
          'All to the one server that owns this document at the moment',
          'Good. It orders the edits in memory, without asking anybody. If it dies, another takes over from the log.',
        ),
        fair(
          'any',
          'To any server, and servers exchange edits through a channel',
          'It spreads the load well. But no single place decides the order, so you need a CRDT or a shared counter.',
        ),
        weak(
          'direct',
          'To each other’s browsers, without a server',
          'When everybody closes the laptop, where is the document?',
        ),
      ],
    },
    {
      id: 'save',
      question: 'What do you save, and when?',
      options: [
        strong(
          'log',
          'Each group of edits, and a full snapshot now and then',
          'Right. The log gives you history and recovery, and the snapshot makes opening fast.',
        ),
        weak(
          'whole',
          'The whole document, at every keystroke, so nothing is ever lost',
          'A 50-page document would be saved in full several times per second, for each writer.',
        ),
        fair(
          'timer',
          'The whole document, every 30 seconds and when somebody closes it',
          'Easy, and most of the time enough. A crash loses 30 seconds of everybody’s work, and there is no fine history.',
        ),
      ],
    },
    {
      id: 'cursors',
      question: 'Cursors move many times per second. How do you handle them?',
      options: [
        strong(
          'ephemeral',
          'Send them to those present, and never save them',
          'Good. A lost cursor is replaced by the next one. Treat it differently from the text.',
        ),
        fair(
          'edits',
          'Like edits, so that everything uses one path',
          'One path is attractive. But the log now holds mostly cursor movements, and you replay them each time.',
        ),
        weak(
          'table',
          'Save them in the database, and read them each second',
          'Three million people, moving. The least important data becomes your largest load.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'What does the browser send when somebody types a word?',
    options: [
      {
        id: 'edit',
        label: 'The edit, and the version of the document it was made on',
        verdict: 'strong',
        reply:
          'The server knows which edits the author had not seen yet, and adjusts the position.',
      },
      {
        id: 'text',
        label: 'The whole text after the change',
        verdict: 'weak',
        reply:
          'A long document for each word, and whatever others typed in the meantime is overwritten.',
      },
      {
        id: 'position',
        label: 'The edit, with its position in the text',
        verdict: 'fair',
        reply:
          'Small and fast, but position 5 of which version? Without that, the letters land in the wrong place.',
      },
    ],
  },
  trace: {
    prompt: 'Suppose one server orders the edits. Ana types while Ben edits the same line.',
    steps: [
      'Ana sees her word at once, before any answer',
      'Her edit goes to the server that owns the document',
      'The server places it after the edits it already has',
      'Its position is adjusted for what Ben just changed',
      'The edit is added to the log',
      'Ben’s browser receives it and applies it',
    ],
  },
  promises: [{ when: ['route', 'same'], part: 'gateway' }],
  loadTest: {
    parts: ['gateway', 'storage'],
    cash: 1300,
    sizedBy: 'connections',
    revealedBy: 'scale',
    waves: [
      {
        name: 'Meeting notes',
        forecast: 'Connections that stay open, and documents being loaded.',
        duration: 26,
        spawns: [
          { kind: 'chat', rate: 7, shape: 'ramp' },
          { kind: 'read', rate: 4 },
        ],
        bonus: 280,
      },
      {
        name: 'Exam season',
        forecast: 'Students write together, and all at the last minute.',
        duration: 34,
        spawns: [
          { kind: 'chat', rate: 18, shape: 'ramp' },
          { kind: 'read', rate: 10, shape: 'ramp' },
          { kind: 'write', rate: 2 },
        ],
        bonus: 820,
      },
      {
        name: 'The whole company in one document',
        forecast: 'The yearly plan, open on every screen. Expect a surprise.',
        duration: 45,
        spawns: [
          { kind: 'chat', rate: 11 },
          { kind: 'chat', rate: 14, from: 6, to: 30, shape: 'spike' },
          { kind: 'read', rate: 14, shape: 'ramp' },
          { kind: 'write', rate: 2 },
        ],
        incidents: [{ at: 24, type: 'zoneOutage', zone: 'A', duration: 10 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['save', 'whole'],
        because: 'You save the whole document at each keystroke: many more writes.',
        add: [
          [0, { kind: 'write', rate: 4, shape: 'ramp' }],
          [1, { kind: 'write', rate: 8, shape: 'ramp' }],
          [2, { kind: 'write', rate: 10, shape: 'ramp' }],
        ],
      },
      {
        when: ['cursors', 'table'],
        because: 'Cursors are saved and read again each second: more reads and writes.',
        add: [
          [1, { kind: 'write', rate: 5, shape: 'ramp' }],
          [2, { kind: 'write', rate: 7, shape: 'ramp' }],
        ],
        scale: { read: 1.3 },
      },
      {
        when: ['route', 'any'],
        because: 'Servers exchange every edit through a shared channel, which costs $120.',
        cash: -120,
      },
    ],
    tips: [{ asked: 'offline', wave: 2, text: 'Nothing that people wrote may be lost.' }],
  },
  followUps: [
    deepDive(
      'owner',
      'The server that owns a document crashes while three people type.',
      'What happens to the last second of their work?',
      [
        strong(
          'resend',
          'Their browsers send it again to the new owner',
          'Yes. An edit is safe once it is in the log. Until then, the browser is responsible for it.',
        ),
        weak(
          'lost',
          'It is lost, but one second of typing is an acceptable loss',
          'They were told that nothing they write is lost, and they watched it disappear.',
        ),
        fair(
          'mirror',
          'A second server holds a live copy and takes over',
          'Smooth, but you pay for every document twice, and still need the browser to resend what neither received.',
        ),
      ],
    ),
    deepDive(
      'audience',
      'The boss shares the document with 10,000 people, who only read.',
      'How do you keep the editors fast?',
      [
        strong(
          'apart',
          'Readers get changes from separate servers',
          'Right. The owner serves the few who write, and passes one copy on to those who serve the audience.',
        ),
        weak(
          'same',
          'Treat them like editors, since they use the same page',
          'Each keystroke becomes 10,000 messages from the server that also has to order the edits.',
        ),
        fair(
          'refresh',
          'Show readers a snapshot that they can refresh',
          'Very cheap, and honest if you say so. During a live meeting it feels broken.',
        ),
      ],
    ),
    deepDive(
      'undo',
      'Ana presses “undo”. The last change in the document was made by Ben.',
      'What should happen?',
      [
        strong(
          'own',
          'Her own last change is undone, not Ben’s',
          'Good. Undo is a new edit that reverses an old one of the same person.',
        ),
        weak(
          'last',
          'The last change is undone, whoever made it',
          'Ben sees his sentence disappear, types it again, and the two fight without knowing it.',
        ),
        fair(
          'block',
          'Undo works only until somebody else has typed something',
          'Safe and frustrating. With two active people, it would almost never work.',
        ),
      ],
    ),
    deepDive(
      'fence',
      'The owner of a document was only slow. A new owner took over, and now the old one wakes up.',
      'How do you avoid two owners?',
      [
        strong(
          'number',
          'Each owner gets a higher number, and the log refuses the lower one',
          'Exactly. This is a fencing token. The old owner learns that it was replaced when its write is refused.',
        ),
        fair(
          'lease',
          'Wait until the lease of the old owner has expired',
          'You need leases too. But a paused machine does not notice that time has passed.',
        ),
        weak(
          'first',
          'The browsers choose the one that answers first, since it must be healthy',
          'Two browsers may choose differently, and the document now has two histories.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'One owner per document',
      path: ['lb', 'gateway', 'queue', 'worker', 'db'],
      background: ['storage'],
      text: 'Everybody in a document connects to the server that owns it. It orders the edits, writes them to a log and sends them out. Snapshots go to object storage.',
      when: 'people are mostly online. This is the proven design.',
    },
    {
      name: 'CRDT, offline first',
      path: ['lb', 'gateway', 'shard', 'db', 'replica'],
      background: ['storage'],
      text: 'Each device keeps the whole document and merges the edits it receives, in any order. Servers store and forward.',
      when: 'offline work or direct links between devices matter more than memory.',
    },
  ],
  cost: [2400, 3150],
  pitch:
    'The rule to protect is that everybody ends with the same text. At most a hundred people edit together, so one server can own each document and put the edits in order, adjusting positions as it goes. Edits are appended to a log before they are confirmed, and snapshots make opening fast. Browsers keep what was not confirmed and send it again after a crash or a flight. Cursors are different: they are sent, never saved.',
};
