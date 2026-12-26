# Changelog

What players and contributors will notice, latest first.

## Unreleased

### Added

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
