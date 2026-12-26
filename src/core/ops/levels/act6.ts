import type { Level, Region } from '../level';

const ACT = 'Act VI: Megacorp';

/** From the Americas, neither of the other two is close enough for files. */
const WIDE_WORLD: readonly Region[] = [
  { name: 'Americas', share: 0.4, ping: 0 },
  { name: 'Africa', share: 0.3, ping: 180, area: { x: 0, y: 0, width: 4, height: 3 } },
  { name: 'Asia', share: 0.3, ping: 200, area: { x: 0, y: 7, width: 4, height: 3 } },
];

/** Half of the guests are at home, and the others an ocean away. */
const TWO_SHORES: readonly Region[] = [
  { name: 'Americas', share: 0.5, ping: 0 },
  { name: 'Asia', share: 0.5, ping: 200, area: { x: 0, y: 7, width: 4, height: 3 } },
];

export const act6: readonly Level[] = [
  {
    id: 'shard-happens',
    act: ACT,
    title: 'Shard Happens',
    company: 'Chirrup, a social network',
    concept: 'Sharding',
    story:
      'Everyone is posting, all the time. The queue never empties, because writes never stop. A bigger database buys you a few months, and then there is no bigger one.',
    lesson:
      'Queues smooth peaks, but a constant flow of writes needs more write capacity, and only primaries can write. Sharding splits the data by key: each primary owns a slice of the users. A shard router in front sends each request to the owner. Put it between the servers and the databases, then connect it to two or more of them.',
    roles: {
      shard: 'Knows which database owns which user, and sends each request there.',
      lb: 'Shares people between the servers of the group.',
      asg: 'Runs the app. It asks the router, and need not know how many databases there are.',
      db: 'Holds posts, and can store about 10 per second. With several, each one owns a part of the users.',
    },
    requests: {
      read: 'Open a profile. It lives on one database, and the router knows which.',
      write: 'Write a post. It goes to the database that owns its author.',
    },
    clue: 'Only a primary can write, and this flow never stops. How could you have several primaries without two versions of the truth?',
    tempting: {
      kind: 'queue',
      why: 'A queue smooths a peak. This flow never stops, so the line only gets longer.',
    },
    debrief: [
      'You multiplied write capacity by giving up something: a query that spans all users now has to ask every shard.',
      'The choice of key is everything. Shard by country and one shard melts; shard by a hash of the user id and the load spreads evenly.',
      'Here a new shard was ready at once. In real life, its share of the rows must move there first, while people keep writing. Consistent hashing, or many small partitions, keeps that move small. Interviewers like to ask about it.',
      'Sharding is a last resort, because it is hard to undo. Indexes, caching, replicas and a bigger machine come first.',
    ],
    estimate: {
      question:
        'The final brings 31 writes a second. A small primary stores 10 a second, and you want none of them more than 80% busy. How many shards?',
      options: ['2', '4', '8'],
      answer: 1,
      explanation:
        'At 80%, each takes 8 writes a second, and 31 ÷ 8 is just under 4. The reads come on top, so take a little more than that. Near 100%, the lines grow without end. Fewer and bigger shards would work too.',
    },
    quiz: {
      question:
        'You shard posts by author. A celebrity with 100 million followers joins. What is the risk?',
      options: [
        'A hot shard: one database gets most of the traffic',
        'Their posts are copied to every shard',
        'None, sharding balances automatically',
      ],
      answer: 0,
      explanation:
        'Keys are spread evenly but popularity is not. Social networks treat celebrities as a special case, often with dedicated caching.',
    },
    introduces: ['shard'],
    // Tempting: a queue, which only delays a flow that never stops.
    unlocked: ['asg', 'db', 'lb', 'queue', 'worker', 'shard'],
    given: ['asg', 'lb'],
    cash: 840,
    errorBudget: 60,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'asg', x: 7, y: 4, level: 2, minimum: 3 },
        { kind: 'db', x: 14, y: 4 },
      ],
      links: [
        [-1, 0],
        [0, 1],
      ],
    },
    waves: [
      {
        name: 'Good morning',
        forecast: 'A steady stream of posts. One database can take it, with little to spare.',
        duration: 28,
        spawns: [
          { kind: 'read', rate: 3 },
          { kind: 'write', rate: 5 },
        ],
        bonus: 300,
      },
      {
        name: 'Live event',
        forecast: 'Posts multiply and stay high. This is not a spike you can wait out.',
        duration: 36,
        spawns: [
          { kind: 'read', rate: 6 },
          { kind: 'write', rate: 20, shape: 'ramp' },
        ],
        bonus: 900,
      },
      {
        name: 'World Cup final',
        forecast:
          'The highest sustained write load in the campaign, and all of it from the first second.',
        duration: 45,
        spawns: [
          { kind: 'read', rate: 12, shape: 'ramp' },
          { kind: 'write', rate: 31 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 3550 },
  },
  {
    id: 'hot-key',
    act: ACT,
    title: 'The Whole World Follows Her',
    company: 'Chirrup, the morning after',
    concept: 'Hot keys',
    story:
      'A singer with 100 million followers has posted a photo of her cat. You have two shards, and room for plenty of users. But her post is one record, it lives on one shard, and everybody wants to see the cat.',
    lesson:
      'Sharding spreads keys, not popularity. A record lives on one shard, so more shards do not help when everybody asks for the same one.\n\nWhat helps is copies. Put a cache between the servers and the shard router: the popular record is read once from its shard, then answered from memory.\n\nThe better this works, the more you depend on it. If your only cache dies, the whole crowd lands on that one shard at once. Two caches share the work, and either can go.',
    roles: {
      cache: 'You know it already. Look again at what it does for one single record.',
      lb: 'Shares people between the servers of the group.',
      asg: 'Runs the app, and asks for each post that somebody opens.',
      shard:
        'Sends each request to the shard that owns the post. For the cat, that is always the same one.',
      db: 'Each database holds half of the posts. One of them holds the cat.',
    },
    requests: {
      read: 'Open a post. More and more often, it is the cat.',
      write: 'Write a post. It goes to the shard that owns its author.',
    },
    clue: 'Many records can be spread over many machines. What can you do with a single one?',
    tempting: {
      kind: 'db',
      why: 'A third shard takes other posts. The famous one still lives on a single machine.',
    },
    debrief: [
      'Watch the busiest shard, not the average. Two shards at 50% can mean one at 100% and one at rest.',
      'Losing a cache at the peak is a classic outage. The database behind it was sized for the few reads that got through, and suddenly it gets them all. Real systems keep several cache copies, and let only one request per key go through to refill them.',
      'Hot writes are harder, because a cache does not absorb them. The usual answer is to split one counter into many small ones, and to add them up when somebody reads it.',
    ],
    estimate: {
      question:
        '38 reads arrive each second, and 70% ask for the same cat. You have 2 shards, and grow to 8. How many reads a second does the busiest shard get now?',
      options: ['About 5', 'About 14', 'At least 27'],
      answer: 2,
      explanation:
        '38 × 0.7 is about 27, on the one shard that holds the cat, whether you have 2 or 200. Averages lie when one key is famous. Ask how the load is spread.',
    },
    quiz: {
      question: 'One product page gets 60% of all reads. You have four shards. What do you do?',
      options: [
        'Double the shards, so that each gets half as much',
        'Keep copies of that page in several caches',
        'Move the page to a shard of its own',
      ],
      answer: 1,
      explanation:
        'One record cannot be divided, only copied. A shard of its own protects the other pages, but it still has to answer 60% of the reads alone.',
    },
    introduces: [],
    revisits: ['cache'],
    // Tempting: one more shard, for a key that lives on one.
    unlocked: ['asg', 'db', 'lb', 'cache', 'shard'],
    given: ['asg', 'lb', 'shard'],
    cash: 700,
    errorBudget: 60,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'asg', x: 7, y: 4, minimum: 2 },
        { kind: 'shard', x: 11, y: 4 },
        { kind: 'db', x: 14, y: 2 },
        { kind: 'db', x: 14, y: 6 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [2, 3],
        [2, 4],
      ],
    },
    waves: [
      {
        name: 'An ordinary morning',
        forecast: 'Everybody reads something else. Both shards do half of the work.',
        duration: 26,
        spawns: [
          { kind: 'read', rate: 8 },
          { kind: 'write', rate: 4 },
        ],
        bonus: 390,
      },
      {
        name: 'The cat photo',
        forecast: 'More than half of all reads ask for the same post.',
        duration: 36,
        spawns: [
          { kind: 'read', rate: 24, shape: 'ramp', hot: 0.6 },
          { kind: 'write', rate: 5 },
        ],
        bonus: 800,
      },
      {
        name: 'The cat has an account',
        forecast: 'Even more people, still the same post. One of your caches will fail.',
        duration: 45,
        spawns: [
          { kind: 'read', rate: 38, shape: 'ramp', hot: 0.7 },
          { kind: 'write', rate: 6 },
        ],
        incidents: [{ at: 28, type: 'crash', target: 'cache' }],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1500 },
  },
  {
    id: 'two-truths',
    act: ACT,
    title: 'Two Versions of the Truth',
    company: 'Moggybank, now with instant transfers',
    concept: 'Failover without losing data',
    story:
      'Remember the night both zones went dark? The bank stayed open, and then the calls began: “Your app said the money was sent.” It had been, on the machine that died. The copy that took over had never heard of it.',
    lesson:
      'A copy is always a little behind. If the primary dies, the copy takes over without the last few seconds, and those customers had already been told “done”.\n\nYou decide what “done” means. Fast: the primary confirms at once, and a failover loses what the copy did not have yet. Safe: the primary waits for a copy before it confirms. Each write takes longer, and when no copy is up, writes are refused.\n\nSo Safe with one copy is only as available as that copy. Give the ledger two copies in different zones: one can go, and the other still confirms. Select the database to find the switch.',
    roles: {
      replica: 'A copy of the ledger. It can confirm a transfer, and take over from the primary.',
      lb: 'Sends customers to the servers that still have power.',
      asg: 'Runs the banking app. It tells customers “done” as soon as the ledger does.',
      db: 'The ledger. It decides what “done” means: saved here, or saved here and in a copy.',
    },
    requests: {
      read: 'Check a balance. A copy can answer this too.',
      write: 'Send money. Once the app has said “done”, it must never be forgotten.',
    },
    clue: 'When the app says “done”, how many machines know about the transfer?',
    tempting: {
      kind: 'asg',
      why: 'More servers say “done” to more people. Whether it is true is decided in the database.',
    },
    debrief: [
      'Engineers call this asynchronous and synchronous replication. How much you may lose is a business decision with a name: the recovery point objective. Zero for a ledger, a few seconds for likes.',
      'Safe with a single copy is less available than no copy at all: either of the two machines can stop all writes. That is why serious systems keep three copies and wait for a majority, which is called a quorum.',
      'When the copy takes over, somebody must also make sure that the old primary really stopped. Two primaries that both accept transfers are worse than none.',
    ],
    estimate: {
      question:
        '12 transfers a second are confirmed at once, and the copy is 3 seconds behind. The primary dies. How many customers were told “done” for nothing?',
      options: ['None', 'Up to 36', 'Up to 720'],
      answer: 1,
      explanation:
        '12 × 3 = 36 transfers. The seconds of data you may lose have a name, the recovery point objective, or RPO. For a ledger it is zero, and that is what Safe buys.',
    },
    quiz: {
      question:
        'Your social network counts likes on a primary with one copy. Which setting do you choose?',
      options: [
        'Safe: no like may ever be lost',
        'Fast: a few lost likes hurt less than slow or refused ones',
        'It makes no difference',
      ],
      answer: 1,
      explanation:
        'Safe costs time on every write and refuses them when the copy is away. That is a fair price for money, and a silly one for likes.',
    },
    introduces: [],
    revisits: ['replica'],
    // Tempting: more servers. No database to buy: a second primary would be a second truth.
    unlocked: ['asg', 'lb', 'replica'],
    given: ['lb'],
    cash: 680,
    errorBudget: 260,
    zones: true,
    copiesLag: true,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'asg', x: 7, y: 4, level: 2, minimum: 2 },
        { kind: 'db', x: 12, y: 2, level: 2 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [1, 2],
      ],
    },
    waves: [
      {
        name: 'Pay day',
        forecast:
          'Transfers and balances, and nothing breaks. Select the database: it has a new switch.',
        duration: 26,
        spawns: [
          { kind: 'write', rate: 5 },
          { kind: 'read', rate: 4 },
        ],
        bonus: 310,
      },
      {
        name: 'Storm over zone B',
        forecast: 'Zone B, the lower half, goes dark. Who confirms your transfers then?',
        duration: 36,
        spawns: [
          { kind: 'write', rate: 7 },
          { kind: 'read', rate: 5 },
        ],
        incidents: [{ at: 14, type: 'zoneOutage', zone: 'B', duration: 10 }],
        bonus: 490,
      },
      {
        name: 'Storm over the bank',
        forecast:
          'Zone B blinks again, then the zone of the ledger goes dark, at the busiest moment of the month.',
        duration: 45,
        spawns: [
          { kind: 'write', rate: 12, shape: 'ramp' },
          { kind: 'read', rate: 8, shape: 'ramp' },
        ],
        incidents: [
          { at: 7, type: 'zoneOutage', zone: 'B', duration: 8 },
          { at: 32, type: 'zoneOutage', zone: 'A', duration: 10 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'availability', value: 0.96 },
  },
  {
    id: 'pager',
    act: ACT,
    title: 'Who Wakes Up?',
    company: 'Moggybank, open day and night',
    concept: 'Managed services',
    story:
      'A second machine stands ready in the other zone, but nothing copies the ledger to it yet, and nothing would promote it by itself: that is your job. By day you react in a second. At night the phone rings, and the bank waits while you look for your glasses.',
    lesson:
      'While the primary is down, the copy still answers reads, but nobody may save a transfer. When it is your turn, press Promote on the board, or P: the copy becomes the primary.\n\nFrom the second wave on, your provider offers to do this for you. Select the database and evolve it into a managed database. It is two databases in both zones, so it moves to the lane. When one dies, the other takes over by itself.\n\nYou pay about twice the price, and each write waits for both. And the provider only runs the database. If it is too small for the crowd, it stays too small until you upgrade it.',
    bargain: {
      theirs: [
        'Notices that the active database died, and moves everybody to the standby',
        'Installs patches, and makes backups every night',
        'Replaces the broken machine, and copies the data to a new standby',
      ],
      yours: [
        'Choose the size, and notice when it is too small',
        'Design the tables and write the queries: a slow one stays slow',
        'Restore a backup after a mistake, because the standby copies mistakes too',
        'Pay for two machines, of which one waits',
      ],
    },
    roles: {
      manageddb:
        'The ledger, twice, in both zones. The provider watches it and changes over by itself. The standby answers no reads.',
      db: 'The ledger. You look after it yourself, at any hour.',
      replica:
        'A copy of the ledger. It answers reads, and can take over once somebody promotes it.',
      lb: 'Sends customers to the servers that still have power.',
      asg: 'Runs the banking app, in both zones.',
    },
    requests: {
      read: 'Check a balance. The copy can answer this, even while the primary is down.',
      write: 'Send money. While there is no primary, nobody can.',
    },
    clue: 'The primary dies at three in the morning. How long until transfers work again, and who does the work?',
    tempting: {
      kind: 'replica',
      why: 'A second copy is one more machine that waits for you to wake up. Nobody promotes it either.',
    },
    debrief: [
      'By hand, most of the outage is not the repair. It is noticing, waking up, logging in, and making sure that the old primary really stopped. Teams measure the whole of it as the mean time to recovery, or MTTR.',
      'In the next levels, a tool promotes your replicas for you again, as it did before this one.',
      'A managed failover is quick, not instant. AWS gives 60 to 120 seconds for its classic pair of databases. The app must reconnect and try again.',
      'You can also automate failover yourself, with tools such as Patroni for PostgreSQL. Then you look after the tool, and three machines must agree on who is dead, so that a cut cable does not give you two primaries.',
      'In an interview, say what you hand over and why: “I would take a managed database, because a team of four should not be on call for failovers.” Then name the price: money, less control, and a provider that is hard to leave.',
    ],
    estimate: {
      question:
        'An uptime of 99.99% allows 53 minutes of outage a year. By hand, each failover takes you 15 minutes. How many can you afford in a year?',
      options: ['None', '3', '30'],
      answer: 1,
      explanation:
        '53 ÷ 15 is a little more than 3. At 2 minutes each, a managed failover leaves room for 26. A person on call rarely delivers four nines, however good they are.',
    },
    quiz: {
      question:
        'A colleague deletes the wrong table in your managed database, which has a standby. What brings it back?',
      options: [
        'The standby, which still has the table',
        'The provider, which notices the mistake',
        'A backup from before the mistake',
      ],
      answer: 2,
      explanation:
        'The standby copies everything at once, the mistake included. A copy protects you from dead machines, and a backup from living colleagues. Try to restore one before you need it.',
    },
    introduces: ['manageddb'],
    // Tempting: another copy, which waits for you as well.
    unlocked: ['lb', 'asg', 'db', 'manageddb', 'replica'],
    given: ['lb', 'asg', 'db'],
    arrives: { manageddb: 1 },
    byHand: true,
    cash: 260,
    errorBudget: 360,
    zones: true,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'asg', x: 7, y: 4, level: 2, minimum: 3 },
        { kind: 'db', x: 12, y: 2 },
        { kind: 'replica', x: 12, y: 7 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [1, 2],
      ],
    },
    waves: [
      {
        name: 'Your first day on call',
        forecast:
          'Zone A, with the primary, loses power in broad daylight. When the copy waits for you, press Promote.',
        duration: 30,
        spawns: [
          { kind: 'write', rate: 4 },
          { kind: 'read', rate: 5 },
        ],
        incidents: [{ at: 10, type: 'zoneOutage', zone: 'A', duration: 12 }],
        bonus: 330,
      },
      {
        name: 'Three in the morning',
        forecast:
          'The primary dies while you sleep. It takes you 5 seconds to reach the keyboard. Your provider now sells a managed database.',
        duration: 32,
        spawns: [
          { kind: 'write', rate: 4 },
          { kind: 'read', rate: 5 },
        ],
        incidents: [{ at: 10, type: 'zoneOutage', zone: 'A', duration: 12 }],
        asleep: 5,
        bonus: 520,
      },
      {
        name: 'The night before the holidays',
        forecast:
          'Everybody sends money at once, and the power of zone A fails twice. You sleep deeply: 12 seconds each time.',
        duration: 54,
        spawns: [
          { kind: 'write', rate: 12, shape: 'ramp' },
          { kind: 'read', rate: 8, shape: 'ramp' },
        ],
        incidents: [
          { at: 8, type: 'zoneOutage', zone: 'A', duration: 12 },
          { at: 32, type: 'zoneOutage', zone: 'A', duration: 11 },
        ],
        asleep: 12,
        bonus: 0,
      },
    ],
    challenge: { type: 'availability', value: 0.95 },
  },
  {
    id: 'refresh',
    act: ACT,
    title: 'Everybody Presses Refresh',
    company: 'Tickety-Boo, concert tickets',
    concept: 'Retry storms and load shedding',
    story:
      'Tickets go on sale at ten. At ten past, the rush is over, and the site is still down. Nobody understands why: there are fewer buyers than when the sale opened. But each of them has pressed refresh three times.',
    lesson:
      'A person who gets an error tries again, so a system in trouble gets more work, not less. It can stay down long after the rush that broke it. You will not buy enough servers for four seconds a week, so decide who gets in.\n\nIn this level a rate limiter has a ceiling: the number of requests that may be in progress behind it. Beyond that, people get a quick “come back later”, which costs a tenth of a failure, and they do not press refresh.\n\nToo low, and you turn away people you could have served. Too high, and everybody waits until nobody is served. Start with about twice the slots of your servers.',
    roles: {
      limiter:
        'The doorman. It lets in as many fans as you can serve, and asks the others to come back later.',
      lb: 'Shares the fans between the servers. It never says no.',
      asg: 'Runs the ticket shop. Each fan holds a place here until the answer is ready.',
      cache: 'Keeps the concert pages that everybody opens in memory.',
      db: 'Holds the tickets. When it falls behind, everybody waits.',
    },
    requests: {
      read: 'Open the page of a concert. If there is no answer, people press refresh.',
      write: 'Buy a ticket. It is saved in the database.',
    },
    clue: 'You can serve 60 fans, and 100 are at the door. What happens if you let everybody in?',
    tempting: {
      kind: 'asg',
      why: 'More servers send more orders to the same database, which is what everybody is waiting for. And you would pay all week for four seconds.',
    },
    debrief: [
      'Engineers call this load shedding. Serving 60 people well and refusing 40 politely beats failing 100.',
      'A failure that feeds itself after its cause is gone is called a metastable failure. The way out is always the same: less load, until the queue is empty.',
      'A rate limiter can have two settings. A rate limit counts requests per second. A concurrency limit counts the requests in progress, and that is the ceiling you used here.',
      'How high should a ceiling be? Requests in progress = requests per second × seconds that each one takes. This is Little’s law. A site that answers 500 per second in 0.2 seconds has 100 in progress. Let in more, and they only wait.',
      'Clients can help. Wait longer before each new attempt, add some randomness so that they do not all return in the same second, and give up after a few.',
    ],
    estimate: {
      question:
        '120 fans a second arrive for 4 seconds. Nearly all of them get an error, and each tries 3 more times. How many requests is that in all?',
      options: ['About 480', 'About 1,900', 'About 5,800'],
      answer: 1,
      explanation:
        '480 fans × 4 attempts = 1,920. The rush you must survive is four times the one you planned for. That is why apps should wait longer before each new try, and stop after a few.',
    },
    quiz: {
      question: 'A short rush broke your site. It is over, and the site is still down. What helps?',
      options: [
        'Longer timeouts, so that fewer requests fail',
        'Let the apps retry faster, to catch the moment when it works',
        'Turn some users away early until the rest are served again',
      ],
      answer: 2,
      explanation:
        'Longer timeouts keep machines busy for people who have already left, and faster retries add load. Only less work lets it recover.',
    },
    introduces: [],
    revisits: ['limiter'],
    // Tempting: more servers, which push more work onto the database.
    unlocked: ['asg', 'db', 'lb', 'cache', 'limiter'],
    given: ['asg', 'db', 'lb', 'cache'],
    cash: 360,
    errorBudget: 225,
    retries: 3,
    ceilings: true,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 5, y: 4 },
        { kind: 'asg', x: 8, y: 4, level: 2, minimum: 5 },
        { kind: 'cache', x: 11, y: 5 },
        { kind: 'db', x: 13, y: 3, level: 2 },
      ],
      links: [
        [0, 1],
        [1, 2],
        [1, 3],
        [2, 3],
      ],
    },
    waves: [
      {
        name: 'A quiet week',
        forecast:
          'A few fans, a few tickets. Select the rate limiter once you have one: here it has a ceiling.',
        duration: 26,
        spawns: [
          { kind: 'read', rate: 12 },
          { kind: 'write', rate: 2 },
        ],
        bonus: 180,
      },
      {
        name: 'A band from the nineties',
        forecast:
          'Four seconds of madness when the sale opens: everybody looks, and many buy. Then an ordinary day. In theory.',
        duration: 40,
        spawns: [
          { kind: 'read', rate: 20 },
          { kind: 'write', rate: 3 },
          { kind: 'read', rate: 58, from: 10, to: 14 },
          { kind: 'write', rate: 12, from: 10, to: 14 },
        ],
        bonus: 800,
      },
      {
        name: 'They add a second night',
        forecast: 'The same fans, their friends, and everybody who missed the first night.',
        duration: 48,
        spawns: [
          { kind: 'read', rate: 26 },
          { kind: 'write', rate: 4 },
          { kind: 'read', rate: 92, from: 12, to: 16 },
          { kind: 'write', rate: 28, from: 12, to: 16 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1700 },
  },
  {
    id: 'second-opinion',
    act: ACT,
    title: 'Second Opinion',
    company: 'Nook & Cranny, holiday homes',
    concept: 'Reviewing a design',
    story:
      'You bought a small company that rents holiday homes, and its system has never failed. Next week it opens in Asia, with your name on it. Its engineers swear that nothing can go wrong. Before you sign, you would like to look at the drawing.',
    lesson:
      'Nothing new to learn here. You are handed a system that works, as in many interviews, and asked what will break first.\n\nFollow each kind of request from the user to its data, and ask three questions at every box. Is it far away? Is it full when the traffic doubles? What happens when it dies?\n\nA box that takes everything down with it is a single point of failure. A second one in the same building is not enough: they lose power together. Fix what hurts first, because the money comes little by little.',
    roles: {
      cdn: 'Keeps the photos of the homes close to the people who dream about them.',
      storage: 'Holds every photo. The provider keeps copies in both zones.',
      lb: 'Shares guests between the servers. The provider runs it in both zones.',
      asg: 'Runs the site. A group with several servers has some in each zone.',
      cache:
        'Answers for the homes that everybody looks at. It lives in one zone, and the database feels it when it goes.',
      db: 'Holds homes and bookings. There is one, in zone A, and everything ends there.',
      replica: 'A second copy of the bookings, for the other zone.',
      queue: 'Takes bookings faster than the database can store them.',
      worker: 'Takes bookings from the queue and stores them, at a pace the database can follow.',
    },
    requests: {
      page: 'Look at the photos of a home. They are files, the same for everybody.',
      read: 'Open a home, with its price and its free dates.',
      write: 'Book a home. It has to be stored, but the confirmation may come a moment later.',
    },
    clue: 'Put your finger on each box and take it away. What stops working, and for whom?',
    tempting: {
      kind: 'shard',
      why: 'Shards share the writes, but each one holds data that nobody else has. That makes one more thing that can take bookings down.',
    },
    debrief: [
      'You have done a design review. Most engineers spend more time on systems that exist than on empty boards, and so do many interviews: “here is our design, what worries you?”',
      'Look at your three questions: distance, load, failure. Ask them out loud, and say which answer worries you most. That shows an interviewer how you think.',
      'Not every single point of failure is worth fixing. A second copy costs money every month, so compare it with what an hour of silence costs.',
      'The system never failed because it had never been tested. “It has always worked” describes the past, not the design.',
    ],
    estimate: {
      question:
        'A request passes a load balancer, a server and a database, one of each. Each one works 99.9% of the time. How often does the whole chain work?',
      options: ['99.9%', 'About 99.7%', 'About 97%'],
      answer: 1,
      explanation:
        'All three must be up: 0.999 × 0.999 × 0.999 is about 99.7%, or 26 hours of trouble a year instead of 9. Parts in a row make it worse, and spares side by side make it better.',
    },
    quiz: {
      question:
        'A system has two servers, two caches, and a database with a replica, all in one zone. What do you say first?',
      options: [
        'It needs a third server',
        'One power cut stops all of it: move half to another zone',
        'It needs a bigger database',
      ],
      answer: 1,
      explanation:
        'Copies only help if they do not fail together. These six machines share one power supply, so they count as one.',
    },
    introduces: [],
    // Tempting: shards, for a rush that a queue can smooth.
    unlocked: ['asg', 'db', 'lb', 'cache', 'cdn', 'storage', 'replica', 'queue', 'worker', 'shard'],
    given: ['asg', 'db', 'lb', 'storage'],
    cash: 520,
    errorBudget: 200,
    zones: true,
    regions: TWO_SHORES,
    prebuilt: {
      nodes: [
        { kind: 'cdn', x: 3, y: 4 },
        { kind: 'lb', x: 5, y: 4 },
        { kind: 'storage', x: 4, y: 5 },
        { kind: 'asg', x: 7, y: 4, level: 2, minimum: 3 },
        { kind: 'cache', x: 8, y: 1 },
        { kind: 'db', x: 14, y: 3, level: 2 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [0, 2],
        [1, 3],
        [3, 4],
        [3, 5],
        [4, 5],
      ],
    },
    waves: [
      {
        name: 'Hello, Asia',
        forecast: 'The site opens in Asia. Many photos, a few bookings, and no surprise.',
        duration: 30,
        spawns: [
          { kind: 'page', rate: 52, shape: 'ramp' },
          { kind: 'read', rate: 12 },
          { kind: 'write', rate: 2 },
        ],
        bonus: 480,
      },
      {
        name: 'The holiday dates are out',
        forecast: 'Every family books in the same quarter of an hour.',
        duration: 38,
        spawns: [
          { kind: 'page', rate: 90 },
          { kind: 'read', rate: 18, cold: 0.2 },
          { kind: 'write', rate: 2 },
          { kind: 'write', rate: 24, from: 6, to: 26, shape: 'spike' },
        ],
        bonus: 900,
      },
      {
        name: 'A storm over zone A',
        forecast: 'The busiest evening of the year, and zone A goes dark in the middle of it.',
        duration: 48,
        spawns: [
          { kind: 'page', rate: 130, shape: 'ramp' },
          { kind: 'read', rate: 34, shape: 'ramp', cold: 0.4 },
          { kind: 'write', rate: 14 },
        ],
        incidents: [{ at: 16, type: 'zoneOutage', zone: 'A', duration: 24 }],
        bonus: 0,
      },
    ],
    challenge: { type: 'availability', value: 0.98 },
  },
  {
    id: 'prime-time',
    act: ACT,
    title: 'Prime Time',
    company: 'Reelhouse, in 190 countries',
    concept: 'Everything at once',
    story:
      'The season finale drops tonight. Two hundred million people press play, a rival has rented a botnet, a zone is due to fail, and somebody deployed on a Friday.',
    lesson:
      'Nothing new here, except that it all happens together. Think in layers: edge first (a CDN per region, rate limiter, firewall), then stateless compute, then caches, then data, with slow work pushed to the background. Ask of each box: what if it is full, and what if it is gone?',
    roles: {},
    requests: {
      stream: 'Watch the finale, a few seconds at a time, on three continents.',
      page: 'Load posters and scripts. They are the same for everybody.',
      read: 'Look up an episode, or the minute where you stopped.',
      write: 'Save the minute where you stopped, to go on later.',
      upload:
        'A studio sends a new episode. It is stored, converted, then stored again for the viewers.',
      flood: 'The rival’s botnet asks for pages without end.',
      inject: 'Somebody types database commands into the search box.',
    },
    clue: 'Take one kind of request at a time. Where is its data, what is the way there, and what if a part on that way dies?',
    debrief: [
      'You built what real streaming companies run: an edge that takes most of the traffic, elastic compute, cached and replicated data, and an asynchronous media pipeline.',
      'Every piece was added because something broke without it. That is the honest way to design systems: start simple, measure, and fix the next bottleneck.',
      'Nobody reaches 100%. Five nines is about five minutes of downtime a year, and as a rule of thumb each extra nine costs several times more than the one before.',
    ],
    estimate: {
      question:
        'In the finale, people ask for 360 video segments a second, of 2 MB each. The CDNs hold 92% of them. How much data leaves your storage each second?',
      options: ['About 6 MB', 'About 58 MB', 'About 660 MB'],
      answer: 1,
      explanation:
        '360 × 0.08 is about 29 segments, × 2 MB = 58 MB a second. The CDNs send the other 660 MB. Without them, that would be more than 5 gigabits a second out of your data center.',
    },
    quiz: {
      question:
        'A new product expects 50 users in its first month. Which architecture do you pick?',
      options: [
        'The one from this level, to be ready',
        'One server and one managed database',
        'Forty microservices on Kubernetes',
      ],
      answer: 1,
      explanation:
        'Complexity costs money and speed every day. Design so you can grow, then grow when the numbers ask for it.',
    },
    introduces: [],
    // The exam: all that could help, and no hint about what does.
    unlocked: [
      'server',
      'asg',
      'db',
      'lb',
      'cache',
      'replica',
      'cdn',
      'storage',
      'waf',
      'limiter',
      'queue',
      'worker',
      'monitor',
      'shard',
      'transcoder',
    ],
    cash: 1800,
    errorBudget: 425,
    zones: true,
    regions: WIDE_WORLD,
    waves: [
      {
        name: 'Doors open',
        forecast:
          'Every kind of traffic, at a moderate level. You start from an empty board, with users on three continents.',
        duration: 35,
        spawns: [
          { kind: 'stream', rate: 25, shape: 'ramp' },
          { kind: 'page', rate: 8 },
          { kind: 'read', rate: 7 },
          { kind: 'write', rate: 2 },
          { kind: 'upload', rate: 0.6 },
          { kind: 'inject', rate: 0.2, from: 15 },
        ],
        bonus: 750,
      },
      {
        name: 'The rival strikes',
        forecast: 'A botnet, and a burglar who hides in the crowd.',
        duration: 45,
        spawns: [
          { kind: 'stream', rate: 90, shape: 'ramp' },
          { kind: 'read', rate: 12 },
          { kind: 'write', rate: 4 },
          { kind: 'upload', rate: 1.5 },
          { kind: 'flood', rate: 350, from: 8, to: 32, shape: 'spike' },
          { kind: 'inject', rate: 0.6 },
        ],
        bonus: 1380,
      },
      {
        name: 'Friday deploy',
        forecast: 'A write burst, bugs in production, then zone A goes dark.',
        duration: 45,
        spawns: [
          { kind: 'stream', rate: 120 },
          { kind: 'read', rate: 16 },
          { kind: 'write', rate: 34, from: 5, to: 25, shape: 'spike' },
          { kind: 'write', rate: 2 },
          { kind: 'upload', rate: 2 },
        ],
        incidents: [
          { at: 10, type: 'badDeploy', bugs: 3 },
          { at: 28, type: 'zoneOutage', zone: 'A', duration: 10 },
        ],
        bonus: 3270,
      },
      {
        name: 'The finale',
        forecast:
          'Up to three times as much of everything, and half of all lookups ask for the same episode. What you have now will not be enough.',
        duration: 55,
        spawns: [
          { kind: 'stream', rate: 360, shape: 'ramp' },
          { kind: 'page', rate: 10 },
          { kind: 'read', rate: 44, shape: 'ramp', hot: 0.5, cold: 0.35 },
          { kind: 'write', rate: 26, shape: 'ramp' },
          { kind: 'upload', rate: 7, shape: 'spike' },
          { kind: 'flood', rate: 435, from: 20, to: 45, shape: 'spike' },
          { kind: 'inject', rate: 1.2 },
        ],
        incidents: [
          { at: 12, type: 'badDeploy', bugs: 3 },
          { at: 22, type: 'zoneOutage', zone: 'A', duration: 24 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 7500 },
  },
];
