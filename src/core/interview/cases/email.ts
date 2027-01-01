import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const email: Interview = {
  id: 'email',
  title: 'Design an email service',
  company: 'Like Gmail',
  act: 7,
  concepts: [
    'Search in private data',
    'Retries over days',
    'Splitting by user',
    'Large attachments',
  ],
  practice: ['did-you-mean', 'pretty-pictures', 'shard-happens'],
  prompt:
    'Design an email service. People send and receive emails, with attachments, and find any old message in a second.',
  picks: 4,
  questions: [
    key(
      'volume',
      'How many users, and how many emails?',
      '100 million users. Each receives 50 emails a day.',
      'You did not ask about volume. Fifty small emails a day become petabytes at this scale.',
    ),
    key(
      'search',
      'What do people search in?',
      'The full text of all their emails, and only theirs.',
      'You did not ask about search. “Only theirs” is what makes it possible at this size.',
    ),
    key(
      'reliability',
      'May an email ever be lost?',
      'Never. Late is fine, lost is not.',
      'You did not ask whether an email may be lost. The answer decides when you say “received”.',
    ),
    key(
      'attachments',
      'How large are attachments?',
      'Up to 25 MB, and the same file often goes to many people.',
      'You did not ask about attachments. They would take most of the space, if you let them.',
    ),
    useful(
      'outside',
      'Do we exchange email with other providers?',
      'Yes, with all of them, by SMTP.',
    ),
    useful('devices', 'Do people use several devices?', 'A phone and a computer. Both must agree.'),
    useful('spam', 'How much of it is spam?', 'About half of what arrives.'),
    wasted('theme', 'Will there be a dark theme?', 'Certainly. It is not your problem today.'),
    wasted('inboxzero', 'Can we make people answer faster?', 'Nobody ever could.'),
    wasted('fax', 'Should it support fax?', 'No. Please.'),
  ],
  estimates: [
    {
      id: 'rate',
      prompt:
        '100 million users each receive 50 emails a day. How many emails arrive per second, on average?',
      blindPrompt: {
        without: 'volume',
        prompt:
          'You did not ask about volume. It is 100 million users with 50 emails a day each. How many emails per second?',
      },
      unit: 'emails per second',
      answer: 58_000,
      working: 'Emails: 5 billion a day ÷ 86,400 seconds ≈ 58,000 per second.',
    },
    {
      id: 'storage',
      prompt:
        '5 billion emails a day, 50 KB each without attachments. How many TB is that per day?',
      unit: 'TB per day',
      answer: 250,
      working: 'Storage: 5 billion × 50 KB = 250 TB a day. No single database can hold that.',
    },
    {
      id: 'year',
      prompt: '250 TB a day, kept in 3 copies. How many PB after one year?',
      unit: 'PB',
      answer: 274,
      working:
        'One year: 250 TB × 365 × 3 ≈ 274 PB. Old emails are rarely opened, so they can move to cheaper disks.',
    },
  ],
  decisions: [
    {
      id: 'sending',
      question: 'Ana presses “Send”. The other provider’s server does not answer. What happens?',
      options: [
        strong(
          'retry',
          'The email waits in a queue, and we try again for days, less and less often',
          'Good. Servers come back after minutes or hours. After some days, Ana is told that it failed.',
        ),
        fair(
          'once',
          'We try once in the background, and tell Ana if it fails',
          'She does not have to wait, which is good. But most failures are short, and she must now repeat what you could have done.',
        ),
        weak(
          'live',
          'Ana’s screen waits until the other server confirms',
          'Your speed now depends on the slowest mail server in the world.',
        ),
      ],
    },
    {
      id: 'files',
      question: 'A 10 MB presentation goes to 500 colleagues. Where do you keep it?',
      options: [
        weak(
          'inside',
          'Inside each email, so that a mailbox is complete and easy to move',
          'Five gigabytes for one presentation, in the database that must also open inboxes quickly.',
        ),
        fair(
          'each',
          'In object storage, with one copy for each person',
          'The right place for files: cheap, and out of the database. It still stores the same file 500 times.',
        ),
        strong(
          'once',
          'Once, in object storage. The emails only point to it',
          'Right. A hash of the content tells you that it is already there. Delete it when no email points to it.',
        ),
      ],
    },
    {
      id: 'split',
      question: 'How do you split 250 TB a day between databases?',
      options: [
        fair(
          'date',
          'By date, with recent emails on the fastest machines',
          'Good for old, cold emails. But today’s database takes all the writes, and most of the reads too.',
        ),
        strong(
          'user',
          'By user: a whole mailbox lives together',
          'Yes. Everything people do concerns one mailbox, so each request asks one database.',
        ),
        weak(
          'sender',
          'By the address of the sender',
          'To open one inbox you would ask every database. And a few senders write a large part of all emails.',
        ),
      ],
    },
    {
      id: 'find',
      question: 'Ben looks for “invoice” in his 40,000 emails. How do you find them?',
      options: [
        weak(
          'scan',
          'Read his emails one by one: with only 40,000, a modern database is fast enough',
          'That is 2 GB to read for each search, and thousands of people search at the same time.',
        ),
        strong(
          'index',
          'An index of words for each mailbox, updated as emails arrive',
          'Good. For each word, the index lists his emails. Since nobody searches in somebody else’s, it splits the same way as mailboxes.',
        ),
        fair(
          'subject',
          'A database index on senders and subjects',
          'Cheap, and it answers many searches. This one was asked to cover the full text.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'The app opens. What does it ask the server for?',
    options: [
      {
        id: 'changes',
        label: 'What changed since the last change number it has',
        verdict: 'strong',
        reply:
          'Usually a tiny answer. It also covers emails read or deleted on another device, which a list of new ones would miss.',
      },
      {
        id: 'page',
        label: 'The 50 latest emails, each time',
        verdict: 'fair',
        reply:
          'Simple, and right for the first visit. Later, it sends 50 emails to show that one is new.',
      },
      {
        id: 'all',
        label: 'All unread emails with their full text, to be ready offline',
        verdict: 'weak',
        reply: 'Some people have 30,000 unread emails, and a phone.',
      },
    ],
  },
  trace: {
    prompt: 'An email arrives from another provider, for Ben.',
    steps: [
      'DNS tells the other server which machines receive our email',
      'We check that this server may send for that domain',
      'The spam and virus filters look at it',
      'It is saved in Ben’s mailbox, and attachments go to object storage',
      'We answer “received”, and the other server may forget it',
      ['Its words are added to Ben’s index', 'Ben’s phone is told that something is new'],
    ],
  },
  promises: [
    { when: ['sending', 'retry'], part: 'queue' },
    { when: ['sending', 'once'], part: 'queue' },
    { when: ['files', 'once'], part: 'storage' },
    { when: ['files', 'each'], part: 'storage' },
    { when: ['split', 'user'], part: 'shard' },
    { when: ['find', 'index'], part: 'index' },
  ],
  loadTest: {
    parts: ['index', 'storage'],
    cash: 1400,
    sizedBy: 'storage',
    revealedBy: 'volume',
    waves: [
      {
        name: 'One company moves in',
        forecast: 'Inboxes to open, emails to receive, and a few searches.',
        duration: 26,
        spawns: [
          { kind: 'read', rate: 5, shape: 'ramp' },
          { kind: 'write', rate: 4, shape: 'ramp' },
          { kind: 'search', rate: 3 },
          { kind: 'page', rate: 3 },
        ],
        bonus: 230,
      },
      {
        name: 'Open to everybody',
        forecast: 'More of everything. People import their old emails, and then look for them.',
        duration: 34,
        spawns: [
          { kind: 'read', rate: 8, shape: 'ramp' },
          { kind: 'write', rate: 8, shape: 'ramp' },
          { kind: 'search', rate: 10, shape: 'ramp' },
          { kind: 'page', rate: 6 },
        ],
        bonus: 880,
      },
      {
        name: 'Monday, nine o’clock',
        forecast: 'Everybody opens their inbox with the first coffee. Expect a surprise.',
        duration: 45,
        spawns: [
          { kind: 'read', rate: 13, shape: 'spike' },
          { kind: 'write', rate: 10, shape: 'ramp' },
          { kind: 'search', rate: 13, shape: 'ramp' },
          { kind: 'page', rate: 8 },
        ],
        incidents: [
          { at: 24, type: 'crash', target: 'db' },
          { at: 31, type: 'crash', target: 'server' },
        ],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['sending', 'live'],
        because: 'Screens freeze on slow mail servers, and people press “Send” again.',
        scale: { write: 1.4 },
      },
      {
        when: ['files', 'inside'],
        because: 'Presentations fill your databases. The extra disks cost $200.',
        cash: -200,
      },
      {
        when: ['files', 'each'],
        because: 'You store the same files hundreds of times, for $80.',
        cash: -80,
      },
      {
        when: ['split', 'sender'],
        because: 'Opening one inbox asks every database, so reads multiply.',
        scale: { read: 1.5 },
      },
      {
        when: ['find', 'scan'],
        because: 'Slow searches make people search again.',
        scale: { search: 1.4 },
      },
    ],
    tips: [
      { asked: 'search', wave: 0, text: 'Searches cover the full text.' },
      { asked: 'reliability', wave: 2, text: 'An email that we accepted must survive.' },
    ],
  },
  followUps: [
    deepDive(
      'twice',
      'You saved an email, but your “received” got lost. The other server sends it again.',
      'How do you avoid showing it twice?',
      [
        fair(
          'content',
          'Compare a hash of its content with recent emails',
          'It catches most of them. But a relay may add a line on the way, and two equal emails can both be meant.',
        ),
        strong(
          'id',
          'Look for its Message-ID in this mailbox',
          'Good. The sending program gives each email an id that stays the same in every attempt.',
        ),
        weak(
          'both',
          'Show both, because losing one would be worse',
          'Losing one would be worse, but you do not have to choose. The email carries an id.',
        ),
      ],
    ),
    deepDive(
      'reputation',
      'Your service is new. Other providers put your users’ emails into spam.',
      'What do you do?',
      [
        strong(
          'sign',
          'Sign emails, publish who may send for us, and increase the volume slowly',
          'Yes: DKIM, SPF and DMARC. Reputation belongs to your domain and addresses, and it is earned over weeks.',
        ),
        weak(
          'rotate',
          'Change the address of our servers each time one is blocked',
          'That is exactly what spammers do, and filters treat unknown addresses as such.',
        ),
        fair(
          'ask',
          'Ask people to mark our emails as “not spam”',
          'It does help a little. It cannot replace proof that the emails come from you.',
        ),
      ],
    ),
    deepDive(
      'threads',
      'Twelve emails belong to one conversation, and somebody changed the subject halfway.',
      'How do you group them?',
      [
        weak(
          'subject',
          'By subject, after removing “Re:” and “Fwd:”',
          'All emails called “Hello” become one conversation, and this one is cut in two.',
        ),
        fair(
          'people',
          'By subject and by the people in it',
          'A useful fallback when nothing else is known. The new subject still cuts it in two.',
        ),
        strong(
          'headers',
          'By their headers: each reply names the email it answers',
          'Right. In-Reply-To and References hold Message-IDs, whatever the subject says.',
        ),
      ],
    ),
    deepDive(
      'late',
      'The index is updated in the background, and it is 30 seconds late.',
      'Ben searches for an email that he just received. What does he see?',
      [
        strong(
          'recent',
          'It is found, because the newest emails are also searched directly',
          'Good. A few hundred recent emails are quick to read, and they cover what the index has not seen.',
        ),
        fair(
          'later',
          'Nothing yet. It appears half a minute later',
          'Often accepted, and simple. Say it aloud, because the email is there on his screen.',
        ),
        weak(
          'block',
          'We do not accept an email before it is in the index, so this cannot happen',
          'A slow index would now stop all incoming email. Receiving matters more than finding.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Mailboxes split by user',
      path: ['lb', 'server', 'shard', 'db', 'replica'],
      background: ['queue', 'worker', 'index', 'storage'],
      text: 'A whole mailbox lives in one place, with a copy in the other zone. Attachments are in object storage. Sending goes through a queue, and each mailbox has its own index of words.',
      when: 'you serve millions of mailboxes. This is the usual answer.',
    },
    {
      name: 'Everything is a file',
      path: ['lb', 'server', 'cache', 'storage'],
      background: ['queue', 'worker', 'index'],
      text: 'Emails never change, so their text goes to object storage as well. A small database keeps only lists, labels and what was read.',
      when: 'storage is your largest cost, and one more step to open an email is acceptable.',
    },
  ],
  cost: [2600, 3500],
  pitch:
    'Everything people do concerns one mailbox, so I split by user: one request asks one database, and the search index splits the same way. An email is confirmed only once it is saved in two places, because late is fine and lost is not. Outgoing emails wait in a queue and are retried for days. Attachments are stored once in object storage. An index of words is updated in the background, and the newest emails are searched directly.',
};
