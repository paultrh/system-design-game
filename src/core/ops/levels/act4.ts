import type { Level } from '../level';

const ACT = 'Act IV: Security desk';

/** Everything about attacks: what they look like, who stops them, and where to stand. */
export const act4: readonly Level[] = [
  {
    id: 'quote-unquote',
    act: ACT,
    title: 'Quote, Semicolon',
    company: 'Chalkboard, an app for schools',
    concept: 'SQL injection and web firewalls',
    story:
      'A pupil typed a quote, a semicolon and a few words of SQL, the language of databases, where a name should go, and your database did as it was told. The screenshot is all over the forums.',
    lesson:
      'An injection is a single quiet request. It tricks your code into running the attacker’s SQL, and if one reaches a database, that is a breach. More servers do not help: they pass it on faster.\n\nA web firewall reads each request and stops those that look like an attack. It must be on the only way in, so the internet goes to the firewall, and the firewall to the load balancer.',
    roles: {
      waf: 'Reads what people type into your forms, and stops what looks like an attack on the database. It is your own machine, with a list of attacks that you keep up to date.',
      lb: 'Shares visitors between your servers. It does not read what they send.',
      asg: 'Runs the app. Its code puts what people type straight into its queries.',
      db: 'Holds the marks and addresses of every pupil. This is what the attackers want.',
      replica: 'Copies the database, and answers reads.',
    },
    requests: {
      read: 'A parent opens a school report. It comes from the database.',
      write: 'A teacher enters a mark. It is saved in the database.',
      inject:
        'Somebody types database commands into a form, and hopes that your server passes them on.',
    },
    clue: 'To your servers, an attack looks like any other form. Who reads it before they do?',
    tempting: {
      kind: 'replica',
      why: 'A copy holds the same data, and repeats every order that its primary obeys. The burglar now has two doors.',
    },
    debrief: [
      'The firewall bought you time. The cure is in the code: parameterised queries, never SQL glued together from what people typed.',
      'A firewall works with rules, so it misses new tricks, and sometimes stops an honest user. Somebody has to write those rules every week, which is why most teams rent one. Teams first let it only report, then let it block.',
      'Give each program as few rights as it needs. An app that only reads reports should not be able to delete a table.',
    ],
    estimate: {
      question:
        'In the last wave, 6 injections arrive each second for 40 seconds. A small firewall stops 98% of them. How many reach your data?',
      options: ['None', 'About 5', 'About 24'],
      answer: 1,
      explanation:
        '6 × 40 = 240 attacks, and 2% of them is about 5. A filter is never perfect, and here each miss is a breach.',
    },
    quiz: {
      question: 'What cures SQL injection for good?',
      options: [
        'A bigger web firewall',
        'Queries that keep the SQL apart from what people type',
        'A stronger password on the database',
      ],
      answer: 1,
      explanation:
        'With parameterised queries, the database never takes a name for an order. The firewall stays as a second layer, for the query that somebody forgot.',
    },
    introduces: ['waf'],
    earns: 'waf',
    // Tempting: a copy of the data, as if it could be lost.
    unlocked: ['asg', 'db', 'lb', 'waf', 'replica'],
    given: ['asg', 'db', 'lb'],
    cash: 300,
    errorBudget: 45,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 7, y: 4 },
        { kind: 'asg', x: 10, y: 4, minimum: 2 },
        { kind: 'db', x: 14, y: 4, level: 2 },
      ],
      links: [
        [0, 1],
        [1, 2],
      ],
    },
    waves: [
      {
        name: 'A curious pupil',
        forecast: 'The first injections. Each one that reaches your data costs you dearly.',
        duration: 25,
        spawns: [
          { kind: 'read', rate: 5 },
          { kind: 'write', rate: 1 },
          { kind: 'inject', rate: 0.5, from: 6 },
        ],
        bonus: 120,
      },
      {
        name: 'It is on the forums',
        forecast: 'Three times as many attacks, among honest parents.',
        duration: 32,
        spawns: [
          { kind: 'read', rate: 8 },
          { kind: 'write', rate: 2 },
          { kind: 'inject', rate: 1.5 },
        ],
        bonus: 200,
      },
      {
        name: 'School reports are out',
        forecast: 'Every parent at once, and an attack six times a second.',
        duration: 40,
        spawns: [
          { kind: 'read', rate: 12, shape: 'ramp' },
          { kind: 'write', rate: 3 },
          { kind: 'inject', rate: 6 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1400 },
  },
  {
    id: 'script-kiddies',
    act: ACT,
    title: 'Script Kiddies',
    company: 'Pawnder, dating for pets',
    concept: 'Rate limiting',
    story:
      'Someone on a forum noticed you. A rented botnet is warming up. Your firewall stops injections, but it was not made for a crowd.',
    lesson:
      'This threat is about volume. Junk requests fill your slots until real users are turned away. A rate limiter counts what each visitor asks for, and refuses the greedy ones. Counting is cheap, and serving is not.\n\nOrder matters. The limiter only counts, and the firewall reads every request, so the limiter goes first. Then the firewall has less to read.',
    roles: {
      limiter:
        'Counts the requests of each visitor, and refuses those who ask far too much, as bots do.',
      waf: 'Reads each request, and stops what looks like an attack on the database. Reading takes time.',
      lb: 'Shares visitors between your servers. It cannot tell a pet owner from a bot.',
      server: 'Runs the app. Each request takes a place here, even one from a bot.',
      db: 'Holds the accounts and messages of your users. This is what the attackers want.',
    },
    requests: {
      read: 'Browse the profiles of other pets. They come from the database.',
      write: 'Send a message to another pet. It is saved in the database.',
      flood: 'A bot asks for pages without end, to keep your servers too busy for real users.',
      inject:
        'Somebody types database commands into the login form, and hopes that your server passes them on.',
    },
    clue: 'Refusing a request is cheaper than reading it. So who should stand first?',
    tempting: {
      kind: 'server',
      why: 'A server answers a bot as it answers a person, so the flood decides how many you pay for. Refusing a bot costs next to nothing.',
    },
    debrief: [
      'Defence in depth: each filter misses a little, and the next one catches some of that. No single layer is enough. Against a very large botnet, you also need filtering at the edge, by a provider with more bandwidth than the attacker.',
      'The cheap filter goes first. Refusing a request costs microseconds; serving it costs a server slot and a query.',
      'A limit is also a promise. Tell honest clients how much they may ask, and answer 429 with the time to wait, so that their software can slow down.',
    ],
    estimate: {
      question:
        'At its worst, the botnet sends 480 requests a second, and each keeps a server slot for 0.35 s. How many small servers of 8 slots would the bots alone fill?',
      options: ['About 3', 'About 21', 'About 60'],
      answer: 1,
      explanation:
        '480 × 0.35 = 168 slots, so 21 servers, for nobody. One filter in front costs about as much as one of them.',
    },
    quiz: {
      question: 'Where should the rate limiter sit?',
      options: [
        'Just before the database, to protect the data',
        'As close to the internet as possible',
        'On each server, after the request is processed',
      ],
      answer: 1,
      explanation:
        'The point is to spend as little as possible on junk. Every layer a bad request passes through is capacity a real user did not get.',
    },
    introduces: ['limiter'],
    // Tempting: more servers, which only feed the bots.
    unlocked: ['server', 'db', 'lb', 'waf', 'limiter'],
    given: ['db', 'lb', 'waf'],
    cash: 200,
    errorBudget: 45,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 7, y: 4 },
        { kind: 'server', x: 10, y: 3 },
        { kind: 'server', x: 10, y: 5 },
        { kind: 'db', x: 14, y: 4 },
        { kind: 'waf', x: 5, y: 4, level: 2 },
      ],
      links: [
        [0, 1],
        [0, 2],
        [1, 3],
        [2, 3],
        [4, 0],
      ],
    },
    waves: [
      {
        name: 'Knocking on doors',
        forecast: 'A normal day, with a few injections and the first curious bots.',
        duration: 25,
        spawns: [
          { kind: 'read', rate: 5 },
          { kind: 'write', rate: 1 },
          { kind: 'flood', rate: 30, from: 8, to: 20 },
          { kind: 'inject', rate: 0.5, from: 6 },
        ],
        bonus: 240,
      },
      {
        name: 'The botnet wakes up',
        forecast: 'A DDoS: far more junk than your servers can answer.',
        duration: 32,
        spawns: [
          { kind: 'read', rate: 6 },
          { kind: 'write', rate: 1 },
          { kind: 'flood', rate: 280, from: 8, to: 28, shape: 'spike' },
          { kind: 'inject', rate: 0.4 },
        ],
        bonus: 150,
      },
      {
        name: 'They brought friends',
        forecast: 'A longer, heavier flood hiding a burst of injections.',
        duration: 40,
        spawns: [
          { kind: 'read', rate: 9 },
          { kind: 'write', rate: 1.5 },
          { kind: 'flood', rate: 480, from: 6, to: 36, shape: 'spike' },
          { kind: 'inject', rate: 1.2, from: 14, to: 28 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1050 },
  },
  {
    id: 'count-together',
    act: ACT,
    title: 'Two Bouncers, One List',
    company: 'The Velvet Rope, a guide to nightclubs',
    concept: 'Shared state',
    story:
      'The bots have found out who keeps them away. Tonight they do not aim at your servers, but at the rate limiter itself. If it falls, the whole crowd walks in, or nobody does.',
    lesson:
      'A guard is a single point of failure too, so it needs a twin. But a limiter counts, and two machines that count apart would let everybody ask twice as much.\n\nPlace a second rate limiter, and link the two: they now keep one list of who asked how often. When one dies, the other goes on with the same numbers.\n\nThe twin needs its own link to the firewall, or it has nowhere to send the honest visitors.',
    roles: {
      limiter:
        'Counts the requests of each visitor, and refuses the greedy. It is your own machine, and it can fall.',
      waf: 'Reads what the limiter lets through, and stops injections. Your provider runs it.',
      lb: 'Shares visitors between the servers.',
      asg: 'Shows clubs and opening hours. It has no time for bots.',
      db: 'Holds the clubs, the reviews and the guest lists.',
    },
    requests: {
      read: 'Look up a club. It comes from the database.',
      write: 'Write a review. It is saved in the database.',
      flood: 'A bot that wants to keep everybody else outside.',
      inject: 'Somebody who tries to write a name on the guest list, straight in the database.',
    },
    clue: 'Two bouncers stand at two doors, and each may let you in ten times. How often do you get in?',
    tempting: {
      kind: 'cache',
      why: 'A cache spares the database, but the bots never get that far: they fill the door.',
    },
    debrief: [
      'What the two machines share is called state. Servers are easy to double because they have none. A limiter has a little, and it has to live in one place that both can see. Many teams keep the counters in Redis.',
      'Somebody has to decide what happens when the shared list itself is gone. Let everybody in, or nobody? Most sites let everybody in, because an outage is worse than a few bots. A bank may choose the opposite.',
      'From now on your provider runs the pair. You still choose the limit, and a wrong one turns away customers.',
    ],
    estimate: {
      question:
        'The limit is 10 requests a second for each visitor. You run 4 limiters that do not share their counts, and a balancer spreads the requests over them. What does a bot get through?',
      options: ['10 a second', '40 a second', '2.5 a second'],
      answer: 1,
      explanation:
        'Each of the four sees a quarter of the requests, and allows 10. So the bot gets 40, and the limit is four times what you wrote down.',
    },
    quiz: {
      question: 'Which of these can be doubled without sharing anything?',
      options: [
        'A server that builds each page from the database',
        'A server that keeps the shopping carts in its own memory',
        'A machine that gives out ticket numbers, one after the other',
      ],
      answer: 0,
      explanation:
        'It remembers nothing between two requests. The other two hold something that the second machine would have to know.',
    },
    introduces: [],
    revisits: ['limiter'],
    earns: 'limiter',
    // Tempting: a cache, for a crowd that never gets as far as the data.
    unlocked: ['asg', 'db', 'lb', 'waf', 'limiter', 'cache'],
    given: ['asg', 'db', 'lb', 'waf'],
    cash: 240,
    errorBudget: 60,
    prebuilt: {
      nodes: [
        { kind: 'limiter', x: 4, y: 3 },
        { kind: 'waf', x: 7, y: 4, level: 2 },
        { kind: 'lb', x: 9, y: 4 },
        { kind: 'asg', x: 12, y: 4, minimum: 2 },
        { kind: 'db', x: 15, y: 4, level: 2 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
      ],
    },
    waves: [
      {
        name: 'Tuesday, almost empty',
        forecast: 'A few guests, a few bots. The limiter has an easy night.',
        duration: 25,
        spawns: [
          { kind: 'read', rate: 5 },
          { kind: 'write', rate: 1 },
          { kind: 'flood', rate: 60, from: 8, to: 20 },
          { kind: 'inject', rate: 0.4 },
        ],
        bonus: 160,
      },
      {
        name: 'They aim at the door',
        forecast: 'A flood, and in the middle of it a rate limiter dies.',
        duration: 34,
        spawns: [
          { kind: 'read', rate: 8 },
          { kind: 'write', rate: 1.5 },
          { kind: 'flood', rate: 220, from: 6, to: 30, shape: 'spike' },
          { kind: 'inject', rate: 0.6 },
        ],
        incidents: [{ at: 14, type: 'crash', target: 'limiter' }],
        bonus: 260,
      },
      {
        name: 'New Year’s Eve',
        forecast: 'The biggest night, the biggest flood, and they hit the door twice.',
        duration: 44,
        spawns: [
          { kind: 'read', rate: 12, shape: 'ramp' },
          { kind: 'write', rate: 2 },
          { kind: 'flood', rate: 380, from: 6, to: 38, shape: 'spike' },
          { kind: 'inject', rate: 1 },
        ],
        incidents: [
          { at: 12, type: 'crash', target: 'limiter' },
          { at: 28, type: 'crash', target: 'limiter' },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1700 },
  },
  {
    id: 'side-door',
    act: ACT,
    title: 'The Side Door',
    company: 'Fetch & Carry, parcels',
    concept: 'One way in',
    story:
      'Your front door has two guards, and nobody gets past them. Today you open in Asia, with an entrance of its own. The attackers read the news too.',
    lesson:
      'An attacker does not need your best door, only your worst one. Every way in must lead past the same guards, or the guards are worth nothing.\n\nGive Asia its own CDN, so that files come from nearby. Whatever the CDN does not have must go to the rate limiter like everything else, and not straight to the load balancer.\n\nIn real systems, the servers also refuse whoever did not come through the guards.',
    roles: {
      cdn: 'Serves labels and maps from near the user. It passes everything else on, attacks included.',
      limiter: 'Counts requests, and refuses the greedy. It only sees those that pass here.',
      waf: 'Reads requests, and stops injections. It only sees those that pass here.',
      lb: 'Shares requests between your servers, and trusts whoever sends them.',
      asg: 'Runs the app, in as many servers as the day needs.',
      storage: 'Holds the files that the CDNs do not have yet.',
      db: 'Holds every parcel, and every address.',
    },
    requests: {
      page: 'Load maps and labels. A CDN nearby has most of them.',
      read: 'Where is my parcel? The answer is in the database.',
      write: 'A driver scans a parcel. It is saved in the database.',
      flood: 'Bots ask for pages without end, and they come through both entrances.',
      inject: 'Somebody types database commands into the search box, wherever there is one.',
    },
    clue: 'Follow an attack that starts in Asia. Which guards does it meet?',
    tempting: {
      kind: 'server',
      why: 'More room for everybody, the bots included. An injection needs only one server.',
    },
    debrief: [
      'Engineers call this the attack surface: every address that answers strangers. A forgotten test site or an old API is a side door too.',
      'You kept one set of guards for both doors, which is easy to check. A second set in Asia is a good answer too, and faster for Asia. Providers run theirs in many cities.',
      'The next step is to trust nobody inside either: each service checks who is calling. This is known as zero trust.',
    ],
    estimate: {
      question:
        'Bots send 300 requests a second, and half of them enter through Asia. The limiter stops 92%, but Asia is linked straight to the load balancer. How many reach your servers?',
      options: ['About 24', 'About 86', 'About 162'],
      answer: 2,
      explanation:
        '150 come in through Asia untouched, and 8% of the other 150 is 12 more. One open door undoes most of the work of the guarded one.',
    },
    quiz: {
      question: 'Your site is behind a firewall. How do attackers most often get around it?',
      options: [
        'They find the address of a server that also answers directly',
        'They break the encryption',
        'They send requests faster than it can read',
      ],
      answer: 0,
      explanation:
        'Old addresses stay in public records for years. Let your servers accept traffic from the guards and from nobody else.',
    },
    introduces: [],
    revisits: ['cdn'],
    // Tempting: more servers, which take the bots in as well.
    unlocked: ['server', 'asg', 'db', 'lb', 'waf', 'limiter', 'cdn', 'storage'],
    given: ['asg', 'db', 'lb', 'waf', 'limiter', 'storage'],
    cash: 400,
    errorBudget: 90,
    regions: [
      { name: 'Americas', share: 0.5, ping: 0 },
      { name: 'Asia', share: 0.5, ping: 200, area: { x: 0, y: 7, width: 4, height: 3 } },
    ],
    prebuilt: {
      nodes: [
        { kind: 'cdn', x: 3, y: 4 },
        { kind: 'limiter', x: 5, y: 4 },
        { kind: 'waf', x: 7, y: 4 },
        { kind: 'lb', x: 9, y: 4 },
        { kind: 'asg', x: 12, y: 4, minimum: 2 },
        { kind: 'db', x: 15, y: 4, level: 2 },
        { kind: 'storage', x: 6, y: 7 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [0, 6],
      ],
    },
    waves: [
      {
        name: 'Good morning, Asia',
        forecast: 'Mostly files, on both sides of the ocean, and somebody who tries the new door.',
        duration: 28,
        spawns: [
          { kind: 'page', rate: 40, shape: 'ramp' },
          { kind: 'read', rate: 5 },
          { kind: 'write', rate: 1 },
          { kind: 'inject', rate: 0.6, from: 5 },
        ],
        bonus: 200,
      },
      {
        name: 'Two doors, one botnet',
        forecast: 'The bots come in on both sides at once.',
        duration: 36,
        spawns: [
          { kind: 'page', rate: 60 },
          { kind: 'read', rate: 7 },
          { kind: 'write', rate: 2 },
          { kind: 'flood', rate: 150, from: 6, to: 30, shape: 'spike' },
          { kind: 'inject', rate: 0.8 },
        ],
        bonus: 880,
      },
      {
        name: 'The week before Christmas',
        forecast:
          'The busiest week of the year, for you and for them. Everybody asks where their parcel is.',
        duration: 45,
        spawns: [
          { kind: 'page', rate: 90, shape: 'ramp' },
          { kind: 'read', rate: 32, shape: 'ramp' },
          { kind: 'write', rate: 3 },
          { kind: 'flood', rate: 300, from: 8, to: 38, shape: 'spike' },
          { kind: 'inject', rate: 1.6 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'availability', value: 0.97 },
  },
];
