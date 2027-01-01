import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const nearbyPlaces: Interview = {
  id: 'nearby-places',
  title: 'Design a search for nearby places',
  company: 'As asked about Yelp and Google Maps',
  act: 5,
  concepts: ['Searching a map', 'Uneven density', 'Derived indexes', 'Caching by area'],
  practice: ['did-you-mean', 'read-heavy'],
  prompt:
    'People open the app and look for restaurants, shops or hairdressers around them. They read reviews and add their own. Design it.',
  picks: 4,
  questions: [
    key(
      'size',
      'How many places, and how many searches?',
      '200 million places. 100 million users a day, with 5 searches each.',
      'You did not ask about size. It tells you that searches are many, and that the index is small.',
    ),
    key(
      'change',
      'How often do places change?',
      'About 1% a day: new ones, closed ones, new opening hours.',
      'You did not ask how often places change. They stand still, and that is what makes this easier than finding drivers.',
    ),
    key(
      'fresh',
      'When an owner edits a place, how soon must people see it?',
      'Within a day. An hour would be nice.',
      'You did not ask how fresh results must be. A delay allows you to build the index in the background.',
    ),
    key(
      'radius',
      'How far do people search?',
      'From 500 metres to 20 kilometres. They choose.',
      'You did not ask about the distance. A city centre and a desert need very different search areas.',
    ),
    useful(
      'order',
      'In which order do we show results?',
      'A mix of distance, rating, and whether it is open.',
    ),
    useful('photos', 'Are there photos?', 'Several for each place, and people look at them a lot.'),
    wasted('pizza', 'Which pizza is best?', 'That is not a design question. Naples.'),
    wasted('map', 'Do we draw the map ourselves?', 'No, we use an existing one.'),
    wasted('stars', 'Why five stars and not six?', 'Because of history. Please continue.'),
  ],
  estimates: [
    {
      id: 'searches',
      prompt: '100 million users make 5 searches a day. How many searches per second on average?',
      blindPrompt: {
        without: 'size',
        prompt:
          'You did not ask about size. There are 100 million users a day, with 5 searches each. How many searches per second on average?',
      },
      unit: 'searches per second',
      answer: 5800,
      working: 'Searches: 500 million ÷ 86,400 seconds ≈ 5,800 per second.',
    },
    {
      id: 'index',
      prompt:
        '200 million places. The index keeps an id and a cell for each, about 40 bytes. How large is it?',
      unit: 'GB',
      answer: 8,
      working:
        'Index: 200 million × 40 bytes = 8 GB. It fits in the memory of one machine, so copy it rather than split it.',
    },
    {
      id: 'edits',
      prompt: '1% of 200 million places change each day. How many changes per second?',
      unit: 'changes per second',
      answer: 23,
      working:
        'Changes: 2 million ÷ 86,400 seconds ≈ 23 per second. More than 200 searches for each change.',
    },
  ],
  decisions: [
    {
      id: 'near',
      question: 'How do you find the places around a point?',
      options: [
        strong(
          'cells',
          'Give each place the code of its map cell, and look up the cells around the person',
          'Good. A search on a map becomes a lookup by key. Geohash and S2 work like this. Choose the cell size from the search distance.',
        ),
        weak(
          'all',
          'Calculate the distance to every place, and keep the closest',
          '200 million calculations for one hungry person, 5,800 times a second.',
        ),
        strong(
          'spatial',
          'The spatial index of a relational database',
          'Good. PostGIS does this very well. With enough replicas, it carries this load, and there is no second system to keep up to date.',
        ),
      ],
    },
    {
      id: 'density',
      question:
        'A city centre has thousands of places, and the desert has one. How large are your cells?',
      options: [
        strong(
          'adapt',
          'They adapt: a full cell is divided into four',
          'Yes. This is a quadtree. Several sizes of geohash give a similar result.',
        ),
        weak(
          'small',
          '100 metres everywhere, so that no cell ever holds too many places',
          'A search over 20 kilometres then reads more than a hundred thousand cells.',
        ),
        fair(
          'fixed',
          'About one kilometre everywhere',
          'Simple, and good in most towns. City centres return too much, and the countryside nothing.',
        ),
      ],
    },
    {
      id: 'update',
      question: 'An owner changes the opening hours. How does the search index learn about it?',
      options: [
        strong(
          'stream',
          'The database is changed, and its change log updates the index in the background',
          'Right. One source of truth, and the index follows a little later.',
        ),
        weak(
          'twice',
          'The app writes to the index first, so that searches are right at once, then to the database',
          'One day the second write fails. Searches then show hours that the source of truth never had.',
        ),
        fair(
          'nightly',
          'The index is built again each night',
          'It meets the requirement of one day, and it is very simple. A closed restaurant stays open until tomorrow.',
        ),
      ],
    },
    {
      id: 'cache',
      question: 'You cache popular searches. What is the key?',
      options: [
        strong(
          'cell',
          'The cell, the category and the radius',
          'Good. Everybody in the same square shares one answer, and the app sorts by exact distance.',
        ),
        weak(
          'exact',
          'The exact position of the phone, as precise as the GPS gives it',
          'Two people at the same table have different positions. Almost nothing is ever found in the cache.',
        ),
        fair(
          'user',
          'The user, since people search from the same places',
          'It helps the few who search twice. The neighbours still start from nothing.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'How does the app ask for restaurants nearby?',
    options: [
      {
        id: 'query',
        label: 'GET /places?lat=48.86&lng=2.35&radius=1000&category=food',
        verdict: 'strong',
        reply:
          'Everything that changes the answer is in the address. The server rounds the position before looking in the cache.',
      },
      {
        id: 'ids',
        label: 'GET /places, then GET /places/{id} for those that look close enough',
        verdict: 'weak',
        reply:
          'The phone would download the world and do the search itself. This is exactly the work the index is for.',
      },
      {
        id: 'city',
        label: 'GET /cities/{city}/places?category=food',
        verdict: 'fair',
        reply: 'Easy to cache, but people live near city limits, and “nearby” does not stop there.',
      },
    ],
  },
  trace: {
    prompt: 'Somebody looks for a hairdresser within one kilometre.',
    steps: [
      'The server turns the position into a map cell',
      'It looks in the cache for that cell, category and radius',
      'On a miss, the index returns places in this cell and those around it',
      'This list is kept for the next person in the same cell',
      'Places outside this person’s circle are removed, and the rest are sorted',
      'Names, ratings and photos are added, and the list is returned',
    ],
  },
  promises: [
    { when: ['near', 'cells'], part: 'index' },
    { when: ['cache', 'cell'], part: 'cache' },
  ],
  loadTest: {
    parts: ['index', 'storage'],
    cash: 1200,
    sizedBy: 'searches',
    revealedBy: 'size',
    waves: [
      {
        name: 'One city',
        forecast: 'People look around. Without an index, each search reads everything.',
        duration: 25,
        spawns: [
          { kind: 'search', rate: 7, shape: 'ramp' },
          { kind: 'read', rate: 4 },
          { kind: 'write', rate: 1 },
        ],
        bonus: 230,
      },
      {
        name: 'The whole country',
        forecast: 'Lunch time arrives everywhere at once.',
        duration: 32,
        spawns: [
          { kind: 'search', rate: 17, shape: 'ramp' },
          { kind: 'read', rate: 9, shape: 'ramp' },
          { kind: 'write', rate: 2 },
        ],
        bonus: 580,
      },
      {
        name: 'Saturday evening',
        forecast: 'Everybody is hungry, and nobody has booked. Expect a surprise.',
        duration: 42,
        spawns: [
          { kind: 'search', rate: 22, shape: 'spike' },
          { kind: 'read', rate: 12, shape: 'ramp' },
          { kind: 'write', rate: 3 },
        ],
        incidents: [{ at: 20, type: 'zoneOutage', zone: 'A', duration: 10 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['cache', 'cell'],
        because: 'Neighbours share cached answers: a fifth fewer searches.',
        scale: { search: 0.8 },
      },
      {
        when: ['density', 'small'],
        because: 'Wide searches read thousands of tiny cells: a third more work.',
        scale: { search: 1.33 },
      },
      {
        when: ['update', 'twice'],
        because: 'The index and the database disagreed, and repairing them cost $120.',
        cash: -120,
      },
    ],
    tips: [{ asked: 'change', wave: 1, text: 'Places hardly change, so copies are cheap.' }],
  },
  followUps: [
    deepDive(
      'empty',
      'Somebody searches in the countryside. The cells around them are empty.',
      'What do you do?',
      [
        strong(
          'widen',
          'Look in larger and larger cells, up to a limit',
          'Good. Tell the person too: “nothing within 2 km, here is what we found at 9 km”.',
        ),
        weak(
          'nothing',
          'Show an empty page, since it is the exact answer',
          'Exact, and useless. The person wanted dinner.',
        ),
        fair(
          'closest',
          'Compute the closest place for every cell ahead of time',
          'Fast. It is a lot of work for cells in which nobody ever searches.',
        ),
      ],
    ),
    deepDive(
      'rating',
      'A place gets a new review. Its page shows an average of 4.3 from 12,000 reviews.',
      'How do you update the average?',
      [
        strong(
          'sum',
          'Store the sum and the number of reviews, and add to both',
          'Right. Two small additions, whatever the number of reviews. Removing a review works too.',
        ),
        weak(
          'read',
          'Read all reviews and calculate it again on each page view',
          '12,000 rows for one number that changes twice a day.',
        ),
        fair(
          'hourly',
          'Calculate all averages again every hour, in a background job',
          'It works, and it repairs mistakes. Authors wonder why their review changed nothing.',
        ),
      ],
    ),
    deepDive('open', 'People filter by “open now”.', 'Where do you apply the filter?', [
      strong(
        'after',
        'On the candidates from the index, with the opening hours next to them',
        'Good. The candidates are a few hundred, so checking the time is nothing.',
      ),
      weak(
        'index',
        'Keep an index of open places, and update it when a shop opens or closes',
        'Millions of updates at nine o’clock, in every time zone, for something you can calculate.',
      ),
      fair(
        'app',
        'In the app, after it received the results',
        'No work for the server. But if 18 of 20 results are closed, the page looks empty.',
      ),
    ]),
    deepDive('scale', 'Searches grow ten times. The index is still 8 GB.', 'How do you grow?', [
      strong(
        'copies',
        'More copies of the whole index',
        'Yes. Splitting helps when data is too large. Here only the traffic is, so copies are enough.',
      ),
      fair(
        'region',
        'One index per part of the world, close to its users',
        'Good for speed, and a natural next step. Paris in the evening is still too much for one copy.',
      ),
      {
        ...weak(
          'shard',
          'Split it over 50 machines by place id, so that each one holds less',
          'Each search must now ask all 50, because neighbours have unrelated ids. You made it slower.',
        ),
        later: {
          needs: 'shard',
          until: weak(
            'database',
            'Let the database answer the searches that the index has no time for',
            'It would read every place in town for each search. The part that is too slow would get the overflow.',
          ),
        },
      },
    ]),
  ],
  references: [
    {
      name: 'Database and place index',
      path: ['lb', 'server', 'cache', 'index'],
      background: ['db'],
      text: 'Places and reviews live in a database. An index by map cell follows its changes, with a copy in each zone. Popular areas are cached.',
      when: 'you want the usual answer. Reads grow by adding copies of the index.',
    },
    {
      name: 'A spatial database',
      path: ['lb', 'server', 'cache', 'replica'],
      background: ['db'],
      text: 'One relational database with a spatial index, and read replicas for the searches.',
      when: 'you start with one country. Fewer parts, and it goes further than people think.',
    },
  ],
  cost: [2150, 2850],
  pitch:
    'Places stand still, and there are 200 searches for each change, so I build an index for reading. Each place gets the code of its map cell, cells are smaller where the city is dense, and a search looks in the cells around the person. The index is 8 GB, so I copy it instead of splitting it. The database holds the truth, and its change log updates the index a little later. Then I sort the candidates by distance, rating and opening hours.',
};
