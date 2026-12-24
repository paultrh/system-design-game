import type { Solution } from '../solution';

export const act1: Readonly<Record<string, Solution>> = {
  'hello-world': {
    answer:
      'An article lives in the database, which remembers it. The server fetches it and builds the page, because a browser should never reach the data by itself. So the chain is: internet, server, database.',
    why: [
      'The whole chain at once. Without the link to the database, pages open, but nobody can read or post a comment.',
      'Nothing to add. The first readers fit in one server, and a part that nobody needs is only a part that can break.',
      'More visitors at the same moment need more places on the server. For a small blog, a bigger machine is the simplest way to get them.',
    ],
    waves: [
      [
        ['place', 'server', 4, 4, 's1'],
        ['link', 'www', 's1'],
        ['place', 'db', 7, 4, 'd'],
        ['link', 's1', 'd'],
      ],
      [],
      [['upgrade', 's1']],
    ],
  },
  'hug-of-death': {
    answer:
      'Give visitors one address, and put a load balancer there. It hands each request to the least busy server, so you can add servers and nobody notices.',
    why: [
      'The load balancer takes over the address, and a second server shares the work. Both use the same database, so it does not matter which one answers.',
      'A third server, connected like the others. The load balancer uses it at once.',
      'A fourth server, and a bigger database. More servers ask more questions, so the limit moves to the part behind them. Look for the next one each time you remove one.',
    ],
    prebuilt: ['s1', 'd'],
    waves: [
      [
        ['place', 'lb', 3, 4, 'lb'],
        ['link', 'www', 'lb'],
        ['link', 'lb', 's1'],
        ['place', 'server', 5, 5, 's2'],
        ['link', 'lb', 's2'],
        ['link', 's2', 'd'],
      ],
      [
        ['place', 'server', 5, 3, 's3'],
        ['link', 'lb', 's3'],
        ['link', 's3', 'd'],
      ],
      [
        ['place', 'server', 5, 6, 's4'],
        ['link', 'lb', 's4'],
        ['link', 's4', 'd'],
        ['upgrade', 'd'],
      ],
    ],
  },
  'read-heavy': {
    answer:
      'Because the answer has not changed. Keep it in memory, and ask the database only when it is not there. Most questions then never reach the database.',
    why: [
      'Servers ask the cache first. The cache is linked to the database, so it can look up what it does not have yet.',
      'With the cache in place, the servers are the next to fill up. A third one joins, with the same links.',
      'Some reads still miss, and every comment is still a write. A bigger server and a bigger database take them, for less than another row of machines.',
    ],
    prebuilt: ['lb', 's1', 's2', 'd'],
    waves: [
      [
        ['place', 'cache', 10, 4, 'c'],
        ['link', 's1', 'c'],
        ['link', 's2', 'c'],
        ['link', 'c', 'd'],
      ],
      [
        ['place', 'server', 7, 4, 's3'],
        ['link', 'lb', 's3'],
        ['link', 's3', 'c'],
        ['link', 's3', 'd'],
      ],
      [
        ['upgrade', 's3'],
        ['upgrade', 'd'],
      ],
    ],
    tapes: ['s1 s2 s3 > d c @ 9 3'],
  },
};
