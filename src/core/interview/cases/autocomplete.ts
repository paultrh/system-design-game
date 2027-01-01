import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const autocomplete: Interview = {
  id: 'autocomplete',
  title: 'Design search autocomplete',
  company: 'Every letter is a request',
  act: 5,
  concepts: ['Precomputed answers', 'Tries', 'Latency budgets', 'Batch updates'],
  practice: ['did-you-mean', 'read-heavy'],
  prompt:
    'When somebody types in our search box, we want to suggest the five most popular searches that start with those letters. Design it.',
  picks: 4,
  questions: [
    key(
      'latency',
      'How fast must suggestions appear?',
      'Within 100 ms. Slower than that, and they arrive after the next letter.',
      'You did not ask about latency. At this speed, there is no time to compute an answer on request.',
    ),
    key(
      'volume',
      'How many searches do we handle?',
      '100 million a day, and each one sends about 6 requests while typing.',
      'You did not ask about volume. Each search is several requests, so the total surprises people.',
    ),
    key(
      'fresh',
      'How quickly must a new popular search show up?',
      'Within the hour is fine. Breaking news would be nice, but later.',
      'You did not ask how fresh suggestions must be. An hour of delay lets you prepare everything in advance.',
    ),
    key(
      'ranking',
      'How do we rank suggestions?',
      'By how often they were searched in the last week.',
      'You did not ask how to rank. “The top five by count” can be stored next to each prefix.',
    ),
    useful('personal', 'Are suggestions personal?', 'Not in the first version.'),
    useful('languages', 'Which languages do we support?', 'English first, then all of them.'),
    useful(
      'bad',
      'What about offensive suggestions?',
      'They must never appear, and we need to remove one within minutes.',
    ),
    wasted('font', 'Should the typed letters be bold?', 'Usually the others are. Moving on.'),
    wasted('browser', 'Do we support old browsers?', 'Let us say no.'),
    wasted('engine', 'Should I also design the search results?', 'No. That is another interview.'),
  ],
  estimates: [
    {
      id: 'rps',
      prompt:
        '100 million searches a day, with 6 requests while typing each. How many requests per second?',
      blindPrompt: {
        without: 'volume',
        prompt:
          'You did not ask about volume. How many suggestion requests per second will you plan for?',
      },
      unit: 'requests per second',
      answer: 7000,
      working:
        'Requests: 100 million × 6 = 600 million a day, about 7,000 per second. Plan for two or three times that at peak.',
    },
    {
      id: 'phrases',
      prompt:
        'You keep 100 million different searches, 30 bytes each. How much memory for the text alone?',
      unit: 'GB',
      answer: 3,
      working: 'Text: 100 million × 30 bytes = 3 GB. Each server can hold all of it in memory.',
    },
    {
      id: 'logs',
      prompt:
        'You log each of the 100 million daily searches in 50 bytes. How much for the last 7 days?',
      unit: 'GB',
      answer: 35,
      working: 'Logs: 100 million × 50 bytes = 5 GB a day, so 35 GB. One machine can count them.',
    },
  ],
  decisions: [
    {
      id: 'structure',
      question: 'Somebody typed “lem”. How do you find the five best suggestions?',
      options: [
        strong(
          'trie',
          'A tree of prefixes in memory, each with its top five ready',
          'Good: walk three letters, read a short list. All the work was done before the question.',
        ),
        fair(
          'engine',
          'A search engine with an index of word beginnings',
          'It works and is quick to set up. It ranks on each request, so it needs more machines for the same speed.',
        ),
        weak(
          'like',
          'Ask the database for all searches starting with “lem”, sorted by count',
          'With “l” alone, it sorts millions of rows, and that is the first letter everybody types.',
        ),
      ],
    },
    {
      id: 'update',
      question: 'How do new searches change the suggestions?',
      options: [
        strong(
          'batch',
          'Log them, recount every hour, and swap in a new tree',
          'Right. Reads never wait for writes, and a bad build can be rolled back.',
        ),
        weak(
          'live',
          'Add one to the counts in the tree on every search, so it is never out of date',
          'Each search now locks the structure that everybody reads, on every server at once.',
        ),
        fair(
          'stream',
          'Count them continuously with a stream processor',
          'Suggestions follow the news within a minute. Nobody asked for that yet, and it is one more system to run.',
        ),
      ],
    },
    {
      id: 'client',
      question: 'What should the search box itself do?',
      options: [
        strong(
          'debounce',
          'Wait for a short pause in typing',
          'Good. Fast typists send two requests instead of six. Keep the pause short, because it adds to the 100 ms, and ignore answers that arrive late.',
        ),
        fair(
          'every',
          'Send a request for every letter, as soon as it is typed',
          'Simple. You pay for answers that nobody sees, and late ones can overwrite newer ones.',
        ),
        weak(
          'download',
          'Download the full list of suggestions once, and search it locally',
          'That is 3 GB before the first letter. Your users have left.',
        ),
      ],
    },
    {
      id: 'cache',
      question: 'Which answers do you keep close to users?',
      options: [
        strong(
          'short',
          'Those for one to three letters, for an hour',
          'Yes. There are fewer than 20,000 of them in English, they change slowly, and they are about half of the traffic.',
        ),
        fair(
          'all',
          'Every answer, for a day',
          'Long prefixes are rarely asked twice, so they fill the cache for nothing. And a day is long for an offensive one.',
        ),
        weak(
          'none',
          'None, because suggestions change',
          'They change once an hour. Until then, everybody who types “w” gets the same five.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'What does the search box call for the letters “lem”?',
    options: [
      {
        id: 'get',
        label: 'GET /suggestions?prefix=lem&lang=en',
        verdict: 'strong',
        reply:
          'The same letters give the same address, so browsers and the CDN can keep the answer.',
      },
      {
        id: 'post',
        label: 'POST /suggestions, with the letters and the user’s history in the body',
        verdict: 'fair',
        reply:
          'It allows personal suggestions, but caches do not keep answers to a POST. Each letter would reach your servers.',
      },
      {
        id: 'socket',
        label: 'A WebSocket that sends each key and receives new lists',
        verdict: 'weak',
        reply:
          'You would hold millions of open connections for a question that is short, stateless and easy to cache.',
      },
    ],
  },
  trace: {
    prompt: 'Somebody types “lem” and stops for a moment.',
    steps: [
      'The search box waits for a short pause',
      'The CDN looks for a recent answer for “lem”',
      'On a miss, a server asks the prefix tree in memory',
      ['The five ready-made suggestions appear', 'The CDN keeps the answer for the next person'],
      'The finished search is logged for the next recount',
    ],
  },
  promises: [
    { when: ['structure', 'trie'], part: 'index' },
    { when: ['structure', 'engine'], part: 'index' },
    { when: ['cache', 'short'], part: ['cdn', 'cache'] },
  ],
  loadTest: {
    parts: ['index'],
    cash: 1250,
    sizedBy: 'rps',
    revealedBy: 'volume',
    waves: [
      {
        name: 'Hidden behind a flag',
        forecast: 'A few users see suggestions. For a plain database, each one is a scan.',
        duration: 25,
        spawns: [
          { kind: 'search', rate: 8, shape: 'ramp' },
          { kind: 'write', rate: 1 },
        ],
        bonus: 80,
      },
      {
        name: 'On for everybody',
        forecast: 'Several requests for each search.',
        duration: 32,
        spawns: [
          { kind: 'search', rate: 24, shape: 'ramp' },
          { kind: 'read', rate: 4 },
          { kind: 'write', rate: 1 },
        ],
        bonus: 690,
      },
      {
        name: 'Something just happened',
        forecast: 'The whole country types the same name. Expect a surprise.',
        duration: 42,
        spawns: [
          { kind: 'search', rate: 30, shape: 'spike' },
          { kind: 'read', rate: 6 },
          { kind: 'write', rate: 2 },
        ],
        incidents: [{ at: 18, type: 'badDeploy', bugs: 4 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['client', 'debounce'],
        because: 'The search box waits for a pause in typing: fewer requests.',
        scale: { search: 0.75 },
      },
      {
        when: ['update', 'live'],
        because: 'Each search updates the counts, so searches bring writes with them.',
        add: [
          [1, { kind: 'write', rate: 6, shape: 'ramp' }],
          [2, { kind: 'write', rate: 9, shape: 'spike' }],
        ],
      },
      {
        when: ['structure', 'like'],
        because:
          'You rely on database queries and discover late that you need an index: $150 less.',
        cash: -150,
      },
    ],
    tips: [
      { asked: 'latency', wave: 0, text: 'There is no time to scan anything.' },
      { asked: 'fresh', wave: 2, text: 'Suggestions may be an hour old.' },
    ],
  },
  followUps: [
    deepDive(
      'offensive',
      'An offensive suggestion is on the front page of a newspaper.',
      'The next tree is built in 50 minutes. How do you remove it now?',
      [
        strong(
          'filter',
          'Add it to a blocklist checked before answering, and purge the cached answers',
          'Yes. Let browsers keep an answer for a minute only, because a purge reaches the CDN and not them. Without the purge, cached copies could show it for up to an hour. The next build leaves the phrase out for good.',
        ),
        weak(
          'rebuild',
          'Start a new build at once, without the phrase',
          'It takes most of an hour, and the newspaper is already printed. Block it first.',
        ),
        fair(
          'off',
          'Turn suggestions off for everybody until the next build is ready',
          'A good emergency switch to have. But everybody loses the feature because of one phrase.',
        ),
      ],
    ),
    deepDive(
      'trending',
      'Now the product team wants breaking news within minutes.',
      'How do you add it without rebuilding the big tree all the time?',
      [
        strong(
          'layers',
          'A small tree for the last hour, merged with the big one when answering',
          'Good. The small one is cheap to rebuild every minute, and the big one stays stable.',
        ),
        weak(
          'minute',
          'Rebuild the big tree every minute, with more machines to do it in time',
          'You would recount a week of searches 1,440 times a day to change a few hundred phrases.',
        ),
        fair(
          'editors',
          'Let editors add phrases by hand',
          'It works for planned events such as elections. News rarely warns the editors.',
        ),
      ],
    ),
    {
      ...deepDive(
        'split',
        'With all languages, the tree no longer fits on one server.',
        'How do you split it?',
        [
          strong(
            'measured',
            'By ranges of prefixes, sized from the traffic that you measured',
            'Right. “s” may need two servers of its own, while “x”, “y” and “z” share one.',
          ),
          fair(
            'letter',
            'One server for each first letter, so that each prefix has one home',
            'Easy to explain and badly balanced: some letters start ten times more searches than others.',
          ),
          weak(
            'hash',
            'By a hash of the whole phrase, which spreads phrases evenly over servers',
            'Phrases that start with “lem” are now everywhere, so each letter typed has to ask every server.',
          ),
        ],
      ),
      needs: 'shard',
    },
  ],
  references: [
    {
      name: 'Prefix tree in memory',
      path: ['cdn', 'lb', 'server', 'index'],
      background: ['queue', 'worker', 'db'],
      text: 'Searches are logged, and counted every hour into a tree that holds the top five for each prefix. Servers load it in memory, and short prefixes are cached at the edge.',
      when: 'suggestions are the same for everybody, and an hour of delay is fine.',
    },
    {
      name: 'A search engine does it',
      path: ['lb', 'server', 'cache', 'index'],
      background: ['queue', 'worker'],
      text: 'An off-the-shelf engine indexes the beginnings of phrases. A cache in front absorbs the popular ones.',
      when: 'you already run one, need typos and filters, and traffic is moderate.',
    },
  ],
  cost: [2100, 2800],
  pitch:
    'In 100 ms there is no time to compute, so I prepare the answers in advance: a tree of prefixes in memory, with the five best suggestions stored at each node. Searches are logged and recounted every hour, which the requirements allow, and the new tree replaces the old one in one step. The search box waits for a pause in typing, and short prefixes are cached near users. A blocklist checked at the end, plus a purge of the caches, removes a bad suggestion within a minute.',
};
