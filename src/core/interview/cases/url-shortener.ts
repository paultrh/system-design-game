import type { Interview } from '../types';

export const urlShortener: Interview = {
  id: 'url-shortener',
  title: 'Design a URL shortener',
  company: 'The classic opener',
  act: 3,
  concepts: ['Caching', 'Read-heavy design', 'Generating keys', 'Counting in the background'],
  practice: ['read-heavy', 'lights-out'],
  prompt:
    'We want a service that turns long addresses into short ones, like sho.rt/x7Kp2Qa, and sends visitors to the original page. How would you design it?',
  picks: 4,
  questions: [
    {
      id: 'scale',
      ask: 'How many new links do you expect each month?',
      reply: 'Plan for 100 million new links a month.',
      value: 2,
      missed: 'You did not ask how many links are created. Every estimate starts from that number.',
    },
    {
      id: 'ratio',
      ask: 'How often is a link opened, compared to created?',
      reply: 'About 100 redirects for each new link.',
      value: 2,
      missed:
        'You did not ask about reads against writes. At 100 to 1, this is a caching problem before anything else.',
    },
    {
      id: 'priority',
      ask: 'If something breaks, what must keep working?',
      reply:
        'Redirects, always: those links are printed on posters. Creating links may fail for a minute.',
      value: 2,
      missed:
        'You did not ask what must survive a failure. Redirects matter far more than creating links, which decides where to spend on redundancy.',
    },
    {
      id: 'alias',
      ask: 'Can customers choose their own code?',
      reply: 'Yes. Refuse it if it is taken.',
      value: 1,
    },
    {
      id: 'analytics',
      ask: 'Do customers need click statistics?',
      reply: 'Yes, clicks per link. Being a few minutes late is fine.',
      value: 2,
      missed:
        'You did not ask about statistics. Counting clicks rules out permanent redirects and adds a write path.',
    },
    {
      id: 'guessable',
      ask: 'Can links be private? Is it a problem if somebody guesses one?',
      reply: 'People do share private documents. Codes should not be guessable.',
      value: 1,
      missed: 'Whether codes may be guessed decides how you generate them.',
    },
    {
      id: 'lifetime',
      ask: 'How long do we keep a link?',
      reply: 'Five years.',
      value: 1,
      missed: 'Lifetime sets the storage you need.',
    },
    {
      id: 'latency',
      ask: 'How fast must a redirect be?',
      reply: 'Under 100 ms for 99% of visitors: they are waiting for another page.',
      value: 1,
      missed: 'A latency target tells you how much to serve from memory or from the edge.',
    },
    {
      id: 'language',
      ask: 'Which programming language does the team use?',
      reply: 'Whatever you like. It will not change the design much.',
      value: 0,
    },
    {
      id: 'dashboard',
      ask: 'What should the dashboard look like?',
      reply: 'Let us leave the interface aside for now.',
      value: 0,
    },
    {
      id: 'kubernetes',
      ask: 'Should we run it on Kubernetes?',
      reply: 'Tell me what you need to run first.',
      value: 0,
    },
  ],
  estimates: [
    {
      id: 'writes',
      prompt: '100 million new links a month. How many writes per second is that, on average?',
      unit: 'writes per second',
      answer: 40,
      working: 'Writes: 100 million ÷ 2.6 million seconds in a month ≈ 40 per second.',
    },
    {
      id: 'redirects',
      prompt: 'Each link is opened about 100 times. How many redirects per second?',
      blindPrompt: {
        without: 'ratio',
        prompt:
          'You did not ask how often links are opened. How many redirects per second will you plan for?',
      },
      unit: 'redirects per second',
      answer: 4000,
      working:
        'Redirects: 40 writes per second × 100 ≈ 4,000 per second on average, and more at peak.',
    },
    {
      id: 'storage',
      prompt: 'A link takes about 500 bytes and is kept for 5 years. How much storage in total?',
      unit: 'TB',
      answer: 3,
      working: 'Storage: 100 million × 60 months × 500 bytes ≈ 3 TB. That fits on one large disk.',
    },
  ],
  decisions: [
    {
      id: 'store',
      question: 'Where do you store the links?',
      options: [
        {
          id: 'table',
          label: 'One relational table, with the short code as primary key',
          verdict: 'strong',
          reply:
            'Fine: 3 TB and 40 writes per second are comfortable for one primary. You will need replicas, and a plan for the day it no longer fits.',
        },
        {
          id: 'keyvalue',
          label: 'A key-value store, partitioned by short code',
          verdict: 'strong',
          reply:
            'Fine: every query is “find by code”, so you lose little and gain easy growth. It costs more from day one, and reports will need another tool.',
          later: {
            needs: 'shard',
            until: {
              id: 'files',
              label: 'A small file for each link in object storage',
              verdict: 'fair',
              reply:
                'It holds 3 TB with ease, and finds a file by its name. But each lookup is slower than in a database, and reports will need another tool.',
            },
          },
        },
        {
          id: 'graph',
          label: 'A graph database, since links connect pages',
          verdict: 'weak',
          reply:
            'A graph database is for walking relationships. Here you only ever look up one key, so you would pay for a feature you never use.',
        },
      ],
    },
    {
      id: 'codes',
      question: 'How do you generate the short codes?',
      options: [
        {
          id: 'random',
          label: 'Random: 7 letters or digits, retried in the rare case that a code is taken',
          verdict: 'strong',
          reply:
            'Good: 62⁷ gives 3.5 trillion codes, so collisions are rare, and the unique key in the database settles races. But with 6 billion links, about one random guess in 600 finds one. Limit guessing, and give private links longer codes or a login.',
        },
        {
          id: 'counter',
          label: 'A counter written in base 62: 1, 2, 3…',
          verdict: 'fair',
          reply:
            'Short and free of collisions, but anybody can walk through your links one by one. Expect crawlers, and people reading documents they should not.',
        },
        {
          id: 'hash',
          label: 'The first 7 characters of a hash of the address, so no counter is needed',
          verdict: 'fair',
          reply:
            'It works if you handle collisions. Note that two customers shortening the same page get the same code, so they would share statistics.',
        },
      ],
    },
    {
      id: 'redirect',
      question: 'What does the server answer when somebody opens a short link?',
      options: [
        {
          id: 'temporary',
          label: '302, a temporary redirect',
          verdict: 'strong',
          reply:
            'Every visit comes back to you, so you can count it and change the target later. The price is all that traffic.',
        },
        {
          id: 'permanent',
          label: '301, a permanent redirect',
          verdict: 'fair',
          reply:
            'Browsers remember it, so you save traffic. But repeat visits become invisible, and this customer wants click statistics.',
        },
        {
          id: 'script',
          label: 'A page that redirects with JavaScript',
          verdict: 'weak',
          reply:
            'It is slower, and link previews, bots and scripts will not follow it. A redirect is what HTTP already does best.',
        },
      ],
    },
    {
      id: 'clicks',
      question: 'How do you count clicks?',
      options: [
        {
          id: 'async',
          label: 'Send an event to a queue, and add them up in batches',
          verdict: 'strong',
          reply:
            'The visitor does not wait, and thousands of clicks become one write. Statistics lag by a few minutes, which is acceptable here.',
        },
        {
          id: 'sync',
          label: 'Add one to a counter in the database on each redirect',
          verdict: 'weak',
          reply:
            'This turns your cheapest operation into a write. For a viral link, thousands of requests also fight over the same row.',
        },
        {
          id: 'skip',
          label: 'Leave it out of the first version',
          verdict: 'fair',
          reply:
            'A valid way to cut scope if you say it out loud and agree on it. Otherwise it is a missing requirement.',
        },
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'Which calls does the service offer?',
    options: [
      {
        id: 'post',
        label: 'POST /links creates one and returns its code. GET /{code} redirects',
        verdict: 'strong',
        reply:
          'Creating changes something, so it is a POST. Reading is a GET, which browsers and caches understand.',
      },
      {
        id: 'get',
        label: 'GET /shorten?url=… creates one. GET /{code} redirects',
        verdict: 'weak',
        reply:
          'A GET must be safe to repeat. Browsers preload them and crawlers follow them, so each visit could create a link.',
      },
      {
        id: 'lookup',
        label: 'POST /links creates one. GET /links/{code} returns the address as JSON',
        verdict: 'fair',
        reply:
          'Clean for other programs, but a visitor’s browser needs the redirect itself, in one step.',
      },
    ],
  },
  trace: {
    prompt: 'Somebody opens a short link that nobody has opened today.',
    steps: [
      'The load balancer picks an app server',
      'The server asks the cache for the code, and it is not there',
      'The server reads the link from the database',
      [
        'The link is copied into the cache, with an expiry time',
        'The visitor receives a 302 with the original address',
      ],
      'The click is counted later, from the queue',
    ],
  },
  promises: [{ when: ['clicks', 'async'], part: 'queue' }],
  loadTest: {
    parts: ['storage'],
    cash: 1150,
    sizedBy: 'redirects',
    revealedBy: 'ratio',
    waves: [
      {
        name: 'Soft launch',
        forecast: 'A few partners start sharing links.',
        duration: 25,
        spawns: [
          { kind: 'read', rate: 12, shape: 'ramp' },
          { kind: 'write', rate: 1 },
        ],
        bonus: 260,
      },
      {
        name: 'Public launch',
        forecast: 'Traffic more than doubles.',
        duration: 32,
        spawns: [
          { kind: 'read', rate: 28, shape: 'ramp' },
          { kind: 'write', rate: 1 },
        ],
        bonus: 600,
      },
      {
        name: 'One link goes viral',
        forecast: 'A star shares a link. Expect a surprise.',
        duration: 42,
        spawns: [
          { kind: 'read', rate: 36, shape: 'spike' },
          { kind: 'write', rate: 1 },
        ],
        incidents: [{ at: 18, type: 'zoneOutage', zone: 'A', duration: 10 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['store', 'keyvalue'],
        because: 'A partitioned store is waiting on the board. It cost $150 more than one table.',
        cash: -150,
        prebuilt: {
          nodes: [
            { kind: 'shard', x: 13, y: 4 },
            { kind: 'db', x: 16, y: 2 },
            { kind: 'db', x: 16, y: 7 },
          ],
          links: [
            [0, 1],
            [0, 2],
          ],
        },
      },
      {
        when: ['codes', 'counter'],
        because: 'Your codes can be counted through, so crawlers will come to list your links.',
        add: [[1, { kind: 'flood', rate: 40, from: 5, to: 28, shape: 'spike' }]],
      },
      {
        when: ['redirect', 'permanent'],
        because: 'Browsers remember your permanent redirects, so a third of the visits never come.',
        scale: { read: 0.65 },
      },
      {
        when: ['clicks', 'sync'],
        because: 'You write to the database on every redirect, so writes follow the visits.',
        add: [
          [0, { kind: 'write', rate: 4, shape: 'ramp' }],
          [1, { kind: 'write', rate: 8, shape: 'ramp' }],
          [2, { kind: 'write', rate: 11, shape: 'spike' }],
        ],
      },
      {
        when: ['clicks', 'async'],
        because: 'Clicks are counted in batches, which adds only a few writes.',
        add: [
          [0, { kind: 'write', rate: 1 }],
          [1, { kind: 'write', rate: 2, shape: 'ramp' }],
          [2, { kind: 'write', rate: 2, shape: 'spike' }],
        ],
      },
    ],
    tips: [
      {
        asked: 'priority',
        wave: 2,
        text: 'Remember: redirects must keep working, whatever fails.',
      },
      { asked: 'guessable', wave: 1, text: 'Security wonders who will try to list your links.' },
    ],
  },
  followUps: [
    {
      id: 'nocache',
      when: (r) => !r.components.cache,
      context: 'Every single redirect in your design reads the database.',
      question: 'One link receives half of all traffic. What do you do?',
      options: [
        {
          id: 'cache',
          label: 'Keep popular links in memory',
          verdict: 'strong',
          reply: 'Yes. Links almost never change, so this is the ideal case for a cache.',
        },
        {
          id: 'shard',
          label: 'Split the database into more shards, so each one holds fewer links',
          verdict: 'weak',
          reply: 'One link lives on one shard. More shards leave that one just as busy.',
          later: {
            needs: 'shard',
            until: {
              id: 'servers',
              label: 'Add app servers, so that each one gets fewer of the requests',
              verdict: 'weak',
              reply:
                'They all ask the same database for the same link. You moved the line, and it is as long as before.',
            },
          },
        },
        {
          id: 'replicas',
          label: 'Add read replicas until they absorb the load',
          verdict: 'fair',
          reply: 'It works and costs far more than memory for the same reads.',
        },
      ],
    },
    {
      id: 'coldcache',
      when: (r) => r.singleZone.includes('cache'),
      context:
        'Your only cache is in one zone. If it dies, every read reaches the database at once.',
      question: 'How do you stop a dead cache from taking the database down with it?',
      options: [
        {
          id: 'both',
          label: 'A cache in each zone, and merge identical requests on a miss',
          verdict: 'strong',
          reply:
            'Right. Half the cache survives, and a thousand misses for the same link become one query.',
        },
        {
          id: 'ttl',
          label: 'Longer expiry times, so that copies stay in memory all day long',
          verdict: 'weak',
          reply: 'That raises the hit rate on a good day. A restarted cache is empty anyway.',
        },
        {
          id: 'limit',
          label: 'Limit how many queries may reach the database, and refuse the others',
          verdict: 'fair',
          reply:
            'Good protection: some visitors get an error, the database survives. You still want to avoid the errors.',
        },
      ],
    },
    {
      id: 'abuse',
      when: (r) => !r.components.limiter,
      needs: 'limiter',
      context: 'Anybody can create links as fast as they like.',
      question: 'Spammers start creating a million links an hour. What is your first step?',
      options: [
        {
          id: 'limit',
          label: 'A rate limit for each account',
          verdict: 'strong',
          reply: 'Yes, and it buys time to check targets against lists of malicious sites.',
        },
        {
          id: 'scale',
          label: 'Add capacity to absorb them, until they give up',
          verdict: 'weak',
          reply: 'You would pay to serve spam, and your domain would soon be blocked everywhere.',
        },
        {
          id: 'captcha',
          label: 'A captcha on every link created, so that only people can create them',
          verdict: 'fair',
          reply: 'It stops some bots, and also breaks the API your paying customers use.',
        },
      ],
    },
    {
      id: 'takedown',
      context: 'Links are cached in several places by design.',
      question: 'A link points to malware. How do you make it stop working within a minute?',
      options: [
        {
          id: 'purge',
          label: 'Block it, purge the caches, and keep expiry times short',
          verdict: 'strong',
          reply: 'Yes. The purge acts at once, and the short expiry catches any copy it missed.',
        },
        {
          id: 'delete',
          label: 'Delete the row in the database, which every cached copy was made from',
          verdict: 'weak',
          reply: 'Cached copies keep sending visitors to it until they expire.',
        },
        {
          id: 'flush',
          label: 'Empty all the caches at once, in every region, to be certain',
          verdict: 'fair',
          reply: 'It works for that link, and sends your entire read load to the database.',
        },
      ],
    },
    {
      id: 'growth',
      context: 'Your design held a small version of the real load.',
      question: 'Traffic grows tenfold. What breaks first in a design like this one?',
      options: [
        {
          id: 'measure',
          label: 'The data tier on cache misses, so watch the hit rate and add replicas',
          verdict: 'strong',
          reply:
            'Good instinct. At a 90% hit rate, one point lost means 10% more load on the database.',
        },
        {
          id: 'balancer',
          label: 'The load balancer, since all requests go through it',
          verdict: 'weak',
          reply: 'Forwarding is cheap. It is rarely first, and providers scale it for you.',
        },
        {
          id: 'writes',
          label: 'Writes, so split the data now',
          verdict: 'fair',
          reply:
            '400 writes per second is still within reach of one primary. Sharding can wait until you measure a need.',
          later: {
            needs: 'shard',
            until: {
              id: 'storage',
              label: 'The disks, so buy more storage now',
              verdict: 'fair',
              reply:
                'Tenfold means 30 TB, which does need a plan. It grows over five years, though, and the reads are ten times higher today.',
            },
          },
        },
      ],
    },
  ],
  references: [
    {
      name: 'Start simple',
      path: ['lb', 'server', 'cache', 'db'],
      background: ['queue', 'worker'],
      text: 'Stateless servers in two zones, a cache in each, one relational primary with a replica in the other zone. Clicks go through a queue.',
      when: 'you want the safe default. It covers these requirements with parts any team can run.',
    },
    {
      name: 'Partitioned from day one',
      path: ['lb', 'asg', 'cache', 'shard', 'db', 'replica'],
      background: ['queue', 'worker'],
      text: 'A key-value store split by short code, and servers that scale with demand.',
      when: 'you expect far more links, or already run such a store.',
    },
    {
      name: 'Redirect at the edge',
      path: ['cdn', 'lb', 'server', 'db'],
      background: ['queue', 'worker'],
      text: 'The CDN keeps popular links for a minute and answers in the visitor’s city. Clicks are counted from its logs.',
      when: 'visitors are worldwide and latency matters most. Taking down a link depends on how fast you can purge the edge.',
    },
  ],
  cost: [2050, 2800],
  pitch:
    'Reads outnumber writes a hundred to one and links almost never change, so I serve them from memory and keep one source of truth behind. Redirects must survive a zone, so servers, cache and data exist in both. Creating links and counting clicks can lag, so they take the slower path. I would split the data only when writes or storage outgrow one primary, and I watch the cache hit rate to see it coming.',
};
