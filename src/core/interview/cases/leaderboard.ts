import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const leaderboard: Interview = {
  id: 'leaderboard',
  title: 'Design a leaderboard',
  company: 'Top 10, and your own rank',
  act: 3,
  concepts: ['Sorted sets', 'Rank queries', 'Trusting the client', 'Top K'],
  practice: ['read-heavy', 'black-friday'],
  prompt:
    'A mobile game shows the ten best players of the month, and to each player their own rank. Design the leaderboard.',
  picks: 4,
  questions: [
    key(
      'players',
      'How many players, and how many matches?',
      '25 million a month, 5 million a day. Each plays about 10 matches a day.',
      'You did not ask about the number of players. A rank among a thousand is a query. Among 25 million, it is a design.',
    ),
    key(
      'rank',
      'Do we show everybody their rank, or only the top?',
      'Both. Everybody wants to know that they are number 14,203,577.',
      'You did not ask who sees a rank. The top ten is easy, and the exact rank of anybody is the hard part.',
    ),
    key(
      'live',
      'How fast must a new score appear?',
      'Within a second or two. Players look right after a match.',
      'You did not ask how fresh the ranks must be. If an hour late were fine, sorting everybody once an hour would do.',
    ),
    key(
      'cheat',
      'Can players cheat?',
      'They try all day. There are prizes.',
      'You did not ask about cheating. A leaderboard with prizes is an invitation.',
    ),
    useful(
      'ties',
      'What happens when two players have the same score?',
      'Whoever reached it first is ahead.',
    ),
    useful('history', 'Do we keep past months?', 'Yes, players like to see their old medals.'),
    wasted('gold', 'Is the first medal real gold?', 'It is yellow. Next question.'),
    wasted('engine', 'Which game engine do we use?', 'It does not matter here.'),
    wasted('sound', 'Is there a trumpet when somebody wins?', 'There is. Nobody is proud of it.'),
  ],
  estimates: [
    {
      id: 'writes',
      prompt:
        '5 million players each finish 10 matches a day. How many scores per second is that on average?',
      blindPrompt: {
        without: 'players',
        prompt:
          'You did not ask about players. There are 5 million a day, with 10 matches each. How many scores per second on average?',
      },
      unit: 'scores per second',
      answer: 580,
      working:
        'Scores: 50 million ÷ 86,400 seconds ≈ 580 per second. The evening peak may be five times higher.',
    },
    {
      id: 'memory',
      prompt:
        '25 million players, about 100 bytes each in a sorted structure. How much memory is that?',
      unit: 'GB',
      answer: 2.5,
      working:
        'Memory: 25 million × 100 bytes = 2.5 GB. The whole ranking fits in the memory of one machine.',
    },
    {
      id: 'views',
      prompt:
        '5 million players open the leaderboard 20 times a day. How many views per second on average?',
      unit: 'views per second',
      answer: 1160,
      working:
        'Views: 100 million ÷ 86,400 seconds ≈ 1,160 per second. All of them see the same top ten.',
    },
  ],
  decisions: [
    {
      id: 'ranking',
      question: 'How do you find the rank of one player among 25 million?',
      options: [
        strong(
          'sorted',
          'A sorted set in memory',
          'Yes. Redis has one. It keeps players in order and finds a rank in about 25 steps, not 25 million.',
        ),
        weak(
          'count',
          'Count the players with a higher score, with an SQL query on each view',
          'Even with an index, the query walks through millions of rows for a player in the middle.',
        ),
        fair(
          'batch',
          'Sort everybody once an hour, and store the ranks',
          'Cheap, and enough for many games. This one promised a rank within seconds.',
        ),
      ],
    },
    {
      id: 'truth',
      question: 'A match ends. Where does the result go?',
      options: [
        strong(
          'both',
          'It is saved in a database first, whose change log then updates the ranking in memory',
          'Good. The database is the truth, and the ranking is a view that you can build again. Send the new total, not the points to add, so a repeated message does no harm.',
        ),
        weak(
          'memory',
          'Only to the ranking in memory, which is the fastest',
          'One restart, and the month is gone. The players with prizes will notice.',
        ),
        fair(
          'direct',
          'The server writes to the database, then to memory',
          'It works until the second write fails. The database can repair the ranking, but only if somebody notices.',
        ),
      ],
    },
    {
      id: 'trust',
      question: 'Who decides the score of a match?',
      options: [
        strong(
          'server',
          'The game server, from what happened in the match',
          'Right. Never trust a number that arrives from a phone you do not control.',
        ),
        weak(
          'app',
          'The app sends it over an encrypted connection',
          'Encryption protects the message on its way. It does not protect you from the sender.',
        ),
        fair(
          'checks',
          'The app sends it, and we refuse impossible values',
          'It stops lazy cheaters. The others send the highest score that still looks possible.',
        ),
      ],
    },
    {
      id: 'reset',
      question: 'A new month begins, and everybody starts at zero. How?',
      options: [
        strong(
          'key',
          'Each month has its own ranking, under its own name',
          'Yes. The new one starts empty, the old one stays for the medals, and nothing happens at midnight.',
        ),
        weak(
          'delete',
          'Set every score to zero at midnight, in one large update',
          '25 million writes at once, while players finish matches. Some will count for the wrong month.',
        ),
        fair(
          'job',
          'A job copies the old ranking away, then empties it',
          'It works, but it has to stop new scores during the copy, or lose some.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'How does the app ask for the leaderboard?',
    options: [
      {
        id: 'two',
        label: 'GET /leaderboards/{month}/top, and GET /leaderboards/{month}/players/{id}',
        verdict: 'strong',
        reply:
          'The top ten is the same for everybody, so it caches well. The personal rank is a separate, small read.',
      },
      {
        id: 'one',
        label: 'GET /leaderboards/{month}?player={id} returns both together',
        verdict: 'fair',
        reply:
          'One call less for the phone, but every answer is now personal, so none of them can be shared from a cache.',
      },
      {
        id: 'all',
        label: 'GET /leaderboards/{month} returns all players, and the app finds the rank',
        verdict: 'weak',
        reply: 'That is 25 million rows sent to a phone, to display eleven of them.',
      },
    ],
  },
  trace: {
    prompt: 'A match ends and a player gains 30 points.',
    steps: [
      'The game server reports the result, not the phone',
      'The result is saved in the database, once for each match id',
      'The change log hands the new score to a worker',
      'The worker updates the sorted set in memory',
      'The player opens the board and reads a new rank',
    ],
  },
  promises: [{ when: ['ranking', 'sorted'], part: 'cache' }],
  loadTest: {
    cash: 1250,
    sizedBy: 'writes',
    revealedBy: 'players',
    waves: [
      {
        name: 'Beta season',
        forecast: 'A few players, who look at their rank all the time.',
        duration: 25,
        spawns: [
          { kind: 'read', rate: 10, shape: 'ramp' },
          { kind: 'write', rate: 2 },
        ],
        bonus: 260,
      },
      {
        name: 'Season one',
        forecast: 'Matches end, and everybody checks the ranking.',
        duration: 32,
        spawns: [
          { kind: 'read', rate: 24, shape: 'ramp' },
          { kind: 'write', rate: 5, shape: 'ramp' },
        ],
        bonus: 630,
      },
      {
        name: 'The last evening',
        forecast: 'Prizes at midnight. Everybody plays, and everybody looks. Expect a surprise.',
        duration: 44,
        spawns: [
          { kind: 'read', rate: 34, shape: 'spike' },
          { kind: 'write', rate: 8, shape: 'ramp' },
        ],
        incidents: [
          { at: 22, type: 'crash', target: 'server' },
          { at: 28, type: 'crash', target: 'server' },
        ],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['ranking', 'count'],
        because: 'Ranks are counted in the database, so each view becomes two queries.',
        scale: { read: 1.6 },
      },
      {
        when: ['trust', 'app'],
        because: 'Scripts send invented scores: junk traffic from the second phase on.',
        add: [
          [1, { kind: 'flood', rate: 20, shape: 'spike' }],
          [2, { kind: 'flood', rate: 30, shape: 'spike' }],
        ],
      },
      {
        when: ['reset', 'delete'],
        because:
          'Resetting 25 million scores needs a larger database for one minute a month: $150 less.',
        cash: -150,
      },
    ],
    tips: [{ asked: 'rank', wave: 1, text: 'The top ten is the same for all of them.' }],
  },
  followUps: [
    deepDive(
      'ties',
      'Two players have 9,400 points.',
      'How do you put the first one to reach it ahead?',
      [
        strong(
          'time',
          'Add the time to the score, so that an earlier time ranks slightly higher',
          'Good. One number to sort by, and no second query. Check that it still fits without rounding.',
        ),
        weak(
          'name',
          'Let the sorted set decide',
          'Redis then sorts by name, backwards when the best come first. Zoe would win every tie.',
        ),
        fair(
          'query',
          'Look up the times when showing a tie',
          'Correct for the top ten. The rank of everybody else would still ignore it.',
        ),
      ],
    ),
    {
      ...deepDive(
        'grow',
        'The game now has 500 million players, too many for one machine.',
        'How do you split the ranking?',
        [
          strong(
            'range',
            'By ranges of points',
            'Good. A rank is the place within the range, plus the number of players in all higher ranges.',
          ),
          fair(
            'hash',
            'By player id, then ask all parts and combine the answers',
            'It spreads evenly. Each rank then needs an answer from every part, and the slowest one decides.',
          ),
          weak(
            'country',
            'By country, because players mostly compare themselves with their neighbours',
            'A nice extra ranking. It does not tell anybody their rank in the world.',
          ),
        ],
      ),
      needs: 'shard',
    },
    deepDive(
      'lost',
      'The machine with the ranking dies, and its copy is empty too.',
      'How do you get the ranking back?',
      [
        strong(
          'rebuild',
          'Read the total of each player from the database again',
          'Right. Keep one total per player and month in the database: 25 million rows load in minutes. Show the last known top ten meanwhile.',
        ),
        weak(
          'zero',
          'Start empty, and let new matches fill the ranking again',
          'Everybody who does not play again today disappears, and so do their points.',
        ),
        fair(
          'snapshot',
          'Load the snapshot of last night',
          'A good start, and faster. You still have to replay today’s matches on top of it.',
        ),
      ],
    ),
    deepDive(
      'middle',
      'Somebody is number 14,203,577, and their rank changes many times a second.',
      'What do you show?',
      [
        fair(
          'percent',
          '“Top 57%” for most, and exact ranks near the top',
          'Often enough, and cheap at a larger scale. But exact ranks were a requirement, so ask first.',
        ),
        weak(
          'push',
          'Push each change of rank to the app at once, so that it is never out of date',
          'Each match moves thousands of ranks by one. You would send more messages than the game itself.',
        ),
        strong(
          'open',
          'The exact rank, whenever they open the page',
          'Yes. It is what was asked, and a sorted set finds it at once.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Database and sorted set',
      path: ['lb', 'server', 'cache', 'db', 'replica'],
      background: ['queue', 'worker'],
      text: 'Results are saved in a database, then a queue updates a sorted set in memory. The top ten and all ranks come from memory.',
      when: 'you want the usual answer. One machine holds 25 million players.',
    },
    {
      name: 'Ranks in batches',
      path: ['lb', 'server', 'cache', 'db'],
      text: 'A job sorts all players every few minutes, and stores ranks and the top ten in a cache.',
      when: 'ranks may be a few minutes old. Very little to run.',
    },
  ],
  cost: [2300, 3100],
  pitch:
    'The whole ranking is only 2.5 GB, so it fits in memory. A sorted set finds the rank of any player in a few steps, and a copy runs in another zone. It is only a view: match results are decided by our servers, saved in a database, and passed on through a queue, so I can rebuild the ranking at any time. Each month has its own ranking, so nothing special happens at midnight.',
};
