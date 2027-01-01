# Changelog

What players and contributors will notice, latest first.

## Unreleased

### Added

- Install the game on a phone or a computer, like an app. After the first visit, all of it works without a network.
- The home page has a button to install it. On an iPhone, which never offers that by itself, it shows where to press, and how to
  take your progress along.
- On a phone, squares are as large as a finger: drag the board with one finger, zoom with two. While a wave runs, all parts are
  in sight.
- On a phone, pull an arrow from anywhere on a part, or press Link and then the other part. Tips no longer cover the board, and can
  be folded.
- An update no longer takes files away from a page that is open: a level goes on in its own version, and the next page is the new one.
- An ending, after the last level: how far you have come, and what is left to win.
- Grades from C to S for the price of a board, records, and a company whose value grows with them.
- Act VI, four levels about choosing a store: document, graph and time series, next to SQL and key-value.
- Rapid fire, a game of its own: sort needs into stores, against the clock.
- Today's ten: one short deck a day, the same for everybody, with a result to show to colleagues.
- Beat our best price by far, and the S becomes an S+.
- A twin for a server, a worker or a group in one click, with the same links.
- Drop an autoscaling group on a server, or a managed database on a database: it takes its place, with its links.
- The range of monitoring stays on the board between waves, so you see what it misses.
- The advisor asks whether you have enough servers left before an accident that is announced.
- The first acts show before each wave how full every part will be. Later, the player calls it.
- After a win, how near each missing star was. After a defeat, how full each part became.
- A level that is left before its end goes on where it stopped. A wave that was interrupted starts again.
- An interview that is interrupted before the whiteboard goes on where it stopped, even after the page is closed.
- Undo, with Ctrl Z or its button on the board, and Ctrl Shift Z to do it again. It works between waves.
- An estimate in every briefing, from the slots of one database to the bandwidth of a video platform. Interviews start with numbers,
  and now the campaign does too.
- Select a part to see what it can do each second, servers included: theirs depends on what stands behind them. In green, what an
  upgrade would add.
- A level before the finale, Second Opinion: you are handed a system that works, and find what will break first.
- Play with the keyboard alone: arrows choose a square, Enter selects or places, C connects or cuts. Screen readers hear what is
  on each square.
- `licences.txt` in every copy of the game: the licences of all that it is made of
- A code of conduct, and this list
- Boards with two zones show your region around them. What runs in both zones, such as a load balancer, stands in a lane of its
  own between them, and a small cloud marks what your provider looks after. Stages from before are rearranged when you open them.

- How it is done: the card of each cloud component opens a drawing of what a provider builds behind it, what happens when one of the
  machines dies, and what is still your job. In the codex too.
- Under the hood works on every board with a cloud component, zones or not: the machines of a firewall or a load balancer stand
  together in a blue frame, and requests go through them. The library has it too.
- An act about security, with three levels: stop injections with a web firewall, refuse a botnet with a rate limiter, and close the
  side door when a second region opens.

### Changed

- On a phone held on its side, interviews show their answers two by two, and an arrow says when there are more. A button that cannot be pressed yet is grey.
- The game says when a graph database is empty, as it does for a search index.
- Messages no longer cover the servers on upright phones.
- A group that is only just full is told to keep more servers ready, before it is told to buy a bigger size.
- Large amounts of money are written as French and Spanish write them. The first win says what a seed and a series are.
- The game says when a search index is empty, because no database fills it.
- The closing text of “Lights Out” explains its words, and leaves the harder ones for later.
- After a costly wave, a card says how much of the error budget it took, and why. On Hard and in interviews too.
- On upright phones, the first warning of the advisor stands on the card of the wave.
- The home page says whether today's ten needs are waiting. The stage builder shows its parts in two rows.
- After an outage, the game says when a part and its double stood in the same zone. After a wave, it says how many requests failed.
- The table of “Call it” counts for the very server that it asks about, so its sum and the result are the same.
- After a wave, the game says how many times attackers got in. A queue says how long a job may wait.
- The button that removes a link is no longer covered, and “Continue” says at which wave.
- “Under the hood” says what it shows, and the map shows the value of the company after the first win.
- Beginners see grades only after their first win, which explains them, and the briefing says what an error budget is.
- The advisor no longer says “Ready” when an accident would leave the servers nearly full.
- When a part will be only a little too full, the advisor says that it may just hold.
- After a defeat, the second try starts with at least 35% of the error budget, so that the right design always wins it. That is never enough for the healthy star.
- After a wave, the game says which parts the monkey unplugged.
- Interviews end with different surprises: a zone without power, a database that dies, servers that fail one after the other, or a bad release. The report says what it was.
- The interview about metrics sells a time-series database, and its load test sends measurements and charts. Workers can write to such a database, from a queue.
- After a lost load test, the interview names the part that ended it, and the scorecard says where points are missing.
- The interview about payments tells a reservation from a payment, and a repeated request from a new attempt.
- When a queue was full, the post-mortem says so, next to how full the database behind it was.
- A link goes around the parts that it does not serve, so it no longer looks linked to them.
- When a bug costs requests although monitoring rolled it back, the advice has figures: the database that made them wait, or the share that each server holds.
- After a defeat, the post-mortem names the part that fell first: a store whose work went to another one, or a copy too weak to replace its original.
- Parts that touch answer no faster than parts with a square between them, so a heap is no longer the best board.
- A lost load test in an interview shows which parts were full, and the second attempt goes on from the phase that stopped the first one. The clock stays in sight on the whiteboard.
- The last level ends with a title of its own, and a way to the interviews.
- What goes wrong in a wave comes first in its list.
- “Call it”: a sum that was done well is right, even when a failure or a bug comes on top, and the game says what happened. The table counts servers of different sizes together. A call is asked again when the board changes.
- A queue that bursts because its workers are too slow is explained as such, and not as a lack of a second queue.
- Two firewalls in a row are a pair, and not a chain: the advisor says so.
- The details of a group keep their margin on a desktop, and its buttons stay in sight.
- The error budget is rounded down everywhere, so that it agrees with the star.
- Two of the levels about choosing a database end in another way: in “people you may know” a graph database dies, and at the wind farm every turbine sends at once what it kept during a cut.
- A level won on Hard raises the value of the whole company by 2%, and with the chaos monkey by 4%.
- On Hard, the second level leaves enough money for the load balancer and the server that it asks for.
- The advice for the ceiling of a rate limiter is one and a half times the slots of the servers. Twice was too much.
- An interview gives the board back with its settings: servers kept ready, ceilings, Fast or Safe, and tape.
- Today’s ten shows its score, and says that there are new ones tomorrow.
- A win that cost too much of the error budget now says which wave it went on, and why.
- The advisor no longer asks for a search index that is there, nor for more ready servers when all of them together are too few.
- “Twin” sells what the shop sells, and no more.
- An S asks for a spare: a board that always keeps one server only earns an A at most, however cheap it is.
- After a defeat, the game says when a server died and the others could not carry its work.
- On a phone: announced trouble shows on the wave button, the first hints no longer cover the users, and the details of a part fit.
- What an upgrade would add is right for a database that has two jobs for each request. It used to promise too much.
- “Call it” also asks about autoscaling groups: how full they get with every server that they may start.
- Hard is hard: most levels now give you 10 to 40% less money than before.
- A firewall or a limiter lets a steady share of an attack through, one in 50 for example, instead of rolling dice. Grades no longer depend on luck.
- The campaign is a city. Its road winds from the bottom up, past the company of each level and through one district per act, with boats,
  cars, a helicopter and a plane. Nothing covers the road any more.
- The licence is now MIT, so the game is open source. It was PolyForm Noncommercial.
- In an interview on a phone, the button to go on is always in sight.
- Some levels could be won, or even mastered, without their lesson. Surge Pricing now asks for a group, the ticket sale for a
  ceiling, and The Side Door for both guards. The Right Drawer, Did You Mean… and Script Kiddies ask for something in their last wave too.
  In Ana Is Typing…, nobody says which zone will fail.
- After a defeat, the game names the design mistake behind it: a part that is linked but unused, a way around the guards, a single
  gateway, two writes for one sale, one record that everybody wants, or a ceiling that is too low.
- Solutions buy only what they need, and the one of the finale no longer cuts links that it drew.
- On a phone, a level is played with the phone on its side: the board fills the screen, with the parts on the left, one big button on
  the right, and the rest behind a settings button. The home page and the campaign map fill the screen too.
- A briefing is read in ten seconds. The lesson, the parts, the traffic and the estimate are under “Learn more”.
- Two levels about caches started with links that the cache had to replace. Their place is now free.
- No level starts with a link that you have to undo. The board has gaps, and you connect them through the new parts.
- The speed that you chose stays for the next level.
- New level, Who Wakes Up?: promote a copy by hand while you carry the pager, then hand the job to a managed database.
- A dark blue cloud marks what the cloud provider runs, from Lights Out on, and says what is still up to you.
- With several regions, the users near your servers have a box of their own too, 5 ms away.
- Under the hood: the same board without the lane. Each server, balancer and copy stands in its own zone, while you play.
- The card of the wave stands on the left, next to the internet that its traffic comes from.
- In Two Versions of the Truth, one autoscaling group runs in both zones, where there was one group in each.
- From act 3 on, the advisor no longer says before a wave what your design will lack. Reading the forecast is the exercise.

### Fixed

- The name of a part is no longer hidden by the part under it, and “Go live” stays in sight in small windows.
- The fullest levels no longer make the page scroll. On a phone, nothing covers the users or the names of the zones.
- Upright, an arrow shows that the board goes on to the right.
- On Hard, an S asks for as cheap a board as on Normal. It used to ask for less.
- In a late wave, the button to go live stays in sight above its long list.
- A call says that a cache or a CDN further up keeps most of the traffic away.
- The table of a call counts the bots that get past the limiter, and both jobs that a sale brings to its database.
- A queue that functions empty is no longer said to have lost its workers with a zone.
- A part with one way on says so when a new link replaces the old one.
- After a win, the hint about an idle part never points at a queue, or at what the level teaches.
- The load forecast knows that a load balancer sends more to a bigger server.
- Calling the load is right when the sum is right, even if the crowd came unevenly.
- A blackout strikes where a part stands alone. Before, spare parts in one zone could draw it away from the only one in the other.
- The rates of a wave show what really arrives at its peak, when two streams of one kind come together.
- After a defeat, the advice no longer asks for what is on the board already, and names the slow store behind a full server.
- A path that is lit up is drawn over the other wires, which could hide parts of it.
- The card of the wave no longer changes height when you point at a kind of traffic.
- On a slow machine, the map could open at its top instead of where the player is.
- A web firewall takes longer to read a request than a rate limiter to count it. So the order of the two matters on the board, as it
  does in real life, and the post-mortem says so.
- The post-mortem names a queue with no worker left in the zone that has power, a copy that waited for somebody to promote it,
  and the server that crashed instead of the healthy database behind it.
- After a rush of orders, the post-mortem recommended a read replica, because it counted everything read since the start. It now looks
  at what filled the database.
- A bug that slowed a server down until it was full was blamed on the size of the server. The bad release is named instead.
- Three stars were out of reach on some levels with the Chaos monkey. There, half of the error budget is now enough for the second
  star, and a target on answered requests is a little lower.
- After a defeat, the post-mortem names the part where the failures began. It used to blame whatever looked bad at the last
  moment, often a server that was only waiting for a slow database.
- Some advice could not be followed: a bigger size that is not for sale, a load balancer or a rate limiter that was already
  there, more workers for a database that could not keep up, or a copy that existed but was not linked.
- Shard Happens did not say that its last rush starts at full strength.
- A load balancer could stand outside your region. It now belongs inside, where it runs in both zones, and each part says why a
  power cut stops it or not.
- Users, CDNs and faraway regions were drawn inside the zones of a data center. They now stand outside, and machines inside.
- The finale could be won without a CDN in Africa, by placing another one at its border.
- The library or the stage builder could stay blank when the game was updated while it was open.
- Space pressed play instead of the button that had the keyboard.
- Writes from the end of a wave could be lost by a crash at the start of the next one, hours later.
- Pages were hard to find your way in with a screen reader, and one title was too pale.

## 0.1.0, 24 December 2026

The first public version: a campaign of 20 levels with a tested solution each, 23 interview questions, 12 famous systems, and a
stage builder, in English, French and Spanish. The licence is PolyForm Noncommercial 1.0.0.
