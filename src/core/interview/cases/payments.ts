import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const payments: Interview = {
  id: 'payments',
  title: 'Design a payment system',
  company: 'Where a bug has a price',
  act: 8,
  concepts: ['Idempotency', 'Double-entry ledger', 'Unknown outcomes', 'Reconciliation'],
  practice: ['two-truths', 'lights-out', 'quote-unquote'],
  prompt:
    'Our shop sells to customers and pays its sellers. Design the system that moves the money. We use an outside provider for cards.',
  picks: 4,
  questions: [
    key(
      'twice',
      'What is worse: charging twice, or failing to charge?',
      'Charging twice. A failed payment can be tried again, but a double charge ends in the press.',
      'You did not ask about double charges. Avoiding them drives the whole design.',
    ),
    key(
      'volume',
      'How many payments a day?',
      'One million, with ten times the usual rate on sale days.',
      'You did not ask about volume. It is small, so you can choose correctness over speed.',
    ),
    key(
      'cards',
      'Do we see card numbers?',
      'Never. The provider collects them, and gives us a token.',
      'You did not ask about card numbers. If they touch your servers, strict audits cover all of them.',
    ),
    key(
      'records',
      'How do we know that our records are right?',
      'The provider sends a file every night with everything that really happened.',
      'You did not ask how to check your records. Two systems that hold money always drift apart.',
    ),
    useful(
      'capture',
      'Do we charge at the order or at shipping?',
      'Reserve the money at the order, and take it when we ship.',
    ),
    useful('refund', 'Do we handle refunds?', 'Yes, complete or partial, for up to a year.'),
    useful('currency', 'How many currencies?', 'Five now, more later.'),
    useful('audit', 'How long do we keep records?', 'Seven years, and nobody may change them.'),
    wasted('crypto', 'Do we accept cryptocurrency?', 'Let us keep this conversation pleasant.'),
    wasted('animation', 'Is there confetti after paying?', 'After the money arrived, perhaps.'),
    wasted(
      'blockchain',
      'Should the ledger be a blockchain?',
      'Only our company writes to it, so there is nobody to distrust.',
    ),
  ],
  estimates: [
    {
      id: 'rate',
      prompt: 'One million payments a day. How many per second, on average?',
      blindPrompt: {
        without: 'volume',
        prompt: 'You did not ask about volume. How many payments per second will you plan for?',
      },
      unit: 'payments per second',
      answer: 12,
      working:
        'Rate: 1 million ÷ 86,400 ≈ 12 per second, and 120 on sale days. One good database is enough.',
    },
    {
      id: 'unknown',
      prompt:
        'In one payment out of 10,000, the provider does not answer in time. How many a day have an unknown outcome?',
      unit: 'payments per day',
      answer: 100,
      working:
        'Unknown: 1 million ÷ 10,000 = 100 a day. This is not an edge case, it is a daily one.',
    },
    {
      id: 'ledger',
      prompt: 'Each payment writes 2 ledger lines of 500 bytes. How much is that after 7 years?',
      unit: 'TB',
      answer: 2.5,
      working: 'Ledger: 1 million × 2 × 500 bytes = 1 GB a day, about 2.5 TB in 7 years.',
    },
  ],
  decisions: [
    {
      id: 'twice',
      question: 'A customer clicks “Pay”, sees nothing, and clicks again. How do you charge once?',
      options: [
        strong(
          'key',
          'A unique key for each attempt to pay, sent again with each repeat',
          'Right. This is idempotency: the key goes with the request to the provider too, so nobody in the chain charges twice. Another card is another attempt, with a new key.',
        ),
        weak(
          'button',
          'Turn the button grey after the first click',
          'Do it, but phones also repeat requests by themselves, and people open two tabs.',
        ),
        fair(
          'recent',
          'Refuse a second payment of the same amount within a minute',
          'It catches most repeats. It also refuses a customer who really wants two coffees.',
        ),
      ],
    },
    {
      id: 'ledger',
      question: 'How do you record who owns how much?',
      options: [
        strong(
          'double',
          'A ledger where each movement has two lines that always add up to zero',
          'Good. Lines are only ever added, so you can explain any balance, and money cannot appear from nowhere.',
        ),
        weak(
          'balance',
          'A balance for each account, updated by each payment',
          'When a balance is wrong, nothing tells you why, and one day it will be wrong.',
        ),
        fair(
          'both',
          'A balance for each account, and next to it a log of all its changes',
          'Better. But when the two disagree, which one is right? Derive the balance from the lines.',
        ),
      ],
    },
    {
      id: 'timeout',
      question: 'You asked the provider to charge a card, and the answer never came. What now?',
      options: [
        strong(
          'unknown',
          'Ask again with the same key',
          'Yes. No answer is not a “no”. The same key makes it safe to ask, and their notification may arrive first.',
        ),
        weak(
          'failed',
          'Mark it as failed, tell the customer, and let them try again when they like',
          'The card may well have been charged. The second attempt is the double charge you were told to avoid.',
        ),
        fair(
          'manual',
          'Set it aside for a person to check',
          'Safe, and right for the last few. With a hundred a day, let a program ask first.',
        ),
      ],
    },
    {
      id: 'events',
      question: 'After a payment, the warehouse must be told. How do you make sure that it is?',
      options: [
        strong(
          'outbox',
          'Save the message in the same transaction as the payment',
          'Good. This is the outbox pattern: both exist or neither does, and a worker sends until it is confirmed.',
        ),
        weak(
          'after',
          'Save the payment, then send the message',
          'If you crash between the two, the customer paid and the parcel never leaves.',
        ),
        fair(
          'before',
          'Save the payment, and let a job look for unsent messages every hour',
          'Nothing is lost for good, but parcels wait up to an hour. Saving the message with the payment is as simple, and faster.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'How do you write an amount of money in the API?',
    options: [
      {
        id: 'minor',
        label: 'As a whole number of cents, with a currency code',
        verdict: 'strong',
        reply:
          'No rounding, and no doubt about what it means. Some currencies have no cents, so the code matters.',
      },
      {
        id: 'float',
        label: 'As a decimal number such as 19.99, with a currency code',
        verdict: 'weak',
        reply:
          'Many languages read this as a binary fraction, and 0.1 + 0.2 is not 0.3. Small errors add up to an audit.',
      },
      {
        id: 'text',
        label: 'As text such as “19.99”, with a currency code',
        verdict: 'fair',
        reply:
          'It avoids rounding, and some large providers do it. Everybody must then parse it with a decimal type.',
      },
    ],
  },
  trace: {
    prompt: 'A customer pays 40 dollars for an order.',
    steps: [
      'The request arrives with a unique key for this attempt to pay',
      'The payment is saved as “pending” under that key',
      'The provider is asked to reserve the money on the card, with the same key',
      'The payment becomes “reserved”, and an event is saved in the same transaction',
      [
        'The customer sees that the order is accepted',
        'A worker reads the event and tells the warehouse',
      ],
      'The parcel leaves: the money is taken, and two ledger lines record it',
    ],
  },
  promises: [{ when: ['events', 'outbox'], part: 'worker' }],
  loadTest: {
    cash: 1300,
    errorBudget: 140,
    copiesLag: true,
    sizedBy: 'rate',
    revealedBy: 'volume',
    waves: [
      {
        name: 'An ordinary Tuesday',
        forecast:
          'Payments, and people checking their orders. Somebody tests your defences. Databases have a switch here: Fast or Safe.',
        duration: 26,
        spawns: [
          { kind: 'write', rate: 4, shape: 'ramp' },
          { kind: 'read', rate: 6 },
          { kind: 'inject', rate: 0.3, from: 14 },
        ],
        bonus: 230,
      },
      {
        name: 'Pay day',
        forecast:
          'More of everything, thieves included. The card provider has asked for your patience.',
        duration: 36,
        spawns: [
          { kind: 'write', rate: 10, shape: 'ramp' },
          { kind: 'read', rate: 12, shape: 'ramp' },
          { kind: 'inject', rate: 0.7 },
          { kind: 'flood', rate: 25, from: 8, to: 28, shape: 'spike' },
        ],
        incidents: [{ at: 14, type: 'stall', who: 'The card provider', duration: 8 }],
        bonus: 1120,
      },
      {
        name: 'Black Friday',
        forecast: 'Ten times the usual rate. Expect more than one surprise.',
        duration: 55,
        spawns: [
          { kind: 'write', rate: 5 },
          { kind: 'write', rate: 17, from: 4, to: 34, shape: 'spike' },
          { kind: 'read', rate: 16, shape: 'ramp' },
          { kind: 'inject', rate: 0.9 },
          { kind: 'flood', rate: 25, from: 10, to: 34, shape: 'spike' },
        ],
        incidents: [
          { at: 8, type: 'stall', who: 'The card provider', duration: 14 },
          { at: 30, type: 'zoneOutage', zone: 'A', duration: 7 },
          { at: 45, type: 'zoneOutage', zone: 'B', duration: 7 },
        ],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['twice', 'button'],
        because: 'Repeated requests get through as new payments: a quarter more writes.',
        scale: { write: 1.25 },
      },
      {
        when: ['timeout', 'failed'],
        because: 'You charged some customers twice. Refunds and apologies cost $200.',
        cash: -200,
      },
      {
        when: ['ledger', 'balance'],
        because: 'Nobody can explain a missing $120, so the company writes it off.',
        cash: -120,
      },
    ],
    tips: [{ asked: 'twice', wave: 1, text: 'Refusing is acceptable. Being wrong is not.' }],
  },
  followUps: [
    deepDive(
      'nightly',
      'The provider’s nightly file lists a payment that you do not have.',
      'What do you do with it?',
      [
        strong(
          'add',
          'Add a correcting movement to the ledger, and find out why',
          'Right. The file shows what really happened. You add lines, and never edit old ones.',
        ),
        weak(
          'ignore',
          'Ignore it, because our own system is the source of truth for payments',
          'The money moved, whatever your database believes. The truth is at the bank.',
        ),
        fair(
          'refund',
          'Refund the customer at once, and apologise by email',
          'Sometimes correct. But perhaps they received their order, and only your record is missing.',
        ),
      ],
    ),
    deepDive(
      'cents',
      'A colleague stores prices as floating point numbers.',
      'What do you tell them?',
      [
        strong(
          'integer',
          'Store whole cents as integers',
          'Yes. Some currencies have no cents and some have three decimals, so the currency must decide.',
        ),
        weak(
          'round',
          'It is fine, as long as we round to two decimals before showing any price',
          'The error is in the stored value: 0.1 + 0.2 is not 0.3. It grows with each addition.',
        ),
        strong(
          'decimal',
          'Use the decimal type of the database for all amounts',
          'Correct in the database. Take care that no other program turns it into floating point on the way.',
        ),
      ],
    ),
    deepDive(
      'steps',
      'Suppose the money is taken at the order. You charge the customer, then reserve the item. The second step fails for good: it is out of stock.',
      'The two live in different systems. How do you get back to a clean state?',
      [
        strong(
          'compensate',
          'Undo the first step with a new one: refund the customer, and record why',
          'Good. This is a saga: each step has an opposite, and the state tells you which ones to run.',
        ),
        fair(
          'two',
          'Use one transaction across both systems, so that both happen or neither',
          'Two-phase commit does that in theory. Card networks do not take part in your transactions.',
        ),
        weak(
          'delete',
          'Delete the payment from our database, as if it never happened',
          'The customer’s money is still gone, and now nobody knows that it was ever here.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Ledger, states and a queue',
      path: ['limiter', 'waf', 'lb', 'server', 'db', 'replica'],
      background: ['queue', 'worker'],
      text: 'Each payment is a row that moves through clear states, with a unique key. A double-entry ledger lives in the same transactional database. Workers call the provider and compare records every night.',
      when: 'you have no strong reason not to. The volume is small, so one strong primary with a replica is the right tool.',
    },
    {
      name: 'Split by account',
      path: ['waf', 'lb', 'asg', 'shard', 'db', 'replica'],
      background: ['queue', 'worker'],
      text: 'The same design, with accounts spread over several databases. A transfer between two of them becomes a saga.',
      when: 'you are the provider, with thousands of payments per second.',
    },
  ],
  cost: [2800, 3600],
  pitch:
    'Twelve payments per second is nothing, so I spend the design on being right. Each attempt to pay has a unique key that travels to the provider, so a repeated request returns the first result. A payment without an answer is unknown, not failed, and we ask again with the same key. Money moves in a double-entry ledger where lines are only added, in one transactional database with a replica. Every night we compare with the provider’s file, because two systems always drift apart.',
};
