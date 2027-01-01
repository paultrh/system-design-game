# Components

<!-- Made by `npm run docs` from src/core/ops/components.ts. Edit that file, not this one. -->

Every component of the game. The names in `code` are those to use in a [diagram](../AGENTS.md#draw-an-architecture), in
a stage and in the source. A link goes from the one that asks to the one that answers, and the lists
below are the links that the game allows. Real systems have a few more.

## `internet`: Internet

Where your users (and attackers) come from. DNS turns your domain into an address. It can return several, but clients cache the answer and keep using a dead one, so one resilient entry point is the usual choice. The game allows exactly one per region.

- Calls: `cdn`, `limiter`, `waf`, `lb`, `server`, `asg`, `gateway`
- In real life: DNS (Route 53, Cloudflare DNS)

## `cdn`: CDN

Serves static files and video from the edge. Copies of your files live in hundreds of cities near your users. Hits never touch your infrastructure, and never cross an ocean. Put it at the front door: what it cannot answer, it forwards to your origin. On a board with several regions, a CDN serves the region it stands in, so give each one its own.

- For: files
- Calls: `limiter`, `waf`, `lb`, `server`, `asg`, `storage`, `gateway`
- Called by: `internet`
- Your cloud provider looks after it
- In the campaign, for rent once you have won “Pretty Pictures”
- In real life: Cloudflare, Fastly, CloudFront
- Taught by the level “Pretty Pictures”

## `limiter`: Rate limiter

Turns away clients that ask too much. Counting requests per client and refusing the excess is cheap, while serving junk is not. It works when each client is greedy. A botnet of a million polite clients also needs filtering at the edge, by a provider with more bandwidth than the attacker.

- For: attacks
- Calls: `waf`, `lb`, `server`, `asg`, `gateway`
- Called by: `internet`, `cdn`, `waf`
- Runs in every zone of a region
- Your cloud provider looks after it
- In the campaign, for rent once you have won “Two Bouncers, One List”
- In real life: API gateways, Envoy, token buckets in Redis
- Taught by the level “Script Kiddies”

## `waf`: Web firewall

Inspects requests and stops injections. A web application firewall reads each request and drops known attack patterns such as SQL injection. It is a safety net, not an excuse: parameterised queries remain the real fix.

- For: attacks
- Calls: `limiter`, `lb`, `server`, `asg`, `gateway`
- Called by: `internet`, `cdn`, `limiter`
- Runs in every zone of a region
- Your cloud provider looks after it
- In the campaign, for rent once you have won “Quote, Semicolon”
- In real life: Cloudflare WAF, AWS WAF, ModSecurity
- Taught by the level “Quote, Semicolon”

## `lb`: Load balancer

Spreads requests over healthy servers. One address in front, many servers behind. It sends each request to the least busy healthy server and skips dead ones, which gives you capacity and fault tolerance at once.

- Calls: `server`, `asg`, `gateway`
- Called by: `internet`, `cdn`, `limiter`, `waf`
- Runs in every zone of a region
- Your cloud provider looks after it
- In the campaign, for rent once you have won “Hug of Death”
- In real life: NGINX, HAProxy, AWS ALB
- Taught by the level “Hug of Death”

## `server`: App server

Runs your code. Holds a slot while it waits on others. A server handles a limited number of requests at once. While it waits for a slow database, that slot is still taken, so a slow dependency makes the server look overloaded too.

- Calls: `cache`, `managedcache`, `db`, `manageddb`, `replica`, `shard`, `storage`, `queue`, `log`, `transcoder`, `feeds`, `index`, `keyval`, `warehouse`, `document`, `graph`, `timeseries`
- Called by: `internet`, `cdn`, `limiter`, `waf`, `lb`
- Goes down with its availability zone, so a design needs one in each
- Can evolve into: `asg`
- In real life: EC2, a VM running Node, Rails, Django, Go…
- Taught by the level “Hello, World”

## `asg`: Autoscaling group

Adds and removes identical servers as load changes. Horizontal scaling on autopilot. It only works if servers are stateless, and it reacts with a delay: new instances need time to boot, so a sudden spike still hurts. Its servers are spread over the zones: when one goes dark, half of them are gone, and the rest must carry everybody until new ones have started. A group of one server is still one server.

- Calls: `cache`, `managedcache`, `db`, `manageddb`, `replica`, `shard`, `storage`, `queue`, `log`, `transcoder`, `feeds`, `index`, `keyval`, `warehouse`, `document`, `graph`, `timeseries`
- Called by: `internet`, `cdn`, `limiter`, `waf`, `lb`
- Runs in every zone of a region
- In real life: AWS Auto Scaling, Kubernetes HPA
- Taught by the level “Surge Pricing”

## `cache`: Cache

Answers repeated reads from memory. Starts cold. Most reads ask for the same few things. Keeping them in memory answers in under a millisecond and spares the database. A cold cache helps nobody: it warms up as misses fill it.

- For: reads
- Calls: `db`, `manageddb`, `replica`, `shard`
- Called by: `server`, `asg`
- Goes down with its availability zone, so a design needs one in each
- Can evolve into: `managedcache`
- In real life: Redis, Memcached
- Taught by the level “The Same Ten Articles”

## `managedcache`: Managed cache

A cache and its copy, run by your provider. Two caches in two zones, sold as one. The copy follows the primary, so when the primary dies, the memory is still warm and the database hardly notices. The very last entries may be missing, which is fine for a cache: the truth is in the database.

- For: reads
- Calls: `db`, `manageddb`, `replica`, `shard`
- Called by: `server`, `asg`
- Runs in every zone of a region
- Your cloud provider looks after it
- In the campaign, for rent once you have won “The Whole World Follows Her”
- In real life: Amazon ElastiCache with replicas, Google Cloud Memorystore
- Taught by the level “The Whole World Follows Her”

## `db`: Database

The source of truth. Often the first thing to break. You can clone servers freely because they hold no state. The primary database holds all of it, so writes cannot simply be spread around. Protect it: cache reads, queue writes, replicate, and only then shard.

- Calls: `replica`, `index`, `graph`
- Called by: `server`, `asg`, `cache`, `managedcache`, `shard`, `worker`, `functions`, `gateway`
- Goes down with its availability zone, so a design needs one in each
- Can evolve into: `manageddb`
- In real life: PostgreSQL, MySQL
- Taught by the level “Hello, World”

## `manageddb`: Managed database

A database and its standby, run by your provider. Two databases in two zones, sold as one. Each write reaches both before it is confirmed, so it takes a little longer and nothing confirmed is lost. When the active one dies, the provider moves everybody to the standby. That takes a minute or two in real life, and nobody has to wake up. The standby answers no reads: for those, add replicas.

- Calls: `replica`, `index`, `graph`
- Called by: `server`, `asg`, `cache`, `managedcache`, `shard`, `worker`, `functions`, `gateway`
- Runs in every zone of a region
- Your cloud provider looks after it
- In the campaign, for rent once you have won “Who Wakes Up?”
- In real life: Amazon RDS Multi-AZ, Google Cloud SQL with high availability
- Taught by the level “Who Wakes Up?”

## `replica`: Read replica

A live copy: serves reads, takes over if the primary dies. The primary streams its changes to replicas. They share the read load, and one can be promoted if the primary fails. Every write still goes through the primary, so replicas never fix a write bottleneck.

- For: reads
- Called by: `server`, `asg`, `cache`, `managedcache`, `db`, `manageddb`, `worker`, `functions`
- Goes down with its availability zone, so a design needs one in each
- In real life: PostgreSQL streaming replication, MySQL replicas
- Taught by the level “Lights Out”

## `shard`: Shard router

Splits data across several primaries by key. When one primary cannot absorb your writes, split the data: a hash of the user id decides which database owns each user. Each shard takes its share of writes. The price is complexity: a dead shard takes its users down with it, unless it has a replica of its own.

- For: writes
- Calls: `db`, `manageddb`
- Called by: `server`, `asg`, `cache`, `managedcache`, `worker`, `functions`, `gateway`
- Runs in every zone of a region
- In real life: Vitess, Citus, MongoDB mongos
- Taught by the level “Shard Happens”

## `storage`: Object storage

Cheap, endless home for files. Not a database. Files do not belong in a database or on a server disk. Object storage is cheap, durable and practically unlimited, but it is slower than memory, so it pairs with a CDN.

- For: files
- Called by: `cdn`, `server`, `asg`, `worker`, `functions`, `transcoder`
- Runs in every zone of a region
- Your cloud provider looks after it
- In the campaign, for rent once you have won “Processing… 3%”
- In real life: Amazon S3, Google Cloud Storage
- Taught by the level “Pretty Pictures”

## `queue`: Message queue

Says “accepted” now, lets workers do it later. The user does not need the email sent or the video converted before the page answers. Park the work in a queue: spikes become a longer line instead of an outage, and failed jobs are retried.

- For: writes
- Calls: `worker`, `functions`, `transcoder`
- Called by: `server`, `asg`, `gateway`
- Runs in every zone of a region
- Your cloud provider looks after it
- In the campaign, for rent once you have won “Ana Is Typing…”
- In real life: RabbitMQ, SQS
- Taught by the level “Black Friday”

## `log`: Event log

Keeps every event, for as many readers as you like. A queue hands each job to one worker, then forgets it. A log keeps events in order, and every reader follows along at its own pace with a bookmark of its own. One team stores orders, another counts them, and neither waits for the other. When a reader comes back after a failure, it continues where it stopped.

- For: writes
- Calls: `worker`, `functions`
- Called by: `server`, `asg`
- Runs in every zone of a region
- Your cloud provider looks after it
- In the campaign, for rent once you have won “The Boss Wants a Chart”
- In real life: Kafka, Amazon Kinesis, Pulsar
- Taught by the level “The Boss Wants a Chart”

## `worker`: Worker

Drains the queue at its own steady pace. Workers pull jobs only when they have room, so they can never be flooded. Fewer workers mean a longer queue, not more errors.

- For: writes
- Calls: `db`, `manageddb`, `replica`, `shard`, `storage`, `feeds`, `warehouse`, `timeseries`
- Called by: `queue`, `log`
- Goes down with its availability zone, so a design needs one in each
- Can evolve into: `functions`
- In real life: Sidekiq, Celery, a Lambda on SQS
- Taught by the level “Black Friday”

## `functions`: Functions

Workers that the provider starts when jobs arrive. You hand over the code, and the provider runs as many copies as the queue needs, in both zones. When nothing waits, almost nothing runs. New copies need a moment to start, and too many at once can drown the database behind them, so there is always a limit.

- For: writes
- Calls: `db`, `manageddb`, `replica`, `shard`, `storage`, `feeds`, `warehouse`, `timeseries`
- Called by: `queue`, `log`
- Runs in every zone of a region
- Your cloud provider looks after it
- In the campaign, for rent once you have won “Everyone You Follow”
- In real life: AWS Lambda, Google Cloud Functions, Azure Functions
- Taught by the level “Everyone You Follow”

## `transcoder`: Transcoder

Converts raw video into every format. Slow and hot. Each upload is re-encoded into several resolutions and cut into segments. It takes far longer than a user will wait, so it must run in the background on specialised machines.

- For: writes
- Calls: `storage`
- Called by: `server`, `asg`, `queue`
- Goes down with its availability zone, so a design needs one in each
- In real life: FFmpeg fleets, AWS MediaConvert, YouTube’s VCU chips
- Taught by the level “Processing… 3%”

## `gateway`: Connection gateway

Keeps thousands of quiet connections open at once. A web page asks and leaves. A chat app stays, so the server can push messages to it. An app server built to work hard on a few requests runs out of slots; a gateway does almost nothing per connection and holds a great many. It remembers who is connected, so losing one means its users must reconnect elsewhere.

- For: live
- Calls: `db`, `manageddb`, `shard`, `queue`
- Called by: `internet`, `cdn`, `limiter`, `waf`, `lb`
- Goes down with its availability zone, so a design needs one in each
- In real life: WebSocket servers in Go or Erlang, AWS API Gateway WebSockets
- Taught by the level “Ana Is Typing…”

## `feeds`: Timeline store

One ready-made list per user, kept in memory. Instead of gathering posts each time somebody opens the app, workers add each new post to the list of every follower. Reading becomes one quick lookup. This is fan-out on write: posting costs more so that reading costs almost nothing. It only stays fresh if workers fed by a queue write to it.

- For: reads
- Called by: `server`, `asg`, `worker`, `functions`
- Goes down with its availability zone, so a design needs one in each
- In real life: Redis lists, as Twitter described in its timeline talks
- Taught by the level “Everyone You Follow”

## `index`: Search index

Knows which records contain each word. An inverted index is the list at the end of a book: for each word, the pages where it appears. The database streams its changes to the index, which therefore lags a little behind. It is a copy built for one kind of question, never the source of truth.

- For: reads
- Called by: `server`, `asg`, `db`, `manageddb`
- Goes down with its availability zone, so a design needs one in each
- In real life: Elasticsearch, OpenSearch, Lucene
- Taught by the level “Did You Mean…”

## `keyval`: Key-value store

One item per key, at any scale. It cannot join, and rarely changes many items at once. If you always know the key, you do not need a database that can answer any question. A key-value store hashes the key to find the machine, so more machines mean more reads and more writes, and each item has copies in several zones. The price: no joins, and in general no transaction over many items.

- For: writes
- Called by: `server`, `asg`
- Runs in every zone of a region
- Your cloud provider looks after it
- In the campaign, for rent once you have won “The Right Drawer”
- In real life: Amazon DynamoDB, Apache Cassandra, Riak
- Taught by the level “The Right Drawer”

## `warehouse`: Data warehouse

Adds up millions of rows in a moment. A database keeps each row together, which is right for finding one order. A warehouse keeps each column together, so adding up all the prices reads the prices and nothing else. The price is slow inserts: it prefers to be fed in the background, and never holds the only copy.

- For: reads
- Called by: `server`, `asg`, `worker`, `functions`
- Goes down with its availability zone, so a design needs one in each
- In real life: BigQuery, Snowflake, ClickHouse
- Taught by the level “The Boss Wants a Chart”

## `document`: Document store

Keeps each thing in one piece, whatever its fields. A SQL table has the same columns for every row. When no two things have the same fields, they end up spread over many tables, and each page has to join them again. A document store saves the whole thing as one document, and reads it back in one go. The price: what appears in many documents is copied in each, and when it changes, nobody updates them all for you.

- For: reads
- Called by: `server`, `asg`
- Goes down with its availability zone, so a design needs one in each
- In real life: MongoDB, Google Firestore, Couchbase
- Taught by the level “No Two Alike”

## `graph`: Graph database

Follows links from one thing to the next, without searching. In a SQL database, friends of friends means a search in the friendships table for each friend, then again for each of theirs. In a graph database, each person holds direct links to their friends, so one more step only costs the links it follows. Here the database streams its friendships to the graph, which lags a little behind. It is made for questions about links, and poor at adding up everybody.

- For: reads
- Called by: `server`, `asg`, `db`, `manageddb`
- Goes down with its availability zone, so a design needs one in each
- In real life: Neo4j, Amazon Neptune, TAO at Facebook
- Taught by the level “People You May Know”

## `timeseries`: Time-series database

Swallows measurements, and keeps them in order of time. Measurements arrive all the time, are never changed, and are always read as “from this moment to that one”. So this store adds them at the end of a block of recent time, and compresses the older blocks. A chart opens a few blocks and skips the rest. Old data is averaged by the hour, then thrown away. It is of little use for anything that has to change.

- For: writes
- Called by: `server`, `asg`, `worker`, `functions`
- Goes down with its availability zone, so a design needs one in each
- In real life: TimescaleDB, InfluxDB, Prometheus
- Taught by the level “Every Second Counts”

## `monitor`: Monitoring

Spots bad releases nearby and rolls them back. You cannot fix what you cannot see. Metrics, logs and traces cut the time to detect a problem. Monitoring alone repairs nothing: here it also triggers automated rollbacks and restarts, which cut the time to recover.

- Needs no links
- In real life: Prometheus and Grafana, Datadog, Sentry
- Taught by the level “Works on My Machine”
