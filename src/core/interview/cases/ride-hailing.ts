import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const rideHailing: Interview = {
  id: 'ride-hailing',
  title: 'Design a ride app',
  company: 'As asked about Uber and Lyft',
  act: 7,
  concepts: ['Finding what is near', 'Fast-changing data', 'One driver, one rider', 'Hot areas'],
  practice: ['surge-pricing', 'black-friday'],
  prompt:
    'A rider asks for a car. We find a driver nearby, and both see each other move on a map. Design it.',
  picks: 4,
  questions: [
    key(
      'drivers',
      'How many drivers are active, and how often do they report where they are?',
      'One million at peak. Each phone reports every 4 seconds.',
      'You did not ask how often positions change. They outnumber everything else you will write.',
    ),
    key(
      'lost',
      'Does it matter if we lose a position?',
      'No. The next one arrives in 4 seconds. Trips and payments must never be lost.',
      'You did not ask which data may be lost. Positions can live in memory, and trips cannot.',
    ),
    key(
      'match',
      'Can two riders be offered the same driver?',
      'A driver sees one offer at a time, and accepts or refuses within 15 seconds.',
      'You did not ask about double offers. Matching is where this design needs to be strict.',
    ),
    key(
      'near',
      'What does “nearby” mean?',
      'The shortest time to the rider, usually within 5 km.',
      'You did not ask what “nearby” means. Finding candidates by distance is a different step from ranking them by time.',
    ),
    useful('rides', 'How many rides a day?', 'About 10 million.'),
    useful('wait', 'How long may matching take?', 'A few seconds. People watch a small animation.'),
    useful(
      'cities',
      'Do riders cross between cities?',
      'Rarely. Cities hardly depend on each other.',
    ),
    wasted('car', 'Which car models do we accept?', 'Clean ones.'),
    wasted('icon', 'Do the cars on the map turn corners smoothly?', 'They do. Riders love it.'),
    wasted('self', 'Should I plan for self-driving cars?', 'Every year since 2016. Not today.'),
  ],
  estimates: [
    {
      id: 'positions',
      prompt: 'One million drivers report every 4 seconds. How many updates per second?',
      blindPrompt: {
        without: 'drivers',
        prompt:
          'You did not ask about reports. For a million active drivers, how many position updates per second?',
      },
      unit: 'updates per second',
      answer: 250_000,
      working: 'Updates: 1 million ÷ 4 seconds = 250,000 per second.',
    },
    {
      id: 'memory',
      prompt: 'The latest position of a driver takes 100 bytes. How much for a million drivers?',
      unit: 'MB',
      answer: 100,
      working: 'Memory: 1 million × 100 bytes = 100 MB. The whole world fits in one small server.',
    },
    {
      id: 'rides',
      prompt: '10 million rides a day. How many ride requests per second?',
      unit: 'requests per second',
      answer: 115,
      working:
        'Rides: 10 million ÷ 86,400 ≈ 115 per second. There are 2,000 position updates for each ride.',
    },
  ],
  decisions: [
    {
      id: 'store',
      question: 'Where do 250,000 position updates per second go?',
      options: [
        strong(
          'memory',
          'Latest position in memory, and a sample in history',
          'Right. Each update replaces the last, so nothing needs to reach a disk before the next one.',
        ),
        weak(
          'database',
          'A row in the main database, updated each time',
          'You just gave your most valuable database 250,000 writes per second of data that expires in 4 seconds.',
        ),
        fair(
          'log',
          'All of them into a stream, and services keep what they need',
          'Solid if several teams use positions. You still need an answer in memory for “who is near?”.',
        ),
      ],
    },
    {
      id: 'near',
      question: 'How do you find the drivers around a rider?',
      options: [
        strong(
          'cells',
          'Divide the map into cells, and look in the rider’s cell and those around it',
          'Good. Geohash, S2 and H3 all do this: a search on a map becomes a lookup by key.',
        ),
        fair(
          'tree',
          'A tree that splits crowded areas into smaller squares',
          'It adapts well to dense cities. But the tree must be rearranged as drivers move, all the time.',
        ),
        weak(
          'columns',
          'Compare the latitude and longitude of all drivers, with an index on both',
          'The database can narrow by one of the two indexes, then must check everybody in that band around the globe. A spatial index would fix this, and it works like the cells.',
        ),
      ],
    },
    {
      id: 'offer',
      question: 'You found eight drivers. Whom do you ask?',
      options: [
        strong(
          'one',
          'The best one, reserved for 15 seconds, then the next if they refuse',
          'Good. A reservation that expires means no double offers, and no driver stuck by a crash.',
        ),
        fair(
          'all',
          'All eight at the same time, and the first to accept wins',
          'Fast for the rider. Seven drivers were interrupted for nothing, and learn to ignore you.',
        ),
        weak(
          'assign',
          'The closest one, without asking, because every second counts for the rider',
          'They may be ending their shift, or on the other side of a river. Refusals will come by phone.',
        ),
      ],
    },
    {
      id: 'split',
      question: 'How do you divide the system between machines?',
      options: [
        strong(
          'region',
          'By area: each city or group of cells has its own servers',
          'Yes. A request stays inside one area, and a problem in Paris stays in Paris.',
        ),
        weak(
          'driver',
          'By driver id, so that each machine has the same number',
          'Perfectly balanced, and the drivers around you are now on every machine. Each search asks them all.',
        ),
        fair(
          'none',
          'Not at all: the positions fit on one machine',
          'They do fit. But 250,000 updates per second are a lot for one, and its failure stops the world.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'How does the driver’s app report its position?',
    options: [
      {
        id: 'stream',
        label: 'Small messages over one open connection, every few seconds',
        verdict: 'strong',
        reply:
          'No new handshake each time, which saves battery. The same connection brings ride offers back.',
      },
      {
        id: 'put',
        label: 'PUT /drivers/{id}/position every few seconds',
        verdict: 'fair',
        reply:
          'Clear and stateless, but each call carries more headers than data, and offers need another way in.',
      },
      {
        id: 'ask',
        label: 'Nothing. The server asks each driver when a rider appears',
        verdict: 'weak',
        reply:
          'Phones on mobile networks cannot be called like servers, and the rider would wait for the slowest answer.',
      },
    ],
  },
  trace: {
    prompt: 'A rider asks for a car at the station.',
    steps: [
      'The server finds the map cell of the station',
      'The memory store lists free drivers in this cell and those around it',
      'Drivers are sorted by travel time, not by distance',
      'The best driver is reserved for 15 seconds and gets the offer',
      'The driver accepts, and the trip is saved in the database',
      'Rider and driver receive each other’s position',
    ],
  },
  promises: [
    { when: ['store', 'memory'], part: 'cache' },
    { when: ['store', 'log'], part: 'queue' },
  ],
  loadTest: {
    parts: ['gateway'],
    cash: 1200,
    sizedBy: 'positions',
    revealedBy: 'drivers',
    waves: [
      {
        name: 'One city',
        forecast: 'Riders look at the map, and each trip is stored.',
        duration: 26,
        spawns: [
          { kind: 'read', rate: 8, shape: 'ramp' },
          { kind: 'write', rate: 4 },
        ],
        bonus: 300,
      },
      {
        name: 'Friday night',
        forecast: 'Bars close, and all phones come out at once.',
        duration: 34,
        spawns: [
          { kind: 'read', rate: 18, shape: 'ramp' },
          { kind: 'write', rate: 6 },
          { kind: 'write', rate: 8, from: 8, to: 28, shape: 'spike' },
        ],
        bonus: 830,
      },
      {
        name: 'Rain, and a train strike',
        forecast: 'Demand everywhere, for hours. Expect a surprise.',
        duration: 45,
        spawns: [
          { kind: 'read', rate: 28, shape: 'ramp' },
          { kind: 'write', rate: 8 },
          { kind: 'write', rate: 10, from: 6, to: 30, shape: 'spike' },
        ],
        incidents: [
          { at: 22, type: 'crash', target: 'db' },
          { at: 29, type: 'crash', target: 'server' },
        ],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['store', 'database'],
        because: 'Every position is written to the database: many more writes.',
        scale: { write: 1.8 },
      },
      {
        when: ['near', 'columns'],
        because:
          'You compare every driver for each search, so each search is slower and costs more reads.',
        scale: { read: 1.3 },
      },
      {
        when: ['split', 'region'],
        because: 'Each area works alone, with fewer calls between machines. You save $80.',
        cash: 80,
      },
    ],
    tips: [{ asked: 'lost', wave: 1, text: 'Positions may wait or get lost. Trips may not.' }],
  },
  followUps: [
    deepDive(
      'border',
      'A rider stands at the edge of a cell. The closest driver is across the street, in the next one.',
      'How do you make sure that you find this driver?',
      [
        strong(
          'around',
          'Always search the neighbouring cells too',
          'Yes. One cell and those around it is still a handful of lookups.',
        ),
        weak(
          'large',
          'Use cells so large that a rider is almost never close to an edge',
          'It still happens at every edge, and each lookup now returns thousands of drivers.',
        ),
        fair(
          'widen',
          'Search wider if the first cell is empty',
          'Good for the countryside. But here the cell was not empty, only its drivers were further away.',
        ),
      ],
    ),
    deepDive(
      'stadium',
      '60,000 people leave a stadium together.',
      'One cell gets a hundred times its usual requests. What do you do?',
      [
        strong(
          'smaller',
          'Split that cell into smaller ones',
          'Right. Cells come in several sizes, so busy places can use finer ones.',
        ),
        weak(
          'user',
          'Split requests by rider id instead, so that all machines share them equally',
          'Each machine then needs all the drivers around the stadium, and they will offer the same ones.',
        ),
        fair(
          'price',
          'Raise prices until fewer people ask for a car',
          'It really does balance supply and demand. It does not help the machine during the first minute.',
        ),
      ],
    ),
    deepDive(
      'silent',
      'A driver’s phone goes silent in the middle of a trip.',
      'What should happen to the trip?',
      [
        strong(
          'state',
          'The trip stays open, and the phone catches up later',
          'Good. The trip is a durable state that moves in clear steps, whatever the connection does.',
        ),
        weak(
          'cancel',
          'Cancel it after 15 seconds without news, and offer the rider another car',
          'There is a tunnel on the way to most airports. The rider is still in the car.',
        ),
        fair(
          'rider',
          'Follow the rider’s phone instead',
          'A clever fallback for the map. The state of the trip still has to live somewhere safe.',
        ),
      ],
    ),
    deepDive(
      'live',
      'The driver is on the way. The rider watches the car on the map.',
      'How does the car get to the rider’s screen?',
      [
        strong(
          'push',
          'The driver’s positions are pushed to that rider',
          'Good. One open connection per phone, and only for riders who have a trip.',
        ),
        fair(
          'poll',
          'The app asks for the position every 4 seconds',
          'Simple, and fine at the start. Most requests bring little news, and each one costs a full round trip.',
        ),
        weak(
          'trip',
          'The app reads the trip from the main database every second, so that it is always right',
          'Trips change a few times per ride. You would load your precious database with data that belongs in memory.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Cells in memory, trips on disk',
      path: ['lb', 'server', 'cache', 'db'],
      background: ['queue', 'worker'],
      text: 'Positions live in memory by map cell and expire by themselves. Matching reserves one driver at a time. Trips are rows in a replicated database, and position history goes through a queue.',
      when: 'you want the usual answer. It separates data that expires from data that matters.',
    },
    {
      name: 'One stack per region',
      path: ['lb', 'gateway', 'queue', 'worker', 'shard', 'db', 'replica'],
      text: 'Phones keep a connection open to gateways, positions flow through a stream, and each region runs its own copy of everything.',
      when: 'you operate in many countries, and a failure must stay local.',
    },
  ],
  cost: [2500, 3300],
  pitch:
    'There are two kinds of data here. Positions change 250,000 times a second and are worthless after 4 seconds, so they stay in memory, grouped by map cell, and expire by themselves. Trips are few and precious, so they are rows in a replicated database that move through clear states. To match, I look in the cells around the rider, sort by travel time, and reserve one driver for 15 seconds, so nobody gets two offers.',
};
