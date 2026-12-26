import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const videoStreaming: Interview = {
  id: 'video-streaming',
  title: 'Design a video platform',
  company: 'As asked about YouTube and Netflix',
  act: 6,
  concepts: ['Transcoding pipelines', 'Adaptive bitrate', 'Edge delivery', 'Cost of bandwidth'],
  practice: ['upload-complete', 'pretty-pictures', 'prime-time'],
  prompt:
    'Creators upload videos, and people around the world watch them, on phones, TVs and slow hotel Wi-Fi. Design the platform.',
  picks: 4,
  questions: [
    key(
      'viewers',
      'How many people watch, and for how long?',
      '100 million a day, for 30 minutes each.',
      'You did not ask how much people watch. Bandwidth is the largest cost of a video platform.',
    ),
    key(
      'uploads',
      'How much is uploaded?',
      '500,000 videos a day, about 500 MB each.',
      'You did not ask about uploads. They decide how much storage and computing you need.',
    ),
    key(
      'devices',
      'Which devices and connections do we support?',
      'Everything from an old phone on 3G to a 4K television.',
      'You did not ask about devices. No single file suits a phone in a tunnel and a 4K television.',
    ),
    key(
      'ready',
      'How soon after the upload must a video be watchable?',
      'Within minutes. Creators do not mind seeing “processing”.',
      'You did not ask how long processing may take. Minutes allow you to work in the background.',
    ),
    useful('live', 'Do we stream live events?', 'Not now. I may ask about it at the end.'),
    useful('where', 'Where are the viewers?', 'Everywhere. Half are far from our data centre.'),
    useful(
      'popular',
      'Are some videos much more popular than others?',
      'Very much. One video in a hundred gets most of the views.',
    ),
    wasted('comments', 'Should comments be sorted by date?', 'Please do not read the comments.'),
    wasted('name', 'What is the platform called?', 'You can name it if you pass.'),
    wasted('codec', 'Shall I write a new video codec?', 'That took the industry ten years. No.'),
  ],
  estimates: [
    {
      id: 'concurrent',
      prompt:
        '100 million people watch 30 minutes a day. How many are watching at the same moment, on average?',
      blindPrompt: {
        without: 'viewers',
        prompt:
          'You did not ask about viewers. How many will you expect to watch at the same time?',
      },
      unit: 'viewers',
      answer: 2_000_000,
      working:
        'Viewers: 100 million × 0.5 hours = 50 million hours, over 24 hours ≈ 2 million at any moment. The evening is several times that.',
    },
    {
      id: 'bandwidth',
      prompt: 'Each of those 2 million receives 3 Mbps. How much is that in total?',
      unit: 'Tbps',
      answer: 6,
      working:
        'Bandwidth: 2 million × 3 Mbps = 6 Tbps. No single data centre should send that, so copies must be near viewers.',
    },
    {
      id: 'storage',
      prompt: '500,000 videos of 500 MB arrive each day. How much storage is that per day?',
      unit: 'TB per day',
      answer: 250,
      working: 'Storage: 500,000 × 500 MB = 250 TB a day, before the versions you make from them.',
    },
  ],
  decisions: [
    {
      id: 'format',
      question: 'What does the player actually download?',
      options: [
        strong(
          'segments',
          'Short segments, in several qualities',
          'Right. The player changes quality at each segment as the connection changes, and each one is a plain file to cache. HLS and DASH work this way: a small file, the manifest, lists the segments.',
        ),
        fair(
          'single',
          'One file, in the best quality the device supports',
          'It works at home. On a train it stops to buffer, because it cannot switch to a lighter version.',
        ),
        weak(
          'original',
          'The original file, exactly as the creator uploaded it',
          'Many devices cannot play it, and 4K from a camera is far too heavy for a phone.',
        ),
      ],
    },
    {
      id: 'upload',
      question: 'How does a 10 GB video get from the creator to you?',
      options: [
        strong(
          'direct',
          'In parts, straight to object storage, with a signed link from your server',
          'Good. Your servers only give permission, and after a cut the upload continues from the last part.',
        ),
        weak(
          'server',
          'In one request to an app server, which checks it and then stores it',
          'One creator holds a server for an hour, and a cut at 99% starts again from zero.',
        ),
        fair(
          'parts',
          'In parts, through your app servers',
          'It can resume, which matters most. But you still pay servers to carry bytes they never look at.',
        ),
      ],
    },
    {
      id: 'transcode',
      question: 'How do you make ten versions of a two-hour film in minutes?',
      options: [
        strong(
          'split',
          'Cut it into pieces, and give them to many machines through a queue',
          'Yes. The work is then as parallel as you can afford, and a crash repeats one piece, not the film.',
        ),
        fair(
          'whole',
          'One machine from the queue takes the whole film',
          'Simple and safe. But a long film takes hours, and a crash at the end starts again.',
        ),
        weak(
          'play',
          'Make each version when somebody first presses play on that device',
          'The first viewer waits for minutes. For popular videos you would do it before anybody asks.',
        ),
      ],
    },
    {
      id: 'edge',
      question: 'Which videos do you copy to servers near viewers?',
      options: [
        strong(
          'popular',
          'Popular ones, and any others at the moment when somebody nearby first asks for them',
          'Right. A small share of videos makes most of the traffic. The rest can come from further away.',
        ),
        weak(
          'all',
          'All of them, in every city, so that no viewer ever waits for a distant server',
          'You would add 250 TB a day in hundreds of cities, mostly for videos watched twice.',
        ),
        fair(
          'none',
          'None at first: one large region has enough capacity',
          'It works for one country. From another continent, starting is slow, and your traffic bill is enormous.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'What does the player receive when somebody presses play?',
    options: [
      {
        id: 'manifest',
        label: 'The address of a manifest that lists the qualities and segments',
        verdict: 'strong',
        reply:
          'The player reads it and chooses a quality again for every segment, as the network changes.',
      },
      {
        id: 'bytes',
        label: 'The video itself, streamed by the app server that checked the rights',
        verdict: 'weak',
        reply:
          'Your app servers would carry all the traffic of the platform, which is what the CDN is for.',
      },
      {
        id: 'link',
        label: 'One signed link to a file in the quality that suits the device',
        verdict: 'fair',
        reply: 'It plays, but when the train enters a tunnel the player cannot step down.',
      },
    ],
  },
  trace: {
    prompt: 'A creator uploads a film, and a viewer watches it.',
    steps: [
      'The server signs an upload link, and the file goes to object storage',
      'An event in the queue says that the original is complete',
      'Machines cut the film and make each quality',
      'Segments and manifest are stored, and the video is marked as ready',
      'A viewer’s player asks the CDN for the manifest',
      'Segments come from the closest edge, or from storage the first time',
    ],
  },
  promises: [
    { when: ['upload', 'direct'], part: 'storage' },
    { when: ['transcode', 'split'], part: 'queue' },
    { when: ['transcode', 'split'], part: 'transcoder' },
    { when: ['edge', 'popular'], part: 'cdn' },
  ],
  loadTest: {
    parts: ['storage', 'transcoder'],
    cash: 1450,
    sizedBy: 'concurrent',
    revealedBy: 'viewers',
    prebuilt: {
      nodes: [
        { kind: 'db', x: 15, y: 3 },
        { kind: 'storage', x: 8, y: 4 },
      ],
      links: [],
    },
    waves: [
      {
        name: 'First creators',
        forecast: 'People watch, a few upload.',
        duration: 28,
        spawns: [
          { kind: 'stream', rate: 16, shape: 'ramp' },
          { kind: 'read', rate: 4 },
          { kind: 'upload', rate: 0.6 },
        ],
        bonus: 240,
      },
      {
        name: 'A trend',
        forecast: 'Everybody films the same dance, and everybody watches it.',
        duration: 36,
        spawns: [
          { kind: 'stream', rate: 38, shape: 'ramp' },
          { kind: 'read', rate: 8 },
          { kind: 'upload', rate: 3, from: 6, to: 26, shape: 'spike' },
        ],
        bonus: 680,
      },
      {
        name: 'The season finale',
        forecast: 'The biggest evening of the year. Expect a surprise.',
        duration: 45,
        spawns: [
          { kind: 'stream', rate: 65, shape: 'ramp' },
          { kind: 'read', rate: 14, shape: 'ramp' },
          { kind: 'write', rate: 2 },
          { kind: 'upload', rate: 3, from: 4, to: 34, shape: 'spike' },
        ],
        incidents: [{ at: 24, type: 'zoneOutage', zone: 'A', duration: 10 }],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['format', 'original'],
        because: 'You serve original files, far too heavy: half as much traffic again.',
        scale: { stream: 1.5 },
      },
      {
        when: ['format', 'single'],
        because: 'Without lighter versions, players download more than they show.',
        scale: { stream: 1.2 },
      },
      {
        when: ['upload', 'server'],
        because: 'Failed uploads start from zero, so creators send their videos again.',
        scale: { upload: 1.4 },
      },
      {
        when: ['edge', 'all'],
        because: 'You copied every video to every city, which cost $250.',
        cash: -250,
      },
    ],
    tips: [{ asked: 'popular', wave: 2, text: 'Most people will watch the same episode.' }],
  },
  followUps: [
    deepDive(
      'live',
      'The company buys the rights to a football match. It will be live.',
      'What changes in your design?',
      [
        strong(
          'chunks',
          'Segments are made and published as the match goes on',
          'Right. Delivery stays the same. The new problem is delay: shorter segments mean less of it, and less time to recover.',
        ),
        weak(
          'same',
          'Transcode the whole match first, as for any upload, then publish it',
          'By the time it is processed, everybody knows the score.',
        ),
        fair(
          'direct',
          'A direct connection from the stadium to each viewer',
          'That gives the shortest delay, as in a video call. It does not reach ten million people at a sane price.',
        ),
      ],
    ),
    deepDive('views', 'A video gets 50,000 views per second.', 'How do you count them?', [
      strong(
        'batch',
        'Add up batches of events from a log',
        'Good. One write replaces hundreds of thousands, and you can remove bots before publishing the number.',
      ),
      weak(
        'row',
        'Add one to the video’s row in the database on each view',
        'All 50,000 fight for the same row, and the database only handles them one after the other.',
      ),
      fair(
        'memory',
        'Count in the memory of each server, and save the totals every minute',
        'Fast and simple. A crash loses a minute of views, and creators are paid by the view.',
      ),
    ]),
    deepDive('cost', 'Delivery is now 70% of your costs.', 'Where do you save first?', [
      strong(
        'codec',
        'Re-encode the most watched videos with a better and slower codec',
        'Yes. You spend computing once, and save bandwidth on each of the next million views.',
      ),
      weak(
        'quality',
        'Lower the quality for everybody by one step',
        'People notice, and watch elsewhere. You save bandwidth by losing viewers.',
      ),
      fair(
        'cold',
        'Move videos that nobody watches any more to cheaper storage',
        'Worth doing, but it reduces storage, which is the smaller part of the bill.',
      ),
    ]),
  ],
  references: [
    {
      name: 'Pipeline and edge',
      path: ['cdn', 'storage'],
      background: ['queue', 'transcoder', 'storage'],
      text: 'Uploads go in parts to object storage. A queue feeds transcoders that work on short pieces, and the CDN serves segments. Titles, likes and history use an ordinary web stack.',
      when: 'you want the usual answer. Almost no video byte touches your own servers.',
    },
    {
      name: 'Your own boxes inside networks',
      path: ['cdn', 'lb', 'asg', 'cache', 'db'],
      background: ['queue', 'transcoder', 'storage'],
      text: 'You install your own cache servers at internet providers, and fill them at night with what people will watch tomorrow, as Netflix does.',
      when: 'your catalogue is small, your traffic huge, and bandwidth is your main cost.',
    },
  ],
  cost: [2700, 3600],
  pitch:
    'There are two systems here. Uploads go in parts straight to object storage, then a queue spreads short pieces over many transcoders, because minutes of delay are fine. Watching is only file delivery: short segments in several qualities, which the player chooses from and a CDN keeps near viewers. Six terabits per second should never reach my servers. They only handle titles, rights and history, on a normal replicated stack.',
};
