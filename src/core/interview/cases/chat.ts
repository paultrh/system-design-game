import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const chat: Interview = {
  id: 'chat',
  title: 'Design a chat app',
  company: 'As asked about WhatsApp and Messenger',
  act: 4,
  concepts: ['Open connections', 'Message order', 'Delivery receipts', 'Offline users'],
  practice: ['typing', 'black-friday'],
  prompt:
    'We want people to message each other, alone or in groups, and to see messages arrive at once. Design it.',
  picks: 4,
  questions: [
    key(
      'volume',
      'How many people use it, and how much do they write?',
      '500 million a day, about 40 messages each.',
      'You did not ask about volume. Messages per second and storage both start there.',
    ),
    key(
      'groups',
      'How large can a group be?',
      'Up to 500 people. No public channels for now.',
      'You did not ask about group size. Delivering to 500 people is a loop; to a million it is another system.',
    ),
    key(
      'offline',
      'What if the other person is offline?',
      'They get everything when they come back, in the right order. Losing a message is not acceptable.',
      'You did not ask about people who are offline. At any moment, that is most of them.',
    ),
    key(
      'history',
      'Do we keep the history on our servers?',
      'Yes, for all devices. People scroll back, and use several devices.',
      'You did not ask about history. It decides how much you store, and how you split it.',
    ),
    useful(
      'receipts',
      'Do we show “delivered” and “read”?',
      'Yes, both. They may lag by a second.',
    ),
    useful('presence', 'Do we show who is online?', 'Yes. Being wrong for a minute is fine.'),
    useful(
      'secret',
      'Are messages encrypted end to end?',
      'Later. Avoid choices that would make it impossible.',
    ),
    wasted('stickers', 'How many sticker packs do we launch with?', 'Marketing says all of them.'),
    wasted('erlang', 'Should we use Erlang, like WhatsApp?', 'You may. Tell me what it would do.'),
    wasted('calls', 'Shall I also design video calls?', 'That is a full interview by itself.'),
  ],
  estimates: [
    {
      id: 'messages',
      prompt: '500 million people send 40 messages a day. How many messages per second?',
      blindPrompt: {
        without: 'volume',
        prompt:
          'You did not ask about volume. For 500 million daily users, how many messages per second?',
      },
      unit: 'messages per second',
      answer: 230_000,
      working: 'Messages: 20 billion a day ÷ 86,400 seconds ≈ 230,000 per second.',
    },
    {
      id: 'gateways',
      prompt:
        '100 million people are connected at peak. One gateway holds 500,000 connections. How many gateways?',
      unit: 'gateways',
      answer: 200,
      working: 'Gateways: 100 million ÷ 500,000 = 200, plus spares for when some fail.',
    },
    {
      id: 'storage',
      prompt: 'A message takes 100 bytes. How much do 20 billion messages add each day?',
      unit: 'TB per day',
      answer: 2,
      working:
        'Storage: 20 billion × 100 bytes = 2 TB a day, before copies. Plan to split it early.',
    },
  ],
  decisions: [
    {
      id: 'transport',
      question: 'How does a new message reach a phone that has the app open?',
      options: [
        strong(
          'socket',
          'Over a WebSocket that stays open in both directions',
          'Good. Nothing is sent when nothing happens, and the server can speak first.',
        ),
        fair(
          'long',
          'The phone asks, and the server waits to answer until there is something',
          'Long polling works everywhere, and is a decent fallback. Each message costs a new request.',
        ),
        weak(
          'poll',
          'The phone asks every second',
          'That is 100 million requests per second, and nearly every answer is “nothing new”.',
        ),
      ],
    },
    {
      id: 'order',
      question: 'Everyone in a group must see the same order. What do you sort by?',
      options: [
        strong(
          'sequence',
          'A number the server increases within each conversation',
          'Right. Order only matters inside a conversation, and a gap tells the phone that it missed something.',
        ),
        fair(
          'global',
          'One counter for all messages in the whole system, which every server asks',
          'The order is perfect, and all 230,000 messages per second now wait for one machine.',
        ),
        weak(
          'clock',
          'The time shown by the sender’s phone, corrected for the time zone',
          'Phones disagree by seconds or minutes. Answers would appear above their questions.',
        ),
      ],
    },
    {
      id: 'storage',
      question: 'How do you store 2 TB of messages a day?',
      options: [
        strong(
          'conversation',
          'Split by conversation, sorted by message number',
          'Good: opening a chat reads one place, in order. Wide-column stores are built for this.',
        ),
        fair(
          'user',
          'One inbox per user, with a copy of each message',
          'Quick to sync a phone. But a group of 500 stores each message 500 times.',
        ),
        weak(
          'single',
          'One large table, with an index on the date',
          'It is full within weeks, and each chat is scattered over the whole table.',
        ),
      ],
    },
    {
      id: 'delivery',
      question: 'A phone sends a message in a tunnel and gets no answer. What should it do?',
      options: [
        strong(
          'resend',
          'Send it again with the same id until it is confirmed',
          'Yes. The id lets the server ignore repeats, so messages are neither lost nor doubled.',
        ),
        weak(
          'assume',
          'Show it as sent, and try again the next time the app opens',
          'The user believes it arrived, and it may wait for days.',
        ),
        fair(
          'ask',
          'Show an error, and let the user press “send” again when there is a signal',
          'Honest, but the first one may have arrived. Without an id, the friend gets it twice.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'What does the phone send with a new message?',
    options: [
      {
        id: 'client',
        label: 'The conversation, the text, and an id that the phone made up',
        verdict: 'strong',
        reply: 'If the phone sends it twice, the server recognises the id and keeps one copy.',
      },
      {
        id: 'server',
        label: 'The conversation and the text. The server makes the id',
        verdict: 'fair',
        reply:
          'Fine until an answer is lost in a tunnel. The second try then looks like a new message.',
      },
      {
        id: 'order',
        label: 'The conversation, the text, and its number in the conversation',
        verdict: 'weak',
        reply:
          'Two phones would choose the same number at the same time. Only the server sees both.',
      },
    ],
  },
  trace: {
    prompt: 'Ana writes “On my way” to Ben, whose app is open.',
    steps: [
      'Ana’s gateway receives it on her open connection',
      'The server gives it the next number in the conversation',
      'The message is stored in the conversation',
      [
        'Ana’s phone gets a confirmation: one tick',
        'A directory names Ben’s gateway, which sends it to his phone',
      ],
      'Ben’s phone confirms, and Ana sees a second tick',
    ],
  },
  promises: [
    { when: ['transport', 'socket'], part: 'gateway' },
    { when: ['storage', 'conversation'], part: 'shard' },
  ],
  loadTest: {
    parts: ['gateway'],
    cash: 1450,
    sizedBy: 'messages',
    revealedBy: 'volume',
    waves: [
      {
        name: 'One school',
        forecast: 'Phones that stay connected, and a little history to load.',
        duration: 26,
        spawns: [
          { kind: 'chat', rate: 6, shape: 'ramp' },
          { kind: 'read', rate: 3 },
        ],
        bonus: 160,
      },
      {
        name: 'One country',
        forecast: 'Many more connections, and most of them are quiet.',
        duration: 34,
        spawns: [
          { kind: 'chat', rate: 18, shape: 'ramp' },
          { kind: 'read', rate: 7, shape: 'ramp' },
        ],
        bonus: 1200,
      },
      {
        name: 'Midnight, New Year',
        forecast: 'Everybody wishes everybody a happy new year. Expect a surprise.',
        duration: 45,
        spawns: [
          { kind: 'chat', rate: 12 },
          { kind: 'chat', rate: 16, from: 5, to: 30, shape: 'spike' },
          { kind: 'read', rate: 9 },
        ],
        incidents: [{ at: 24, type: 'zoneOutage', zone: 'A', duration: 10 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['transport', 'poll'],
        because: 'Phones ask every second whether there is news: a flood of extra reads.',
        add: [
          [0, { kind: 'read', rate: 8, shape: 'ramp' }],
          [1, { kind: 'read', rate: 16, shape: 'ramp' }],
          [2, { kind: 'read', rate: 20, shape: 'ramp' }],
        ],
      },
      {
        when: ['transport', 'long'],
        because: 'Each delivered message opens a new request, which adds some reads.',
        add: [
          [1, { kind: 'read', rate: 4, shape: 'ramp' }],
          [2, { kind: 'read', rate: 6, shape: 'ramp' }],
        ],
      },
      {
        when: ['order', 'global'],
        because: 'You paid $150 for a machine strong enough to number every message.',
        cash: -150,
      },
    ],
    tips: [{ asked: 'offline', wave: 2, text: 'No message may be lost, even in a failure.' }],
  },
  followUps: [
    deepDive(
      'route',
      'Ana is connected to gateway 12. Ben is connected to gateway 87.',
      'Ana writes to Ben. How does the message find him?',
      [
        strong(
          'registry',
          'A shared table says who is on which gateway',
          'Good. It lives in memory, and an entry expires when a gateway stops renewing it.',
        ),
        weak(
          'all',
          'Send it to every gateway, and let them check',
          'With 200 gateways, each message becomes 200. That is 46 million per second.',
        ),
        fair(
          'fixed',
          'A hash of the user id decides the gateway',
          'No table needed. But when one gateway is added or lost, many people must reconnect elsewhere.',
        ),
      ],
    ),
    deepDive(
      'presence',
      'A user with 400 contacts loses and regains the connection ten times, tunnel after tunnel.',
      'How do you show who is online without drowning in updates?',
      [
        strong(
          'open',
          'Wait a little, and tell only those with the chat open',
          'Right. Short gaps disappear, and nobody is told about somebody they are not looking at.',
        ),
        weak(
          'instant',
          'Tell all contacts at each change, so that the status is always right',
          'One tunnel just produced 8,000 messages. Multiply by a city of commuters.',
        ),
        fair(
          'poll',
          'Let the app ask for the status when a chat is opened',
          'Cheap and simple. The status does not change while you watch it, which some teams accept.',
        ),
      ],
    ),
    deepDive(
      'encrypt',
      'The company decides that not even you may read messages.',
      'What does end-to-end encryption break in your design?',
      [
        strong(
          'server',
          'Everything the server did with the text: search, previews, spam filters',
          'Yes. Routing, order and storage still work, because they never looked inside.',
        ),
        weak(
          'nothing',
          'Nothing, because the connections to our servers are already encrypted',
          'That protects messages on the way to you. You can still read them, and that is the point.',
        ),
        fair(
          'groups',
          'Groups, because each member needs their own copy',
          'Groups do need care, usually a shared key per sender. But that is solved, unlike search on the server.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Gateways and a message log',
      path: ['lb', 'gateway', 'queue', 'worker', 'shard', 'db', 'replica'],
      text: 'Gateways only hold connections. Messages are saved by conversation, then delivered to the gateway of each member, or sent as a push notification to those who are offline.',
      when: 'you want the usual answer for private chats and medium groups.',
    },
    {
      name: 'Start with one database',
      path: ['lb', 'gateway', 'db'],
      background: ['queue', 'worker'],
      text: 'The same shape, with one primary and a replica instead of many partitions.',
      when: 'you serve one company rather than half a billion people. Say so, and say what changes later.',
    },
  ],
  cost: [2900, 3800],
  pitch:
    'Phones keep a connection open to a gateway that does nothing else, so a few hundred machines can hold everybody. A message is saved first, numbered within its conversation, then delivered. If the phone is offline, it asks for everything after its last number in each conversation when it returns, so nothing is lost. Messages are split by conversation, because that is how people read them, and the sender repeats with the same id until we confirm.',
};
