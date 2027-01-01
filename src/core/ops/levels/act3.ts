import type { Level } from '../level';

const ACT = 'Act III: First office';

export const act3: readonly Level[] = [
  {
    id: 'works-on-my-machine',
    act: ACT,
    title: 'Works on My Machine',
    company: 'Shiplog, a tool for developers',
    concept: 'Observability and incident response',
    story:
      'The team ships twelve times a day. Some of those releases contain bugs. A memory leak ends in a crash, an infinite loop makes everything slow, and both spread if you leave them alone.',
    lesson:
      'Most outages are not caused by traffic or attackers but by your own changes. Click a bug three times to roll it back. Clicking does not scale, though, so place Monitoring near your servers: it detects bad releases in its range, triggers an automatic rollback, and shortens recovery after a crash. Placement matters, so keep what you watch close together.',
    roles: {
      monitor:
        'Watches the servers around it. When a release misbehaves, it brings back the previous one.',
      lb: 'Shares users between the servers. It avoids a server that is down, but not one that is only slow and buggy.',
      server: 'Runs the code that your team ships twelve times a day, bugs included.',
      db: 'Holds the projects and tickets of your users. A new release does not replace it.',
    },
    requests: {
      read: 'Open a project. It comes from the database.',
      write: 'Close a ticket. It is saved in the database.',
    },
    clue: 'Bugs will always get through. What matters more then: how many there are, or how long each one stays?',
    tempting: {
      kind: 'server',
      why: 'More servers give you time, but they do not remove a bug. All of them run the same release, so without monitoring they break one after the other.',
    },
    debrief: [
      'Google’s SRE teams found that around 70% of outages come from changes to a live system. Small releases and one-click rollback matter more than bigger machines.',
      'In the game, a bug jumps from server to server. In reality it does not need to: every server runs the same release. That is why teams give a new version to one server first, and watch it. This is called a canary.',
      'Availability is time between failures against time to repair. Halving the repair time helps exactly as much as halving the failures, and is usually cheaper.',
      'Good teams watch four golden signals: latency, traffic, errors and saturation.',
    ],
    estimate: {
      question:
        'You promise to answer 99% of 1,000 requests. 15 arrive each second, shared by 3 servers. A bug makes one server fail all that it gets. How long until the promise is broken?',
      options: ['2 seconds', '20 seconds', '200 seconds'],
      answer: 0,
      explanation:
        '1% of 1,000 is 10 failures, and the broken server makes 5 a second. That allowance is an error budget. Two seconds is faster than any person can react, so detection has to be automatic.',
    },
    quiz: {
      question:
        'Service A fails once a year for 8 hours. Service B fails monthly for 5 minutes. Which has better availability?',
      options: ['Service A', 'Service B', 'They are equal'],
      answer: 1,
      explanation: 'A is down 480 minutes a year, B only 60. Recovering fast beats failing rarely.',
    },
    introduces: ['monitor'],
    // Tempting: more servers, which all run the same bugs.
    unlocked: ['server', 'db', 'lb', 'monitor'],
    given: ['db', 'lb'],
    cash: 400,
    errorBudget: 54,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'server', x: 8, y: 2 },
        { kind: 'server', x: 8, y: 4 },
        { kind: 'server', x: 8, y: 6 },
        { kind: 'db', x: 13, y: 4 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [0, 2],
        [0, 3],
        [1, 4],
        [2, 4],
        [3, 4],
      ],
    },
    waves: [
      {
        name: 'Release 1.1',
        forecast: 'One bad deploy. Click the bug three times to roll it back.',
        duration: 28,
        spawns: [
          { kind: 'read', rate: 8 },
          { kind: 'write', rate: 1 },
        ],
        incidents: [{ at: 6, type: 'badDeploy', bugs: 1 }],
        bonus: 200,
      },
      {
        name: 'Release 1.2',
        forecast: 'Three rough deploys in a row. Clicking alone will not keep up.',
        duration: 35,
        spawns: [
          { kind: 'read', rate: 11 },
          { kind: 'write', rate: 1.5 },
        ],
        incidents: [
          { at: 5, type: 'badDeploy', bugs: 6 },
          { at: 14, type: 'badDeploy', bugs: 7 },
          { at: 23, type: 'badDeploy', bugs: 8 },
        ],
        bonus: 350,
      },
      {
        name: 'The big rewrite',
        forecast: 'Bugs everywhere, on the busiest day so far.',
        duration: 45,
        spawns: [
          { kind: 'read', rate: 15, shape: 'ramp' },
          { kind: 'write', rate: 2 },
        ],
        incidents: [
          { at: 4, type: 'badDeploy', bugs: 12 },
          { at: 14, type: 'badDeploy', bugs: 15 },
          { at: 24, type: 'badDeploy', bugs: 15 },
          { at: 32, type: 'crash', target: 'server' },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'availability', value: 0.98 },
  },
  {
    id: 'black-friday',
    act: ACT,
    title: 'Black Friday',
    company: 'Boxcar, an online store',
    concept: 'Queues and background workers',
    story:
      'At midnight every order in the world lands at once. Caches do not help with writes, and replicas do not either. Last year the database gave up at 00:01.',
    lesson:
      'A customer needs to know the order was received, not that every table is up to date. Put a message queue behind the servers: it accepts the order in an instant, and workers write it to the database at a pace the database can take. A spike becomes a longer line, not an outage. The chain is server, queue, worker, database.',
    roles: {
      queue:
        'Accepts each order at once, and keeps it until somebody has time for it. The customer sees “order received”.',
      worker:
        'Takes orders out of the queue, and writes them to the database at a pace that it can follow.',
      lb: 'Shares shoppers between the servers.',
      server: 'Shows products, checks each order, and passes it on.',
      db: 'Holds products and orders. It can store about 10 orders per second, and midnight brings far more.',
    },
    requests: {
      read: 'Look at a product. The shopper waits for the answer, which comes from the database.',
      write: 'Place an order. It must be stored, but not in this very second.',
    },
    clue: 'Does the customer need the order to be stored right now, or only to know that it will not be lost?',
    tempting: {
      kind: 'replica',
      why: 'A replica takes reads off the primary, which gives it some room. Every order still goes through that one primary, and this rush is made of orders.',
    },
    debrief: [
      'The queue absorbed the difference between how fast orders arrived and how fast you could store them. This is called load levelling.',
      'The price is eventual consistency: for a few seconds a customer may not see their order in their history. The interface has to be honest about that.',
      'Failed jobs were retried, so a job can run twice. Workers must be idempotent: processing the same order twice must charge it once.',
    ],
    estimate: {
      question:
        'The rush is over, and 140 orders wait in the queue. The database stores 10 a second, while 3 new ones still arrive each second. When is the queue empty?',
      options: ['After 11 seconds', 'After 14 seconds', 'After 20 seconds'],
      answer: 2,
      explanation:
        'It shrinks by 10 − 3 = 7 a second, and 140 ÷ 7 = 20. If as many arrive as you can store, it never empties, so leave some room.',
    },
    quiz: {
      question:
        'Orders arrive faster than workers handle them, all day, every day. What does the queue do?',
      options: [
        'It solves the problem permanently',
        'It grows until it is full, so you need more workers',
        'It slows customers down automatically',
      ],
      answer: 1,
      explanation:
        'A queue smooths peaks; it does not create capacity. Watch its depth: a line that only ever grows means you need more consumers.',
    },
    introduces: ['queue', 'worker'],
    // Tempting: a replica, which never takes a write.
    unlocked: ['server', 'db', 'lb', 'replica', 'queue', 'worker'],
    given: ['db', 'lb'],
    cash: 480,
    errorBudget: 55,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'server', x: 7, y: 3, level: 2 },
        { kind: 'server', x: 7, y: 5, level: 2 },
        { kind: 'db', x: 15, y: 4 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [0, 2],
        [1, 3],
        [2, 3],
      ],
    },
    waves: [
      {
        name: 'Window shopping',
        forecast: 'Browsing, and a few orders.',
        duration: 25,
        spawns: [
          { kind: 'read', rate: 7 },
          { kind: 'write', rate: 2 },
        ],
        bonus: 190,
      },
      {
        name: 'Early access',
        forecast: 'A sharp burst of orders. Your database can store about 10 per second.',
        duration: 30,
        spawns: [
          { kind: 'read', rate: 7 },
          { kind: 'write', rate: 22, from: 6, to: 20, shape: 'spike' },
        ],
        bonus: 300,
      },
      {
        name: 'Midnight',
        forecast:
          'Everyone clicks “Buy” at once. The queue takes the orders, but servers must still receive them.',
        duration: 40,
        spawns: [
          { kind: 'read', rate: 10 },
          { kind: 'write', rate: 36, from: 5, to: 25, shape: 'spike' },
          { kind: 'write', rate: 3 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 2000 },
  },
  {
    id: 'surge-pricing',
    act: ACT,
    title: 'Surge Pricing',
    company: 'Taxonomy, ride hailing',
    concept: 'Autoscaling and cost',
    story:
      'Nobody rides at 4 a.m.; everybody rides when the bars close. Your investors will not buy rush-hour capacity that sleeps all day long.',
    lesson:
      'An autoscaling group adds servers when they get busy and removes them when they are idle, so you pay for what you use.\n\nOn this board a group has one price, and each server that it always keeps after the first is extra.\n\nIt is not magic: new instances take a few seconds to start here, and a minute or more in real life, so a sudden peak outruns it.\n\nBetween two waves it shrinks back. Select it to choose how many servers it always keeps, and how busy it gets before it adds more.\n\nYou need not start over: drop the group on your server, or select the server and press Evolve. It becomes a group in the same place, with the same links, for the difference in price.\n\nAnd whatever sits behind it must cope with the full crowd it can produce.',
    roles: {
      asg: 'Runs as many copies of your app as the hour needs: few at 4 a.m., many when the bars close.',
      server: 'Runs the app on one machine, which you pay for whether anybody rides or not.',
      lb: 'Shares riders between the servers that are there, including those that have just started.',
      cache:
        'Keeps the answers that many riders ask for in memory, such as the prices in each area.',
      db: 'Holds riders, drivers and trips. It does not grow when the group does.',
    },
    requests: {
      read: 'Look up the price of a ride. Most answers are in the cache.',
      write: 'Order a ride. It is saved in the database.',
    },
    clue: 'A new server needs time to start. When should you ask for it?',
    tempting: {
      kind: 'server',
      why: 'Enough servers for midnight would survive it. They would also do nothing for the rest of the day, and you would pay for them all the same.',
    },
    debrief: [
      'This time you handed over the servers themselves. The provider starts, checks and replaces them. What runs on them is still yours, so the group has no cloud: a bug in your code is a bug on every one of them.',
      'You matched capacity to demand, which is the economic promise of the cloud. Fixed servers cover the base load; autoscaling covers the peaks.',
      'Scaling reacts to the past. For known peaks, such as a match or a sale, teams scale up on a schedule before it starts.',
      'Autoscaled servers can crush a database that does not scale with them. Always ask what the next bottleneck is.',
    ],
    estimate: {
      question:
        'At midnight, 57 people a second ask for a ride. With a warm cache, each keeps a server slot for about 0.8 s. How many servers of 8 slots do you need at that moment?',
      options: ['2', '6', '15'],
      answer: 1,
      explanation:
        '57 × 0.8 is about 46 slots, so 6 servers, and some more to have room. The minute before, one was enough. That gap is what the group has to climb, and climbing takes time.',
    },
    quiz: {
      question:
        'Your group scales up when CPU passes 95%. Users still see errors at every peak. Best fix?',
      options: [
        'Scale up at 99%, to be sure it is needed',
        'Scale up earlier, around 65%, to cover the boot time',
        'Remove the upper limit on instances',
      ],
      answer: 1,
      explanation:
        'New machines arrive a minute or so late. The threshold must leave enough headroom to survive that minute.',
    },
    introduces: ['asg'],
    earns: 'asg',
    // Tempting: servers for the peak, idle all day.
    unlocked: ['server', 'asg', 'db', 'lb', 'cache'],
    given: ['db', 'lb', 'cache'],
    cash: 520,
    errorBudget: 60,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'server', x: 8, y: 4 },
        { kind: 'cache', x: 11, y: 4 },
        { kind: 'db', x: 14, y: 4 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [1, 2],
        [2, 3],
        [1, 3],
      ],
      tapes: [{ x: 10, y: 5, from: [1], to: [2, 3] }],
    },
    waves: [
      {
        name: 'Tuesday',
        forecast: 'Quiet, with a small evening bump.',
        duration: 30,
        spawns: [
          { kind: 'read', rate: 4 },
          { kind: 'read', rate: 10, from: 10, to: 28, shape: 'spike' },
          { kind: 'write', rate: 1 },
        ],
        bonus: 220,
      },
      {
        name: 'Friday night',
        forecast: 'Two peaks with a lull between them.',
        duration: 45,
        spawns: [
          { kind: 'read', rate: 5 },
          { kind: 'read', rate: 24, from: 4, to: 20, shape: 'spike' },
          { kind: 'read', rate: 30, from: 26, to: 44, shape: 'spike' },
          { kind: 'write', rate: 1.5 },
        ],
        bonus: 640,
      },
      {
        name: 'New Year’s Eve',
        forecast: 'Dead calm, and then the whole city wants a ride at midnight.',
        duration: 50,
        spawns: [
          { kind: 'read', rate: 5 },
          { kind: 'read', rate: 52, from: 15, to: 48, shape: 'spike' },
          { kind: 'write', rate: 6, from: 15, to: 48, shape: 'spike' },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1040 },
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
      'Where you still have a plain database, a tool promotes its replica for you, as it did before this level. Where the managed one is on sale, you may choose.',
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
    earns: 'manageddb',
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
];
