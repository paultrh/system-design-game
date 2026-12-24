import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const notifications: Interview = {
  id: 'notifications',
  title: 'Design a notification system',
  company: 'Every company has one',
  act: 3,
  concepts: ['Queues per channel', 'Retries and duplicates', 'Priorities', 'Outside providers'],
  practice: ['black-friday', 'works-on-my-machine'],
  prompt:
    'All our teams need to send push notifications, emails and text messages. Design one service that does it for everybody.',
  picks: 4,
  questions: [
    key(
      'volume',
      'How many notifications do we send each day?',
      'About 500 million, for 100 million users.',
      'You did not ask how many notifications there are. Capacity and cost both depend on it.',
    ),
    key(
      'urgency',
      'Are some of them urgent?',
      'Yes. Login codes must arrive within seconds. Marketing can take an hour.',
      'You did not ask about urgency. A login code stuck behind a million newsletters locks people out.',
    ),
    key(
      'duplicates',
      'Is it worse to miss one, or to send it twice?',
      'Never lose one. A rare duplicate is acceptable, but people do complain about them.',
      'You did not ask about lost and repeated messages. It decides how you retry.',
    ),
    key(
      'optout',
      'Can people choose what they receive?',
      'Yes, by type and by channel. Ignoring it is illegal in many countries.',
      'You did not ask about preferences. Messaging people who opted out can bring a fine.',
    ),
    useful(
      'providers',
      'Do we deliver messages ourselves?',
      'No. Apple, Google and a few email and text providers do. They have their own limits.',
    ),
    useful(
      'peak',
      'What is the biggest peak?',
      'Breaking news: 50 million people within five minutes.',
    ),
    useful('history', 'Do people see past notifications in the app?', 'Yes, the last 30 days.'),
    wasted('sound', 'Which sound should a notification play?', 'The phone decides that.'),
    wasted(
      'template',
      'Should emails have a dark theme?',
      'Nice idea. It belongs to the design team.',
    ),
    wasted(
      'python',
      'Can I write the workers in Python?',
      'Sure. What will the workers do, though?',
    ),
  ],
  estimates: [
    {
      id: 'average',
      prompt: '500 million notifications a day. How many per second, on average?',
      blindPrompt: {
        without: 'volume',
        prompt:
          'You did not ask about volume. For 100 million users, how many notifications per second will you plan for?',
      },
      unit: 'per second',
      answer: 5800,
      working: 'Average: 500 million ÷ 86,400 seconds ≈ 5,800 per second.',
    },
    {
      id: 'peak',
      prompt: 'Breaking news goes to 50 million people within 5 minutes. How many per second?',
      unit: 'per second',
      answer: 167_000,
      working:
        'Peak: 50 million ÷ 300 seconds ≈ 167,000 per second, almost 30 times the average. That gap is why you need a queue.',
    },
    {
      id: 'history',
      prompt: 'Each one takes 200 bytes and is kept for 30 days. How much storage?',
      unit: 'TB',
      answer: 3,
      working: 'History: 500 million × 200 bytes = 100 GB a day, so 3 TB for 30 days.',
    },
  ],
  decisions: [
    {
      id: 'pipeline',
      question: 'A team asks you to send a message. What happens first?',
      options: [
        strong(
          'channels',
          'It goes to a queue for its channel, and separate workers send it',
          'Good: teams get an answer at once, and a slow email provider cannot delay push notifications.',
        ),
        fair(
          'single',
          'It goes to one queue shared by all channels',
          'Teams no longer wait, but when the text provider is slow, everything behind it is slow too.',
        ),
        weak(
          'direct',
          'We call the provider, then answer the team with the final result',
          'Every caller now waits for a stranger’s server, and a crash halfway loses the message.',
        ),
      ],
    },
    {
      id: 'priority',
      question: 'How do you make sure a login code is never late?',
      options: [
        strong(
          'separate',
          'A separate queue for urgent messages, with workers that do nothing else at all',
          'Right. Nothing that marketing does can use up the capacity reserved for login codes.',
        ),
        fair(
          'ordered',
          'One queue that hands out urgent messages first',
          'Better than nothing. But workers busy with a million emails still have to finish the ones they hold.',
        ),
        weak(
          'faster',
          'Enough workers so that the queue is always short, even during breaking news',
          'You would pay all year for the five minutes of breaking news, and still lose when it is bigger.',
        ),
      ],
    },
    {
      id: 'duplicates',
      question: 'A worker sends an email, then crashes before saying so. What do you do?',
      options: [
        strong(
          'key',
          'Retry with the same unique id, and pass that id to the provider',
          'Good. Our own record stops most repeats, but this crash left no record. Only a provider that recognises the id can stop this one. Otherwise a rare duplicate gets through, which is acceptable here.',
        ),
        fair(
          'twice',
          'Retry, and accept that some people receive it twice',
          'Honest and safe: nothing is lost. A short memory of sent ids would remove most repeats.',
        ),
        weak(
          'once',
          'Do not retry, so nobody can ever receive the same message twice',
          'Now a crash loses messages silently, and one of them was somebody’s login code.',
        ),
      ],
    },
    {
      id: 'retries',
      question: 'The text message provider returns errors for ten minutes. What do workers do?',
      options: [
        strong(
          'backoff',
          'Wait longer after each failure, then set the message aside',
          'Right: the provider gets room to recover, and somebody can look at what still failed. This is exponential backoff with a dead-letter queue.',
        ),
        weak(
          'loop',
          'Try again at once until it works',
          'Thousands of workers hammering a sick provider keep it sick. They may also block your account.',
        ),
        fair(
          'switch',
          'Send everything to a second provider at once',
          'A second provider is a good idea for urgent messages. For the rest it costs more than waiting.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'What does a team get back when it calls POST /notifications?',
    options: [
      {
        id: 'accepted',
        label: '202 Accepted, with an id to follow the message',
        verdict: 'strong',
        reply:
          'You promise to try, which is all you can promise yet. The id lets the team ask for the status later.',
      },
      {
        id: 'sent',
        label: '200 OK once the message was delivered to the phone',
        verdict: 'weak',
        reply:
          'Delivery can take minutes, or never happen if the phone is off. The caller would wait on something nobody controls.',
      },
      {
        id: 'empty',
        label: '202 Accepted, with an empty answer',
        verdict: 'fair',
        reply: 'Fast and honest, but the team cannot find its message again when a user complains.',
      },
    ],
  },
  trace: {
    prompt: 'A team sends “Your parcel has arrived” to one customer.',
    steps: [
      'The service checks the caller, and whether this id was seen before',
      'It reads the customer’s preferences and devices',
      'The message is put in the queue of its channel, and the caller gets a 202',
      'A worker takes it and calls the provider',
      'The provider confirms, or the worker plans another try',
      'The final status is saved for the team to read',
    ],
  },
  promises: [
    { when: ['pipeline', 'channels'], part: 'queue' },
    { when: ['pipeline', 'single'], part: 'queue' },
  ],
  loadTest: {
    cash: 1150,
    sizedBy: 'average',
    revealedBy: 'volume',
    waves: [
      {
        name: 'Two teams sign up',
        forecast: 'A steady flow of messages to store and send, and people reading their list.',
        duration: 25,
        spawns: [
          { kind: 'write', rate: 5, shape: 'ramp' },
          { kind: 'read', rate: 5 },
        ],
        bonus: 250,
      },
      {
        name: 'Marketing finds the button',
        forecast: 'A campaign lands in one burst.',
        duration: 34,
        spawns: [
          { kind: 'write', rate: 4 },
          { kind: 'write', rate: 22, from: 6, to: 22, shape: 'spike' },
          { kind: 'read', rate: 10, shape: 'ramp' },
        ],
        bonus: 700,
      },
      {
        name: 'Breaking news',
        forecast: 'Everybody is notified, then everybody opens the app. Expect a surprise.',
        duration: 45,
        spawns: [
          { kind: 'write', rate: 4 },
          { kind: 'write', rate: 32, from: 4, to: 24, shape: 'spike' },
          { kind: 'read', rate: 20, from: 8, shape: 'ramp' },
        ],
        incidents: [{ at: 26, type: 'zoneOutage', zone: 'A', duration: 10 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['pipeline', 'direct'],
        because: 'Teams wait for providers, so they time out and send again: more writes.',
        scale: { write: 1.3 },
      },
      {
        when: ['retries', 'loop'],
        because: 'Your workers retry without waiting, which adds a storm to the last phase.',
        add: [[2, { kind: 'write', rate: 14, from: 12, to: 30, shape: 'spike' }]],
      },
      {
        when: ['priority', 'faster'],
        because: 'You bought workers for the peak in advance: $150 less for the rest.',
        cash: -150,
      },
    ],
    tips: [
      { asked: 'peak', wave: 2, text: 'The peak is many times the average.' },
      { asked: 'duplicates', wave: 1, text: 'Remember: late is fine, lost is not.' },
    ],
  },
  followUps: [
    deepDive(
      'token',
      'People delete the app or change phones, and you are not told.',
      'Half of your push notifications go to phones that no longer exist. What do you do?',
      [
        strong(
          'feedback',
          'Remove a device when the provider reports it as gone',
          'Yes. Providers tell you, and expect you to listen. Ignoring it can get you throttled.',
        ),
        weak(
          'keep',
          'Keep sending, since a message to a missing phone costs us nothing',
          'It uses your quota with the provider and hides your true delivery rate.',
        ),
        fair(
          'expire',
          'Forget devices that were silent for six months, and keep all the others',
          'A useful clean-up, but you waste six months of messages first.',
        ),
      ],
    ),
    deepDive(
      'storm',
      'A bug in one team’s code sends each user 40 notifications in a minute.',
      'How should your service have prevented it?',
      [
        strong(
          'limit',
          'A limit per user and a quota per team, enforced by the service itself for everybody',
          'Right. A shared service has to protect users from the teams that use it.',
        ),
        weak(
          'review',
          'A review by your team before any other team may start sending messages',
          'You would become the bottleneck of the whole company, and still miss bugs.',
        ),
        fair(
          'switch',
          'A switch to stop one team’s messages',
          'You want that too. But it works after somebody noticed, so after the first angry users.',
        ),
      ],
    ),
    deepDive(
      'delivered',
      'A manager asks how many people actually saw the message.',
      'What can you honestly report?',
      [
        strong(
          'stages',
          'Separate counts: sent, accepted by the provider, opened',
          'Good. Each number means something different. Email opens are only a hint, because some mail apps open messages by themselves. Clicks are the stronger signal.',
        ),
        weak(
          'sent',
          'The number sent, since providers are reliable',
          'Phones are off, tokens expire and emails land in spam. Sent is not seen.',
        ),
        fair(
          'sample',
          'Survey a sample of users',
          'It can check your numbers, but it is slow and you already receive better signals.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'One queue per channel',
      path: ['lb', 'server', 'db'],
      background: ['queue', 'worker'],
      text: 'The service checks preferences, saves the message and puts it in the queue of its channel. Workers call the providers, with growing delays between retries. Urgent messages have their own queue.',
      when: 'you want the standard answer. It isolates failures and is easy to operate.',
    },
    {
      name: 'An event log that others can follow',
      path: ['lb', 'asg', 'cache', 'shard', 'db', 'replica'],
      background: ['queue', 'worker'],
      text: 'Teams publish events such as “order shipped”. The service decides who hears about it, and on which channel. History is split by user.',
      when: 'many teams react to the same events, and rules change often.',
    },
  ],
  cost: [1950, 2650],
  pitch:
    'Callers get an answer as soon as the message is safely queued, because providers are slow and sometimes down. Each channel has its own queue and workers, so one bad provider stays contained, and login codes never share a line with marketing. Workers retry with growing delays and check a unique id, so nothing is lost and duplicates are rare. Preferences and limits live in the service, so no team can bypass them.',
};
