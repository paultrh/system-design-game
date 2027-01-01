import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const rateLimiter: Interview = {
  id: 'rate-limiter',
  title: 'Design a rate limiter',
  company: 'Small box, big consequences',
  act: 4,
  concepts: ['Token bucket', 'Shared counters', 'Race conditions', 'Failing open'],
  practice: ['script-kiddies', 'count-together', 'hug-of-death'],
  prompt:
    'A few clients send so many requests to our public API that everybody else suffers. Design something that limits how fast each client can call us.',
  picks: 4,
  questions: [
    key(
      'identity',
      'Whom do we limit: a user, an API key or an address?',
      'API keys when there is one, the address otherwise. Paying customers get higher limits.',
      'You did not ask whom to limit. Limiting by address alone punishes a whole office for one user.',
    ),
    key(
      'scale',
      'How much traffic does the API receive?',
      '10 million users, about 1,000 requests a day each.',
      'You did not ask how much traffic there is. It decides whether one counter store is enough.',
    ),
    key(
      'servers',
      'Do all requests of a client reach the same server?',
      'No. There are hundreds of servers, and any of them may answer.',
      'You did not ask where requests land. With many servers, counters must be shared or the limit is multiplied.',
    ),
    key(
      'failure',
      'If the limiter itself breaks, do we refuse or accept requests?',
      'Accept them. The limiter protects the API, so it must never be the reason the API is down.',
      'You did not ask what happens when the limiter fails. It sits in front of everything, so this matters most.',
    ),
    useful(
      'answer',
      'What do we tell a client that is over the limit?',
      'Status 429, with the time to wait before trying again.',
    ),
    useful(
      'bursts',
      'Are short bursts acceptable?',
      'Yes. A page that sends ten calls at once is normal.',
    ),
    useful(
      'rules',
      'How often do the limits change?',
      'Weekly, and within a minute during an attack.',
    ),
    wasted('gdpr', 'Which countries are the users in?', 'All over. Let us not go there today.'),
    wasted(
      'brand',
      'Should blocked clients see our logo?',
      'They are programs. They will not mind.',
    ),
    wasted(
      'cloud',
      'Which cloud provider do we use?',
      'Assume any of the big ones. The design stays the same.',
    ),
  ],
  estimates: [
    {
      id: 'rps',
      prompt: '10 million users send 1,000 requests a day each. How many requests per second?',
      blindPrompt: {
        without: 'scale',
        prompt:
          'You did not ask about traffic. How many requests per second will you plan for, for a large public API?',
      },
      unit: 'requests per second',
      answer: 100_000,
      working:
        'Requests: 10 million × 1,000 = 10 billion a day. A day has about 100,000 seconds, so 100,000 per second.',
    },
    {
      id: 'memory',
      prompt: 'One counter takes about 100 bytes. How much memory do 10 million clients need?',
      unit: 'GB',
      answer: 1,
      working: 'Memory: 10 million × 100 bytes = 1 GB. Speed is the constraint here, not size.',
    },
    {
      id: 'nodes',
      prompt:
        'At peak you see 300,000 requests per second. One in-memory store handles 100,000 updates per second. How many stores do you need, at least?',
      unit: 'stores',
      exact: true,
      answer: 3,
      working:
        'Stores: 300,000 ÷ 100,000 = 3, plus copies. Split clients between them by a hash of their key.',
    },
  ],
  decisions: [
    {
      id: 'place',
      question: 'Where does the limiter run?',
      options: [
        strong(
          'edge',
          'In front of the app servers, at the gateway that all requests pass through',
          'Good: refused requests cost almost nothing, and every service behind is protected by the same rules.',
        ),
        fair(
          'app',
          'Inside each app server, as a shared library',
          'It knows more about the request, but the flood has already reached the servers you wanted to protect.',
        ),
        weak(
          'client',
          'In the official client, which slows itself down',
          'Polite clients help. The ones hurting you wrote their own, and will not limit themselves.',
        ),
      ],
    },
    {
      id: 'algorithm',
      question: 'How do you decide that a client went too fast?',
      options: [
        strong(
          'bucket',
          'Token bucket: tokens refill steadily, each request takes one',
          'Good: it allows short bursts, keeps the average, and stores only two numbers per client.',
        ),
        fair(
          'window',
          'Count requests in each calendar minute, then reset to zero',
          'Simple, with a known hole: a client can send a full minute of requests at 11:59:59 and again at 12:00:00. Weighting the previous minute’s count fixes most of it. That is a sliding window counter.',
        ),
        fair(
          'log',
          'Keep the time of every request of the last minute, and count how many remain',
          'Exact, but memory now grows with traffic, and it grows most for the clients that abuse you.',
        ),
      ],
    },
    {
      id: 'race',
      question: 'Two servers read “99 of 100” at the same moment, and both accept. What do you do?',
      options: [
        strong(
          'atomic',
          'Read and update in one atomic step inside the store',
          'Right. One small script or increment in the store settles the order, without a lock.',
        ),
        fair(
          'lock',
          'Take a lock on the client’s counter first',
          'Correct, but each request now makes several trips, and a server that dies holding a lock blocks its client.',
        ),
        weak(
          'local',
          'Give each server its own counter, so nothing is shared',
          'With hundreds of servers, a limit of 100 becomes a limit of tens of thousands.',
        ),
      ],
    },
    {
      id: 'broken',
      question: 'The counter store stops answering. What does the limiter do?',
      options: [
        strong(
          'open',
          'Let requests through, with a rough local limit on each server',
          'Good: users notice nothing, and a flood still meets some resistance.',
        ),
        weak(
          'closed',
          'Refuse everything until the store is back, since we can no longer tell who is abusing us',
          'You just turned a small failure into a complete outage of the API.',
        ),
        fair(
          'blind',
          'Let every request through without any limit, and send an alert to the team',
          'Better than an outage. But attackers often cause the failure, so this is when you need a limit most.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'A client is over its limit. What does it receive?',
    options: [
      {
        id: '429',
        label: 'Status 429, with a Retry-After header',
        verdict: 'strong',
        reply:
          'The status says whose fault it is, and the header says when to come back. Good clients then slow down by themselves.',
      },
      {
        id: '500',
        label: 'Status 500, as if the service had an internal problem',
        verdict: 'weak',
        reply:
          'Clients retry server errors at once, so you would get more traffic, and false alarms on your dashboards.',
      },
      {
        id: 'drop',
        label: 'Nothing at all: the connection is closed',
        verdict: 'fair',
        reply:
          'Cheap, and useful against a real attack. An honest client cannot tell it from a network fault, so it tries again.',
      },
    ],
  },
  trace: {
    prompt: 'A request arrives from a client that has one token left.',
    steps: [
      'The gateway reads the client’s API key',
      'It loads the bucket of that key from the shared store',
      'Tokens earned since the last request are added',
      'One token is taken, in the same atomic step',
      'The request goes on to an app server',
      'The answer carries the number of requests left',
    ],
  },
  promises: [{ when: ['place', 'edge'], part: 'limiter' }],
  loadTest: {
    cash: 1050,
    sizedBy: 'rps',
    revealedBy: 'scale',
    waves: [
      {
        name: 'Normal day',
        forecast: 'Customers use the API. A few scripts are impatient.',
        duration: 25,
        spawns: [
          { kind: 'read', rate: 10, shape: 'ramp' },
          { kind: 'write', rate: 1 },
          { kind: 'flood', rate: 8, from: 10, shape: 'ramp' },
        ],
        bonus: 190,
      },
      {
        name: 'A scraper arrives',
        forecast: 'One client copies your whole catalogue, as fast as it can.',
        duration: 32,
        spawns: [
          { kind: 'read', rate: 16, shape: 'ramp' },
          { kind: 'write', rate: 2 },
          { kind: 'flood', rate: 60, from: 6, to: 28, shape: 'spike' },
        ],
        bonus: 380,
      },
      {
        name: 'A partner’s retry bug',
        forecast: 'A partner retries failed calls without waiting. Expect a surprise.',
        duration: 42,
        spawns: [
          { kind: 'read', rate: 20, shape: 'ramp' },
          { kind: 'write', rate: 2 },
          { kind: 'flood', rate: 90, from: 5, to: 38, shape: 'spike' },
        ],
        incidents: [{ at: 20, type: 'zoneOutage', zone: 'A', duration: 10 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['place', 'client'],
        because: 'You trusted clients to limit themselves. Abusive traffic grows by half.',
        scale: { flood: 1.5 },
      },
      {
        when: ['race', 'local'],
        because: 'Counters are not shared, so abusive clients get many more requests in.',
        scale: { flood: 1.3 },
      },
      {
        when: ['broken', 'closed'],
        because: 'You refuse requests whenever the limiter fails. Customers left: $150 less.',
        cash: -150,
      },
    ],
    tips: [{ asked: 'failure', wave: 2, text: 'Customers must keep getting answers.' }],
  },
  followUps: [
    deepDive(
      'regions',
      'Your API now runs in three regions, each with its own counters.',
      'A client spreads its calls over all three. How strict should the limit be?',
      [
        strong(
          'budget',
          'Give each region a share of the limit, and compare the totals now and then, not on each request',
          'Good. Limits are protection, not accounting: being off by a little for a second is fine.',
        ),
        weak(
          'global',
          'Check one global counter on every request, so that the limit is exact everywhere',
          'Each call now crosses an ocean before it starts. The protection is slower than the attack.',
        ),
        fair(
          'separate',
          'Let each region apply the full limit separately',
          'Simple, and often accepted. Say clearly that the real limit is then three times higher.',
        ),
      ],
    ),
    deepDive(
      'hotkey',
      'One customer sends a third of all your traffic.',
      'Its counter lives on one store, which is overloaded. What do you do?',
      [
        strong(
          'batch',
          'Let servers take tokens in batches of a hundred',
          'Yes. The store sees a hundredth of the calls, and the limit stays nearly exact.',
        ),
        weak(
          'more',
          'Add more counter stores',
          'That counter still lives on exactly one of them. The others stay idle.',
        ),
        fair(
          'split',
          'Split this customer’s counter in ten, and add them up',
          'It works, though each check now has to guess or read all ten.',
        ),
      ],
    ),
    deepDive(
      'retry',
      'Refused clients come back. Many of them immediately.',
      'How do you keep retries from becoming the next flood?',
      [
        strong(
          'after',
          'Send the waiting time, and ask clients to add a random delay',
          'Right. Without the random part they would all return in the same second.',
        ),
        weak(
          'ban',
          'Block for a day any client that retries too early',
          'A small bug at a paying customer would become a day of downtime for them.',
        ),
        fair(
          'drop',
          'Send the waiting time, and let clients return when it ends',
          'Better than silence. But clients refused together also return together, which makes the next peak.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Limiter at the gateway',
      path: ['limiter', 'lb', 'server', 'cache', 'db'],
      text: 'Every request passes the limiter, which keeps token buckets in a shared in-memory store. Rules are cached locally and refreshed every few seconds.',
      when: 'one team runs the entry point for all services. This is the usual answer.',
    },
    {
      name: 'At the edge of the network',
      path: ['cdn', 'limiter', 'lb', 'asg', 'db'],
      text: 'The CDN provider applies coarse limits by address in each city. Finer limits by customer stay near the servers.',
      when: 'floods are large enough to fill your own network.',
    },
  ],
  cost: [1700, 2400],
  pitch:
    'I limit at the gateway, because a refused request should cost almost nothing. Each client has a token bucket in a shared in-memory store, updated in one atomic step, so any server can answer and bursts are allowed. If the store fails, I let traffic through with a rough local limit: the limiter must never take the API down. Refused clients get a 429 and the time to wait.',
};
