import type { Level } from '../level';

const ACT = 'Act I: Dorm room';

export const act1: readonly Level[] = [
  {
    id: 'hello-world',
    act: ACT,
    title: 'Hello, World',
    company: 'Inkwell, a personal blog',
    concept: 'Client, server, database',
    story:
      'You wrote a blog engine over the weekend. Readers want pages, and some want to log in and comment. Right now nothing answers when they type your address.',
    lesson:
      'Every web app starts with three pieces: a client that asks, a server that runs code, and a database that remembers. Each request travels down that chain, and the answer travels back up. A static page only needs the server. A read or a write needs the database too.',
    roles: {
      server:
        'Runs your blog. It builds each page, and checks who is logged in before it saves a comment.',
      db: 'Remembers your articles, accounts and comments, even when the server restarts.',
    },
    requests: {
      page: 'Open the home page. It is the same for everybody, so the server answers alone.',
      read: 'Open the comments. The server asks the database for them.',
      write: 'Post a comment. The server checks it, then the database saves it.',
    },
    clue: 'Where does an article live, and who fetches it for the reader?',
    debrief: [
      'This is the classic three-tier architecture. A surprising number of profitable companies run on little more.',
      'Notice that the server held a slot while it waited for the database. That waiting, not computing, is what usually fills a server.',
      'The board is a scale model. Count each dot as about a hundred requests, and the limits come close to real machines: a server answers a thousand requests per second or so, and a database stores about a thousand rows per second. Use the real figures in an interview.',
      'Shorter wires mean faster answers. In reality that is network latency: about 0.5 ms inside a data center, about 80 ms across an ocean.',
    ],
    estimate: {
      question:
        'A small database works on 5 requests at once: it has 5 slots. A write keeps a slot for half a second. How many writes can it store each second?',
      options: ['2 or 3', '5', '10'],
      answer: 2,
      explanation:
        'Each slot is free again after half a second, so it takes 2 writes a second. 5 slots × 2 = 10. Select a part on the board to see what it can take.',
    },
    quiz: {
      question: 'Why put a server between the browser and the database?',
      options: [
        'To make each request faster, because the server is closer to the user',
        'To check who is asking and what they may do before touching the data',
        'Because a database can only answer one program at a time',
      ],
      answer: 1,
      explanation:
        'Anything the browser runs can be tampered with. The server is the first place you control, so authentication, validation and business rules live there.',
    },
    introduces: ['server', 'db'],
    unlocked: ['server', 'db'],
    cash: 300,
    errorBudget: 30,
    hints: [
      {
        text: 'This is a server: a machine that runs your code. Pick it, then a square near the Internet.',
        goal: { type: 'has', kind: 'server', count: 1 },
      },
      {
        text: 'Drag from the Internet to your server to connect them. Drag a part itself to move it.',
        goal: { type: 'linked', from: 'internet', to: 'server' },
      },
      {
        text: 'This is a database: it remembers accounts and comments. Place it next to the server.',
        goal: { type: 'has', kind: 'db', count: 1 },
      },
      {
        text: 'Drag the yellow dot on the server’s edge to the database.',
        goal: { type: 'linked', from: 'server', to: 'db' },
      },
      {
        text: 'You are wired up. Press the yellow button to open the gates.',
        goal: { type: 'waveStarted' },
      },
      {
        text: 'Three times the readers are coming, and your server is too small. Select it, then press “Upgrade”.',
        goal: {
          type: 'upgraded',
          kind: 'server',
          press: 'Now make it bigger. It will take more readers at once.',
        },
        beforeWave: 3,
      },
    ],
    waves: [
      {
        name: 'Friends and family',
        forecast: 'A trickle of static pages.',
        duration: 18,
        spawns: [{ kind: 'page', rate: 3 }],
        bonus: 20,
      },
      {
        name: 'First comments',
        forecast: 'Pages, plus reads and writes that need the database.',
        duration: 25,
        spawns: [
          { kind: 'page', rate: 3 },
          { kind: 'read', rate: 2 },
          { kind: 'write', rate: 0.7 },
        ],
        bonus: 120,
      },
      {
        name: 'A popular post',
        forecast: 'Three times the traffic. A small server cannot take it: upgrade yours.',
        duration: 30,
        spawns: [
          { kind: 'page', rate: 9, shape: 'ramp' },
          { kind: 'read', rate: 8, shape: 'ramp' },
          { kind: 'write', rate: 2 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'availability', value: 0.98 },
  },
  {
    id: 'hug-of-death',
    act: ACT,
    title: 'Hug of Death',
    company: 'Inkwell, now on the front page',
    concept: 'Load balancing and horizontal scaling',
    story:
      'A big news site linked to you. Your domain points to one address, and behind it sits one tired server. Buying a bigger machine helps, until there is no bigger machine.',
    lesson:
      'Scaling up means a bigger machine: simple, but costly and capped. Scaling out means more machines, and that needs something to share the work. A load balancer takes the single address, then hands each request to the least busy server. If one dies, it stops sending traffic there.',
    roles: {
      lb: 'A machine with one job: it stands in front of your servers, and passes each visitor to the least busy one. Visitors only know its address.',
      server:
        'Runs your blog. All servers run the same code, so any of them can answer any visitor.',
      db: 'One for all servers. Whichever server answers, the comments are the same.',
    },
    requests: {
      page: 'Open the article from the news site. Any server can answer alone.',
      read: 'Read the comments. The server that got the visitor asks the database.',
      write:
        'Post a comment. Any server can take it, and all of them save it in the same database.',
    },
    clue: 'One server is full. How do you share its visitors, without giving them a second address?',
    debrief: [
      'Scaling out only works because your servers are stateless: any of them can answer any request. Sessions kept in a server’s memory would break that.',
      'The load balancer’s health checks saved you when a server died. One server is a single point of failure; two are a system.',
      'And if the load balancer dies? An interviewer will ask. Two of them share one address, and one takes over from the other. From the next level on your provider does that for you, so one box on the board stands for the pair.',
      'All those servers still share one database. That is your next bottleneck.',
    ],
    estimate: {
      question:
        'In the second wave, 14 pages and 8 reads arrive each second. A page keeps a server slot for 0.3 s. A read keeps it for 1.2 s, because the server waits for the database. How many slots are busy at once?',
      options: ['About 5', 'About 14', 'About 22'],
      answer: 1,
      explanation:
        'Arrivals per second × seconds each: 14 × 0.3 + 8 × 1.2 is about 14. That is two small servers of 8 slots, and a third if one may die. This rule is called Little’s law, and it sizes nearly everything.',
    },
    quiz: {
      question: 'You run 3 servers behind a load balancer, each 80% busy. One dies. What happens?',
      options: [
        'Nothing: the other two pick up the work',
        'The other two are asked for 120% and start dropping requests',
        'The load balancer stops all traffic until it is back',
      ],
      answer: 1,
      explanation:
        '240% of work over two machines is 120% each. Redundancy only counts if the survivors can carry the load, so teams plan for N+1 capacity.',
    },
    introduces: ['lb'],
    earns: 'lb',
    unlocked: ['server', 'db', 'lb'],
    given: ['db'],
    cash: 260,
    errorBudget: 40,
    prebuilt: {
      nodes: [
        { kind: 'server', x: 5, y: 4 },
        { kind: 'db', x: 9, y: 4 },
      ],
      links: [[0, 1]],
    },
    hints: [
      {
        text: 'This is a load balancer. It answers no visitor itself: it shares them between your servers. Place it between the Internet and your server.',
        goal: { type: 'has', kind: 'lb', count: 1 },
      },
      {
        text: 'Connect the Internet to it: this is the one address that visitors know.',
        goal: { type: 'linked', from: 'internet', to: 'lb' },
      },
      {
        text: 'Connect the load balancer to your server.',
        goal: { type: 'linked', from: 'lb', to: 'server' },
      },
      {
        text: 'Place a second App server, and connect the load balancer to it as well.',
        goal: { type: 'linked', from: 'lb', to: 'server', count: 2 },
      },
      {
        text: 'The new server needs the same data: connect it to the database.',
        goal: { type: 'linked', from: 'server', to: 'db', count: 2 },
      },
    ],
    waves: [
      {
        name: 'The link goes up',
        forecast:
          'One server can just about take this, and the next wave is double. Put a load balancer in front and add a second.',
        duration: 25,
        spawns: [
          { kind: 'page', rate: 8, shape: 'ramp' },
          { kind: 'read', rate: 5, shape: 'ramp' },
        ],
        bonus: 110,
      },
      {
        name: 'Front page',
        forecast: 'Traffic doubles. Servers are the limit, so add more of them.',
        duration: 30,
        spawns: [
          { kind: 'page', rate: 14, shape: 'ramp' },
          { kind: 'read', rate: 8, shape: 'ramp' },
          { kind: 'write', rate: 1 },
        ],
        bonus: 280,
      },
      {
        name: 'Hardware fails',
        forecast: 'Same crowd, but a server will die, and later another one. Keep some headroom.',
        duration: 32,
        spawns: [
          { kind: 'page', rate: 14 },
          { kind: 'read', rate: 8 },
          { kind: 'write', rate: 1 },
        ],
        incidents: [
          { at: 12, type: 'crash', target: 'server' },
          { at: 22, type: 'crash', target: 'server' },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'noCrash' },
  },
  {
    id: 'read-heavy',
    act: ACT,
    title: 'The Same Ten Articles',
    company: 'The Daily Byte, a news site',
    concept: 'Caching',
    story:
      'Millions of people open the same handful of articles, and your database looks each one up again every single time. It is about to give in.',
    lesson:
      'Most apps read far more than they write, and most reads want the same few things. A cache keeps recent answers in memory, so the database only sees the misses.\n\nIt starts cold: the first requests all miss, so give it a moment before the rush. In front of the database it goes: server to cache, cache to database.\n\nIn many real systems the server does both steps itself: it asks the cache, then the database, and stores the answer. That is called cache-aside.',
    roles: {
      lb: 'Shares the readers between your servers.',
      server:
        'Builds each article page. It keeps nothing itself, so it asks for the text every time.',
      cache:
        'Keeps the articles that everybody is reading in memory, so most readers never reach the database.',
      db: 'Holds every article ever published, and is asked for the same ten again and again.',
    },
    requests: {
      read: 'Open an article. If a cache has the text, the database is left alone.',
      write:
        'A journalist corrects an article. It must reach the database, because a cache only holds copies.',
    },
    clue: 'Everybody opens the same ten articles. Why ask the database each time?',
    debrief: [
      'At an 85% hit rate the database sees about one read in seven. Few changes in system design pay off like this one.',
      'A cache that restarts comes back empty, and the full load lands on the database at once. This is a cold cache, and it has taken down very large sites.',
      'You skipped the hard part: deciding when a cached answer is too old. Expiry times and invalidation on write are where the real bugs live.',
    ],
    estimate: {
      question:
        'On election night, 48 reads arrive each second. A warm cache answers about 85% of them. How many still reach the database?',
      options: ['About 7', 'About 24', 'About 41'],
      answer: 0,
      explanation:
        'The 15% that miss: 48 × 0.15 is about 7. A small database can do 14 reads a second, so the cache turns an impossible night into a quiet one.',
    },
    quiz: {
      question:
        'Your cache hit rate goes from 90% to 80%. How much more load does the database get?',
      options: ['About 10% more', 'About twice as much', 'No change, the cache absorbs it'],
      answer: 1,
      explanation:
        'Misses went from 10% to 20% of all reads. The database only sees misses, so its load doubled. Small drops in hit rate hurt a lot.',
    },
    introduces: ['cache'],
    unlocked: ['server', 'db', 'lb', 'cache'],
    given: ['db', 'lb'],
    cash: 330,
    errorBudget: 45,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'server', x: 7, y: 3, level: 2 },
        { kind: 'server', x: 7, y: 5, level: 2 },
        { kind: 'db', x: 13, y: 4 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [0, 2],
      ],
    },
    hints: [
      {
        text: 'This is a cache: it keeps popular answers in memory. Place it between the servers and the database.',
        goal: { type: 'has', kind: 'cache', count: 1 },
      },
      {
        text: 'Connect both servers to the cache.',
        goal: { type: 'linked', from: 'server', to: 'cache', count: 2 },
      },
      {
        text: 'Connect the cache to the database, so it can fetch what it does not have yet.',
        goal: { type: 'linked', from: 'cache', to: 'db' },
      },
    ],
    waves: [
      {
        name: 'Morning edition',
        forecast: 'Mostly reads. A good time to warm up a cache.',
        duration: 25,
        spawns: [
          { kind: 'read', rate: 10, shape: 'ramp' },
          { kind: 'write', rate: 1 },
        ],
        bonus: 110,
      },
      {
        name: 'Breaking news',
        forecast: 'Reads almost triple. The database alone cannot follow.',
        duration: 30,
        spawns: [
          { kind: 'read', rate: 26, shape: 'ramp' },
          { kind: 'write', rate: 1.5 },
        ],
        bonus: 450,
      },
      {
        name: 'Election night',
        forecast:
          'The biggest night of the year: a wall of reads. Your servers have to grow with it.',
        duration: 35,
        spawns: [
          { kind: 'read', rate: 40, shape: 'spike' },
          { kind: 'read', rate: 8 },
          { kind: 'write', rate: 2 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1550 },
  },
];
