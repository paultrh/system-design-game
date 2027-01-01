import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const ticketBooking: Interview = {
  id: 'ticket-booking',
  title: 'Design a ticket sale',
  company: 'Two million fans, 50,000 seats',
  act: 4,
  concepts: ['Contention', 'Temporary holds', 'Waiting rooms', 'Never selling twice'],
  practice: ['black-friday', 'surge-pricing'],
  prompt:
    'Fans choose their seats for a concert on a map and pay online. When a big tour opens, everybody arrives in the same second. Design the sale.',
  picks: 4,
  questions: [
    key(
      'oversell',
      'Can we ever sell the same seat twice?',
      'Never. I would rather refuse a sale than make two people fight over a chair.',
      'You did not ask about selling a seat twice. That one rule decides where you need strict consistency.',
    ),
    key(
      'crowd',
      'How many people arrive when a sale opens?',
      'Two million for the biggest tours, for 50,000 seats.',
      'You did not ask about the opening crowd. The average is quiet, and the first minute is everything.',
    ),
    key(
      'hold',
      'Is a seat reserved while somebody pays?',
      'Yes, for ten minutes. After that it goes back on sale.',
      'You did not ask what happens during payment. Seats need a state between free and sold.',
    ),
    key(
      'fair',
      'Does the order of arrival matter?',
      'It should feel fair, and bots must not get everything.',
      'You did not ask about fairness and bots. Without it, scripts buy the best seats in seconds.',
    ),
    useful(
      'map',
      'Must the seat map be exact at every moment?',
      'A few seconds late is fine, if we check again when somebody picks a seat.',
    ),
    useful(
      'payment',
      'Do we handle payment ourselves?',
      'No, a payment provider does. It takes a few seconds and sometimes fails.',
    ),
    useful('limit', 'How many tickets may one person buy?', 'Six.'),
    wasted('artist', 'Which artist is it?', 'One that your nephew likes.'),
    wasted(
      'pdf',
      'Should tickets be a PDF or a pass?',
      'Both, later. It does not affect the sale.',
    ),
    wasted('ai', 'Could AI predict which seats people want?', 'Perhaps. First, let us sell them.'),
  ],
  estimates: [
    {
      id: 'refresh',
      prompt: '2 million people refresh the seat map every 5 seconds. How many reads per second?',
      blindPrompt: {
        without: 'crowd',
        prompt:
          'You did not ask about the crowd. How many reads of the seat map per second will you plan for?',
      },
      unit: 'reads per second',
      answer: 400_000,
      working: 'Reads: 2 million ÷ 5 seconds = 400,000 per second.',
    },
    {
      id: 'sales',
      prompt: '50,000 seats are sold in about 10 minutes. How many sales per second?',
      unit: 'sales per second',
      answer: 83,
      working:
        'Sales: 50,000 ÷ 600 seconds ≈ 83 per second. Any database can do that. What is hard is that everybody wants the same rows.',
    },
    {
      id: 'size',
      prompt: 'Each seat takes 200 bytes. How much data is the seat map of one concert?',
      unit: 'MB',
      answer: 10,
      working:
        'Seat map: 50,000 × 200 bytes = 10 MB. Do not send it all on each refresh: the drawing comes from a CDN, and free or taken is one bit per seat, about 6 KB.',
    },
  ],
  decisions: [
    {
      id: 'seat',
      question: 'Two fans click the same seat at the same moment. How do you choose one?',
      options: [
        strong(
          'conditional',
          'One update: mark it held until 20:10, only if it is free',
          'Right. The database lets one update win, the other sees no change, and a hold that has expired counts as free.',
        ),
        strong(
          'redis',
          'A lock with an expiry in a memory store, then the database',
          'Fast and common. The memory store can lose a lock, so the database must still refuse a second sale, as you plan.',
        ),
        weak(
          'transaction',
          'Keep a database lock on the seat while the fan pays',
          'Ten minutes of open transactions, one for each fan. The database runs out of connections at once.',
        ),
      ],
    },
    {
      id: 'crowd',
      question: 'Two million people arrive for 50,000 seats. How do you handle the crowd?',
      options: [
        strong(
          'room',
          'A waiting room that lets people in gradually',
          'Yes. You decide how much load reaches the sale, and people see their place in line instead of errors.',
        ),
        fair(
          'scale',
          'Start many extra servers just before the sale',
          'You need some of that. But more servers only bring more people to the same rows in the same database.',
        ),
        weak(
          'race',
          'Nothing special: seats go to those who click first, which is fair to everybody',
          'Fans with a slow connection lose to bots, and most people only see an error page.',
        ),
      ],
    },
    {
      id: 'map',
      question: 'Where does the seat map that everybody refreshes come from?',
      options: [
        strong(
          'cached',
          'A copy in memory, renewed each second or two',
          'Good: thousands of readers share one query. Somebody will click a seat that just went, and the hold tells them so.',
        ),
        weak(
          'primary',
          'The primary database, so that it is always exact',
          'It is already old when it reaches the screen, and reading it starves the sales you came for.',
        ),
        fair(
          'push',
          'Changes pushed to every open page',
          'The nicest experience, at the price of two million open connections. Do it for those already let in.',
        ),
      ],
    },
    {
      id: 'pay',
      question: 'The payment succeeds, but your server crashes before saving it. Now what?',
      options: [
        strong(
          'confirm',
          'The provider’s own notification confirms the order',
          'Good. The order id makes repeats harmless, and the sale completes even without the browser. This notification is called a webhook.',
        ),
        weak(
          'again',
          'Ask the fan to pay again, and refund the first payment later',
          'They already paid. You will meet them on social media, then at their bank.',
        ),
        fair(
          'nightly',
          'Compare all orders with the provider’s records every night',
          'You need that as a safety net. Alone, it comes hours after the seat was resold to somebody else.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'Which calls lead to a sold seat?',
    options: [
      {
        id: 'hold',
        label: 'POST /holds for the seats, then POST /orders with the id of the hold',
        verdict: 'strong',
        reply:
          'The hold is a thing of its own, with an owner and an end. The order then only has to check that it is still valid.',
      },
      {
        id: 'buy',
        label: 'POST /orders with the seats and the card, in one call',
        verdict: 'weak',
        reply:
          'Fans would type their card number before knowing whether the seat is theirs, and thousands would fail at the end.',
      },
      {
        id: 'patch',
        label: 'PATCH /seats/{id} with the state “held”, then with “sold”',
        verdict: 'fair',
        reply:
          'It can work, but clients now write the state of your stock. Who may set “sold”, and what happens if they never do?',
      },
    ],
  },
  trace: {
    prompt: 'Suppose the holds are kept in the database. A fan has waited in line and picks 14C.',
    steps: [
      'The waiting room lets the fan in, with a signed pass',
      'The seat map comes from the copy in memory',
      'One conditional update holds the seat until 20:10',
      'The payment provider charges the card',
      'The provider’s notification confirms the order',
      'The seat is marked as sold, and the ticket is sent by a worker',
    ],
  },
  promises: [
    { when: ['crowd', 'room'], part: ['limiter', 'queue'] },
    { when: ['map', 'cached'], part: 'cache' },
  ],
  loadTest: {
    cash: 1150,
    sizedBy: 'refresh',
    revealedBy: 'crowd',
    waves: [
      {
        name: 'A small theatre',
        forecast: 'People look at the map, and some buy.',
        duration: 25,
        spawns: [
          { kind: 'read', rate: 12, shape: 'ramp' },
          { kind: 'write', rate: 2 },
        ],
        bonus: 200,
      },
      {
        name: 'Fan club presale',
        forecast: 'Loyal fans, and scripts that pretend to be fans.',
        duration: 32,
        spawns: [
          { kind: 'read', rate: 22, shape: 'ramp' },
          { kind: 'write', rate: 10, from: 4, to: 22, shape: 'spike' },
          { kind: 'write', rate: 1 },
          { kind: 'flood', rate: 80, from: 4, to: 26, shape: 'spike' },
        ],
        bonus: 490,
      },
      {
        name: 'The world tour opens',
        forecast: 'Everybody at 10:00 sharp. Expect a surprise.',
        duration: 42,
        spawns: [
          { kind: 'read', rate: 34, shape: 'spike' },
          { kind: 'write', rate: 16, from: 4, to: 24, shape: 'spike' },
          { kind: 'write', rate: 1 },
          { kind: 'flood', rate: 130, from: 4, to: 30, shape: 'spike' },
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
        when: ['crowd', 'room'],
        because: 'Your waiting room spreads the crowd: a fifth fewer reads and half the bots.',
        scale: { read: 0.8, flood: 0.5 },
      },
      {
        when: ['crowd', 'race'],
        because: 'Nothing slows the crowd down, so bots come in greater numbers.',
        scale: { flood: 1.4 },
      },
      {
        when: ['seat', 'transaction'],
        because: 'Your long database locks pile up. Buyers click again: a third more writes.',
        scale: { write: 1.35 },
      },
      {
        when: ['map', 'primary'],
        because: 'Every refresh asks for exact data, so the map is read more often.',
        scale: { read: 1.25 },
      },
    ],
    tips: [{ asked: 'fair', wave: 1, text: 'Decide who gets in before they reach the servers.' }],
  },
  followUps: [
    deepDive(
      'expire',
      'Holds last ten minutes, and nobody clicks “I give up”.',
      'How does an abandoned seat go back on sale?',
      [
        strong(
          'time',
          'A hold past its time simply counts as free',
          'Good. It is correct even if every clean-up job is dead.',
        ),
        fair(
          'job',
          'A job looks for old holds every minute, and frees their seats',
          'It works, with two costs: seats return late, and when the job stops, they never return.',
        ),
        weak(
          'browser',
          'The browser cancels the hold when the page is closed',
          'Phones run out of battery and tunnels exist. Never depend on a goodbye.',
        ),
      ],
    ),
    deepDive(
      'together',
      'A family wants four seats side by side.',
      'Three are held, and the fourth was just taken. What do you do?',
      [
        strong(
          'all',
          'Hold all four in one transaction, or none',
          'Right. The seats of one concert live in one database, so this stays simple and cheap.',
        ),
        weak(
          'one',
          'Hold them one by one, and keep what you got',
          'The family now holds three seats they do not want, during the only minute that counts.',
        ),
        fair(
          'undo',
          'Hold them one by one, and release them if one fails',
          'It works. For a moment, though, other fans see seats taken that nobody will buy.',
        ),
      ],
    ),
    {
      ...deepDive(
        'shard',
        'You now sell a thousand events at the same time.',
        'How do you split the data?',
        [
          strong(
            'event',
            'By event: all seats of a concert in one place',
            'Yes. Each sale stays a simple local transaction, and events do not disturb each other.',
          ),
          weak(
            'user',
            'By customer, since that spreads the load evenly',
            'One concert is now spread over every shard, and holding a seat needs all of them to agree.',
          ),
          fair(
            'section',
            'By section of the venue',
            'It helps the very largest sale, but “best seats together” now has to ask several shards.',
          ),
        ],
      ),
      needs: 'shard',
    },
    deepDive(
      'late',
      'The payment is confirmed at minute 11. The hold ended at minute 10, and the seat was sold again.',
      'What do you do?',
      [
        strong(
          'refund',
          'Confirm if the seat is still theirs or still free, otherwise refund at once',
          'Right. The same conditional update protects you here. An apology is cheaper than two people on one seat.',
        ),
        fair(
          'extend',
          'Extend the hold when payment starts',
          'It makes this rare, and good systems do it. A slow bank can still arrive after the extension.',
        ),
        weak(
          'back',
          'Give the seat back to the first fan, since they paid before the second one',
          'The second fan has a ticket too. You promised never to sell a seat twice.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Waiting room and strict seats',
      path: ['limiter', 'lb', 'server', 'cache', 'db'],
      background: ['queue', 'worker'],
      text: 'A waiting room lets people in at the pace the sale can take. The map comes from memory, and one conditional update in a single primary decides who holds a seat. Emails and tickets go through a queue.',
      when: 'you want the answer most interviewers expect. Only the hold needs to be strict.',
    },
    {
      name: 'One queue per event',
      path: ['cdn', 'limiter', 'lb', 'asg', 'queue'],
      background: ['worker', 'db'],
      text: 'Requests for seats line up in a queue, and one worker per event handles them in order. Fans see “we are finding your seats”.',
      when: 'fans agree to wait a few seconds, and seats are assigned rather than chosen.',
    },
  ],
  cost: [1950, 2600],
  pitch:
    'Only 83 sales happen per second, so throughput is not the problem: contention is. A waiting room controls how many people reach the sale, and the map they refresh comes from memory. Choosing a seat is one conditional update that sets a ten-minute hold, so exactly one fan wins and abandoned holds expire by themselves. The payment provider’s notification confirms the order, with an id that makes repeats harmless.',
};
