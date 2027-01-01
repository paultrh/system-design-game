import type { Solution } from '../solution';

export const act4: Readonly<Record<string, Solution>> = {
  'quote-unquote': {
    answer:
      'A web firewall, on the only way in. It reads each request before your servers do, and stops those that carry orders for the database. The honest ones go on to the load balancer.',
    why: [
      'The firewall stands between the internet and the load balancer, so that nothing goes around it.',
      'A bigger firewall lets fewer attacks through, and each one that it misses is a breach.',
      'The firewall grows once more, because there are four times as many attacks now.',
    ],
    prebuilt: ['lb', 'a', 'd'],
    waves: [
      [
        ['place', 'waf', 4, 4, 'waf'],
        ['link', 'www', 'waf'],
        ['link', 'waf', 'lb'],
      ],
      [['upgrade', 'waf']],
      [['upgrade', 'waf']],
    ],
  },
  'script-kiddies': {
    answer:
      'The rate limiter. It only counts, so it can refuse a flood for next to nothing. The firewall reads each request, which takes longer, so it stands second and reads what is left.',
    why: [
      'The limiter goes in the gap before the firewall. The part that reads now has less to read.',
      'Nothing to add. This is the wave that the rate limiter was bought for: watch it turn the botnet away.',
      'The botnet is bigger, and 8% of a very large number is still a crowd. A bigger limiter lets fewer through, and the firewall has time to read the rest.',
    ],
    prebuilt: ['lb', 's1', 's2', 'd', 'waf'],
    waves: [
      [
        ['place', 'limiter', 3, 4, 'rl'],
        ['link', 'www', 'rl'],
        ['link', 'rl', 'waf'],
      ],
      [],
      [['upgrade', 'rl']],
    ],
  },
  'count-together': {
    answer:
      'Twenty times, unless they share one list. So the two limiters are linked: they count together, and when one falls, the other knows who has already been in.',
    why: [
      'A second limiter stands next to the first, linked to it and to the firewall.',
      'Nothing to add. One limiter dies in the middle of the flood, and the other goes on counting.',
      'A bigger flood, so both limiters grow: whichever one is left has to stop it alone.',
    ],
    prebuilt: ['rl', 'waf', 'lb', 'a', 'd'],
    waves: [
      [
        ['place', 'limiter', 4, 5, 'rl2'],
        ['link', 'rl', 'rl2'],
        ['link', 'rl2', 'waf'],
      ],
      [],
      [
        ['upgrade', 'rl'],
        ['upgrade', 'rl2'],
      ],
    ],
  },
  'side-door': {
    answer:
      'The same ones as an attack from anywhere else. Asia has its own CDN for files, but everything that the CDN passes on goes to the one rate limiter, then to the one firewall.',
    why: [
      'A CDN opens in Asia. It takes files from the storage, and sends the rest to the rate limiter. There is still a single way to your servers.',
      'Both guards grow, because they now stand at two doors.',
      'More bots, so the firewall grows again. And many more people who ask for their parcel, so the servers and the database grow too.',
    ],
    prebuilt: ['cdn', 'rl', 'waf', 'lb', 'a', 'd', 'files'],
    waves: [
      [
        ['place', 'cdn', 3, 8, 'asia'],
        ['link', 'www2', 'asia'],
        ['link', 'asia', 'files'],
        ['link', 'asia', 'rl'],
      ],
      [
        ['upgrade', 'rl'],
        ['upgrade', 'waf'],
      ],
      [
        ['upgrade', 'waf'],
        ['upgrade', 'a'],
        ['upgrade', 'd'],
      ],
    ],
  },
};
