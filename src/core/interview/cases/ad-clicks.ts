import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const adClicks: Interview = {
  id: 'ad-clicks',
  title: 'Design ad click counting',
  company: 'A stream of events, and invoices',
  act: 7,
  concepts: ['Event streams', 'Time windows', 'Late events', 'Counting exactly once'],
  practice: ['dashboard', 'black-friday', 'shard-happens'],
  prompt:
    'Advertisers pay for each click. They want a dashboard that shows clicks per minute, and a correct invoice at the end of the month. Design it.',
  picks: 4,
  questions: [
    key(
      'volume',
      'How many clicks a day?',
      'One billion, on one million ads.',
      'You did not ask how many clicks there are. It makes one database row per click painful.',
    ),
    key(
      'delay',
      'How fresh must the dashboard be?',
      'A minute or two late is fine.',
      'You did not ask how fresh the figures must be. A minute of delay lets you count in groups.',
    ),
    key(
      'exact',
      'How exact must the numbers be?',
      'The dashboard can be off slightly. The invoice cannot.',
      'You did not ask how exact the counts must be. The dashboard needs speed, and the bill needs proof.',
    ),
    key(
      'late',
      'Can clicks arrive late?',
      'Yes. Phones lose their connection, and send clicks minutes later, sometimes hours.',
      'You did not ask about late clicks. They decide when a minute is really over.',
    ),
    useful(
      'filters',
      'By what do advertisers filter?',
      'By ad, country and device, over any period.',
    ),
    useful('fraud', 'Do we detect fake clicks?', 'Another team marks them within a day.'),
    useful('raw', 'How long do we keep single clicks?', 'A year, for disputes.'),
    wasted('colour', 'Which colour are the charts?', 'Whichever makes the line go up.'),
    wasted('blocker', 'What about ad blockers?', 'We do not count what we do not see.'),
    wasted('kind', 'Are these the annoying kind of ads?', 'They pay for this interview.'),
  ],
  estimates: [
    {
      id: 'rate',
      prompt: 'One billion clicks a day. How many per second, on average?',
      blindPrompt: {
        without: 'volume',
        prompt: 'You did not ask about volume. How many clicks per second will you plan for?',
      },
      unit: 'clicks per second',
      answer: 12_000,
      working: 'Rate: 1 billion ÷ 86,400 ≈ 12,000 per second. Plan for five times that at peak.',
    },
    {
      id: 'raw',
      prompt: 'Each click takes 200 bytes. How much raw data is that per day?',
      unit: 'GB per day',
      answer: 200,
      working: 'Raw: 1 billion × 200 bytes = 200 GB a day, or 73 TB for a year.',
    },
    {
      id: 'rows',
      prompt:
        'You store one row per ad per minute, at most. For 1 million ads, how many rows a day? Answer in millions.',
      unit: 'million rows',
      answer: 1440,
      working:
        'Rows: 1 million ads × 1,440 minutes = 1,440 million at most. Most ads have no click in most minutes, so the real number is far lower. Splitting by country and device adds more rows.',
    },
  ],
  decisions: [
    {
      id: 'intake',
      question: 'A click arrives. Where do you put it first?',
      options: [
        strong(
          'log',
          'At the end of a log that is split over several machines',
          'Good. Writing is cheap, nothing is lost if the counting stops, and you can read the past again.',
        ),
        weak(
          'counter',
          'In the database, by adding one to the counter of that ad and minute',
          'Popular ads become a queue for one row. And when a number is wrong, you cannot count again.',
        ),
        fair(
          'rows',
          'In the database, as one row per click',
          'You keep everything, which is right. But dashboards then add up a billion rows a day while you insert more.',
        ),
      ],
    },
    {
      id: 'window',
      question: 'A click made at 12:00:58 reaches you at 12:03. In which minute does it count?',
      options: [
        strong(
          'event',
          '12:00, and we correct that minute afterwards',
          'Right. Count by event time, and let a watermark decide how long to wait for late ones.',
        ),
        fair(
          'arrival',
          '12:03, when we received it, so that finished minutes never change',
          'Simple, and each minute is final at once. But after a network failure, you show a peak that never happened.',
        ),
        weak(
          'drop',
          'None: it is too late, because that minute has already been shown',
          'You just gave away paid clicks. The invoice must include them.',
        ),
      ],
    },
    {
      id: 'once',
      question:
        'The machine that counts crashes and starts again. How do you avoid counting twice?',
      options: [
        strong(
          'checkpoint',
          'It saves its counts and its position in the log together, and resumes from there',
          'Good. Repeated work then replaces the same result instead of adding to it.',
        ),
        weak(
          'reset',
          'It continues from the newest click',
          'All clicks that arrived during the crash are never counted.',
        ),
        fair(
          'ids',
          'It remembers the id of each click it has counted',
          'Correct, but remembering billions of ids is a large system of its own. Keep them for short periods only.',
        ),
      ],
    },
    {
      id: 'store',
      question: 'Where do dashboards read “clicks by country, last 30 days” from?',
      options: [
        strong(
          'columns',
          'A columnar database with click totals per minute, ad, country and device',
          'Right. It reads only the columns it needs, and adds up millions of rows in a fraction of a second.',
        ),
        fair(
          'relational',
          'The main relational database, with good indexes',
          'It works for a while. Then one advertiser asks for a full year, and everybody else waits.',
        ),
        weak(
          'raw',
          'The log of raw clicks, so that the numbers are always exact',
          'You would read 6 TB to draw one line on a chart.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'What does an advertiser’s dashboard ask for?',
    options: [
      {
        id: 'range',
        label: 'GET /ads/{id}/clicks?from=…&to=…&per=hour',
        verdict: 'strong',
        reply:
          'The caller chooses how fine the answer is, so a month costs 720 points and not 43,000.',
      },
      {
        id: 'minutes',
        label: 'GET /ads/{id}/clicks?day=…, always per minute',
        verdict: 'fair',
        reply:
          'Easy to cache, since past days never change. A yearly chart becomes 365 calls that the browser must add up.',
      },
      {
        id: 'raw',
        label: 'GET /ads/{id}/events, and the dashboard counts them',
        verdict: 'weak',
        reply:
          'A popular ad has millions of clicks a day. You would send them all to draw one line.',
      },
    ],
  },
  trace: {
    prompt: 'Somebody clicks an ad at 12:00:58.',
    steps: [
      'The click arrives with the id made when the ad was shown, and goes into the log',
      'The visitor is redirected at once',
      'A stream processor reads the click from its partition',
      'Repeated clicks are filtered out',
      'It is added to the count of 12:00, by the time of the click',
      'The total is written to the columnar store',
      'The invoice is later checked against the raw log',
    ],
  },
  promises: [{ when: ['intake', 'log'], part: 'queue' }],
  loadTest: {
    parts: ['storage'],
    cash: 1350,
    errorBudget: 100,
    sizedBy: 'rate',
    revealedBy: 'volume',
    prebuilt: {
      nodes: [
        { kind: 'shard', x: 13, y: 4 },
        { kind: 'db', x: 15, y: 2 },
        { kind: 'db', x: 15, y: 7 },
      ],
      links: [
        [0, 1],
        [0, 2],
      ],
    },
    waves: [
      {
        name: 'A few campaigns',
        forecast: 'Clicks to record, dashboards to draw.',
        duration: 26,
        spawns: [
          { kind: 'write', rate: 8, shape: 'ramp' },
          { kind: 'read', rate: 5 },
        ],
        bonus: 160,
      },
      {
        name: 'A big brand signs',
        forecast: 'Clicks double. Somebody also pays for fake ones.',
        duration: 34,
        spawns: [
          { kind: 'write', rate: 18, shape: 'ramp' },
          { kind: 'read', rate: 8 },
          { kind: 'flood', rate: 30, from: 8, to: 28, shape: 'spike' },
        ],
        bonus: 1390,
      },
      {
        name: 'The championship final',
        forecast:
          'The most expensive ad of the year, and most clicks are for that one. Expect a surprise.',
        duration: 45,
        spawns: [
          { kind: 'write', rate: 9, hot: 0.8 },
          { kind: 'write', rate: 18, from: 4, to: 40, shape: 'spike', hot: 0.8 },
          { kind: 'read', rate: 12, shape: 'ramp' },
          { kind: 'flood', rate: 30, from: 8, to: 34, shape: 'spike' },
        ],
        incidents: [{ at: 24, type: 'zoneOutage', zone: 'A', duration: 10 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['intake', 'counter'],
        because: 'Clicks fight over the same counters and are sent again: a quarter more writes.',
        scale: { write: 1.25 },
      },
      {
        when: ['store', 'raw'],
        because: 'Each chart reads the raw clicks: twice as many reads.',
        scale: { read: 2 },
      },
      {
        when: ['window', 'drop'],
        because: 'You dropped late clicks, so you could not bill them: $150 less.',
        cash: -150,
      },
    ],
    tips: [{ asked: 'delay', wave: 2, text: 'Clicks may wait a minute before they are counted.' }],
  },
  followUps: [
    deepDive(
      'hot',
      'One ad gets a third of all clicks. The log is split by ad.',
      'One machine is drowning, and the others are idle. What do you do?',
      [
        strong(
          'split',
          'Split that ad over several parts, then add them up',
          'Yes. Counts can be added in any order, which is what makes this easy.',
        ),
        weak(
          'machines',
          'Add machines to the cluster, so that each one has less to do',
          'The ad still goes to one of them. The new ones will be idle too.',
        ),
        fair(
          'early',
          'Add up clicks on the servers that receive them, before the log',
          'It shrinks the problem a lot. But a server that crashes loses its small total, unless you also keep the raw clicks.',
        ),
      ],
    ),
    deepDive(
      'bug',
      'For three days, a bug counted clicks from tablets twice.',
      'How do you repair the figures?',
      [
        strong(
          'replay',
          'Fix the code, then count those days again',
          'Right. This is why you keep raw events, and why a result is replaced rather than added to.',
        ),
        weak(
          'half',
          'Divide the tablet figures of those days by two',
          'It might be close. Try to explain “close” to an advertiser who receives an invoice.',
        ),
        fair(
          'credit',
          'Leave the figures, and give the advertisers a credit',
          'A kind gesture that the finance team may like. The dashboard stays wrong forever.',
        ),
      ],
    ),
    deepDive(
      'invoice',
      'The dashboard says 10,412 clicks. The invoice says 10,398.',
      'How can both exist, and which one is right?',
      [
        strong(
          'batch',
          'The invoice: it is counted again at night, with late clicks in and fake ones out',
          'Good. One path is fast and one is exact. Tell advertisers that figures settle within a day.',
        ),
        weak(
          'dashboard',
          'The dashboard, because it is live',
          'It has not yet heard about the clicks that were marked as fraud.',
        ),
        fair(
          'same',
          'Neither: both must come from the same count',
          'A clean goal, and stream processors make it possible. You still have to wait for fraud and late clicks.',
        ),
      ],
    ),
    deepDive(
      'repeat',
      'A phone loses its connection, and sends the same click twice.',
      'How do you bill it once?',
      [
        strong(
          'id',
          'Each click carries an id, and repeats are dropped within a time window',
          'Good. The window keeps the list of known ids small. The nightly recount catches the rest.',
        ),
        fair(
          'night',
          'Remove repeats in the nightly recount only',
          'The invoice is right. The dashboard shows too much all day, and advertisers stop their ads too early.',
        ),
        weak(
          'address',
          'Ignore a second click that comes from the same address',
          'An office or a mobile network shares one address between thousands of people.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Log, windows, columns',
      path: ['lb', 'server', 'queue', 'worker', 'db'],
      background: ['storage'],
      text: 'Clicks go to a partitioned log. A stream processor counts them per minute of event time, and writes totals to a columnar store. Raw clicks are kept in object storage, and counted again each night for invoices.',
      when: 'you want the usual answer. It gives a quick view, and one you can prove.',
    },
    {
      name: 'Hourly batch only',
      path: ['lb', 'asg', 'queue', 'worker', 'storage'],
      text: 'Raw clicks go to object storage. A job counts them every hour, and dashboards show the last full hour.',
      when: 'advertisers accept an hour of delay. Much less to run, and just as exact.',
    },
  ],
  cost: [3300, 4200],
  pitch:
    'I keep every click in an append-only log, because anything I count can then be counted again. A stream processor groups clicks by the minute in which they happened, waits a little for late ones, and saves its counts together with its position, so a crash does not count twice. Dashboards read these totals from a columnar store. Invoices come from a nightly recount of the raw clicks, after fraud is removed. The dashboard is fast, the invoice is exact, and I tell people which is which.',
};
