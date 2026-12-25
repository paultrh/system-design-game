# Changelog

What players and contributors will notice, latest first.

## Unreleased

### Added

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

### Changed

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
