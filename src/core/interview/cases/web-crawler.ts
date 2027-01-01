import { deepDive, fair, key, strong, useful, wasted, weak } from '../authoring';
import type { Interview } from '../types';

export const webCrawler: Interview = {
  id: 'web-crawler',
  title: 'Design a web crawler',
  company: 'As asked about Google',
  act: 7,
  concepts: ['Work queues', 'Politeness', 'Seen it before?', 'Endless traps'],
  practice: ['black-friday', 'shard-happens'],
  prompt:
    'We are building a search engine and need a copy of the web. Design the system that downloads it, page by page, link by link.',
  picks: 4,
  questions: [
    key(
      'pages',
      'How many pages do we need, and how fast?',
      'One billion pages a month.',
      'You did not ask how many pages there are. Without it you cannot size anything.',
    ),
    key(
      'polite',
      'How hard may we hit a single website?',
      'One request at a time, about one per second, and we obey robots.txt.',
      'You did not ask about politeness. A careless crawler is an attack, and gets blocked.',
    ),
    key(
      'again',
      'Do we visit pages again?',
      'Yes. News pages within hours, others within weeks.',
      'You did not ask about going back. After a month, a large part of the work is visiting old pages.',
    ),
    key(
      'keep',
      'What do we keep from each page?',
      'The HTML, about 100 KB. No images or videos.',
      'You did not ask what to store. Images would multiply the storage many times.',
    ),
    useful('script', 'What about pages that need JavaScript?', 'Skip them now, and mark them.'),
    useful(
      'same',
      'Is much of the web duplicated?',
      'About a third of it, at different addresses.',
    ),
    useful('stop', 'What if we stop for an hour?', 'Fine, if we continue where we were.'),
    wasted('dark', 'Do we crawl the dark web?', 'Our lawyers would like to know why you ask.'),
    wasted('rank', 'How do we rank the results?', 'Another team does. You bring them the pages.'),
    wasted('ui', 'What does the search page look like?', 'A box. Let us fill it first.'),
  ],
  estimates: [
    {
      id: 'rate',
      prompt: 'One billion pages a month. How many pages per second?',
      blindPrompt: {
        without: 'pages',
        prompt: 'You did not ask about the size. How many pages per second will you plan for?',
      },
      unit: 'pages per second',
      answer: 400,
      working: 'Rate: 1 billion ÷ 2.6 million seconds in a month ≈ 400 per second.',
    },
    {
      id: 'storage',
      prompt: 'Each page is 100 KB. How much do you store each month, before compression?',
      unit: 'TB',
      answer: 100,
      working: 'Storage: 1 billion × 100 KB = 100 TB a month.',
    },
    {
      id: 'filter',
      prompt:
        'You remember 10 billion addresses you have seen, in a filter with 10 bits each. How much memory?',
      unit: 'GB',
      answer: 12.5,
      working:
        'Filter: 100 billion bits ÷ 8 = 12.5 GB. The addresses themselves would take about 1 TB.',
    },
  ],
  decisions: [
    {
      id: 'frontier',
      question: 'You know millions of addresses to visit. Which one is next?',
      options: [
        strong(
          'hosts',
          'One queue per website, each with its own delay, important sites first',
          'Good. No site is ever hit by two machines at once, and slow sites do not hold up the others.',
        ),
        weak(
          'fifo',
          'The oldest one, from a single queue',
          'A page links to a hundred others on its own site, so you will send them a hundred requests in a row.',
        ),
        fair(
          'random',
          'A random one from the whole list, to spread the load over all websites',
          'It is polite on average only. Large sites still get bursts, and important pages may wait for weeks.',
        ),
      ],
    },
    {
      id: 'seen',
      question: 'How do you know that you already have an address?',
      options: [
        strong(
          'bloom',
          'A Bloom filter in memory, which is rarely wrong',
          'Right. It is tiny and fast. It sometimes skips a page it never saw, which a crawler can afford.',
        ),
        fair(
          'database',
          'A lookup in a database for each link found',
          'Exact, but a page has about a hundred links, so 400 pages become 40,000 lookups per second.',
        ),
        weak(
          'later',
          'Download it, and compare the content with what we already have',
          'You did the expensive part before asking the cheap question.',
        ),
      ],
    },
    {
      id: 'work',
      question: 'How do you divide the work between a hundred machines?',
      options: [
        strong(
          'host',
          'By a hash of the website’s name',
          'Yes. Each machine keeps the delays and robots.txt of its own sites, without asking anybody.',
        ),
        fair(
          'any',
          'Any free machine takes the next address, so that none is ever idle',
          'Perfectly balanced. But all of them must now agree on when each site was last visited.',
        ),
        weak(
          'country',
          'One machine per country, close to its websites',
          'A few countries hold most of the web, so three machines work while the others watch.',
        ),
      ],
    },
    {
      id: 'store',
      question: 'Where do 100 TB of pages go each month?',
      options: [
        strong(
          'objects',
          'Compressed in object storage, with a small table that says what is where',
          'Good. Pages are written once and read in bulk, which is what object storage is cheap at.',
        ),
        weak(
          'relational',
          'In a relational database, one row per page, with an index on the address',
          'You would pay for transactions and indexes on 100 TB of text that nobody updates.',
        ),
        fair(
          'wide',
          'In a wide-column store, keyed by address',
          'Google did this, and it is handy to keep several versions of a page. It costs more than plain files.',
        ),
      ],
    },
  ],
  api: {
    id: 'api',
    question: 'What does one job in the crawl queue contain?',
    options: [
      {
        id: 'task',
        label: 'The address, its website, and the earliest time to visit it',
        verdict: 'strong',
        reply: 'A worker needs nothing else, so any of them can take over when one dies.',
      },
      {
        id: 'page',
        label: 'The full page that contained the link, so that nothing is lost',
        verdict: 'weak',
        reply:
          'The queue would carry the web itself. Large things belong in object storage, with a reference in the message.',
      },
      {
        id: 'bare',
        label: 'Only the address',
        verdict: 'fair',
        reply:
          'It works, but each worker has to look up the politeness rules before it knows whether it may start.',
      },
    ],
  },
  trace: {
    prompt: 'A worker takes the next address from the queue.',
    steps: [
      'It checks the rules in the website’s robots.txt',
      'It downloads the page',
      'A fingerprint of the content shows whether it is a copy',
      [
        'The page is stored, compressed, in object storage',
        'Links are extracted and written in one standard form',
      ],
      'Addresses never seen before go into the queue of their website',
    ],
  },
  promises: [
    { when: ['frontier', 'hosts'], part: 'queue' },
    { when: ['store', 'objects'], part: 'storage' },
  ],
  loadTest: {
    parts: ['storage'],
    cash: 1200,
    sizedBy: 'rate',
    revealedBy: 'pages',
    waves: [
      {
        name: 'Seed list',
        forecast: 'Pages come back and must be recorded. The other team reads a few.',
        duration: 26,
        spawns: [
          { kind: 'write', rate: 9, shape: 'ramp' },
          { kind: 'read', rate: 3 },
        ],
        bonus: 300,
      },
      {
        name: 'Following links',
        forecast: 'Each page leads to more pages. Writes grow, and do not stop.',
        duration: 36,
        spawns: [
          { kind: 'write', rate: 18, shape: 'ramp' },
          { kind: 'read', rate: 6 },
        ],
        bonus: 920,
      },
      {
        name: 'The whole web',
        forecast: 'Full speed, day and night. Expect a surprise.',
        duration: 46,
        spawns: [
          { kind: 'write', rate: 16 },
          { kind: 'read', rate: 7 },
        ],
        incidents: [
          { at: 20, type: 'crash', target: 'server' },
          { at: 26, type: 'crash', target: 'server' },
        ],
        bonus: 0,
      },
    ],
    effects: [
      {
        when: ['seen', 'later'],
        because: 'You download pages before checking whether they are new: more to record.',
        scale: { write: 1.25 },
      },
      {
        when: ['seen', 'database'],
        because: 'Each link found is looked up in the database: many more reads.',
        scale: { read: 2 },
      },
      {
        when: ['frontier', 'fifo'],
        because: 'Websites blocked your impolite crawler. Changing addresses cost $150.',
        cash: -150,
      },
    ],
    tips: [{ asked: 'stop', wave: 2, text: 'Slower is fine. Losing your place is not.' }],
  },
  followUps: [
    deepDive(
      'trap',
      'A calendar on one site has a link “next month”, forever.',
      'How do you avoid spending your life in the year 9000?',
      [
        strong(
          'budget',
          'A budget of pages for each site, and a maximum depth',
          'Yes. You cannot recognise every trap, but you can limit what each one costs.',
        ),
        weak(
          'hand',
          'A list of known traps, updated by hand each time that somebody finds a new one',
          'The web invents them faster than your team can write them down.',
        ),
        fair(
          'same',
          'Stop when pages begin to look alike',
          'A useful signal. But each month of the calendar is slightly different, and so are shop pages.',
        ),
      ],
    ),
    deepDive(
      'copies',
      'The same article exists at thirty addresses, with different ads around it.',
      'How do you notice?',
      [
        strong(
          'similar',
          'Compare fingerprints that stay close for similar text',
          'Good. SimHash does this: a small change in the text changes only a few bits.',
        ),
        fair(
          'hash',
          'Compare an ordinary hash of the page, such as SHA-256',
          'It finds exact copies, which is a good first step. One different ad makes these all unique.',
        ),
        weak(
          'pairs',
          'Compare the text with every other page, and measure the difference',
          'With a billion pages, that is a billion billion comparisons.',
        ),
      ],
    ),
    deepDive(
      'dns',
      'Your machines are idle most of the time, although there is work.',
      'Each download begins by looking up the site’s address. What do you do?',
      [
        strong(
          'cache',
          'Cache the addresses, and look them up ahead of time',
          'Right. DNS is a classic hidden bottleneck of crawlers: each lookup can take longer than the page.',
        ),
        weak(
          'machines',
          'Add machines, so that more of them can wait at the same time',
          'More waiting is not more work. You would pay for idle machines and annoy the DNS servers.',
        ),
        fair(
          'async',
          'Let each machine wait for hundreds of downloads at once',
          'You need this in any case. The lookups still take as long, and your provider may limit them.',
        ),
      ],
    ),
    deepDive(
      'again',
      'You have a copy of a billion pages, and they get old.',
      'Which pages do you visit again first?',
      [
        strong(
          'often',
          'Those that changed often in past visits, weighted by importance',
          'Right. A news page may deserve an hourly visit, and an old manual one visit a year.',
        ),
        fair(
          'same',
          'Every page at the same interval',
          'Fair to pages, not to readers. You visit pages that never change, and miss the news.',
        ),
        weak(
          'oldest',
          'The pages found most recently first, whatever they are about',
          'A new page is not a page that changes. The front page of a newspaper would wait behind them all.',
        ),
      ],
    ),
  ],
  references: [
    {
      name: 'Queues by website',
      path: ['lb', 'server', 'queue', 'worker', 'db'],
      background: ['storage'],
      text: 'A frontier of queues, one per site, feeds the downloaders. Pages go to object storage, new links pass a Bloom filter and return to the frontier. Progress is saved regularly.',
      when: 'you want the usual answer. The hard part is the frontier, so spend your time there.',
    },
    {
      name: 'Partitioned by site',
      path: ['lb', 'asg', 'queue', 'worker', 'shard', 'db', 'replica'],
      background: ['storage'],
      text: 'Everything about a site, from its delays to its known addresses, lives on the machine that crawls it.',
      when: 'you crawl many billions of pages, and shared state becomes the limit.',
    },
  ],
  cost: [2500, 3350],
  pitch:
    'Four hundred pages per second is modest. The difficulty is being polite and never running in circles. So the heart of the design is the frontier: one queue per website, each with its own delay, assigned to machines by a hash of the site’s name. New links pass a Bloom filter that remembers ten billion addresses in 12.5 GB. Pages go to object storage, and progress is saved, so after a crash we continue where we were.',
};
