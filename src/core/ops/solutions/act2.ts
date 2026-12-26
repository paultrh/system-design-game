import type { Solution } from '../solution';

export const act2: Readonly<Record<string, Solution>> = {
  'lights-out': {
    answer:
      'Everything that the dead half did: servers that run the app, and a copy of the data. A copy made after the power cut is too late.',
    why: [
      'Servers now stand in both zones. A replica in zone B copies the database, and takes over if zone A goes dark. All servers know both, so nobody has to change a link at night.',
      'One more server in zone A, because zone B may be the one that fails.',
      'After the cut, zone B is alone with all the customers. So it gets one more server, and a bigger server and replica. Half of your machines must be able to do all of the work.',
    ],
    prebuilt: ['lb', 's1', 'd'],
    waves: [
      [
        ['place', 'server', 8, 6, 's2'],
        ['link', 'lb', 's2'],
        ['link', 's2', 'd'],
        ['place', 'replica', 12, 6, 'r'],
        ['link', 'd', 'r'],
        ['link', 's1', 'r'],
        ['link', 's2', 'r'],
      ],
      [
        ['place', 'server', 8, 3, 's3'],
        ['link', 'lb', 's3'],
        ['link', 's3', 'd'],
        ['link', 's3', 'r'],
      ],
      [
        ['place', 'server', 8, 7, 's4'],
        ['link', 'lb', 's4'],
        ['link', 's4', 'd'],
        ['link', 's4', 'r'],
        ['upgrade', 's2'],
        ['upgrade', 'r'],
      ],
    ],
    tapes: ['s1 s2 s3 s4 > d r @ 11 5'],
  },
  'pretty-pictures': {
    answer:
      'Keep one original in object storage, and copies in a CDN near the people who look. An app server should not carry photos: it has better things to do.',
    why: [
      'Storage holds the files, and each region has its own CDN. A photo crosses the ocean once, for the first person who wants it. What a CDN cannot answer goes on to the load balancer.',
      'Photos have left the servers, but profiles and likes are still theirs. A second server shares them.',
      'With the photos out of the way, the database is the slow part. A cache takes most of its reads, and one server grows.',
    ],
    prebuilt: ['lb', 's1', 'd'],
    waves: [
      [
        ['place', 'cdn', 3, 4, 'cdn'],
        ['link', 'www', 'cdn'],
        ['link', 'cdn', 'lb'],
        ['place', 'storage', 5, 2, 'st'],
        ['link', 'cdn', 'st'],
        ['link', 's1', 'st'],
        ['place', 'cdn', 3, 8, 'asia'],
        ['link', 'www2', 'asia'],
        ['link', 'asia', 'st'],
        ['link', 'asia', 'lb'],
      ],
      [
        ['place', 'server', 9, 5, 's2'],
        ['link', 'lb', 's2'],
        ['link', 's2', 'd'],
        ['link', 's2', 'st'],
      ],
      [
        ['place', 'cache', 11, 4, 'c'],
        ['link', 's1', 'c'],
        ['link', 's2', 'c'],
        ['link', 'c', 'd'],
        ['upgrade', 's1'],
      ],
    ],
    tapes: ['s2 s1 > d st @ 10 2', 'asia cdn > st lb @ 4 4'],
  },
};
