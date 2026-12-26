import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const jobScheduler: Interview = {
  id: 'job-scheduler',
  title: 'Design a job scheduler',
  company: 'Cron, for the whole company',
  act: 6,
  concepts: ['Finding due work', 'Leases', 'At least once', 'The midnight peak'],
  practice: ['black-friday', 'surge-pricing'],
  prompt:
    'Teams register jobs: “run this at 6:00 every day”, “run that once in ten minutes”. Design the service that starts them on time.',
  picks: 4,
  questions: [
    key(
      'volume',
      'How many jobs run each day?',
      '10 million. One million of them ask for midnight.',
      'You did not ask about volume. The average is calm. Midnight is not.',
    ),
    key(
      'late',
      'How late may a job start?',
      'A few seconds is fine. A minute is not.',
      'You did not ask how precise the start must be. It decides how often you look for due jobs.',
    ),
    key(
      'twice',
      'What if a job runs twice?',
      'Bad for some of them, such as sending invoices. Never running is worse.',
      'You did not ask about running twice. No scheduler can avoid it completely, so teams have to know.',
    ),
    key(
      'length',
      'How long do jobs run?',
      'Most take five seconds. Some take two hours.',
      'You did not ask how long jobs take. Long ones make it hard to tell slow from dead.',
    ),
    useful('retry', 'What happens when a job fails?', 'Try again a few times, then tell the team.'),
    useful('quota', 'Can one team fill the whole system?', 'It happened. Give each team a limit.'),
    useful('history', 'Do we keep the results?', 'For 30 days, so that teams can look.'),
    wasted('cron', 'Do we like the cron syntax?', 'Nobody does. We keep it.'),
    wasted('colour', 'Which colour is a failed job?', 'Red. We are traditional.'),
    wasted(
      'coffee',
      'Can it start the coffee machine?',
      'The coffee machine is a critical system. No.',
    ),
  ],
  estimates: [
    {
      id: 'rate',
      prompt: '10 million jobs a day. How many start per second on average?',
      blindPrompt: {
        without: 'volume',
        prompt:
          'You did not ask about volume. There are 10 million jobs a day. How many start per second on average?',
      },
      unit: 'jobs per second',
      answer: 116,
      working: 'Jobs: 10 million ÷ 86,400 seconds ≈ 116 per second.',
    },
    {
      id: 'midnight',
      prompt:
        'One million jobs are due at midnight and take 5 seconds on average. Their teams agree to spread them over 10 minutes. How many run at the same time?',
      unit: 'jobs at once',
      answer: 8300,
      working:
        'Midnight: 1 million × 5 seconds ÷ 600 seconds ≈ 8,300 at once. Spread over the day, these five-second jobs need only about 580.',
    },
    {
      id: 'history',
      prompt: 'You keep 1 KB for each run, for 30 days. How much storage is that?',
      unit: 'GB',
      answer: 300,
      working: 'History: 10 million × 30 days × 1 KB = 300 GB. One database can hold it.',
    },
  ],
  decisions: [
    {
      id: 'due',
      question: 'How do you find the jobs that are due now?',
      options: [
        strong(
          'index',
          'Every second, ask for jobs whose next run is before now, using an index on that time',
          'Good. The query touches only what is due. Split by time or id if one database is not enough.',
        ),
        weak(
          'scan',
          'Go through all jobs every second, and check the time of each one',
          'Millions of rows are read to find about a hundred.',
        ),
        fair(
          'timers',
          'Keep a timer in memory for each job',
          'Precise and fast. After a restart, the timers are gone and must be loaded again.',
        ),
      ],
    },
    {
      id: 'claim',
      question:
        'Several schedulers run, for safety. How do you stop two of them from starting the same job?',
      options: [
        strong(
          'lease',
          'Claim it for a limited time, with a conditional update',
          'Yes. Only one update succeeds. If the owner dies, the claim ends and another one takes the job.',
        ),
        weak(
          'lock',
          'Mark it as taken until the job is finished, with no time limit',
          'The day a machine dies in the middle, its jobs stay taken forever.',
        ),
        fair(
          'leader',
          'Only one scheduler is active, and another waits',
          'Simple and common. During the change you may be some seconds late, and one machine must handle midnight.',
        ),
      ],
    },
    {
      id: 'run',
      question: 'A job is due. Who runs it?',
      options: [
        strong(
          'workers',
          'It goes to a queue, and separate workers take it',
          'Right. Starting on time and doing the work are two problems, and they grow separately.',
        ),
        weak(
          'self',
          'The scheduler runs it, which saves a step',
          'One job of two hours, and the scheduler no longer looks at the clock.',
        ),
        fair(
          'call',
          'The scheduler calls the service of the team, and waits for its answer',
          'Fine for short jobs. A slow team makes your scheduler slow for everybody.',
        ),
      ],
    },
    {
      id: 'promise',
      question: 'What do you promise to the teams?',
      options: [
        strong(
          'least',
          'Each job runs at least once, with an id for each run, so repeats can be recognised',
          'Good. This is the honest promise. The job uses the id to do its work only once.',
        ),
        weak(
          'exactly',
          'Exactly once, whatever happens',
          'A worker can finish the job and die before it tells you. Nobody can keep this promise from the outside.',
        ),
        fair(
          'most',
          'At least once, and teams are warned that repeats happen',
          'Honest. But without an id for each run, every team must invent its own way to notice a repeat.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'How does a team register “every day at 6:00”?',
    options: [
      {
        id: 'zone',
        label: 'POST /jobs with a schedule, a time zone, and the address to call',
        verdict: 'strong',
        reply: 'Without the time zone, the job would move by an hour twice a year.',
      },
      {
        id: 'utc',
        label: 'POST /jobs with a schedule in UTC, and the address to call',
        verdict: 'fair',
        reply:
          'Simple and unambiguous for machines. People will still ask why it runs at 7:00 in summer.',
      },
      {
        id: 'code',
        label: 'POST /jobs with a schedule, and the code to run',
        verdict: 'weak',
        reply:
          'You would run anybody’s code inside your service. That is a different, and much more dangerous, product.',
      },
    ],
  },
  trace: {
    prompt: 'It is 6:00, and a daily job is due.',
    steps: [
      'A scheduler finds the job through the index on the next run',
      'It claims the job with a conditional update',
      'One transaction saves the next run, and a message to send for this one',
      'The message, with the id of this run, goes into the queue',
      'A worker calls the team’s service with that id',
      'The result is recorded, or another try is planned',
    ],
  },
  promises: [{ when: ['run', 'workers'], part: 'queue' }],
  loadTest: {
    cash: 1300,
    sizedBy: 'rate',
    revealedBy: 'volume',
    waves: [
      {
        name: 'Two teams try it',
        forecast: 'Jobs to register, and jobs to start.',
        duration: 26,
        spawns: [
          { kind: 'write', rate: 9, shape: 'ramp' },
          { kind: 'read', rate: 4 },
        ],
        bonus: 350,
      },
      {
        name: 'The whole company',
        forecast: 'Everybody moves their scripts here.',
        duration: 34,
        spawns: [
          { kind: 'write', rate: 16, shape: 'ramp' },
          { kind: 'read', rate: 7 },
        ],
        bonus: 760,
      },
      {
        name: 'Midnight',
        forecast: 'One million jobs ask for the same second. Expect a surprise.',
        duration: 45,
        spawns: [
          { kind: 'write', rate: 8 },
          { kind: 'write', rate: 25, from: 4, to: 30, shape: 'spike' },
          { kind: 'read', rate: 8 },
        ],
        incidents: [{ at: 26, type: 'zoneOutage', zone: 'A', duration: 10 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['due', 'scan'],
        because: 'Each second you read all the jobs: many more reads.',
        scale: { read: 2 },
      },
      {
        when: ['claim', 'lock'],
        because: 'Jobs stayed locked after a crash, and teams started them again by hand.',
        scale: { write: 1.25 },
      },
      {
        when: ['run', 'self'],
        because: 'You needed larger schedulers to run the jobs as well: $150 less.',
        cash: -150,
      },
    ],
    tips: [{ asked: 'late', wave: 2, text: 'A few seconds of delay are fine.' }],
  },
  followUps: [
    deepDive('midnight', 'One million jobs are due at 00:00:00.', 'What do you change?', [
      strong(
        'spread',
        'Spread those that do not need the exact second over some minutes',
        'Good. Most people write midnight because it looks tidy. Ask them, and add a small random delay.',
      ),
      weak(
        'size',
        'Keep enough machines for midnight all day long',
        'You need 8,300 places for ten minutes, and 580 for the rest of the day.',
      ),
      fair(
        'scale',
        'Start more workers a few minutes before midnight',
        'A good idea, since you know the time. It costs more than asking for a little patience.',
      ),
    ]),
    deepDive(
      'long',
      'A job takes two hours, and its claim ends after one minute.',
      'How do you stop a second worker from starting it?',
      [
        strong(
          'renew',
          'The worker renews its claim while it works',
          'Yes. This is a heartbeat. A dead worker stops renewing, and only then does another one start.',
        ),
        weak(
          'long',
          'Make all claims last three hours, to be safe',
          'A job of five seconds whose worker died would then wait for three hours.',
        ),
        fair(
          'ask',
          'Let each team say how long its job takes',
          'Useful as a limit. People guess wrong, and jobs grow over the years.',
        ),
      ],
    ),
    deepDive(
      'missed',
      'The scheduler was down for two hours. A job that runs every five minutes missed 24 runs.',
      'What do you do when it is back?',
      [
        strong(
          'policy',
          'Let each job say: run once now, run all, or skip',
          'Right. A cleanup needs one run, a report per hour needs them all, and an old alarm needs none.',
        ),
        weak(
          'all',
          'Start all 24 at once, because each one was promised',
          'They do the same work at the same time, right after an outage.',
        ),
        fair(
          'once',
          'Run it once now, however many runs were missed',
          'A sensible default. Some jobs really do need each run.',
        ),
      ],
    ),
    deepDive(
      'clock',
      'A job is set for 02:30 in Paris. In March, that time does not exist for one night.',
      'How do you handle it?',
      [
        strong(
          'zone',
          'Store the local time with its zone, and define a rule for these two nights',
          'Good. In October, 02:30 happens twice, so the rule must also say which one counts.',
        ),
        weak(
          'offset',
          'Store the time in UTC once, when the job is created',
          'From the next change of the clocks, the job runs one hour off for half of the year.',
        ),
        fair(
          'forbid',
          'Do not allow jobs between two and three in the morning',
          'It avoids the problem. Not every country changes its clocks at the same hour.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Due jobs, leases, queue',
      path: ['lb', 'server', 'db', 'replica'],
      background: ['queue', 'worker'],
      text: 'Jobs live in a database with an index on the next run. Several schedulers claim due jobs with a lease and put them in a queue. Workers claim a job again when they start it, and renew that claim while they work.',
      when: 'you want the usual answer. Each part can fail without losing a job.',
    },
    {
      name: 'Partitions with an owner',
      path: ['lb', 'server', 'shard', 'db', 'replica'],
      background: ['queue', 'worker'],
      text: 'Jobs are split into parts, and each scheduler owns some of them, with timers in memory. When one dies, others take over its parts.',
      when: 'you have hundreds of millions of jobs, or need precise starts.',
    },
  ],
  cost: [2400, 3200],
  pitch:
    'Finding the jobs, claiming them and running them are three separate steps. An index on the next run finds what is due each second. A scheduler claims a job with a conditional update that expires, so two cannot start it, and a dead one blocks nothing. Workers take jobs from a queue and renew their claim while they work. I promise at least once, with an id for each run. And I spread the midnight jobs, because that peak is mostly a habit.',
};
