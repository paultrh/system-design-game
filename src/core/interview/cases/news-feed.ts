import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const newsFeed: Interview = {
  id: 'news-feed',
  title: 'Design a news feed',
  company: 'As asked about Twitter, Facebook and Instagram',
  act: 4,
  concepts: ['Push or pull', 'Celebrities', 'Timeline caches', 'Pagination'],
  practice: ['home-timeline', 'black-friday'],
  prompt:
    'People follow each other and publish short posts. When they open the app, they see recent posts from everyone they follow. Design the feed.',
  picks: 4,
  questions: [
    key(
      'opens',
      'How often do people open their feed, compared to posting?',
      '300 million people open it 10 times a day. One in three posts something.',
      'You did not compare reading to posting. People read thirty times more than they post, and the design follows from that.',
    ),
    key(
      'followers',
      'How many followers does an account have?',
      '200 on average. A few celebrities have 100 million.',
      'You did not ask about followers. The average looks easy, and celebrities break the easy design.',
    ),
    key(
      'delay',
      'How soon must a new post appear?',
      'A few seconds for friends. A minute late is acceptable during a peak.',
      'You did not ask how fresh the feed must be. A small delay is what allows you to use a queue.',
    ),
    key(
      'order',
      'Is the feed sorted by time or by relevance?',
      'By time in this version. Ranking comes later, so leave room for it.',
      'You did not ask about the order. Ranking needs a step of its own between collecting and showing.',
    ),
    useful(
      'media',
      'Do posts contain images and videos?',
      'Yes, stored elsewhere. You get a link.',
    ),
    useful(
      'history',
      'How far back can people scroll?',
      'A few hundred posts. Almost nobody does.',
    ),
    useful('delete', 'Can a post be deleted?', 'Yes, and it must disappear quickly.'),
    wasted('ads', 'Where do the ads go?', 'Another team worries about that, constantly.'),
    wasted('dark', 'Is there a dark mode?', 'There is always a dark mode.'),
    wasted('react', 'Is the web app written in React?', 'It could be. Nothing changes for you.'),
  ],
  estimates: [
    {
      id: 'reads',
      prompt: '300 million people open the feed 10 times a day. How many feeds per second?',
      blindPrompt: {
        without: 'opens',
        prompt:
          'You did not ask how often people read. For 300 million daily users, how many feeds per second?',
      },
      unit: 'feeds per second',
      answer: 35_000,
      working: 'Feeds: 3 billion a day ÷ 86,400 seconds ≈ 35,000 per second.',
    },
    {
      id: 'posts',
      prompt: '100 million posts are published each day. How many per second?',
      unit: 'posts per second',
      answer: 1200,
      working: 'Posts: 100 million ÷ 86,400 ≈ 1,200 per second.',
    },
    {
      id: 'copies',
      prompt:
        'If each post is copied into the feed of 200 followers, how many copies are written per second?',
      unit: 'copies per second',
      answer: 240_000,
      working:
        'Copies: 1,200 × 200 = 240,000 small writes per second. A lot, but they go to memory and nobody waits for them.',
    },
  ],
  decisions: [
    {
      id: 'fanout',
      question: 'When do you assemble somebody’s feed?',
      options: [
        strong(
          'hybrid',
          'When friends post, but on reading for celebrities',
          'This is what the large networks converged on. Most feeds are ready, and no single post creates millions of copies.',
        ),
        fair(
          'push',
          'When anyone posts, by copying the post to every follower',
          'Reading is instant. But one celebrity post is 100 million writes, and it delays everybody else’s.',
        ),
        fair(
          'pull',
          'When it is opened, by collecting posts from everyone they follow',
          'Nothing is stored twice, and posting is cheap. But you do the slow part 35,000 times a second.',
        ),
      ],
    },
    {
      id: 'content',
      question: 'What do you store in each person’s ready-made feed?',
      options: [
        strong(
          'ids',
          'Post ids only, for recent posts',
          'Good: tiny entries, and an edited or deleted post is right everywhere, because its text exists once.',
        ),
        weak(
          'full',
          'Complete posts with text, name and picture, ready to be shown',
          'Each edit has to find 200 copies, and you store everything 200 times.',
        ),
        fair(
          'forever',
          'Post ids, for everything since they joined',
          'Ids are right. But almost nobody scrolls past the first pages, so memory holds a history nobody reads.',
        ),
      ],
    },
    {
      id: 'page',
      question: 'The reader scrolls down. How do you ask for the next 20 posts?',
      options: [
        strong(
          'cursor',
          '“20 posts older than this one”',
          'Right. It stays correct when new posts arrive on top, and is as fast on page 50 as on page 1.',
        ),
        weak(
          'reload',
          'Reload everything seen so far, plus 20 more',
          'Each scroll costs more than the one before, for data the phone already has.',
        ),
        fair(
          'offset',
          '“Skip 40, then give me 20”',
          'The usual first idea. When three new posts arrive meanwhile, the reader sees three posts twice.',
        ),
      ],
    },
    {
      id: 'inactive',
      question: 'Half of all accounts have not opened the app for a month. What about their feeds?',
      options: [
        strong(
          'skip',
          'Do not fill them any more, and build a new one when they return',
          'Good. You save half the copies, and somebody returning after a month forgives a slower first load.',
        ),
        weak(
          'same',
          'Treat them like all others, so that every feed is ready',
          'You pay for 120,000 writes per second that nobody will ever read.',
        ),
        fair(
          'daily',
          'Update them once a day in a batch',
          'Cheaper than live, and still work for people who are not there.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'What does GET /feed return to the phone?',
    options: [
      {
        id: 'page',
        label: '20 posts ready to show, and a cursor for the next page',
        verdict: 'strong',
        reply:
          'One round trip, a fixed size, and a place to continue from even when new posts arrive.',
      },
      {
        id: 'ids',
        label: 'A list of post ids, which the phone then loads one by one',
        verdict: 'fair',
        reply: 'Each post caches well, but on a mobile network twenty more round trips are felt.',
      },
      {
        id: 'all',
        label: 'All unread posts, so that the phone never has to ask again',
        verdict: 'weak',
        reply:
          'After a week away that may be thousands of posts, and most of them are never looked at.',
      },
    ],
  },
  trace: {
    prompt: 'A person with 300 followers publishes a post.',
    steps: [
      'The server saves the post in the database',
      'An event goes into the queue, and the author gets an answer',
      'A worker reads the list of followers',
      'It adds the post id to the feed of each active follower',
      'A follower opens the app and reads their list of ids',
      'The posts behind the ids are loaded, mostly from memory',
    ],
  },
  promises: [
    { when: ['fanout', 'hybrid'], part: 'feeds' },
    { when: ['fanout', 'push'], part: 'feeds' },
    { when: ['fanout', 'hybrid'], part: 'queue' },
    { when: ['fanout', 'push'], part: 'queue' },
  ],
  loadTest: {
    parts: ['feeds', 'storage'],
    cash: 1200,
    sizedBy: 'reads',
    revealedBy: 'opens',
    waves: [
      {
        name: 'Invited friends',
        forecast: 'A few posts, and many more people reading.',
        duration: 26,
        spawns: [
          { kind: 'feed', rate: 6, shape: 'ramp' },
          { kind: 'post', rate: 1 },
        ],
        bonus: 100,
      },
      {
        name: 'It is the new thing',
        forecast: 'People open the app whenever they are bored, which is often.',
        duration: 34,
        spawns: [
          { kind: 'feed', rate: 22, shape: 'ramp' },
          { kind: 'read', rate: 4 },
          { kind: 'post', rate: 3 },
        ],
        bonus: 970,
      },
      {
        name: 'The final',
        forecast: 'A goal: everybody posts, then everybody looks. Expect a surprise.',
        duration: 45,
        spawns: [
          { kind: 'feed', rate: 32, shape: 'ramp' },
          { kind: 'read', rate: 5 },
          { kind: 'post', rate: 3 },
          { kind: 'post', rate: 10, from: 6, to: 28, shape: 'spike' },
        ],
        incidents: [{ at: 24, type: 'zoneOutage', zone: 'A', duration: 10 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['fanout', 'push'],
        because:
          'A celebrity joins, and you copy their posts to everyone: a second burst of posts.',
        add: [[2, { kind: 'post', rate: 12, from: 12, to: 32, shape: 'spike' }]],
      },
      {
        when: ['fanout', 'pull'],
        because:
          'You planned to collect feeds on reading, so you have $200 more for a larger database.',
        cash: 200,
        scale: { feed: 1.15 },
      },
      {
        when: ['page', 'reload'],
        because: 'Scrolling loads everything again: a quarter more feed requests.',
        scale: { feed: 1.25 },
      },
      {
        when: ['inactive', 'skip'],
        because: 'You do not fill the feeds of people who left, which saves $80.',
        cash: 80,
      },
    ],
    tips: [{ asked: 'followers', wave: 2, text: 'Celebrities will be watching too.' }],
  },
  followUps: [
    deepDive(
      'gone',
      'Somebody deletes a post that sits in 5,000 feeds.',
      'How does it disappear?',
      [
        strong(
          'filter',
          'Mark the post, and leave it out when showing feeds',
          'Right. Feeds hold ids, and the text is looked up at the end, so one mark is enough.',
        ),
        weak(
          'hunt',
          'Remove it from the 5,000 feeds before confirming the deletion',
          'It takes a while, and one feed that is offline at that moment keeps it forever.',
        ),
        fair(
          'later',
          'Remove it from the feeds in the background, a few minutes later',
          'A good clean-up. In the meantime, people still see it, so you need the mark as well.',
        ),
      ],
    ),
    deepDive(
      'lost',
      'A server that holds the feeds of 10 million people in memory dies.',
      'What happens to those people?',
      [
        strong(
          'rebuild',
          'Their feeds are collected again when they open the app',
          'Yes. The ready-made feeds are a copy, so you lose speed but no data. Protect the database from the rush.',
        ),
        weak(
          'backup',
          'You restore their feeds from last night’s backup of the memory',
          'Restoring takes longer than building them again, and gives people yesterday’s news.',
        ),
        strong(
          'copy',
          'A second copy of all feeds is always ready, and takes over',
          'The smoothest experience, for at least twice the memory. Twitter did this. You still need the rebuild for the day all copies are lost.',
        ),
      ],
    ),
    deepDive(
      'rank',
      'The product team wants the best posts first, not the latest.',
      'Where does ranking fit in your design?',
      [
        strong(
          'after',
          'After collecting: take the 500 newest candidates, then score those',
          'Good. The feed store provides candidates cheaply, and the ranking can change without touching it.',
        ),
        weak(
          'write',
          'When writing: insert each post at its rank',
          'A score depends on who reads and when. It is out of date before anybody sees it.',
        ),
        fair(
          'all',
          'Score every recent post on the network for each reader',
          'A separate system must first pick a few hundred candidates. Then you can score those, and even show posts from strangers.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Hybrid fan-out',
      path: ['lb', 'server', 'feeds'],
      background: ['queue', 'worker', 'db'],
      text: 'Workers copy the ids of ordinary posts into the feeds of active followers. Posts from huge accounts are cached and merged in on reading.',
      when: 'followers are spread very unevenly, which is true of every social network.',
    },
    {
      name: 'Collect on reading',
      path: ['lb', 'asg', 'cache', 'shard', 'db', 'replica'],
      text: 'Nothing is precomputed. Each reader’s feed is assembled from cached lists of recent posts per author.',
      when: 'people follow few accounts, or posts change so often that copies would always be wrong.',
    },
  ],
  cost: [2400, 3150],
  pitch:
    'People read thirty times more than they post, so I do the work when somebody posts. Workers copy the post’s id into the feeds of active followers, kept in memory, and opening the app becomes one lookup. Celebrities are the exception: their posts are merged in on reading, so no post creates millions of copies. Posts live once in the database, so feeds can be rebuilt, and deleting a post is a single mark.',
};
