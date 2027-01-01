import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const metrics: Interview = {
  id: 'metrics',
  title: 'Design metrics and alerts',
  company: 'As asked about Datadog and Prometheus',
  act: 8,
  concepts: ['Time series', 'Downsampling', 'Cardinality', 'Alerts people trust'],
  practice: ['every-second', 'works-on-my-machine', 'dashboard'],
  prompt:
    '10,000 machines report how they feel: CPU, memory, errors, response times. Engineers look at charts, and are woken up when something breaks. Design it.',
  picks: 4,
  questions: [
    key(
      'volume',
      'How many measurements do we receive?',
      '10,000 machines, 100 metrics each, every 10 seconds.',
      'You did not ask about volume. Machines never sleep, so this stream is constant and very large.',
    ),
    key(
      'keep',
      'How long do we keep them?',
      'In full detail for two weeks. After that, one point per hour is enough, for two years.',
      'You did not ask how long data is kept. Detail is the expensive part, and nobody needs it for old data.',
    ),
    key(
      'alert',
      'How fast must an alert arrive?',
      'Within a minute or two.',
      'You did not ask about alerts. They are the reason why the system exists.',
    ),
    key(
      'lose',
      'May we lose some measurements?',
      'A few, yes. The next one comes in ten seconds. But never lose an alert.',
      'You did not ask what may be lost. That separates this system from a payment system.',
    ),
    useful('labels', 'Can teams add their own labels?', 'Yes, such as the region or the version.'),
    useful('query', 'What do people look at?', 'Nearly always the last few hours.'),
    wasted('dark', 'Do the dashboards have a dark mode?', 'They have only a dark mode.'),
    wasted('tv', 'Which television do we hang on the wall?', 'A large one that nobody looks at.'),
    wasted('logs', 'Do we also store all the logs?', 'No. Another team, another hour.'),
  ],
  estimates: [
    {
      id: 'points',
      prompt: '10,000 machines send 100 metrics every 10 seconds. How many points per second?',
      blindPrompt: {
        without: 'volume',
        prompt:
          'You did not ask about volume. 10,000 machines send 100 metrics every 10 seconds. How many points per second?',
      },
      unit: 'points per second',
      answer: 100000,
      working: 'Points: 10,000 × 100 ÷ 10 seconds = 100,000 per second.',
    },
    {
      id: 'storage',
      prompt: 'Each point takes 16 bytes: a time and a value. How many GB is that per day?',
      unit: 'GB',
      answer: 138,
      working:
        'Storage: 100,000 × 86,400 × 16 bytes ≈ 138 GB a day. Neighbouring points are alike, so good compression brings it below 2 bytes each, about 17 GB.',
    },
    {
      id: 'series',
      prompt:
        'One metric is sent by 10,000 machines. A team adds a label with 50 possible values, and each machine uses all of them. How many series does this one metric now have?',
      unit: 'series',
      answer: 500000,
      working:
        'Series: 10,000 × 50 = 500,000, for one metric. Each combination of labels is a series of its own.',
    },
  ],
  decisions: [
    {
      id: 'collect',
      question: 'How do measurements reach you?',
      options: [
        strong(
          'agent',
          'An agent on each machine sends them in batches',
          'Good. The agent keeps some minutes in memory if you are away. This is push, as in Datadog.',
        ),
        strong(
          'pull',
          'The monitoring system asks each machine every ten seconds',
          'Good. This is pull, as in Prometheus. A machine that does not answer is news in itself.',
        ),
        weak(
          'direct',
          'Each application writes every measurement to the database when it happens',
          'A busy application would spend its time on reporting that it is busy.',
        ),
      ],
    },
    {
      id: 'store',
      question: 'Where do you store 100,000 points per second?',
      options: [
        strong(
          'series',
          'In a time-series database',
          'Right. It writes in order, compresses neighbours, and drops old blocks at once.',
        ),
        weak(
          'rows',
          'In a relational table, one row for each point, with an index on time and machine',
          'Almost nine billion rows a day. The index alone could be as large as the data.',
        ),
        fair(
          'wide',
          'In a wide-column store, one row per series and hour',
          'It takes these writes well, and several products began like this. You build compression and queries yourself.',
        ),
      ],
    },
    {
      id: 'old',
      question: 'What happens to old data?',
      options: [
        strong(
          'down',
          'It is reduced to one point per hour, with minimum, maximum and average',
          'Good. A chart of a year has a thousand pixels. The maximum keeps the peaks visible.',
        ),
        fair(
          'all',
          'Everything is kept, because storage is cheap and we may need it one day',
          'It meets the need, and about 13 TB after compression is affordable. But a chart of one year would read far too many points.',
        ),
        weak(
          'drop',
          'It is deleted after two weeks',
          'They asked for two years. Nobody could compare this December with the last one.',
        ),
      ],
    },
    {
      id: 'rule',
      question: 'When does an alert wake somebody up?',
      options: [
        strong(
          'users',
          'When users are affected for a full minute: errors, or slow answers',
          'Yes. Alert on what people feel, and use the rest to find the cause.',
        ),
        weak(
          'point',
          'When any measurement crosses its limit',
          'CPU reaches 95% every night during the backup. After a week, nobody reads the alerts.',
        ),
        fair(
          'cpu',
          'When the CPU of a machine is above 90% for five minutes',
          'Better than one point. But a busy machine is not always a problem, and a broken one can be very calm.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'What identifies one series of measurements?',
    options: [
      {
        id: 'labels',
        label: 'A name and a few labels: http_errors{service="cart", zone="b"}',
        verdict: 'strong',
        reply:
          'Labels let people group and filter. Keep their values few, because each combination is a new series.',
      },
      {
        id: 'user',
        label: 'A name and all we know, such as the user id and the request id',
        verdict: 'weak',
        reply:
          'Every user creates new series, and the index outgrows the data. Details of one request belong in logs or traces.',
      },
      {
        id: 'path',
        label: 'One long name: prod.zone-b.cart.http.errors',
        verdict: 'fair',
        reply:
          'It works while everybody agrees on the order of the parts. “All zones together” is then a matter of wildcards.',
      },
    ],
  },
  trace: {
    prompt: 'Suppose agents push their numbers. Errors rise in the cart service.',
    steps: [
      'The agent on each machine adds up the errors of ten seconds',
      'A batch goes to the ingestion servers',
      'The queue holds it while the store is busy',
      'A worker writes the points to the time-series store',
      'The alert rule reads the last minute, and sees that users are affected',
      'One grouped message wakes the person on call',
    ],
  },
  promises: [{ when: ['store', 'series'], part: 'timeseries' }],
  loadTest: {
    parts: ['timeseries', 'queue'],
    cash: 1300,
    sizedBy: 'points',
    revealedBy: 'volume',
    waves: [
      {
        name: 'The first thousand machines',
        forecast:
          'A constant stream of points, and a few charts. The database holds the accounts and the rules for alerts.',
        duration: 26,
        spawns: [
          { kind: 'metric', rate: 11, shape: 'ramp' },
          { kind: 'trend', rate: 2 },
          { kind: 'read', rate: 1 },
        ],
        bonus: 360,
      },
      {
        name: 'All machines',
        forecast: 'Every team installs the agent.',
        duration: 34,
        spawns: [
          { kind: 'metric', rate: 22, shape: 'ramp' },
          { kind: 'trend', rate: 4 },
          { kind: 'read', rate: 2 },
        ],
        bonus: 620,
      },
      {
        name: 'A bad night',
        forecast: 'Points keep coming. Expect a surprise, and expect everybody to look at it.',
        duration: 48,
        spawns: [
          { kind: 'metric', rate: 26, shape: 'ramp' },
          { kind: 'trend', rate: 4 },
          { kind: 'trend', rate: 10, from: 23, to: 44, shape: 'spike', follows: true },
          { kind: 'read', rate: 3 },
        ],
        incidents: [{ at: 20, type: 'zoneOutage', zone: 'A', duration: 10 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['collect', 'direct'],
        because: 'Points arrive one by one instead of in batches: a quarter more requests.',
        scale: { metric: 1.25 },
      },
      { when: ['old', 'all'], because: 'Keeping every point forever costs $200.', cash: -200 },
      {
        when: ['store', 'rows'],
        because: 'Each chart reads thousands of rows, which is as much work as more charts.',
        scale: { trend: 1.4 },
      },
    ],
    tips: [
      {
        asked: 'lose',
        wave: 2,
        text: 'Points may wait in a queue. Nobody will miss a few seconds.',
      },
    ],
  },
  followUps: [
    deepDive(
      'labels',
      'A team adds the user id as a label. An hour later, the system runs out of memory.',
      'What happened, and what do you do?',
      [
        strong(
          'limit',
          'Each user became a series. Limit the series per team, and put user ids in the logs',
          'Exactly. This is high cardinality, the most common way to break such a system.',
        ),
        weak(
          'memory',
          'There was not enough memory. Double it, and watch the usage',
          'Tomorrow there are more users, each with a hundred metrics.',
        ),
        fair(
          'sample',
          'Keep only every tenth point for this team',
          'Fewer points, but just as many series. The index is what filled the memory.',
        ),
      ],
    ),
    deepDive(
      'average',
      'The average response time is 80 ms, and users complain.',
      'What should the chart show?',
      [
        strong(
          'tail',
          'The time under which 99% of the requests stay',
          'Right. This is the 99th percentile. The average hides a few very slow requests among a hundred. You cannot average percentiles of several machines, so collect counts per range of times.',
        ),
        weak(
          'finer',
          'The average for each second instead of each ten seconds',
          'A more detailed view of the wrong number.',
        ),
        fair(
          'max',
          'The slowest request of each minute',
          'It shows that something is slow. One lost phone in a tunnel is enough to raise it.',
        ),
      ],
    ),
    deepDive(
      'silence',
      'A machine stops sending. All of its charts are perfectly calm.',
      'How do you notice?',
      [
        strong(
          'absent',
          'An alert when expected data does not arrive',
          'Good. Silence has to be a signal. A dead machine never reports that it is dead.',
        ),
        weak(
          'zero',
          'Show missing values as zero, so that the chart drops',
          'Then the alert for high CPU stays quiet, and every chart lies a little.',
        ),
        fair(
          'list',
          'Compare the machines on the bill with those that report, once a day',
          'Good to find forgotten machines. A day is long when you promised two minutes.',
        ),
      ],
    ),
    deepDive(
      'watcher',
      'Your own system fails at the same time as the products it watches.',
      'Who tells you?',
      [
        strong(
          'outside',
          'A small, separate check elsewhere, which expects a signal every minute',
          'Right. This is a dead man’s switch: it rings when the signal stops.',
        ),
        weak('self', 'The system sends an alert about itself', 'It would, if it was running.'),
        fair(
          'second',
          'A second full copy in another region that watches the first one',
          'It works, at twice the price. A tiny check is enough to say “look here”.',
        ),
      ],
    ),
    deepDive(
      'storm',
      'A network failure cuts off 3,000 machines at once.',
      'How many alerts are sent?',
      [
        strong(
          'group',
          'One, because alerts with the same cause are grouped',
          'Good. Group by service or zone, and list the machines inside.',
        ),
        fair(
          'cap',
          'At most ten per hour for each engineer',
          'It protects sleep, but may hide a second, different problem.',
        ),
        weak(
          'each',
          'One for each machine, so that nothing is missed',
          'Nobody finds the cause among 3,000 messages.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Agents, queue, time series',
      path: ['lb', 'server', 'queue', 'worker', 'timeseries'],
      background: ['db'],
      text: 'Agents send batches. A queue absorbs peaks, workers write to a time-series database, and a job reduces old data. Rules are checked against the most recent points in memory.',
      when: 'you want the usual answer for a large company.',
    },
    {
      name: 'One collector per data centre',
      path: ['lb', 'server', 'timeseries'],
      text: 'A small system in each data centre asks its own machines and keeps recent data. A central one collects only the summaries.',
      when: 'each data centre must keep its alerts when the connection between them fails. This is how large Prometheus installations work.',
    },
  ],
  cost: [1900, 2400],
  pitch:
    'The stream is constant: 100,000 points per second. Agents send batches, a queue absorbs trouble, and a time-series database compresses neighbouring points to about two bytes. After two weeks I keep only minimum, maximum and average per hour. I limit the number of series per team, because labels are what breaks such systems. Alerts follow what users feel, over a full minute. Missing data is an alert too, and a separate small check watches the system itself.',
};
