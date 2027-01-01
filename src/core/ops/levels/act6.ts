import type { Level } from '../level';

const ACT = 'Act VI: Data center';

export const act6: readonly Level[] = [
  {
    id: 'no-two-alike',
    act: ACT,
    title: 'No Two Alike',
    company: 'Attic, a marketplace for old things',
    concept: 'Document stores',
    story:
      'A violin has strings, a lamp has watts, and a stuffed owl has neither. No two products have the same fields, so each one is spread over eight tables. Every page puts it together again.',
    lesson:
      'A SQL table has the same columns in every row. That is a promise, and a good one for orders. For products that have little in common, it means many tables, and a join for each of them on every page.\n\nA document store saves the whole product in one piece, with whatever fields it has. One key, one read, one page. Link your servers to it: they save products there, and read them there.\n\nOrders stay in the SQL database. Stock and payment still have to change together.',
    roles: {
      document:
        'Keeps each product in one piece, whatever its fields. Sellers save it here, and visitors read it here.',
      lb: 'Shares visitors between the servers of the group.',
      asg: 'Runs the marketplace, and sends each request to the store that suits it.',
      db: 'Takes the orders, where every row has the same columns. It can keep products too, in eight tables.',
    },
    requests: {
      product: 'Look at one product. All its fields are needed at once, whatever they are.',
      listing: 'Put something up for sale. The next visitor should find it.',
      write: 'Buy it. The order and the payment change together, or not at all.',
    },
    clue: 'A violin and a lamp share a price and a photo. Do they need to share a table?',
    tempting: {
      kind: 'replica',
      why: 'A replica joins the same eight tables for each page. It would work, with one more machine every time the visitors double. The work itself stays as slow.',
    },
    debrief: [
      'A document is a copy of the page more than of the facts. What is read together is saved together, and that is the first rule of modelling data for NoSQL.',
      'The price comes later. If the name of a seller is written in 4,000 documents, a new name means 4,000 changes. Keep in one place what changes often and is shared.',
      'PostgreSQL and MySQL have JSON columns, which do much of this inside a SQL database. For many companies that is enough, and one system less to run. A separate store pays when the documents outgrow the machine.',
      '“No schema” is not quite true. Your code still expects certain fields, so the schema has moved from the database into the code, where nobody checks it for you.',
    ],
    estimate: {
      question:
        'Spring cleaning brings 45 product pages a second. The SQL database keeps a slot for 1.2 seconds to put one together. How many slots is that? The biggest one on sale has 15.',
      options: ['About 14', 'About 54', 'About 450'],
      answer: 1,
      explanation:
        '45 × 1.2 = 54 slots, so four of the biggest databases for product pages alone. A document store needs a fifth of a second: 45 × 0.2 = 9 slots.',
    },
    quiz: {
      question: 'Which of these fits a document store best?',
      options: [
        'The balance of each account, and the transfers between them',
        'A medical form with other questions for each illness, always opened as a whole',
        'The number of products sold, by month and by country',
      ],
      answer: 1,
      explanation:
        'The form has fields that vary, and is read in one piece. Transfers need a transaction over two accounts. The count reads every order, which is work for a warehouse.',
    },
    introduces: ['document'],
    // Tempting: more machines for the same eight joins.
    unlocked: ['asg', 'db', 'lb', 'replica', 'document'],
    given: ['asg', 'db', 'lb'],
    cash: 420,
    errorBudget: 60,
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
        name: 'Grandmother’s attic',
        forecast: 'A few visitors, looking at very different things.',
        duration: 26,
        spawns: [
          { kind: 'product', rate: 3, shape: 'ramp' },
          { kind: 'listing', rate: 0.5 },
          { kind: 'write', rate: 0.5 },
        ],
        bonus: 250,
      },
      {
        name: 'A famous owl',
        forecast: 'The owl is in the newspaper. Many more people look, and some also sell.',
        duration: 32,
        spawns: [
          { kind: 'product', rate: 18, shape: 'ramp' },
          { kind: 'listing', rate: 2 },
          { kind: 'write', rate: 1.5 },
        ],
        bonus: 900,
      },
      {
        name: 'Spring cleaning',
        forecast: 'Everybody empties the attic on the same weekend.',
        duration: 42,
        spawns: [
          { kind: 'product', rate: 45, shape: 'ramp' },
          { kind: 'listing', rate: 6, shape: 'ramp' },
          { kind: 'write', rate: 4, shape: 'ramp' },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1650 },
  },
  {
    id: 'people-you-know',
    act: ACT,
    title: 'People You May Know',
    company: 'Yearbook, a network of old classmates',
    concept: 'Graph databases',
    story:
      'A box on the home page suggests people you may know: the friends of your friends. For the database, that is a list of friends, then a list for each of them, then a lot of patience.',
    lesson:
      'In a SQL database, a friendship is a row in a table. To follow it, the database searches that table. Two steps mean one search for you, and one for each of your friends. Each step multiplies the work.\n\nA graph database keeps direct links from each person to their friends. One more step only costs the links that it follows, however big the network is.\n\nThe SQL database stays the truth. Link it to the graph, so that each new friendship gets there, then link your servers to the graph.',
    roles: {
      graph:
        'Holds a direct link for each friendship, and follows them. The database tells it about every new one.',
      cache: 'Keeps the profiles that many people open in memory.',
      lb: 'Shares visitors between the servers of the group.',
      asg: 'Runs the site, and decides where to look for each answer.',
      db: 'Holds the profiles and the friendships. It opens one in an instant, but following them from person to person takes an age.',
    },
    requests: {
      suggest: 'Open the box with friends of your friends. Everybody gets another answer.',
      read: 'Open a profile, found by its number.',
      write: 'Add a friend. It is saved in the database, and soon changes what is suggested.',
    },
    clue: 'You have 200 friends, and each of them has 200. How many times must somebody look in the table?',
    tempting: {
      kind: 'cache',
      why: 'A cache helps when many people ask for the same thing. Here everybody has other friends, so everybody asks something new. It would speed up profiles, which were never the problem.',
    },
    debrief: [
      'Ask how many steps a question takes. One step, such as “who are my friends?”, is easy for SQL with a good index. Two steps can still be fine while people have few friends. The more steps and the more friends, the more a graph database wins.',
      'Fraud teams ask the same kind of question: which accounts share a phone, a card or an address with this one, through any chain? So do networks of suppliers, and rights that pass from group to group.',
      'Many large networks do not compute this on each visit. They prepare suggestions at night and store the list, since a list from yesterday is good enough. An interviewer will like to hear both ways.',
      'The graph is a copy, made from the SQL database. That is why a second one is easy to add, and why losing one costs no friendship.',
      'SQL can follow links as well, with a recursive query. For a small network, or a question that is asked once a day, that is fine, and nothing new has to be run.',
    ],
    estimate: {
      question:
        'Each person has about 200 friends. A server wants the friends of your friends from a SQL table. How many friendships must be read, for one visitor?',
      options: ['About 400', 'About 40,000', 'About 8 million'],
      answer: 1,
      explanation:
        '200 friends × 200 friends each = 40,000 rows, scattered over the table. One step further it would be 8 million. That is why each step hurts more than the one before.',
    },
    quiz: {
      question: 'Which question needs a graph database most?',
      options: [
        'Which ten people have the most friends?',
        'When did Ana and Ben become friends?',
        'Through which people could Ana be introduced to Ben?',
      ],
      answer: 2,
      explanation:
        'Finding a way from one person to another follows links for an unknown number of steps. The first one counts a whole table, and the second one is a single row.',
    },
    introduces: ['graph'],
    // Tempting: memory for answers that nobody asks twice.
    unlocked: ['asg', 'db', 'lb', 'cache', 'graph'],
    given: ['asg', 'db', 'lb'],
    cash: 420,
    errorBudget: 60,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'asg', x: 7, y: 4, minimum: 2 },
        { kind: 'db', x: 12, y: 5 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [1, 2],
      ],
    },
    waves: [
      {
        name: 'Class of 2009',
        forecast: 'One school, and a few suggestions.',
        duration: 26,
        spawns: [
          { kind: 'suggest', rate: 1.4, shape: 'ramp' },
          { kind: 'read', rate: 3 },
          { kind: 'write', rate: 0.5 },
        ],
        bonus: 250,
      },
      {
        name: 'The reunion',
        forecast: 'All the schools of one city. Everybody looks for everybody.',
        duration: 32,
        spawns: [
          { kind: 'suggest', rate: 10, shape: 'ramp' },
          { kind: 'read', rate: 6 },
          { kind: 'write', rate: 2 },
        ],
        bonus: 900,
      },
      {
        name: 'Is that you?',
        forecast:
          'The whole country spends the evening on suggestions. In the middle of it, a graph database dies.',
        duration: 42,
        spawns: [
          { kind: 'suggest', rate: 30, shape: 'ramp' },
          { kind: 'read', rate: 10, shape: 'ramp' },
          { kind: 'write', rate: 4, shape: 'ramp' },
        ],
        incidents: [{ at: 22, type: 'crash', target: 'graph' }],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1450 },
  },
  {
    id: 'every-second',
    act: ACT,
    title: 'Every Second Counts',
    company: 'Updraft, a wind farm',
    concept: 'Time-series databases',
    story:
      'Every turbine reports its speed, its heat and its mood, each second, for ever. Nobody reads most of it. But when a blade shakes, an engineer wants the last hour on a chart, now.',
    lesson:
      'Look at how this data lives. It always arrives in order of time, it never changes, and it is read by the hour, not by the row. A SQL database updates its indexes for each number, then collects a chart from all over the table.\n\nA time-series database adds each measurement at the end of a block. A chart opens the few blocks that it needs. Link your servers to it, for the measurements and for the charts.\n\nRepair orders stay in the SQL database: they do change.',
    roles: {
      timeseries:
        'Adds each measurement at the end, in order of time. A chart of the last hour is then one piece to read.',
      lb: 'Shares turbines and engineers between the servers of the group.',
      asg: 'Receives the measurements, and draws the charts.',
      db: 'Keeps the turbines, the engineers and the repair orders. It can store measurements too, one careful row at a time.',
    },
    requests: {
      metric: 'A turbine reports one number. It never waits for an answer, and never stops.',
      trend: 'An engineer opens the last hour of one turbine. All its measurements are needed.',
      write: 'Order a repair. Its state will change several times, so it belongs in SQL.',
    },
    clue: 'You will ask for “everything between two o’clock and three”. Which store keeps that hour together?',
    tempting: {
      kind: 'keyval',
      why: 'It swallows measurements as fast as they come. But this one finds an item by its exact key, and spreads its keys over all its machines on purpose. “Between two and three” is not a key, so no chart can be drawn from it.',
    },
    debrief: [
      'Writes that never stop, never change and carry a time: that is a time series. Prices, heartbeats, server metrics and temperatures all look like this.',
      'Nobody needs last year by the second. Time-series databases average old data by the minute or by the hour, and drop the details. This is called downsampling, and an interviewer will wait for it.',
      'After a cut, all the turbines send at once what they kept, while your group has just sent its servers home. Good devices wait a random moment first, so that they do not all come back in the same second. This is called jitter.',
      'Key-value stores deserve a fair word. Some of them, such as Cassandra and DynamoDB, can sort the items under one key. With the turbine as the key and the time as the order, they answer ranges well. You then do the averages yourself.',
      'TimescaleDB is PostgreSQL with these ideas added. If you know SQL and have a few thousand measurements a second, it is a quiet way to begin.',
    ],
    estimate: {
      question:
        'In a real wind farm, 500 turbines have 20 sensors each, and each sensor sends 16 bytes every second. How much is that in a day? A day has about 86,000 seconds.',
      options: ['About 14 MB', 'About 1.4 GB', 'About 14 GB'],
      answer: 2,
      explanation:
        '500 × 20 = 10,000 measurements a second, × 16 bytes = 160 KB a second, × 86,000 = 14 GB. In order of time, neighbours look alike, so it often compresses ten times or more.',
    },
    quiz: {
      question: 'The disk of your time-series database is nearly full. What do you do first?',
      options: [
        'Keep each second for a month, and hourly averages after that',
        'Move the oldest turbines to another database',
        'Ask the sensors to report once an hour',
      ],
      answer: 0,
      explanation:
        'Old data is read in long charts, where nobody can see a single second. An average takes one number instead of 3,600, and the last month keeps every detail.',
    },
    introduces: ['timeseries'],
    // Tempting: it takes any number of writes, but finds things by their key only.
    unlocked: ['asg', 'db', 'lb', 'keyval', 'timeseries'],
    given: ['asg', 'db', 'lb'],
    cash: 420,
    errorBudget: 60,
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
        name: 'Three turbines on a hill',
        forecast: 'A few measurements each second, and a chart now and then.',
        duration: 26,
        spawns: [
          { kind: 'metric', rate: 4 },
          { kind: 'trend', rate: 0.5 },
          { kind: 'write', rate: 0.4 },
        ],
        bonus: 250,
      },
      {
        name: 'The whole hill',
        forecast: 'Many more turbines. They never get tired, and never take turns.',
        duration: 32,
        spawns: [
          { kind: 'metric', rate: 24, shape: 'ramp' },
          { kind: 'trend', rate: 2.5 },
          { kind: 'write', rate: 1 },
        ],
        bonus: 900,
      },
      {
        name: 'Storm warning',
        forecast:
          'The storm cuts the line to the coast. The turbines keep what they measure, and send all of it at once when the line is back.',
        duration: 42,
        spawns: [
          { kind: 'metric', rate: 8, to: 12 },
          { kind: 'metric', rate: 45, from: 20, to: 34 },
          { kind: 'trend', rate: 3 },
          { kind: 'write', rate: 2 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'availability', value: 0.99 },
  },
  {
    id: 'one-drawer-each',
    act: ACT,
    title: 'One Drawer Each?',
    company: 'Stride, a watch for runners',
    concept: 'Choosing your data stores',
    story:
      'One watch, five kinds of data: orders, sessions, heartbeats, running friends, and a small shop for shoes. A vendor has brought five databases, and a discount if you take them all.',
    lesson:
      'Start with one SQL database. It can do all of this while you are small, and one system is easy to run, to save and to repair.\n\nThen watch what hurts, and ask one question for each kind of traffic: how is it read? By one key, from link to link, between two moments, or by joining tables? Move it when it is both different and big.\n\nFew requests are never a reason. A page that is opened every other second can stay where it is, even if a better store exists for it. Each new store has to be paid, watched and repaired.',
    roles: {
      timeseries: 'Takes the heartbeats, and draws them from one moment to another.',
      keyval: 'Finds one session by its key, as often as you like.',
      graph: 'Follows friendships. It needs a link from the database, which holds them.',
      lb: 'Shares runners between the servers of the group.',
      asg: 'Runs the app, and sends each request to the store that suits it.',
      db: 'Starts with everything. Orders are certainly at home here.',
    },
    requests: {
      write: 'Buy a watch. The order, the stock and the payment change together.',
      session: 'Who is this? The app asks before nearly everything else, with one key.',
      metric: 'One heartbeat, with its time. A runner sends them all the way.',
      trend: 'The heartbeats of one run, as a chart. Everything between start and finish.',
      suggest: 'People you could run with: the friends of your friends.',
      product: 'Look at a pair of shoes. The shop is small, and most people have shoes.',
    },
    clue: 'Which of these five would you notice, if it were slow? Which one would nobody notice?',
    tempting: {
      kind: 'document',
      why: 'Shoes do fit in documents. But somebody opens the shop every other second, and that keeps less than one slot of the database busy. It is the right tool for a problem that you do not have.',
    },
    debrief: [
      'This is how it goes in most companies: one database first, then one more store for each kind of data that hurts. Engineers call it polyglot persistence.',
      'In an interview, name the question before the product. “We always read a session by its key, a hundred thousand times a second” makes the choice obvious. “We will use MongoDB, because it scales” invites a hard question.',
      'Every store you add brings backups, updates, alarms and somebody who knows it. It also brings data that lives in two places, and may disagree for a while.',
      'The reverse is a good answer as well. PostgreSQL has JSON columns, text search, recursive queries, and an extension for time series. Until the numbers say otherwise, one boring database is a design to be proud of.',
    ],
    estimate: {
      question:
        'The shoe shop opens one page every 2 seconds, and the database works 1.2 seconds on each. How many of its slots does the shop keep busy?',
      options: ['Less than 1', 'About 3', 'About 12'],
      answer: 0,
      explanation:
        '0.5 a second × 1.2 seconds = 0.6 slots. The same sum for heartbeats, on marathon day: 30 × 0.4 = 12 slots, before anybody opens a chart. The biggest database has 15. One of the two should move.',
    },
    quiz: {
      question:
        'A new product has 2,000 users, and the team wants SQL, a document store and a graph database from the first day. What do you say?',
      options: [
        'Yes, moving data later is too hard',
        'Start with SQL, and write down which number would make you add a store',
        'Take the document store only, since it has no schema',
      ],
      answer: 1,
      explanation:
        'At that size one SQL database answers everything. A number that you agreed on, such as slots in use or time for a query, turns the next store into a decision instead of a fashion.',
    },
    introduces: [],
    // Tempting: the right store for a shop that hardly anybody visits.
    unlocked: ['asg', 'db', 'lb', 'keyval', 'document', 'graph', 'timeseries'],
    given: ['asg', 'db', 'lb'],
    cash: 200,
    errorBudget: 80,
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
        name: 'Twelve test runners',
        forecast: 'A little of everything. See what one small database can do.',
        duration: 26,
        spawns: [
          { kind: 'write', rate: 0.2 },
          { kind: 'session', rate: 1.5 },
          { kind: 'metric', rate: 1.5 },
          { kind: 'trend', rate: 0.1 },
          { kind: 'suggest', rate: 0.2 },
          { kind: 'product', rate: 0.2 },
        ],
        bonus: 500,
      },
      {
        name: 'New year, new runners',
        forecast:
          'Good intentions. Thousands of hearts begin to beat, and all of them are measured.',
        duration: 32,
        spawns: [
          { kind: 'write', rate: 1 },
          { kind: 'session', rate: 3 },
          { kind: 'metric', rate: 20, shape: 'ramp' },
          { kind: 'trend', rate: 2, shape: 'ramp' },
          { kind: 'suggest', rate: 0.2 },
          { kind: 'product', rate: 0.5 },
        ],
        bonus: 450,
      },
      {
        name: 'Never run alone',
        forecast:
          'Running with others is in fashion. People look for company, and sign in to do so.',
        duration: 34,
        spawns: [
          { kind: 'write', rate: 1.5 },
          { kind: 'session', rate: 16, shape: 'ramp' },
          { kind: 'metric', rate: 20, shape: 'ramp' },
          { kind: 'trend', rate: 2 },
          { kind: 'suggest', rate: 6, shape: 'ramp' },
          { kind: 'product', rate: 0.5 },
        ],
        bonus: 700,
      },
      {
        name: 'Marathon Sunday',
        forecast: 'Everything at once, for 42 kilometres. Except the shoe shop.',
        duration: 44,
        spawns: [
          { kind: 'write', rate: 2.5, shape: 'ramp' },
          { kind: 'session', rate: 28, shape: 'ramp' },
          { kind: 'metric', rate: 30, shape: 'ramp' },
          { kind: 'trend', rate: 4, shape: 'ramp' },
          { kind: 'suggest', rate: 10, shape: 'ramp' },
          { kind: 'product', rate: 0.5 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1950 },
  },
];
