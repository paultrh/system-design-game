import { localised } from '../shared/i18n';
import type { ComponentKind } from './types';

/**
 * How a cloud provider builds a component. The cards draw it, and the board draws its live machines
 * under the hood, so the two always agree. These are scale models: a real one has many more machines,
 * often in three zones.
 */
export interface Inside {
  /** From the left to the right, in the order that a request meets them. */
  columns: readonly (readonly Box[])[];
  /** `'you > a b'`: who calls whom. */
  wires: readonly string[];
  /** `'a > b'`: the same data, kept twice. */
  copies?: readonly string[];
  /** The way of a request. */
  works: string;
  /** When one of the machines dies. */
  fails: string;
  /** What no provider does for you. */
  yours: string;
  /** The way of a request, step by step, for a part that is earned by knowing what it does. */
  steps?: readonly string[];
  /** What else an interviewer may ask about it. */
  details?: readonly { name: string; text: string }[];
}

export interface Box {
  id: string;
  look: ComponentKind;
  label: string;
  /** Yours, or your users': the provider does not run it. */
  outside?: true;
  /** Drawn on the board, under the hood. One that waits takes no requests. */
  live?: 'serves' | 'waits';
}

/** What a provider sells. The other components are your own work, or are made of these. */
export const INSIDES: Partial<Record<ComponentKind, Inside>> = localised({
  cdn: {
    columns: [
      [{ id: 'users', look: 'internet', label: 'Users in one city', outside: true }],
      [
        { id: 'one', look: 'cdn', label: 'Edge server 1', live: 'serves' },
        { id: 'two', look: 'cdn', label: 'Edge server 2', live: 'serves' },
      ],
      [{ id: 'origin', look: 'storage', label: 'Your origin', outside: true }],
    ],
    wires: ['users > one two', 'one two > origin'],
    works:
      'The network leads people to edge servers close to them. One answers from its own copy, or fetches the file from your origin and keeps it for the next person.',
    fails:
      'Its neighbours share the visitors. If a whole city is lost, people are sent to the next one.',
    yours: 'Say how long a copy may live, and clear it when a file has to change at once.',
  },
  limiter: {
    columns: [
      [{ id: 'users', look: 'internet', label: 'Your users', outside: true }],
      [
        { id: 'one', look: 'limiter', label: 'Machine 1', live: 'serves' },
        { id: 'two', look: 'limiter', label: 'Machine 2', live: 'serves' },
      ],
      [
        { id: 'counters', look: 'cache', label: 'Shared counters' },
        { id: 'servers', look: 'server', label: 'Your servers', outside: true },
      ],
    ],
    wires: ['users > one two', 'one > counters servers', 'two > counters servers'],
    works:
      'Both machines count in the same place, or a visitor could ask twice as much. Under the limit, the request goes on. Over it, the answer is 429 at once.',
    fails:
      'The other one goes on with the same counters. If the counters are lost, it is common to let everybody in rather than nobody.',
    yours: 'Choose the limit, and tell honest clients what it is.',
  },
  waf: {
    columns: [
      [{ id: 'users', look: 'internet', label: 'Your users', outside: true }],
      [
        { id: 'one', look: 'waf', label: 'Machine 1', live: 'serves' },
        { id: 'two', look: 'waf', label: 'Machine 2', live: 'serves' },
      ],
      [
        { id: 'rules', look: 'index', label: 'Attack patterns' },
        { id: 'servers', look: 'server', label: 'Your servers', outside: true },
      ],
    ],
    wires: ['users > one two', 'one > rules servers', 'two > rules servers'],
    works:
      'Each machine keeps the list of attack patterns in memory, and compares every request with it. A match is refused with a 403.',
    fails: 'It remembers nothing about your visitors, so any other machine can take over.',
    yours:
      'Try a new rule in counting mode first: it shows which honest requests it would have stopped.',
  },
  lb: {
    columns: [
      [{ id: 'users', look: 'internet', label: 'Your users', outside: true }],
      [
        { id: 'one', look: 'lb', label: 'Balancer 1', live: 'serves' },
        { id: 'two', look: 'lb', label: 'Balancer 2', live: 'serves' },
      ],
      [
        { id: 'first', look: 'server', label: 'Your server 1', outside: true },
        { id: 'second', look: 'server', label: 'Your server 2', outside: true },
      ],
    ],
    wires: ['users > one two', 'one > first second', 'two > first second'],
    works:
      'One name leads to several balancers, in different buildings. Each of them checks your servers every few seconds, and picks one that is healthy.',
    fails:
      'The name stops leading to it, and the provider starts another. The others carry on meanwhile.',
    yours: 'Say how to tell that a server is healthy, and run enough of them.',
    steps: [
      'A visitor connects to the address of the load balancer, and never sees your servers.',
      'It keeps a list of healthy servers. It checks each one every few seconds, and a dead one leaves the list.',
      'It picks one of them: the next in turn, or the least busy.',
      'The server answers, and the answer goes back through it to the visitor.',
    ],
    details: [
      {
        name: 'How it picks',
        text: 'Round robin takes each server in turn. Least connections takes the one with the fewest requests open, as in this game. A hash of the address sends the same visitor to the same server every time.',
      },
      {
        name: 'Layer 4 or 7',
        text: 'At layer 4 it sees only addresses and ports, which is fast. At layer 7 it reads the request, so it can send /api to one group of servers and /images to another.',
      },
      {
        name: 'HTTPS',
        text: 'It can decrypt the traffic itself. The certificates are then in one place, and not on every server.',
      },
      {
        name: 'Sticky sessions',
        text: 'It can keep a visitor on the server that remembers them. It is better to keep sessions in a shared store, so that any server will do.',
      },
      {
        name: 'Never alone',
        text: 'A single one would close the whole site when it dies. So one works while another waits to take over its address, or several work at once.',
      },
    ],
  },
  server: {
    columns: [
      [
        { id: 'yours', look: 'server', label: 'Your machine', outside: true },
        { id: 'other', look: 'server', label: 'Someone else’s', outside: true },
      ],
      [{ id: 'host', look: 'shard', label: 'Physical server' }],
      [
        { id: 'disk', look: 'storage', label: 'Network disk' },
        { id: 'copy', look: 'storage', label: 'Its copy' },
      ],
    ],
    wires: ['yours other > host', 'host > disk'],
    copies: ['disk > copy'],
    works:
      'You rent a virtual machine: a slice of a physical server, kept apart from its neighbours by a hypervisor. Its disk is usually elsewhere on the network, with a copy.',
    fails:
      'Your machine stops with its physical server. It can start again on another one with the same disk, but whatever was in memory is gone.',
    yours: 'All that runs inside, its updates, and a second machine for the day this one stops.',
  },
  asg: {
    columns: [
      [{ id: 'load', look: 'monitor', label: 'Load figures' }],
      [{ id: 'controller', look: 'asg', label: 'Controller' }],
      [
        { id: 'one', look: 'server', label: 'Server 1', outside: true },
        { id: 'two', look: 'server', label: 'Server 2', outside: true },
        { id: 'next', look: 'server', label: 'Starting up', outside: true },
      ],
    ],
    wires: ['load > controller', 'controller > one two next'],
    works:
      'Requests do not pass through the controller. It compares the load with your target, and starts or stops servers made from one image.',
    fails:
      'The server fails its health check. The controller removes it and starts a new one, which needs time to boot.',
    yours: 'Keep nothing on these servers that you cannot lose: any of them may be stopped.',
  },
  manageddb: {
    columns: [
      [{ id: 'servers', look: 'server', label: 'Your servers', outside: true }],
      [
        { id: 'active', look: 'db', label: 'Active', live: 'serves' },
        { id: 'standby', look: 'db', label: 'Standby', live: 'waits' },
      ],
      [{ id: 'backups', look: 'storage', label: 'Backups' }],
    ],
    wires: ['servers > active', 'standby > backups'],
    copies: ['active > standby'],
    works:
      'Your servers know one name, which leads to the active database. A write is confirmed once the standby, in another building, has it too.',
    fails:
      'The name now leads to the standby, within a minute or two. Nothing that was confirmed is lost, but open connections are cut.',
    yours:
      'Connect again after a cut, write fast queries, and try to restore a backup now and then.',
  },
  managedcache: {
    columns: [
      [{ id: 'servers', look: 'server', label: 'Your servers', outside: true }],
      [
        { id: 'primary', look: 'cache', label: 'Primary', live: 'serves' },
        { id: 'copy', look: 'cache', label: 'Its copy', live: 'waits' },
      ],
    ],
    wires: ['servers > primary'],
    copies: ['primary > copy'],
    works:
      'Everything is in memory. Writes go to the primary, which passes them on to the copy a moment later. It can take over at any time.',
    fails:
      'The copy becomes the primary. The last writes may be lost, which is fine for a cache: the truth is in the database.',
    yours: 'Choose what to keep and for how long, and survive the day when the cache is empty.',
  },
  replica: {
    columns: [
      [{ id: 'primary', look: 'db', label: 'Primary' }],
      [{ id: 'changes', look: 'log', label: 'List of changes' }],
      [
        { id: 'one', look: 'replica', label: 'Replica 1' },
        { id: 'two', look: 'replica', label: 'Replica 2' },
      ],
    ],
    wires: ['primary > changes', 'changes > one two'],
    works:
      'The primary writes each change in a list. A replica reads the list and repeats the changes a moment later, or much later when it cannot keep up.',
    fails:
      'The provider builds a new replica from a copy of the primary, then lets it catch up. Reads need another place to go meanwhile.',
    yours: 'Send it only the reads that may be slightly old, and watch how far behind it is.',
  },
  storage: {
    columns: [
      [{ id: 'servers', look: 'server', label: 'Your servers', outside: true }],
      [{ id: 'door', look: 'lb', label: 'Front door' }],
      [
        { id: 'index', look: 'keyval', label: 'Index of files' },
        { id: 'one', look: 'storage', label: 'Disks 1', live: 'serves' },
        { id: 'two', look: 'storage', label: 'Disks 2', live: 'serves' },
        { id: 'three', look: 'storage', label: 'Disks 3', live: 'serves' },
      ],
    ],
    wires: ['servers > door', 'door > index one two three'],
    copies: ['one > two', 'two > three'],
    works:
      'The front door checks who you are, and asks the index where the file is. The file itself is in pieces, on many disks in several buildings.',
    fails:
      'Disks die every day. There are spare pieces, so the file can still be read, and the missing ones are made again on other disks.',
    yours: 'Decide who may read each file. A copy does not protect you from your own mistakes.',
  },
  queue: {
    columns: [
      [{ id: 'servers', look: 'server', label: 'Your servers', outside: true }],
      [
        { id: 'one', look: 'queue', label: 'Machine 1', live: 'serves' },
        { id: 'two', look: 'queue', label: 'Machine 2', live: 'serves' },
        { id: 'three', look: 'queue', label: 'Machine 3', live: 'serves' },
      ],
      [{ id: 'workers', look: 'worker', label: 'Your workers', outside: true }],
    ],
    wires: ['servers > one two three', 'one two three > workers'],
    copies: ['one > two', 'two > three'],
    works:
      'A message is on several machines before you hear “accepted”. When a worker takes it, it is only hidden, until the worker says that the job is done.',
    fails:
      'Other machines have the same messages. And if a worker dies, its message comes back after a while, for another worker.',
    yours: 'Write workers that can do the same job twice without harm, because it will happen.',
  },
  log: {
    columns: [
      [{ id: 'servers', look: 'server', label: 'Your servers', outside: true }],
      [
        { id: 'one', look: 'log', label: 'Partition 1', live: 'serves' },
        { id: 'two', look: 'log', label: 'Partition 2', live: 'serves' },
        { id: 'three', look: 'log', label: 'Partition 3', live: 'serves' },
      ],
      [{ id: 'readers', look: 'worker', label: 'Your readers', outside: true }],
    ],
    wires: ['servers > one two three', 'one two three > readers'],
    copies: ['one > two', 'two > three'],
    works:
      'The key of an event chooses its partition: a file that only grows, so its order never changes. Each machine leads one partition, and keeps copies of others.',
    fails:
      'A machine that has a copy leads the partition from then on. Readers continue from their bookmarks.',
    yours: 'Choose the key. Only events with the same key are sure to stay in order.',
  },
  functions: {
    columns: [
      [{ id: 'queue', look: 'queue', label: 'Your queue', outside: true }],
      [{ id: 'dispatcher', look: 'asg', label: 'Dispatcher' }],
      [
        { id: 'one', look: 'worker', label: 'Machine 1', live: 'serves' },
        { id: 'two', look: 'worker', label: 'Machine 2', live: 'serves' },
        { id: 'next', look: 'worker', label: 'Starting up' },
      ],
    ],
    wires: ['queue > dispatcher', 'dispatcher > one two next'],
    works:
      'The dispatcher takes jobs from the queue and hands them to tiny machines that hold your code. It starts more when the queue grows, and stops them when it is empty.',
    fails: 'Nobody confirmed the job, so it goes back to the queue and another machine does it.',
    yours: 'Write code that starts fast, finishes within the time limit, and may run twice.',
  },
  transcoder: {
    columns: [
      [{ id: 'raw', look: 'storage', label: 'Raw video', outside: true }],
      [{ id: 'splitter', look: 'shard', label: 'Splitter' }],
      [
        { id: 'one', look: 'transcoder', label: 'Encoder 1' },
        { id: 'two', look: 'transcoder', label: 'Encoder 2' },
        { id: 'three', look: 'transcoder', label: 'Encoder 3' },
      ],
    ],
    wires: ['raw > splitter', 'splitter > one two three'],
    works:
      'The video is cut into short pieces, and many encoders work on them at once. Then the pieces are put back together and stored.',
    fails:
      'Only its piece is lost. Another encoder can do that one again, instead of the whole film.',
    yours: 'Choose the sizes and formats: each of them is paid for, and stored.',
  },
  gateway: {
    columns: [
      [{ id: 'users', look: 'internet', label: 'Your users', outside: true }],
      [
        { id: 'one', look: 'gateway', label: 'Gateway 1' },
        { id: 'two', look: 'gateway', label: 'Gateway 2' },
      ],
      [{ id: 'servers', look: 'server', label: 'Your servers', outside: true }],
    ],
    wires: ['users > one two', 'one two > servers'],
    works:
      'Each user keeps a connection open with one gateway. Your servers write down which connection is whose, and look there to send somebody a message.',
    fails: 'Its connections are cut. The apps connect again, and reach another gateway.',
    yours:
      'Keep that table up to date. Make the app connect again by itself, not all at the same second, and fetch what it missed.',
  },
  index: {
    columns: [
      [{ id: 'servers', look: 'server', label: 'Your servers', outside: true }],
      [{ id: 'coordinator', look: 'lb', label: 'Coordinator' }],
      [
        { id: 'one', look: 'index', label: 'Part 1' },
        { id: 'first', look: 'index', label: 'Copy of part 1' },
        { id: 'two', look: 'index', label: 'Part 2' },
        { id: 'second', look: 'index', label: 'Copy of part 2' },
      ],
    ],
    wires: ['servers > coordinator', 'coordinator > one first two second'],
    copies: ['one > first', 'two > second'],
    works:
      'No machine holds the whole index. The coordinator asks one copy of each part for its best results, then merges the lists.',
    fails: 'The coordinator asks the copy instead, and a new copy is made on another machine.',
    yours: 'Choose which words to index, and in how many parts.',
  },
  keyval: {
    columns: [
      [{ id: 'servers', look: 'server', label: 'Your servers', outside: true }],
      [{ id: 'router', look: 'lb', label: 'Router' }],
      [
        { id: 'one', look: 'keyval', label: 'Machine 1', live: 'serves' },
        { id: 'two', look: 'keyval', label: 'Machine 2', live: 'serves' },
        { id: 'three', look: 'keyval', label: 'Machine 3', live: 'serves' },
      ],
    ],
    wires: ['servers > router', 'router > one two three'],
    copies: ['one > two', 'two > three'],
    works:
      'The router turns the key into a number, which tells the machines that hold the item. A write is confirmed once most of its copies have it.',
    fails: 'The other copies answer for its keys, while the provider makes a new one.',
    yours: 'Choose a key that spreads the work: one very popular key still lands on few machines.',
  },
  warehouse: {
    columns: [
      [{ id: 'question', look: 'server', label: 'Your question', outside: true }],
      [
        { id: 'one', look: 'warehouse', label: 'Reader 1' },
        { id: 'two', look: 'warehouse', label: 'Reader 2' },
        { id: 'three', look: 'warehouse', label: 'Reader 3' },
      ],
      [
        { id: 'prices', look: 'storage', label: 'Column of prices' },
        { id: 'dates', look: 'storage', label: 'Column of dates' },
      ],
    ],
    wires: ['question > one two three', 'one two three > prices dates'],
    works:
      'Many readers share the question. Each reads its piece of the columns that matter, from shared storage, and the partial sums are added up.',
    fails: 'Another reader does its piece again. Readers own no data, so nothing is lost.',
    yours: 'Sort the data by date, for example, so that a question can skip most of it.',
  },
  document: {
    columns: [
      [{ id: 'servers', look: 'server', label: 'Your servers', outside: true }],
      [{ id: 'router', look: 'lb', label: 'Router' }],
      [
        { id: 'one', look: 'document', label: 'Documents A–M' },
        { id: 'first', look: 'document', label: 'Copy of A–M' },
        { id: 'two', look: 'document', label: 'Documents N–Z' },
        { id: 'second', look: 'document', label: 'Copy of N–Z' },
      ],
    ],
    wires: ['servers > router', 'router > one first two second'],
    copies: ['one > first', 'two > second'],
    works:
      'Each document lives on one part, with all its fields. The router finds the part by the key, and an index on a field helps to find documents in other ways.',
    fails: 'A copy of that part takes over, and a new copy is made on another machine.',
    yours: 'Choose what goes in one document. What is read together should be saved together.',
  },
  graph: {
    columns: [
      [{ id: 'servers', look: 'server', label: 'Your servers', outside: true }],
      [
        { id: 'one', look: 'graph', label: 'Reader 1' },
        { id: 'two', look: 'graph', label: 'Reader 2' },
      ],
      [
        { id: 'people', look: 'storage', label: 'People' },
        { id: 'links', look: 'storage', label: 'Their links' },
      ],
    ],
    wires: ['servers > one two', 'one two > people links'],
    works:
      'It finds one person with an index, once. From there it follows links, which lead straight to the next person, so the size of the whole graph hardly matters.',
    fails: 'Another reader answers. What it had in memory must be read again, so it starts slowly.',
    yours: 'Limit how far a question may go. People with a million friends make every step dear.',
  },
  timeseries: {
    columns: [
      [{ id: 'servers', look: 'server', label: 'Your servers', outside: true }],
      [{ id: 'recent', look: 'cache', label: 'Last two hours' }],
      [
        { id: 'today', look: 'timeseries', label: 'Today' },
        { id: 'week', look: 'timeseries', label: 'Last week' },
        { id: 'year', look: 'timeseries', label: 'Hourly averages' },
      ],
    ],
    wires: ['servers > recent', 'recent > today week year'],
    works:
      'New measurements go to memory and to a journal, then to disk in blocks of time. A chart opens only the blocks that it needs, and one block compresses to a tenth.',
    fails: 'It reads its journal again when it starts. Only a second machine can answer meanwhile.',
    yours:
      'Say how long to keep each measurement. Do not mark them with labels that never repeat: each new label starts a series of its own.',
  },
  monitor: {
    columns: [
      [{ id: 'servers', look: 'server', label: 'Your servers', outside: true }],
      [
        { id: 'one', look: 'monitor', label: 'Collector 1' },
        { id: 'two', look: 'monitor', label: 'Collector 2' },
      ],
      [
        { id: 'history', look: 'warehouse', label: 'Figures by time' },
        { id: 'alerts', look: 'waf', label: 'Alert rules' },
      ],
    ],
    wires: ['servers > one two', 'one > history alerts', 'two > history alerts'],
    works:
      'Your servers send figures every few seconds. They are kept in order of time, and rules compare them with your limits.',
    fails:
      'The other collector goes on. All of it runs apart from your servers, so that an outage does not blind you.',
    yours: 'Choose the few alerts that are worth waking somebody for.',
  },
} satisfies Partial<Record<ComponentKind, Inside>>);

/** What requests can meet under the hood: the machines, and not what stands behind them. */
export const machinesOf = (kind: ComponentKind): readonly Box[] =>
  INSIDES[kind]?.columns.flat().filter(({ live }) => live) ?? [];
