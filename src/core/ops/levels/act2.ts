import type { Level } from '../level';

const ACT = 'Act II: Garage';

export const act2: readonly Level[] = [
  {
    id: 'lights-out',
    act: ACT,
    title: 'Lights Out',
    company: 'Moggybank, online banking',
    concept: 'Availability zones, replication and failover',
    story:
      'Moggybank promises its customers the bank never closes. The data center has other plans: your region has two availability zones, A and B, and today both will lose power, one after the other.',
    lesson:
      'A cloud region is a part of the world, such as Ireland. It has several availability zones: separate buildings, each with its own power, close enough to copy data in a millisecond or two. Your users are outside, on the internet: a power cut in a zone does not touch them.\n\nServers, caches and databases are machines. Each stands in one zone, and dies with it. Your provider now runs the load balancer, on machines in both, so it stands in the lane between them.\n\nPut servers in both zones. For data, link the database to a replica in the other zone: it shares reads, and is promoted if the primary goes dark: its label changes to “now primary”, and it takes the writes. It only works if your servers are linked to it.',
    roles: {
      lb: 'Sends customers to the servers that still have power. The provider runs it in both buildings.',
      server:
        'Runs the banking app. With servers in one building only, the bank closes when its lights go out.',
      db: 'The ledger: every balance and every transfer. For now there is only one, in zone A.',
      replica:
        'A second copy of the ledger, for the other building. It answers reads, and takes over if the first goes dark.',
    },
    requests: {
      read: 'Check a balance. A replica can answer this too.',
      write: 'Send money. Only the primary may save it, or the replica that took its place.',
    },
    bargain: {
      theirs: [
        'Runs a copy in each building, and replaces machines that die',
        'Installs updates, and answers the pager at three in the morning',
      ],
      yours: [
        'Your code, your data, and who may see it',
        'How much of it you need, and how it is wired',
        'The bill, and living with the limits that the provider sets',
      ],
    },
    clue: 'Half of your machines lose power at once. What must the other half already have?',
    tempting: {
      kind: 'server',
      why: 'More servers do not help once the only database is in the dark: they have nothing to say.',
    },
    debrief: [
      'The primary stayed in zone A all along, and the replica in zone B was promoted while it was down. Our primary takes its job back when the power returns. Most real systems do not: the new primary stays, and the old one comes back as its replica. Here the game did the promotion for you. Later, you will carry the pager yourself.',
      'Your servers worked in both zones at once, which engineers call “active-active”. Your database had a copy, ready to take over: a “hot standby”. Anything that people depend on starts with these two.',
      'The copy is usually a few milliseconds late. When it takes over, the last writes can be lost, unless each write waits until the copy has it too. That is safer, and slower. You will meet this choice again: in interviews, it is called “latency or consistency”.',
      'Untested failover does not work. Netflix built Chaos Monkey to kill its own servers in daylight, when engineers are awake.',
    ],
    estimate: {
      question:
        'At the peak, your servers need about 14 slots. One zone out of two may go dark. How many slots do you put in each zone?',
      options: ['7, so 14 in all', '14, so 28 in all', '28, so 56 in all'],
      answer: 1,
      explanation:
        'After the power cut, one zone must carry everything. With two zones you pay for twice what you use. With three it would be one and a half times, which is why many companies use three.',
    },
    quiz: {
      question:
        'Two independent servers are each up 99% of the time. How often is at least one up?',
      options: ['98%', '99%', '99.99%'],
      answer: 2,
      explanation:
        'Both must fail together: 1% × 1% = 0.01%. That is where the nines come from, provided the failures really are independent. Hence separate zones.',
    },
    introduces: ['replica'],
    // Tempting: more servers, which are nothing without data.
    unlocked: ['server', 'db', 'lb', 'replica'],
    given: ['db', 'lb'],
    cash: 480,
    errorBudget: 95,
    zones: true,
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 4, y: 4 },
        { kind: 'server', x: 8, y: 2, level: 2 },
        { kind: 'db', x: 12, y: 2 },
      ],
      links: [
        [-1, 0],
        [0, 1],
        [1, 2],
      ],
    },
    hints: [
      {
        text: 'This is a replica: a live copy of the database. Place it in zone B, the lower half, and connect the database to it.',
        goal: { type: 'linked', from: 'db', to: 'replica' },
      },
      {
        text: 'Connect your server to the replica too. A copy that nobody asks is of no use.',
        goal: { type: 'linked', from: 'server', to: 'replica' },
      },
      {
        text: 'Place a second server in zone B, with the same links as the first.',
        goal: { type: 'linked', from: 'lb', to: 'server', count: 2 },
      },
    ],
    waves: [
      {
        name: 'Business as usual',
        forecast: 'Quiet. Use this time and money to cover zone B.',
        duration: 25,
        spawns: [
          { kind: 'read', rate: 5 },
          { kind: 'write', rate: 1.5 },
        ],
        bonus: 190,
      },
      {
        name: 'Zone B goes dark',
        forecast: 'Zone B, the lower half, loses power for 10 seconds.',
        duration: 30,
        spawns: [
          { kind: 'read', rate: 8 },
          { kind: 'write', rate: 2 },
        ],
        incidents: [{ at: 10, type: 'zoneOutage', zone: 'B', duration: 10 }],
        bonus: 250,
      },
      {
        name: 'Zone A goes dark',
        forecast: 'Zone A loses power for 12 seconds. Your primary database lives there.',
        duration: 35,
        spawns: [
          { kind: 'read', rate: 9 },
          { kind: 'write', rate: 2.5 },
        ],
        incidents: [{ at: 10, type: 'zoneOutage', zone: 'A', duration: 12 }],
        bonus: 0,
      },
    ],
    challenge: { type: 'availability', value: 0.97 },
  },
  {
    id: 'pretty-pictures',
    act: ACT,
    title: 'Pretty Pictures',
    company: 'Snapdeck, photo sharing',
    concept: 'Object storage and CDN',
    story:
      'Every screen loads thirty images, and your servers spend their day copying files. A third of your users live in Asia, so each image crosses an ocean. New photos have no safe home either: a server’s disk dies with it.',
    lesson:
      'Everybody sees the same images, so your servers should not spend their time on sending them. Put a CDN at the front door: it keeps copies in cities near your users, and passes on what it cannot answer.\n\nHere each CDN serves the region it stands in, so Asia needs one of its own, placed inside the Asia area.\n\nNew photos need a home too. That is object storage: link your servers to it, so they can save uploads there, and link each CDN to it, so files no longer come from a server.',
    roles: {
      cdn: 'Keeps copies of popular photos close to the people who look at them. For now, each one is a machine that you rented in that part of the world.',
      storage:
        'The safe home of every photo, for now on a file server of your own. Servers save uploads here, and a CDN fetches from here what it does not have yet.',
      lb: 'Shares everything that is not a file between your servers.',
      server:
        'Checks who uploads what, and runs the app. It should not spend its day copying images.',
      db: 'Holds captions, likes and names, but not the photos themselves.',
      cache: 'Keeps the captions and likes of popular photos in memory.',
    },
    requests: {
      page: 'Load an image. It is the same for everybody, so a copy nearby will do.',
      read: 'Read the caption and likes of a photo. They come from the database.',
      write: 'Like a photo. It is saved in the database.',
      photo: 'Upload a new photo. A server checks it, then saves the file in object storage.',
    },
    clue: 'A photo is opened a thousand times, also by people an ocean away. Where do you keep it?',
    debrief: [
      'The CDN took nine requests in ten before they reached you. For image-heavy sites it is often the largest saving on the bill.',
      'Nothing makes light faster: a trip from Virginia to Singapore and back takes about 200 ms. You can only avoid the trip, by keeping a copy nearby. You have just built a CDN with two cities. The one that your provider runs from now on has hundreds, and sends each user to the closest one.',
      'Here every request goes through the CDN, which forwards what it cannot answer. Many sites give their images an address of their own instead: then only files go through the CDN, and the rest goes straight to the load balancer.',
      'Moving files off the server disk also made your servers stateless again, so you can add and remove them freely.',
      'To update a cached file, teams rename it instead: app.3f9a.js can be cached forever, because new content gets a new name.',
    ],
    estimate: {
      question:
        'At the global launch, people ask for 170 images a second. A CDN finds 93% of them in its own copies. How many does it have to fetch from you?',
      options: ['About 12', 'About 79', 'About 158'],
      answer: 0,
      explanation:
        'Only the misses: 170 × 0.07 is about 12 a second. Look at what remains, not at the percentage: from 93% to 96.5%, the work left for you is halved.',
    },
    quiz: {
      question: 'Which of these is a poor fit for a CDN?',
      options: [
        'The site logo',
        'A JavaScript bundle with a hash in its name',
        'A user’s current account balance',
      ],
      answer: 2,
      explanation:
        'It is private, differs per user and must be fresh. Cache at the edge what is public, shared and slow to change.',
    },
    introduces: ['cdn', 'storage'],
    earns: 'cdn',
    unlocked: ['server', 'db', 'lb', 'cache', 'cdn', 'storage'],
    given: ['db', 'lb'],
    cash: 420,
    errorBudget: 50,
    regions: [
      { name: 'Americas', share: 0.65, ping: 0 },
      { name: 'Asia', share: 0.35, ping: 200, area: { x: 0, y: 7, width: 4, height: 3 } },
    ],
    prebuilt: {
      nodes: [
        { kind: 'lb', x: 6, y: 4 },
        { kind: 'server', x: 9, y: 3 },
        { kind: 'db', x: 13, y: 4 },
      ],
      links: [
        [0, 1],
        [1, 2],
      ],
    },
    hints: [
      {
        text: 'This is a CDN: it keeps copies of files close to the people who open them. Place one near each Internet entry, one of them inside the Asia area, and connect the entries to them.',
        goal: { type: 'linked', from: 'internet', to: 'cdn', count: 2 },
      },
      {
        text: 'This is object storage: a safe home for files. Place it, and connect both CDNs to it.',
        goal: { type: 'linked', from: 'cdn', to: 'storage', count: 2 },
      },
      {
        text: 'A CDN also forwards what it cannot keep, such as likes and uploads. Connect both CDNs to the load balancer.',
        goal: { type: 'linked', from: 'cdn', to: 'lb', count: 2 },
      },
      {
        text: 'Connect your server to the storage, so that it can save uploads.',
        goal: { type: 'linked', from: 'server', to: 'storage' },
      },
    ],
    waves: [
      {
        name: 'Beta users',
        forecast:
          'Images outnumber everything else, and a third of them go to Asia. Nobody can upload yet.',
        duration: 25,
        spawns: [
          { kind: 'page', rate: 30, shape: 'ramp' },
          { kind: 'read', rate: 3 },
        ],
        bonus: 220,
      },
      {
        name: 'An influencer joins',
        forecast:
          'A flood of images. And from now on people upload their own photos, which must be kept for good.',
        duration: 30,
        spawns: [
          { kind: 'page', rate: 95, shape: 'ramp' },
          { kind: 'read', rate: 4 },
          { kind: 'write', rate: 1.5 },
          { kind: 'photo', rate: 1 },
        ],
        bonus: 1020,
      },
      {
        name: 'Global launch',
        forecast: 'Images from everywhere, and many more reads behind them.',
        duration: 35,
        spawns: [
          { kind: 'page', rate: 170, shape: 'ramp' },
          { kind: 'read', rate: 14, shape: 'ramp' },
          { kind: 'write', rate: 2 },
          { kind: 'photo', rate: 2.5 },
        ],
        bonus: 0,
      },
    ],
    challenge: { type: 'maxCost', value: 1200 },
  },
];
