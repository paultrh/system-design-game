import { localised } from '../shared/i18n';
import type { ComponentKind } from '../ops/types';

/** Where data can live, in the order in which the drawers open. */
export const DRAWERS = [
  'db',
  'keyval',
  'graph',
  'timeseries',
  'document',
  'index',
  'warehouse',
  'storage',
] as const satisfies readonly ComponentKind[];
export type Drawer = (typeof DRAWERS)[number];

/** What each drawer is best at, in a few words. */
export const GOOD_AT: Record<Drawer, string> = localised({
  db: 'rows that must agree',
  keyval: 'one item, by its key',
  graph: 'who is linked to whom',
  timeseries: 'numbers over time',
  document: 'things with odd shapes',
  index: 'words inside texts',
  warehouse: 'sums over everything',
  storage: 'big files',
});

/** Something that a product needs to keep. */
export interface Card {
  /** In a language of its own, so that a translation never changes the answer. */
  id: string;
  need: string;
  answer: Drawer;
  /** Another drawer that an interviewer would accept. */
  also?: Drawer;
  why: string;
}

export const CARDS: readonly Card[] = localised([
  {
    id: 'transfer',
    need: 'Move $50 from Ana to Bob. Both balances change, or neither does.',
    answer: 'db',
    why: 'Two rows must change together. That is a transaction, and SQL is at home there.',
  },
  {
    id: 'last-seat',
    need: 'Sell the last seat of a concert to exactly one person.',
    answer: 'db',
    also: 'keyval',
    why: 'A lock makes one of the two buyers lose. A key-value store that writes only if the seat is free works too.',
  },
  {
    id: 'invoices',
    need: 'Invoices, customers and products, with rules between them.',
    answer: 'db',
    why: 'Foreign keys refuse an invoice for a customer who does not exist.',
  },
  {
    id: 'new-shop',
    need: 'A new shop with 200 orders a day. Nobody knows yet what it will ask of its data.',
    answer: 'db',
    why: 'Small, and full of unknowns. SQL answers nearly any question. Split later, when it hurts.',
  },
  {
    id: 'stock',
    need: 'Stock that must never go below zero, even when a hundred people buy at once.',
    answer: 'db',
    why: 'The check and the change happen in one transaction, so nobody slips in between.',
  },
  {
    id: 'hotel',
    need: 'Hotel bookings: never the same room twice on one night.',
    answer: 'db',
    why: 'A constraint on room and night makes a double booking impossible, whatever the code does.',
  },
  {
    id: 'payroll',
    need: 'Payroll: who was paid what, joined with contracts and departments.',
    answer: 'db',
    why: 'Several tables, exact amounts, a modest size. Nothing here asks for anything special.',
  },
  {
    id: 'session',
    need: 'A login session, found by its token on every request.',
    answer: 'keyval',
    why: 'One small item, always by its key, very often. No other question is ever asked.',
  },
  {
    id: 'cart',
    need: 'Shopping carts, found by customer number. 100,000 updates a second.',
    answer: 'keyval',
    why: 'One key, one cart, huge volume. The keys spread over as many machines as you need.',
  },
  {
    id: 'short-link',
    need: 'The long address behind a short link. Billions of links.',
    answer: 'keyval',
    why: 'The short code is the key, and the address is the value. It is hard to be simpler.',
  },
  {
    id: 'one-time-code',
    need: 'Login codes sent by text message, gone after five minutes.',
    answer: 'keyval',
    why: 'Found by phone number, and most key-value stores can make an item expire by itself.',
  },
  {
    id: 'watch-position',
    need: 'Where each viewer stopped in each film, saved every few seconds.',
    answer: 'keyval',
    why: 'The key is viewer and film. Only the last value counts, so there is no history to keep.',
  },
  {
    id: 'api-quota',
    need: 'How many calls this customer has made in this minute.',
    answer: 'keyval',
    why: 'One counter per customer, changed at each call, and forgotten a minute later.',
  },
  {
    id: 'friends-of-friends',
    need: 'People you may know: the friends of your friends’ friends.',
    answer: 'graph',
    why: 'Three hops. In SQL each hop is another join over a bigger pile. A graph just walks.',
  },
  {
    id: 'fraud-ring',
    need: 'A ring of accounts that share cards, phones and addresses.',
    answer: 'graph',
    why: 'The links are the clue. A graph follows them from account to account, however long the chain.',
  },
  {
    id: 'shortest-chain',
    need: 'The shortest chain of colleagues between two people.',
    answer: 'graph',
    why: 'A shortest path is a question about links. Nobody knows in advance how many hops it takes.',
  },
  {
    id: 'what-breaks',
    need: 'If this service goes down, what breaks, and what breaks behind that?',
    answer: 'graph',
    why: 'Dependencies of dependencies, to any depth. That is a walk along the links.',
  },
  {
    id: 'flour',
    need: 'Trace a bad batch of flour through every mill, bakery and shop.',
    answer: 'graph',
    why: 'Each step leads to several others. A graph follows them all without joining whole tables.',
  },
  {
    id: 'nested-groups',
    need: 'May she open this file, through groups inside groups inside groups?',
    answer: 'graph',
    also: 'db',
    why: 'Membership at any depth is a path. Google keeps the pairs in a database, with a service that walks them.',
  },
  {
    id: 'fridges',
    need: 'The temperature of 10,000 fridges, every ten seconds.',
    answer: 'timeseries',
    why: 'Endless small measurements that never change. They arrive in order, and are read by period.',
  },
  {
    id: 'cpu-chart',
    need: 'A chart of the load of each server over the last 24 hours.',
    answer: 'timeseries',
    why: 'Neighbours in time are stored next to each other, so a day is one short read.',
  },
  {
    id: 'power-meters',
    need: 'The power that each home uses by the minute, shown as hourly averages.',
    answer: 'timeseries',
    why: 'Averages by period are what it does best, and it can work them out in advance.',
  },
  {
    id: 'heart-rate',
    need: 'The heart rate of a million runners, one point a second, drawn for any ten minutes.',
    answer: 'timeseries',
    why: 'A value with a time, written once, read as a range from start to finish.',
  },
  {
    id: 'share-price',
    need: 'Every change in the price of a share, and its average over five minutes.',
    answer: 'timeseries',
    why: 'Windows of time over a stream of numbers: this is the classic case.',
  },
  {
    id: 'thin-out',
    need: 'Keep every reading for a week, then only one average per hour.',
    answer: 'timeseries',
    why: 'Old points are thinned out by a rule, and whole days are dropped at once.',
  },
  {
    id: 'catalogue',
    need: 'Products where a shoe has a size and a laptop has a processor.',
    answer: 'document',
    also: 'db',
    why: 'Each product keeps its own fields in one document. A JSON column in SQL is a fair answer too.',
  },
  {
    id: 'custom-forms',
    need: 'Forms that each customer designs, with fields of their own.',
    answer: 'document',
    also: 'db',
    why: 'Nobody knows the columns in advance. A document takes any shape, and so does a JSON column.',
  },
  {
    id: 'magazine',
    need: 'Magazine articles made of blocks, quotes and pictures, opened whole, and listed by author.',
    answer: 'document',
    also: 'db',
    why: 'Read together, stored together, and any field can have an index. A JSON column does it as well.',
  },
  {
    id: 'device-settings',
    need: 'Settings of many kinds of devices, each with other options, listed by model.',
    answer: 'document',
    also: 'db',
    why: 'Odd shapes, but you look inside them, so a key is not enough. A JSON column in SQL does it too.',
  },
  {
    id: 'lemon',
    need: 'Recipes with “lemon”, even for somebody who types “lemmon”.',
    answer: 'index',
    why: 'An inverted index knows which texts hold a word, and forgives a typing mistake.',
  },
  {
    id: 'tickets',
    need: 'One word in two million support tickets, best match first.',
    answer: 'index',
    why: 'Finding words and ranking the results is its whole job.',
  },
  {
    id: 'town-names',
    need: 'Suggest towns while somebody is still typing.',
    answer: 'index',
    why: 'It knows the beginnings of words too, and answers between two keystrokes.',
  },
  {
    id: 'log-lines',
    need: 'All the log lines of 500 servers that contain “timeout”.',
    answer: 'index',
    why: 'A word inside a lot of text. The first word of an error is a poor key.',
  },
  {
    id: 'quiet-flat',
    need: 'Flats described as “quiet”, with a “balcony”, closest match first.',
    answer: 'index',
    why: 'Words in a description, and a ranking. LIKE in SQL would read every flat.',
  },
  {
    id: 'revenue',
    need: 'Revenue by country and month, over five years and two billion orders.',
    answer: 'warehouse',
    why: 'It reads three columns of every row, and leaves the rest alone. Columns are stored apart.',
  },
  {
    id: 'ad-clicks',
    need: 'Which ads led to sales? Two billion clicks, asked once a night.',
    answer: 'warehouse',
    why: 'A huge scan that nobody waits for. Keep it far from the database that takes the orders.',
  },
  {
    id: 'basket',
    need: 'The average basket by age group, over 400 million orders.',
    answer: 'warehouse',
    why: 'A sum over everything. A row database would read whole orders to use one number of each.',
  },
  {
    id: 'quarters',
    need: 'This quarter against the last one, for each product in 10,000 shops.',
    answer: 'warehouse',
    why: 'Analysts group and compare whole tables. That is what columns are for.',
  },
  {
    id: 'photos',
    need: 'Holiday photos, 4 MB each, kept for ever.',
    answer: 'storage',
    why: 'Big, never changed, opened by name. In a database they would only make backups slow.',
  },
  {
    id: 'film',
    need: 'A film in five sizes, ready for a CDN.',
    answer: 'storage',
    why: 'Files for the edge to fetch. The database only keeps their names.',
  },
  {
    id: 'backups',
    need: 'Last night’s backup of every database.',
    answer: 'storage',
    why: 'Large files that you hope never to read. Cheap and durable is all that counts.',
  },
  {
    id: 'calls',
    need: 'The sound of every support call, in case somebody asks.',
    answer: 'storage',
    why: 'Files again. Keep who called and when in a database, with a link to the sound.',
  },
]);
