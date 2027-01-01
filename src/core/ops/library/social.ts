import type { FamousSystem } from './system';

/** Systems that carry what people say to each other. */
export const SOCIAL: readonly FamousSystem[] = [
  {
    id: 'facebook',
    company: 'Facebook',
    title: 'What your friends did today',
    scale: 'Billions of cache requests per second, already in 2013',
    story:
      'No two people see the same page. Each one is put together from hundreds of posts, likes and photos, for billions of people, many times a day. Reads outnumber writes by far.',
    ideas: [
      {
        title: 'A feed is assembled in memory',
        traffic: 'feed',
        text: 'Recent stories live in the memory of dedicated servers, so that a feed is a quick gathering and not a hundred database queries. The timeline store stands for them here.',
      },
      {
        title: 'A wall of caches',
        traffic: 'read',
        text: 'Facebook ran the largest memcached installation in the world. When a popular key is missing, only one server may go and fetch it. The others wait a moment, or all of them would hit the database at once.',
      },
      {
        title: 'A post spreads in the background',
        traffic: 'post',
        text: 'Publishing returns as soon as the post is safe. Workers then tell the feeds, the notifications and the search.',
      },
      {
        title: 'Photos have their own storage',
        traffic: 'photo',
        text: 'Haystack keeps many photos in one large file, because looking up a tiny file on a disk took longer than reading it.',
      },
      {
        title: 'MySQL, thousands of times',
        text: 'People, friendships and likes are split over a great number of MySQL shards, behind a cache called TAO that knows about objects and the links between them.',
      },
    ],
    simplified: 'Ranking, ads, messages and the copies of all this in other regions are left out.',
    reading: [
      {
        title: 'Scaling Memcache at Facebook (NSDI 2013)',
        url: 'https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala',
      },
      {
        title: 'TAO: Facebook’s Distributed Data Store for the Social Graph (USENIX ATC 2013)',
        url: 'https://www.usenix.org/conference/atc13/technical-sessions/presentation/bronson',
      },
      {
        title: 'Finding a Needle in Haystack: Facebook’s Photo Storage (OSDI 2010)',
        url: 'https://usenix.org/conference/osdi10/finding-needle-haystack-facebooks-photo-storage',
      },
    ],
    interview: 'news-feed',
    parts: {
      cdn: ['cdn', 3, 3, 2],
      lb: ['lb', 4, 5, 3],
      photos: ['storage', 5, 4, 3],
      web: ['asg', 7, 4, 3, 8],
      api: ['asg', 6, 5, 3, 8],
      cacheA: ['cache', 9, 0, 2],
      cacheC: ['cache', 11, 9, 2],
      feedsB: ['feeds', 11, 3, 2],
      feedsC: ['feeds', 12, 6, 2],
      jobs: ['queue', 9, 5, 2],
      spreadB: ['worker', 10, 3, 3],
      spreadC: ['worker', 10, 6, 3],
      tao: ['shard', 14, 5, 2],
      dbB: ['db', 14, 2, 3],
      dbC: ['db', 15, 6, 3],
      copy1: ['replica', 15, 1, 3],
      copy2: ['replica', 16, 1, 3],
    },
    wires: [
      'www > cdn',
      'cdn > photos lb',
      'lb > web api',
      'web api > cacheA cacheC feedsB feedsC jobs photos tao',
      'jobs > spreadB spreadC',
      'spreadB spreadC > feedsB feedsC tao',
      'cacheA cacheC > tao',
      'tao > dbB dbC',
      'dbB > copy1',
      'dbC > copy2',
    ],
    tapes: ['api web spreadB spreadC > feedsB feedsC tao @ 11 8'],
    traffic: [
      { kind: 'feed', rate: 12 },
      { kind: 'read', rate: 10 },
      { kind: 'post', rate: 2 },
      { kind: 'photo', rate: 1 },
      { kind: 'page', rate: 6 },
    ],
    peak: {
      name: 'New Year’s Eve',
      forecast: 'Everybody posts a photo at midnight, and everybody looks at everybody else’s.',
      traffic: [
        { kind: 'feed', rate: 45, shape: 'ramp' },
        { kind: 'read', rate: 35, hot: 0.4 },
        { kind: 'post', rate: 9 },
        { kind: 'photo', rate: 8 },
        { kind: 'page', rate: 30 },
      ],
    },
  },
  {
    id: 'x',
    company: 'X (Twitter)',
    title: 'One post, a hundred million timelines',
    scale: '400 million posts and two billion searches a day, already in 2012',
    story:
      'Most people follow a few hundred accounts. A few accounts are followed by a hundred million. A design that suits the first group falls over with the second.',
    ideas: [
      {
        title: 'Timelines are written before they are read',
        traffic: 'post',
        text: 'When you post, workers put it at the top of the list of each follower. It is a lot of writing, but then reading is trivial, and reading is what happens all the time.',
      },
      {
        title: 'Reading is one lookup',
        traffic: 'feed',
        text: 'Each list lives in memory, ready made, and in more than one copy.',
      },
      {
        title: 'Celebrities are the exception',
        traffic: 'read',
        text: 'A post by somebody with a hundred million followers is not copied. It is looked up when a timeline is read, from a cache, since everybody asks for the same one.',
      },
      {
        title: 'Search is a system of its own',
        traffic: 'search',
        text: 'Earlybird, an index in memory, makes a post searchable within seconds. It is a copy: losing it loses nothing.',
      },
    ],
    simplified:
      'The ranked “For you” timeline came later, and gathers candidates in a very different way.',
    reading: [
      {
        title: 'Timelines at Scale (Raffi Krikorian, QCon 2012)',
        url: 'https://www.infoq.com/presentations/Twitter-Timeline-Scalability',
      },
      {
        title: 'The Architecture Twitter Uses to Deal with 150M Active Users (High Scalability)',
        url: 'https://highscalability.com/the-architecture-twitter-uses-to-deal-with-150m-active-users/',
      },
      {
        title: 'Earlybird: Real-Time Search at Twitter (ICDE 2012)',
        url: 'https://cs.uwaterloo.ca/~jimmylin/publications/Busch_etal_ICDE2012.pdf',
      },
    ],
    interview: 'news-feed',
    parts: {
      limiter: ['limiter', 3, 4, 3],
      lb: ['lb', 5, 4, 3],
      web: ['asg', 7, 4, 3, 8],
      api: ['asg', 6, 5, 3, 8],
      cacheA: ['cache', 8, 1, 2],
      cacheB: ['cache', 9, 3, 2],
      timelinesB: ['feeds', 14, 3, 2],
      timelinesC: ['feeds', 15, 6, 2],
      jobs: ['queue', 17, 4, 3],
      fanoutA: ['worker', 17, 1, 3],
      fanoutB: ['worker', 16, 3, 3],
      fanoutC: ['worker', 16, 6, 3],
      db: ['db', 13, 1, 3],
      copyC: ['replica', 10, 6, 3],
      copyB: ['replica', 12, 2, 3],
      searchA: ['index', 7, 0, 2],
      searchC: ['index', 12, 6, 2],
    },
    wires: [
      'www > limiter',
      'limiter > lb',
      'lb > web api',
      'web api > cacheA cacheB timelinesB timelinesC jobs copyC searchA searchC',
      'jobs > fanoutA fanoutB fanoutC',
      'fanoutA fanoutB fanoutC > timelinesB timelinesC db copyC',
      'cacheA cacheB > db copyC copyB',
      'db > copyC copyB searchA searchC',
    ],
    tapes: [
      'web api > cacheA cacheB timelinesB timelinesC jobs copyC searchA searchC @ 9 8',
      'fanoutA fanoutB fanoutC > timelinesB timelinesC db copyC @ 15 1',
      'cacheA cacheB > db copyC copyB @ 10 2',
    ],
    traffic: [
      { kind: 'feed', rate: 14 },
      { kind: 'post', rate: 2 },
      { kind: 'read', rate: 8 },
      { kind: 'search', rate: 4 },
    ],
    peak: {
      name: 'The final goes to penalties',
      forecast: 'Half the planet refreshes, the other half writes “GOAL”, and bots join in.',
      traffic: [
        { kind: 'feed', rate: 50, shape: 'ramp' },
        { kind: 'post', rate: 14, shape: 'spike' },
        { kind: 'read', rate: 30, hot: 0.6 },
        { kind: 'search', rate: 14 },
        { kind: 'flood', rate: 60 },
      ],
    },
  },
  {
    id: 'whatsapp',
    company: 'WhatsApp',
    title: 'Two billion open lines',
    scale: 'About 100 billion messages a day in 2020',
    story:
      'A phone keeps one connection open, day and night, and is silent most of the time. A message must arrive once, in order, even if the other phone is in a tunnel. The company did this for 450 million people with about 32 engineers.',
    ideas: [
      {
        title: 'Few servers, millions of connections each',
        traffic: 'chat',
        text: 'An idle line needs memory, not a processor. Written in Erlang, one server held more than two million of them. A web server that gives each visitor a thread would hold a few hundred.',
      },
      {
        title: 'Store, then forward',
        text: 'A message waits in a queue until the other phone says that it has it, and is then deleted. The server is a post office, not an archive.',
      },
      {
        title: 'Pictures take another road',
        traffic: 'photo',
        text: 'The photo goes to storage, encrypted. The message only carries the address and the key, and so stays tiny.',
      },
      {
        title: 'People are split by key',
        traffic: 'read',
        text: 'Each user belongs to one partition, with a second server that is ready to take over. A failure touches a small share of the people.',
      },
    ],
    simplified:
      'End-to-end encryption happens in the phones, so the servers here would not look different. Calls are left out.',
    reading: [
      {
        title:
          'That’s ‘Billion’ with a ‘B’: Scaling to the Next Level at WhatsApp (Rick Reed, 2014)',
        url: 'https://www.erlang-factory.com/sfbay2014/rick-reed',
      },
      {
        title: '1 million is so 2011 (WhatsApp)',
        url: 'https://blog.whatsapp.com/196/1-million-is-so-2011',
      },
      {
        title: 'The WhatsApp Architecture Facebook Bought for $19 Billion (High Scalability)',
        url: 'https://highscalability.com/the-whatsapp-architecture-facebook-bought-for-19-billion/',
      },
    ],
    interview: 'chat',
    parts: {
      lb: ['lb', 5, 4, 3],
      linesA: ['gateway', 5, 1, 3],
      linesB: ['gateway', 6, 3, 3],
      api: ['asg', 9, 5, 3, 6],
      media: ['storage', 10, 4, 3],
      waiting: ['queue', 8, 4, 3],
      senderA: ['worker', 9, 1, 3],
      senderC: ['worker', 10, 8, 3],
      cacheB: ['cache', 9, 3],
      cacheC: ['cache', 10, 6],
      router: ['shard', 12, 4, 2],
      dbA: ['db', 14, 1, 3],
      dbC: ['db', 13, 6, 3],
      copy1: ['replica', 15, 2, 3],
      copy2: ['replica', 16, 3, 3],
    },
    wires: [
      'www > lb',
      'lb > linesA linesB api',
      'linesA linesB > waiting',
      'api > media waiting cacheB cacheC router',
      'waiting > senderA senderC',
      'senderA senderC cacheB cacheC > router',
      'router > dbA dbC',
      'dbA > copy1',
      'dbC > copy2',
    ],
    tapes: [],
    traffic: [
      { kind: 'chat', rate: 12 },
      { kind: 'photo', rate: 2 },
      { kind: 'read', rate: 5 },
    ],
    peak: {
      name: 'Happy New Year',
      forecast: 'The busiest night of the year, one time zone after the other.',
      traffic: [
        { kind: 'chat', rate: 42, shape: 'ramp' },
        { kind: 'photo', rate: 12 },
        { kind: 'read', rate: 20 },
      ],
    },
  },
];
