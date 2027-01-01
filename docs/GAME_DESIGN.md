# Game design

## Principles

1. **The mechanic is the lesson.** If a concept needs a paragraph before it matters, the level is
   wrong. Things should break first and be explained afterwards.
2. **Every strength has a price.** Redundancy costs money, caches go cold, size costs overhead.
   System design is the art of trade-offs.
3. **Fail readably.** After a loss the player should know what to change.

## Campaign

Availability is the life bar. Each failed request eats into the _error budget_; losing a write hurts
more than losing a page. Money pays for components, and overbuilding
can cost a star.

A lost wave can be played again with the same board. The second try starts with at least 35% of the error budget: a test checks
that our answers need less than that in every wave, so the button never offers a fight that is lost already.

| Act | Levels                                                                                                                            | Ideas                                                                                                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1   | Hello, World · Hug of Death · The Same Ten Articles                                                                               | tiers, horizontal scaling, caching                                                                                         |
| 2   | Lights Out · Pretty Pictures                                                                                                      | zones and failover, CDN, object storage and distance                                                                       |
| 3   | Works on My Machine · Black Friday · Surge Pricing · Who Wakes Up?                                                                | bad deploys and monitoring, queues, autoscaling, managed services                                                          |
| 4   | Quote, Semicolon · Script Kiddies · Two Bouncers, One List · The Side Door                                                        | SQL injection, floods, shared state, and the order and place of filters                                                    |
| 5   | The Right Drawer · Did You Mean… · Everyone You Follow · Ana Is Typing… · The Boss Wants a Chart · Processing… 3%                 | SQL or NoSQL, search indexes, fan-out on write, live connections, event logs and warehouses, asynchronous video processing |
| 6   | No Two Alike · People You May Know · Every Second Counts · One Drawer Each?                                                       | document stores, graph databases, time-series databases, and when one more store is one too many                           |
| 7   | Shard Happens · The Whole World Follows Her · Two Versions of the Truth · Everybody Presses Refresh · Second Opinion · Prime Time | sharding, hot keys, failover that can lose data, retry storms and load shedding, reviewing a design, everything together   |

Stars reward surviving, keeping most of the budget, and a constraint specific to the level, such as
a maximum price for the board. One quiz question closes each level.

**Doing it for less is the art.** Every win gets a grade for the price of its board, as golf has a par (`reward.ts`). Our own
solution is the par, and earns an A. Where a cheaper design was found that wins every time, its price earns the S (`par.ts`; `scripts/lean.ts`
searches, and a test plays each one). The price only counts when enough of the error budget is left, so nobody saves money by letting
people down. An S also asks for a second server at all times: having no spare is the cheapest design, and the worst lesson. Grades, difficulty and good calls add up to what the player's company is worth, from an idea to a unicorn. A level won in a harder mode raises the whole company, so that the early ones stay worth a visit.

**First shown, then called.** In the first two acts the board says before each wave how full every part will be, and the numbers move
as the player builds (`expectedLoads` in `capacity.ts`: arrivals a second times seconds each). From the third act on it stays silent, and the player
may call it: under 50%, 50 to 75%, 75 to 100% or too full, for one part, from the rates and from what that part can do. A needle shows during the
wave whether they were right. The first call for a wave is the one that counts, since a defeat gives the answer away. The call is right if the sum was right, or if the peak was: a crowd never comes evenly spread, and the gap between the two is the lesson.

**Rapid fire** trains one reflex, away from the board: a need, and the store that fits it. Four stores at first, then six, then eight. A mistake is
explained at once, and its card comes back. Today's ten is one short deck a day, the same for
everybody, without lives: a reason to come back, and something to compare with a colleague.

**A board starts with gaps, not mistakes.** What is linked at the start is right, and is still there at the end of our solution. What
the level teaches is what is missing: visitors who have no way in yet, or servers without a way to the data. Nobody has to
undo a link to begin. A new part that goes between two others finds its place free: a test refuses a link that would go around it.

**Numbers come before boxes.** Each briefing holds an estimate (`estimate`), as an interview starts with one: slots from
arrivals and seconds, misses from a hit rate, the time to empty a line, bytes read by a scan. They get harder with the campaign, and
can be skipped. Those about the board use its real numbers, and a selected part shows what it can do each second, and in green what an upgrade adds. For a server
this is worked out from the parts behind it (`core/ops/capacity.ts`): put a cache there, and the servers can do more too.

**The world has a size.** Five levels have users in several regions, each with its own internet entry,
its share of the traffic and its distance: Pretty Pictures (Americas, Asia), The Side Door (Americas, Asia), Processing… 3% (Americas,
Europe, Asia), Second Opinion (Americas, Asia) and Prime Time (Americas, Africa, Asia). A region is an area of the board, and a wire that leaves it is as long as the
ocean it crosses. A file that takes more than 2.2 seconds of game time still arrives, but costs a little
error budget, so a region without a CDN nearby slowly loses the level. Requests that need the servers make
the whole trip wherever the CDN is, and people accept that wait. Europe, at 80 ms, can borrow the CDN of
the Americas. Africa, at 180 ms, and Asia, at 200 ms, cannot. All other levels have a single entry, where speed is not judged.

**Zones belong to a region.** On boards with `zones` your region is everything from
the fifth column on: zone A above, zone B below. Users, CDNs and other regions are on its left, and no zone ever holds them. A machine must stand in
a zone, and dies with it. What runs in both, such as a load balancer, a queue, storage or an autoscaling group, has a lane of its
own between them. So the place says _where_ a part runs. _Who_ keeps it alive is another question: a small cloud marks what the
provider looks after. A group is in both zones too, but its servers are yours.

The library has three zones (`zones: 3`), as most large systems do: A and B above the lane, C below it. What runs in the lane
is in all three, and a power cut takes a third of a group instead of half. The campaign keeps two, because one twin is enough to
learn failover, and a small board stays readable on a phone. “Under the hood” shows the machines of each zone.

**Build it once, then rent it.** Nothing can be rented before the player has made it by hand, not even a CDN or object
storage, which nobody builds today. Until then a part is a plain machine (`own`): it has no cloud, stands in one zone, and dies
with it. Two of the same kind, linked, are twins: one takes over the address, the counts, the jobs or the files of the other.
One level `earns` each part, never two in one level, by making it fail unless it is built well. The load balancer is the
exception: a pair would be too much in the second level, so the debrief explains in four steps what it does. The map, the briefing and the
debrief show it, and from the next level on the provider runs it:

| Level | What the player builds                               | What the provider runs from then on |
| ----- | ---------------------------------------------------- | ----------------------------------- |
| 2     | one in front of its servers, and a short explanation | the load balancer                   |
| 5     | a CDN in each region                                 | the CDN                             |
| 8     | a group of servers that grows                        | the autoscaling group               |
| 9     | a replica, promoted by hand                          | the managed database                |
| 10    | a firewall, with its rules                           | the web firewall                    |
| 12    | two rate limiters that count as one                  | the rate limiter                    |
| 14    | two stores that share the keys                       | the key-value store                 |
| 16    | workers behind a queue                               | functions                           |
| 17    | a queue in each zone                                 | the queue                           |
| 18    | an event log and its copy                            | the event log                       |
| 19    | two file servers                                     | object storage                      |
| 25    | two caches for one hot record                        | the managed cache                   |

The managed database, the managed cache and functions cost more than what they replace, so both stay on sale. Interviews, the
library and the stage builder have the whole catalogue from the start.

**The campaign page is a city.** A road winds through it from the bottom up, with one stop per level and one district per act: the company grows
from a dorm room to a megacorp, and the buildings grow with it. Near each stop stands the company of its real-world case. What cannot be played yet is
pale, like a plan. The founder stands at the first level that is not won, and walks on after each win. Nothing ever covers the road, a stop or a name. A stop
shows its number, its stars, and a sign for a win on a harder mode. Choosing it opens a panel with its real-world case, its concept, the
parts it adds and a picture worked out from its data (`core/ops/blueprint.ts`), with the new parts in yellow. Interview cases stand on side
roads, since nobody has to pass them to go on. A new level needs no drawing: until it has a building of its own in `campaign/city/companies.ts`, it gets
an office.

**A briefing is read in ten seconds.** The story, the new part, a question, three goals and a big button. The lesson, the cast, the
traffic and the estimate are under “Learn more”, for those who like to read first.

**Attacks have an act of their own.** They ask another question than load does: not how much, but who. One idea per level: read
what comes in, refuse cheaply first, and leave no way around the guards.

**Every briefing has a cast.** It says what each part does in this story (`roles`), and what each request means to
the people who send it (`requests`). A read is somebody checking a balance, or opening a recipe. The same words come back when
a part or a kind of traffic is selected on the board.

**Help fades out.** Act 1 and 2 explain the idea and give the first steps on the board. From act 3 on, the briefing asks a
question (`clue`), and the approach is one click away. The finale does not even say who does what. After the level, the
player reads why the other tempting part would not have worked (`tempting`). Within an act, levels go from the smallest build to the
biggest.

**A level sells answers and mistakes, not a catalogue.** The parts on sale are those the level needs and one
that a player could wrongly believe in: a replica against too many writes, more servers against bugs. Parts
with nothing to do are left out, and so are those that stand on the board already. Only the finale, which is an exam, sells everything its traffic can use.

**Three difficulties, one set of levels.** Each adds one thing (`core/ops/difficulty.ts`):

- _Normal_: unlimited money and an advisor. The question is what to build.
- _Hard_: money is short and nobody helps. The question is what is worth its price.
- _Chaos monkey_: money, and a monkey. From the second wave on a random part dies, and two in the last wave.
  It only strikes what the level lets players double, and there is a little more money for spares.
  The stars allow for what no design can prevent: half of the error budget is enough, not 70%.

Levels are written with real money. Being rich may be enough to survive, but not for three stars: the tests play each
level with a pile of everything except its lesson, at the biggest size, and no such attempt may get them. Where a
pile would work, the third star is a limit on what the board may cost.
Interviews and stages keep the money that they were written with. A badge shows the hardest mode beaten.

**Money comes from investors, and only buys parts.** There is some at the start and more after each wave. Nothing
has a running cost and requests earn nothing, so the price on a part is all there is to know. The simulation shows
what real life would bill by the hour as one price: a group is cheaper than the servers it can become, and each
server that it always keeps is extra.

**Groups breathe.** A group grows by half of its size every 2.5 seconds while it is busy, loses one server
every 7 seconds while it is idle, and shrinks back between waves. Players set how many servers it always keeps
and the load that makes it grow: pay for readiness, or risk a slow start.

**From autoscaling on, levels start with a group.** Once a level has taught it, nobody should have to add servers one
by one again. Players choose its size and go on to the new idea. The finale sells both, since it is an exam.

**Tape bundles arrows.** Pull it across several arrows and they meet in one place: whatever goes in on one side
comes out at every part on the other, and one more arrow serves them all. It is free, and the simulation only
knows the links. Taping adds the links that are missing for this to be true, and says so.

**Parts evolve, once a level has taught why.** Where a level sells both, a server can become an autoscaling group in
the same square, with the same links, for the difference in price. It is a trade, not a gain: a group
needs time to grow and a price of its own. The best answer is often a mix of both.

**Every request must reach its data.** A wave is lost if, at its end, some requests still have no way to what they
need, however few they were: a second server without its link to the database, for example. A store also has to be
filled before it can answer. Timelines need workers that receive every post, a warehouse needs every sale, and files
are served by the storage that they were uploaded to (`core/ops/contents.ts`). Repairing the link during the wave is enough.

**An accepted job is a promise.** Jobs still waiting when a wave has drained count as failures. A queue without
enough workers only moves the outage to later.

**One SQL database first.** A database can do the work of every other store, only slower. So act 6 never asks “which store is best?”, but
“what hurts now?”. A document store, a graph database and a time-series database each take one kind of traffic away from it. The
last level of the act sells them all, and the answer is to leave one out: the shoe shop is slow in theory, and nobody visits it. What
is read must have been saved in the same place (`holdsAll` in `core/ops/contents.ts`): a key-value store takes measurements as
fast as they come, and no chart can be drawn from them.

**Known parts come back with a harder question.** Some levels add no part. One of them only asks for a twin (see above), and One Drawer Each? asks which of the known stores to leave out. Four others, in acts 4 and 7, give an old one a new use
(`revisits`). The Side Door does it with a second entrance, and each of the others switches on one rule that the other levels do not have:

- _Hot keys._ A share of all requests asks for one record, which lives on one shard. More shards do not
  help. Two caches do, and one alone is a single point of failure.
- _Fast or Safe._ Copies are a few seconds behind. A Fast database confirms at once, and loses what was not
  copied when it dies. A Safe one waits for a copy, and refuses writes when none can answer.
- _Refresh._ People who get an error try again, up to three times, so a short rush keeps a system down. A
  rate limiter gets a ceiling here: beyond it, people are asked to come back later, at a tenth of the price.

**The end is an exam.** Prime Time gives money before its last wave, and what survived the third wave does not
survive the fourth. A test removes each important part of the reference design and expects a loss.
The expert interviews are guarded the same way: one shopping list, bought whatever the question, must fail
at least four of the six. In a load test, the moment of the outage changes with each attempt, and the zone follows Murphy's law: it is the one with
more parts that stand alone, then the one with more parts at work. So a board built in one zone is never spared by luck, and a crowd of
spare workers in one zone does not protect the only gateway in the other.

**Help fades.** Acts 1 and 2 explain the approach before the level. From act 3 it is folded away, and
shown in the debrief, and the advisor no longer says before a wave what the design will lack. During a wave, and after a
defeat, it still explains what went wrong. In an interview there is no advisor either.

**Every level has a solution.** It answers the question of the level, then shows the board wave by wave: what is new,
and why. It can also be watched, played live, and that wins no stars. The advisor offers it before a wave, and the
debrief after the level. It is one good design among others, and the tests play exactly what is shown.

**Our own boards are readable.** Solutions, starting boards, famous systems and the home page use tape where arrows would
cross. A test refuses an arrow that hides behind a part, and a board that is a tangle.

**Losing teaches.** The debrief names the wave, the bottleneck and the load of each part, and offers to
return to just before that wave with the same board and money. A level must also reward its own lesson:
a test plays each one with only the taught build and expects it to clear two waves.

**Words are checked against the drawing.** An interview is won on its contradictions. Whoever says that
clicks go through a queue and draws none is asked where it is, and cannot get full marks for the
architecture. A design that goes down in its first load test cannot earn a strong pass. Before the board comes a sketch: one question about the API, and one request to trace step
by step. An optional strict mode asks for the player's own words before it shows the options.

**One colour, one meaning.** Colour tells the kind of traffic: files, reads, writes, live connections
or attacks. A component wears the colour of the traffic it exists for, and parts that serve everything
stay black. So a board flooded with orange squares points at the orange parts. Selecting a kind of
traffic lights up its path. Green, amber and red outlines are kept for health.

**Cases come after the parts they need.** Each act lists the interview questions it prepares for, and
the most difficult ones form an act of their own.

On the campaign road, a case only asks about parts that were covered, and sells no others (`core/interview/campaign.ts`). In the
list of interviews, the same case is asked in full, with the whole catalogue on sale.

| After act | Cases                                                                               |
| --------- | ----------------------------------------------------------------------------------- |
| 3         | URL shortener, notifications, leaderboard                                           |
| 4         | Rate limiter, ticket sale                                                           |
| 5         | Autocomplete, nearby places, news feed, video platform, AI assistant                |
| 7         | Chat, ride hailing, distributed cache, file sync, email, web crawler, job scheduler |
| Expert    | Payments, ad clicks, metrics, message queue, key-value store, shared editor         |

## Without a mouse

The arrow keys choose a square. Enter selects what is on it, or places the part in hand, C connects two parts or cuts what
connects them, M moves and Delete sells. Tape has no key of its own there: it is for the eye, and changes nothing else.

## On attacks

The game shows that attacks exist, what they look like and what stops them. It deliberately stays
at that level: no real tools, no working payloads, no instructions.
