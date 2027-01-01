import type { Level, Region } from '../level';

const ACT = 'Act V: Headquarters';

/** Your servers are in the Americas. Everybody else is a long way off. */
const WORLD: readonly Region[] = [
  { name: 'Americas', share: 0.4, ping: 0 },
  { name: 'Europe', share: 0.3, ping: 80, area: { x: 0, y: 0, width: 4, height: 3 } },
  { name: 'Asia', share: 0.3, ping: 200, area: { x: 0, y: 7, width: 4, height: 3 } },
];

export const act5: readonly Level[] = [
  {
    id: 'right-drawer',
    act: ACT,
    title: 'The Right Drawer',
    company: 'Aisle Nine, an online supermarket',
    concept: 'SQL or NoSQL',
    story:
      'People put things in their cart, take them out, and put them back. For each order there are many cart updates. All of it goes through one careful database, which checks a yoghurt as seriously as a payment.',
    lesson:
      'Ask how the data is used, not how much there is. A cart is always found by its customer number, so a key-value store can spread carts over as many machines as needed.\n\nAn order takes items out of stock and creates an invoice, both or neither: that is a transaction, and it stays in the SQL database. Link your servers to both, and each request goes to the store that suits it.\n\nFor now you run the key-value store yourself, and a machine can die. Take two, link your servers to both, and link the two together. Each then owns half of the carts, and has a copy of the other half.',
    roles: {
      keyval:
        'Keeps one cart per customer, found by the customer number. Two of your own machines share the carts, and each has a copy of what the other one owns.',
      lb: 'Shares shoppers between the servers of the group.',
      asg: 'Runs the shop, and sends each request to the store that suits it.',
      db: 'Takes the orders. Stock and invoice change together, or not at all.',
    },
    requests: {
      write:
        'Place an order. Several tables must change together, which is what a SQL database is good at.',
      cart: 'Add a yoghurt to a cart. One cart, one key, and nothing else changes.',
    },
    clue: 'What do you need to know to find a cart? And to check an order?',
    tempting: { kind: 'replica', why: 'Cart updates are writes, and a replica takes none.' },
    debrief: [
      'You used two stores, each for what it does best. Engineers call this polyglot persistence. It costs you one more system to run, so have a reason.',
      'In an interview, start from the questions the product asks of its data. “Always by key, huge volume” points to key-value. “Several tables, all or nothing” points to SQL.',
      'NoSQL is a family, not one thing: key-value stores, document stores, wide-column stores and graph databases. Each gives up some freedom to be good at one kind of question.',
      'You split the carts by key, and kept a copy of each half. The store that your provider runs from now on does the same, with many more machines. Many of these stores let you choose how many copies must answer. Fewer is faster, but you may read an old cart. For a cart that is fine. For a bank balance it is not.',
    ],
    estimate: {
      question:
        'The night before the holidays brings 42 cart updates a second. In the SQL database, each keeps a slot for half a second. The biggest one has 15 slots. Is that enough?',
      options: ['Yes, with a third to spare', 'Only just', 'No, it needs about 21'],
      answer: 2,
      explanation:
        '42 × 0.5 = 21 slots, before the first order. A key-value store needs a tenth of a second for the same cart: about 4 slots.',
    },
    quiz: {
      question: 'Which of these belongs in a key-value store?',
      options: [
        'Money transfers between two accounts',
        'Login sessions, looked up by their token',
        'A monthly report on sales by region and product',
      ],
      answer: 1,
      explanation:
        'A session is one small item, always found by its key. A transfer must change two accounts together, and a report has to read and combine many rows.',
    },
    introduces: ['keyval'],
    earns: 'keyval',
    // Tempting: copies of the database, which take no writes.
    unlocked: ['asg', 'db', 'lb', 'replica', 'keyval'],
    given: ['asg', 'db', 'lb'],
    cash: 560,
    errorBudget: 45,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'asg', x: 7, y: 4, minimum: 2 },
        { kind: 'db', x: 12, y: 4 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [1, 2],
      ],
    },
    waves: [
      {
        name: 'Tuesday groceries',
        forecast: 'Some orders, and many more cart updates.',
        duration: 26,
        spawns: [
          { kind: 'write', rate: 1 },
          { kind: 'cart', rate: 7, shape: 'ramp' },
        ],
        bonus: 110,
      },
      {
        name: 'Pay day',
        forecast: 'Full carts everywhere. Orders grow a little, cart updates grow a lot.',
        duration: 32,
        spawns: [
          { kind: 'write', rate: 2 },
          { kind: 'cart', rate: 22, shape: 'ramp' },
        ],
        bonus: 390,
      },
      {
        name: 'The night before the holidays',
        forecast:
          'More cart updates than the biggest SQL machine on sale can take. And a machine full of carts dies.',
        duration: 42,
        spawns: [
          { kind: 'write', rate: 5, shape: 'ramp' },
          { kind: 'cart', rate: 42, shape: 'ramp' },
        ],
        incidents: [{ at: 22, type: 'crash', target: 'keyval' }],
        bonus: 0,
      },
    ],
    challenge: { type: 'availability', value: 0.99 },
  },
  {
    id: 'did-you-mean',
    act: ACT,
    title: 'Did You Mean…',
    company: 'Crumb, a recipe site',
    concept: 'Search indexes',
    story:
      'Two million recipes, and one search box. When somebody types “lemon”, the database reads every recipe from the first to the last. It is very thorough, and very late.',
    lesson:
      'An ordinary database index finds a row by its key in an instant, but it does not help to find a word inside a text, so the database reads everything. A search index is built the other way round: for each word, the list of recipes that contain it. Link the database to the index so it receives every change, then link your servers to the index.',
    roles: {
      index:
        'Knows for each word which recipes contain it. The database tells it about every new recipe.',
      lb: 'Shares visitors between the servers of the group.',
      asg: 'Runs the site, and decides where to look for each answer.',
      db: 'Holds the two million recipes. It opens one in an instant, but searching inside all of them takes an age.',
      cache: 'Keeps the recipes that everybody opens this week in memory.',
    },
    requests: {
      read: 'Open one recipe, found by its number.',
      write:
        'Publish a recipe. It is saved in the database, and should show up in searches soon after.',
      search: 'Type a word such as “lemon”. Something has to know which recipes contain it.',
    },
    clue: 'You want every page of a cookbook that mentions lemon. Do you read the whole book?',
    tempting: {
      kind: 'replica',
      why: 'A replica reads every recipe too. You get more slow searches at once, not faster ones.',
    },
    debrief: [
      'The index is a second copy of your data, arranged for one kind of question. Copies like this are called derived data: you can always rebuild them from the source.',
      'It is updated just after the database, so a new recipe can be missing from search for a second. Nobody minds, as long as opening it by link works at once.',
      'Do not write to the database and the index separately from your code. One day the second write fails, and they disagree forever. Follow the database’s own change log instead.',
      'PostgreSQL and MySQL also offer full-text indexes. For a small site they are often enough, and one system less to run.',
    ],
    estimate: {
      question:
        'In a real recipe site, 2 million recipes of 2 KB each are searched for one word, without an index. How much text is read for each search?',
      options: ['4 MB', '400 MB', '4 GB'],
      answer: 2,
      explanation:
        '2 million × 2 KB = 4 GB, for one visitor. In interviews, multiply round numbers and keep the unit: thousand × KB is MB, million × KB is GB.',
    },
    quiz: {
      question: 'Your search index is lost in a disk failure. What do you do?',
      options: [
        'Restore it from yesterday’s backup and accept the lost recipes',
        'Rebuild it from the database, and search is degraded until it is ready',
        'Promote it from a database replica',
      ],
      answer: 1,
      explanation:
        'The database holds the truth, so nothing is lost. Plan how long a rebuild takes, because that is how long search stays degraded.',
    },
    introduces: ['index'],
    // Tempting: copies of a database that scans every row.
    unlocked: ['asg', 'db', 'lb', 'cache', 'replica', 'index'],
    given: ['asg', 'db', 'lb'],
    cash: 420,
    errorBudget: 45,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'asg', x: 7, y: 4, level: 2, minimum: 2 },
        { kind: 'db', x: 12, y: 4 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [1, 2],
      ],
    },
    waves: [
      {
        name: 'Weekday lunch',
        forecast: 'Mostly readers, and the first searches. Each search is slow for the database.',
        duration: 26,
        spawns: [
          { kind: 'read', rate: 4 },
          { kind: 'search', rate: 2, shape: 'ramp' },
        ],
        bonus: 120,
      },
      {
        name: 'What is in my fridge?',
        forecast: 'A new feature: search by ingredient. Everybody tries it.',
        duration: 32,
        spawns: [
          { kind: 'read', rate: 5 },
          { kind: 'search', rate: 14, shape: 'ramp' },
          { kind: 'write', rate: 1 },
        ],
        bonus: 520,
      },
      {
        name: 'Holiday dinner',
        forecast: 'The busiest evening of the year. Searches lead to recipes, so both grow.',
        duration: 42,
        spawns: [
          { kind: 'read', rate: 18, shape: 'ramp' },
          { kind: 'search', rate: 26, shape: 'ramp' },
          { kind: 'write', rate: 2 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1700 },
  },
  {
    id: 'home-timeline',
    act: ACT,
    title: 'Everyone You Follow',
    company: 'Chirrup, a social network',
    concept: 'Fan-out on write',
    story:
      'Opening the app means finding the latest posts of the 300 people you follow, then sorting them. Millions of people do that forty times a day. They almost always see what they saw five minutes ago.',
    lesson:
      'You can do the work when people read, or when somebody posts. Reading happens far more often, so do it on the way in: send posts to a queue, let workers copy each one into the followers’ lists, and serve those lists from a timeline store. The chain is server, queue, worker, then both the database and the timeline store. Servers read from the timeline store.',
    roles: {
      feeds: 'Keeps a list of posts ready for each user. To open the app is to read one list.',
      queue: 'Accepts each new post at once, so its author does not wait while it is copied.',
      worker: 'Saves each post in the database, then adds it to the list of every follower.',
      lb: 'Shares people between the servers of the group.',
      asg: 'Receives new posts, and shows timelines.',
      db: 'Holds every post, and who follows whom. It shows a profile fast, and gathers a timeline slowly.',
    },
    requests: {
      feed: 'Open the app. It shows the latest posts of everyone you follow.',
      post: 'Write a post. It must be saved, then appear for every follower.',
      read: 'Look at a profile. It comes from the database.',
    },
    clue: 'Timelines are opened far more often than posts are written. When would you do the work?',
    tempting: {
      kind: 'replica',
      why: 'Replicas gather the same timelines, just as slowly. The work is still done at every visit.',
    },
    debrief: [
      'This is fan-out on write, or “push”. Gathering at read time is fan-out on read, or “pull”. Most interviews about a news feed are really about choosing between them.',
      'Push breaks for celebrities: one post becomes 100 million copies. Real networks push for ordinary people and pull for the few accounts with huge audiences, then merge the two.',
      'Nobody pays to fill the lists of people who left. Skip users who have not opened the app for weeks, and rebuild their list when they return.',
    ],
    estimate: {
      question:
        'At the peak, 15 posts a second are written, and an author has 200 followers on average. How many timelines must your workers update each second?',
      options: ['215', '3,000', '30,000'],
      answer: 1,
      explanation:
        '15 × 200 = 3,000 small writes, which is fine in the background. The average hides the danger, though: one author with 80 million followers makes 80 million writes with a single post.',
    },
    quiz: {
      question:
        'An account with 80 million followers posts. Your workers fall an hour behind. What is the best fix?',
      options: [
        'Buy enough workers for the largest account',
        'Do not copy posts from huge accounts; fetch them when a follower opens the app',
        'Limit accounts to one million followers',
      ],
      answer: 1,
      explanation:
        'A few huge accounts are cheap to look up at read time, because their latest posts are the same for everybody and cache perfectly.',
    },
    introduces: ['feeds'],
    earns: 'functions',
    // Tempting: replicas, which gather the same posts again and again.
    unlocked: ['asg', 'db', 'lb', 'replica', 'queue', 'worker', 'feeds'],
    given: ['asg', 'db', 'lb'],
    cash: 620,
    errorBudget: 50,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'asg', x: 7, y: 4, level: 2, minimum: 2 },
        { kind: 'db', x: 14, y: 4 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [1, 2],
      ],
    },
    waves: [
      {
        name: 'Coffee break',
        forecast: 'A few posts, and timelines the database can still gather by itself.',
        duration: 28,
        spawns: [
          { kind: 'feed', rate: 3, shape: 'ramp' },
          { kind: 'read', rate: 2 },
          { kind: 'post', rate: 1 },
        ],
        bonus: 70,
      },
      {
        name: 'Evening scroll',
        forecast: 'Everyone opens the app. Timelines are read many times for each new post.',
        duration: 34,
        spawns: [
          { kind: 'feed', rate: 24, shape: 'ramp' },
          { kind: 'read', rate: 3 },
          { kind: 'post', rate: 3 },
        ],
        bonus: 650,
      },
      {
        name: 'Election night',
        forecast: 'Constant refreshing, and bursts of posts with every result.',
        duration: 45,
        spawns: [
          { kind: 'feed', rate: 34, shape: 'ramp' },
          { kind: 'read', rate: 4 },
          { kind: 'post', rate: 3 },
          { kind: 'post', rate: 12, from: 10, to: 34, shape: 'spike' },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1550 },
  },
  {
    id: 'typing',
    act: ACT,
    title: 'Ana Is Typing…',
    company: 'Pigeon, a chat app',
    concept: 'Live connections',
    story:
      'A message has to appear at once, so phones keep a connection open. Your app servers were built for visitors who ask and leave. These ones stay connected all day, even when they have nothing to ask.',
    lesson:
      'Asking “anything new?” every second wastes work, so chat apps keep a connection open and push. Each open connection occupies a slot on an app server, however quiet it is. Put a connection gateway behind the load balancer: it holds many connections cheaply. Messages must still be saved, so link it to a queue with workers.\n\nThe queue is your own machine. If it dies, the messages that wait in it die too, although their authors saw “sent”. A second queue in the other zone, linked to the first, has a copy of each message.',
    roles: {
      gateway:
        'Holds an open line to each phone. Most lines are silent, so it can hold a great many.',
      queue:
        'Accepts each message at once, so the gateway can go back to listening. Your own machine: alone, it takes its messages with it when it dies.',
      worker: 'Takes messages out of the queue, and saves them in the database.',
      lb: 'Sends phones that stay connected to a gateway if there is one, and everybody else to the servers.',
      asg: 'Shows profiles to people who ask and leave. Without a gateway, it also has to hold every phone.',
      db: 'Keeps every message, so that a phone that was off can get it later.',
      replica: 'A copy of the messages in the other zone, ready to take over.',
    },
    requests: {
      chat: 'A phone stays connected, and what it sends must be saved.',
      read: 'Open a profile. The usual visit: ask, get an answer, leave.',
    },
    clue: 'What does a silent phone cost on an app server, and does it need one at all?',
    tempting: {
      kind: 'asg',
      why: 'More servers hold more phones, but each silent phone still fills a place that was made for real work.',
    },
    debrief: [
      'WhatsApp reported more than two million connections on one server. Holding a connection takes memory, not work. Here each one fills a place on an app server, as it does when a server gives each visitor a thread. Node.js and Go hold many more, and a gateway is built that way too.',
      'Two friends are usually on different gateways. The sender’s gateway has to find the other one, through a table of who is connected where, or by publishing to a channel it listens on.',
      'Save first, then deliver. If the phone is offline, the message waits in its inbox and a push notification wakes the app.',
    ],
    estimate: {
      question:
        'At midnight, 28 phones a second connect, and each stays for 3 seconds. How many connections are open at the same time?',
      options: ['About 10', 'About 28', 'About 84'],
      answer: 2,
      explanation:
        '28 × 3 = 84. Small app servers hold 8 each, so you would need 11 of them, to do almost nothing. A small gateway holds 70, so two are plenty. Real phones stay connected for hours, which makes the difference far bigger.',
    },
    quiz: {
      question:
        'A gateway with 500,000 open connections crashes. What is the most dangerous moment?',
      options: [
        'The messages it held in memory are lost for good',
        'Everybody reconnects in the same second and overloads the other gateways',
        'The load balancer has to be restarted',
      ],
      answer: 1,
      explanation:
        'This is a thundering herd. Phones should wait a random, growing time before trying again. Messages are safe because they were saved before being delivered.',
    },
    introduces: ['gateway'],
    revisits: ['queue'],
    earns: 'queue',
    // Tempting: more servers, full of phones that say nothing.
    unlocked: ['asg', 'db', 'lb', 'replica', 'queue', 'worker', 'gateway'],
    given: ['asg', 'db', 'lb', 'replica'],
    cash: 620,
    errorBudget: 50,
    zones: true,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'asg', x: 7, y: 4, minimum: 2 },
        { kind: 'db', x: 14, y: 3 },
        { kind: 'replica', x: 14, y: 6 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [1, 2],
        [1, 3],
        [2, 3],
      ],
    },
    waves: [
      {
        name: 'Beta testers',
        forecast: 'A few phones stay connected. Profiles are read as usual.',
        duration: 28,
        spawns: [
          { kind: 'chat', rate: 3, shape: 'ramp' },
          { kind: 'read', rate: 3 },
        ],
        bonus: 120,
      },
      {
        name: 'The whole school joins',
        forecast: 'Connections multiply. They do little, but they stay.',
        duration: 34,
        spawns: [
          { kind: 'chat', rate: 18, shape: 'ramp' },
          { kind: 'read', rate: 5 },
        ],
        bonus: 1480,
      },
      {
        name: 'Happy New Year',
        forecast:
          'Everybody writes at midnight, then the busiest zone fails. Its phones will all reconnect at once.',
        duration: 45,
        spawns: [
          { kind: 'chat', rate: 10 },
          { kind: 'chat', rate: 18, from: 8, to: 34, shape: 'spike' },
          { kind: 'read', rate: 6 },
        ],
        incidents: [{ at: 24, type: 'zoneOutage', zone: 'busiest', duration: 10 }],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 3000 },
  },
  {
    id: 'dashboard',
    act: ACT,
    title: 'The Boss Wants a Chart',
    company: 'Cartwheel, an online marketplace',
    concept: 'Event logs and data warehouses',
    story:
      'The boss wants a live chart of all sales, and keeps it open all day. Each chart reads every order ever made, on the same database that takes the new ones.',
    lesson:
      'Two ideas. First, adding up millions of rows is a job for a data warehouse, so let your servers ask it for reports.\n\nSecond, each sale now has to reach two places. If your servers write to both, a sale waits for the slower one, and fails with it.\n\nWrite each sale once, to an event log. Workers read it and pass every sale on to the database and to the warehouse. A queue will not do: it gives each message to one worker only.\n\nThe log is your own machine too, and it holds sales that nobody has counted yet. Give it a twin, linked to the same workers.',
    roles: {
      log: 'Writes down each sale once, in order. Whoever needs the sales reads them here. Two of them, linked, both have every sale.',
      warehouse:
        'Adds up all the sales for the charts. For that, it needs its own copy of each one.',
      worker: 'Reads the log, and passes each sale on to the database and to the warehouse.',
      lb: 'Shares customers and managers between the servers.',
      asg: 'Takes the sales, and draws the charts from totals that it asks for.',
      db: 'Keeps each order, so that customers can find theirs. Adding up all of them is not its strength.',
    },
    requests: {
      sale: 'Somebody buys. The order must be stored, and the statistics must count it.',
      report: 'The boss opens the chart. It needs the total of every sale ever made.',
      read: 'A customer looks at an order. It comes from the database.',
    },
    clue: 'Each sale is needed in two places. What if the server tells the first one, and then the second does not answer?',
    tempting: {
      kind: 'replica',
      why: 'A replica still reads every row for each chart. The primary can breathe, but the boss still waits.',
    },
    debrief: [
      'Your warehouse went down and nobody lost a sale. The log kept the events, and the statistics caught up when it came back. Then a log died, and its twin went on from the same bookmark.',
      'Writing to two systems one after the other is called a dual write. Sooner or later one of them fails in between, and they disagree forever. One log that everybody reads from avoids it.',
      'A log can be read again from the start. When a new team wants the data, or a bug spoiled the numbers, you replay history instead of asking for it.',
      'Events stay in order within a partition, not across the whole log. Choose the key, such as the order number, so that events that belong together land together.',
    ],
    estimate: {
      question:
        'A table has 100 million sales of 1 KB each. The boss wants the sum of the prices, which take 8 bytes each. What is read by a database that keeps rows together, and by a warehouse that keeps columns together?',
      options: ['100 GB, and 0.8 GB', '100 GB, and 50 GB', 'The same: every sale counts'],
      answer: 0,
      explanation:
        '100 million × 1 KB = 100 GB, and 100 million × 8 bytes = 0.8 GB. The chart is the same, for less than a hundredth of the reading.',
    },
    quiz: {
      question:
        'The fraud team also wants to see every sale. What changes on the servers that sell?',
      options: [
        'They call the fraud service after each sale',
        'Nothing: the fraud team reads the same log',
        'They write to a second log, for the fraud team',
      ],
      answer: 1,
      explanation:
        'Whoever writes to a log does not know who reads it. That is what lets companies add teams and products without touching the checkout.',
    },
    introduces: ['log', 'warehouse'],
    earns: 'log',
    revisits: ['worker'],
    // Tempting: a replica for the reports, which still reads every row.
    unlocked: ['asg', 'db', 'lb', 'replica', 'worker', 'log', 'warehouse'],
    given: ['asg', 'db', 'lb'],
    cash: 760,
    errorBudget: 80,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'asg', x: 7, y: 4, level: 2, minimum: 2 },
        { kind: 'db', x: 14, y: 3 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [1, 2],
      ],
    },
    waves: [
      {
        name: 'The first chart',
        forecast: 'A few sales, and a report now and then. The database still copes.',
        duration: 28,
        spawns: [
          { kind: 'sale', rate: 2.5, shape: 'ramp' },
          { kind: 'report', rate: 0.3 },
          { kind: 'read', rate: 2 },
        ],
        bonus: 120,
      },
      {
        name: 'Every manager wants one',
        forecast:
          'Reports pile up, and each one reads all the sales there are. The data warehouse fails.',
        duration: 34,
        spawns: [
          { kind: 'sale', rate: 6, shape: 'ramp' },
          { kind: 'report', rate: 4, shape: 'ramp' },
          { kind: 'read', rate: 4 },
        ],
        incidents: [{ at: 17, type: 'crash', target: 'warehouse' }],
        bonus: 400,
      },
      {
        name: 'Flash sale',
        forecast:
          'A burst of sales. In the middle of it an event log dies, with the sales that wait in it.',
        duration: 45,
        spawns: [
          { kind: 'sale', rate: 6 },
          { kind: 'sale', rate: 18, from: 6, to: 36, shape: 'spike' },
          { kind: 'report', rate: 2 },
          { kind: 'read', rate: 5 },
        ],
        incidents: [{ at: 24, type: 'crash', target: 'log' }],
        bonus: 0,
      },
    ],
    challenge: { type: 'availability', value: 0.96 },
  },
  {
    id: 'upload-complete',
    act: ACT,
    title: 'Processing… 3%',
    company: 'Reelhouse, a video platform',
    concept: 'Media pipelines',
    story:
      'Creators upload raw 4K files. Viewers on three continents want them smooth on a phone in a tunnel. Between the two is a long and expensive conversion.',
    lesson:
      'You know the queue; here it feeds another kind of worker. An upload has three steps: a server takes it in, object storage keeps the raw file, and a transcoder makes the versions people watch.\n\nTranscoding takes far longer than anyone will wait, so queue it: server to queue, queue to transcoder, transcoder to storage. The server needs its own link to storage for the raw file.\n\nViewers get the result from a CDN, which reads from storage. Faraway viewers need a CDN in their own region, or every segment crosses an ocean first.\n\nThe file server is still yours, and disks die. Link a second one to the first, and to everything that reads or writes files: then each video exists twice.',
    roles: {
      transcoder:
        'Turns a raw video into versions for phones, laptops and televisions. This takes time.',
      queue: 'Keeps the list of videos to convert, while the creator already sees “processing”.',
      cdn: 'Keeps pieces of popular videos close to the viewers in its region.',
      storage:
        'Keeps the raw file from the creator, then the finished versions that people watch. A file server of your own, until you have built a pair.',
      lb: 'Shares creators and viewers between the servers.',
      asg: 'Receives each upload, saves the raw file, and asks for the conversion. It also shows the video pages.',
      db: 'Holds titles, channels and comments, but no video.',
    },
    requests: {
      stream: 'Watch a few seconds of video. The next piece is needed right after.',
      read: 'Open the page of a video, with its title and comments.',
      write: 'Leave a comment. It is saved in the database.',
      upload: 'Send a raw video. It is stored, converted, then stored again for the viewers.',
    },
    clue: 'How long would a creator wait for a conversion? And where does a viewer in Asia get the result?',
    tempting: {
      kind: 'worker',
      why: 'These workers write small things to a database. Converting video takes the power of a transcoder.',
    },
    debrief: [
      'This is the shape of YouTube’s pipeline: ingest, store, fan out to workers, publish to the edge.',
      'Real platforms cut each video into chunks and transcode them in parallel, so a two-hour film takes minutes.',
      'Players switch quality every few seconds based on your bandwidth. That is adaptive bitrate streaming, and it is why videos are cut into small segments.',
    ],
    estimate: {
      question:
        'The creator fund brings 5 videos a second. Converting one takes 3.5 seconds of a slot, and a small transcoder has 4 slots. How many transcoders keep up without a line?',
      options: ['2', '5', '18'],
      answer: 1,
      explanation:
        '5 × 3.5 = 17.5 slots, so 5 transcoders. With a queue you may buy fewer: size them for the average, let the peak wait, and tell the creators.',
    },
    quiz: {
      question:
        'Uploads tripled overnight. The queue holds 40 minutes of work and viewers are happy. What do you do?',
      options: [
        'Add transcoders, and tell creators their video is processing',
        'Add app servers',
        'Take the queue out so uploads are handled right away',
      ],
      answer: 0,
      explanation:
        'The queue isolated the problem: only the delay to publish grew. Add consumers until the line shrinks.',
    },
    introduces: ['transcoder'],
    revisits: ['storage'],
    earns: 'storage',
    // Tempting: servers and workers for a job that takes a transcoder.
    unlocked: ['asg', 'db', 'lb', 'cdn', 'storage', 'queue', 'worker', 'transcoder'],
    given: ['asg', 'db', 'lb'],
    cash: 1050,
    errorBudget: 60,
    regions: WORLD,
    prebuilt: {
      nodes: [
        { kind: 'cdn', x: 3, y: 4 },
        { kind: 'lb', x: 6, y: 5 },
        { kind: 'asg', x: 9, y: 5 },
        { kind: 'db', x: 13, y: 7 },
        { kind: 'storage', x: 9, y: 1 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [0, 4],
        [1, 2],
        [2, 3],
      ],
    },
    waves: [
      {
        name: 'First creators',
        forecast:
          'A few uploads and some viewers. Build the pipeline first, then look at who waits.',
        duration: 30,
        spawns: [
          { kind: 'stream', rate: 12, shape: 'ramp' },
          { kind: 'read', rate: 4 },
          { kind: 'upload', rate: 0.6 },
        ],
        bonus: 60,
      },
      {
        name: 'A challenge goes viral',
        forecast: 'Everyone films the same dance. Uploads come in bursts.',
        duration: 38,
        spawns: [
          { kind: 'stream', rate: 35, shape: 'ramp' },
          { kind: 'read', rate: 8 },
          { kind: 'upload', rate: 4, from: 6, to: 26, shape: 'spike' },
        ],
        bonus: 600,
      },
      {
        name: 'Creator fund opens',
        forecast: 'Heavy uploads, a packed audience, and in the middle of it a file server dies.',
        duration: 45,
        spawns: [
          { kind: 'stream', rate: 60, shape: 'ramp' },
          { kind: 'read', rate: 12, shape: 'ramp' },
          { kind: 'write', rate: 2 },
          { kind: 'upload', rate: 5, from: 4, to: 40, shape: 'spike' },
        ],
        incidents: [{ at: 20, type: 'crash', target: 'storage' }],
        bonus: 0,
      },
    ],
    challenge: { type: 'availability', value: 0.99 },
  },
];
