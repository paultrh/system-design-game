# Changelog

What players and contributors will notice, latest first.

## Unreleased

### Added

- A level before the finale, Second Opinion: you are handed a system that works, and find what will break first.
- Play with the keyboard alone: arrows choose a square, Enter selects or places, C connects or cuts. Screen readers hear what is
  on each square.
- `licences.txt` in every copy of the game: the licences of all that it is made of
- A code of conduct, and this list
- Boards with two zones show your region around them. What runs in both zones is marked “A+B”.

### Changed

- From act 3 on, the advisor no longer says before a wave what your design will lack. Reading the forecast is the exercise.

### Fixed

- Three stars were out of reach on some levels with the Chaos monkey. There, half of the error budget is now enough for the second
  star, and a target on answered requests is a little lower.
- After a defeat, the post-mortem names the part where the failures began. It used to blame whatever looked bad at the last
  moment, often a server that was only waiting for a slow database.
- Some advice could not be followed: a bigger size that is not for sale, a load balancer or a rate limiter that was already
  there, more workers for a database that could not keep up, or a copy that existed but was not linked.
- Shard Happens did not say that its last rush starts at full strength.
- Users, CDNs and faraway regions were drawn inside the zones of a data center. They now stand outside, and machines inside.
- The finale could be won without a CDN in Africa, by placing another one at its border.
- The library or the stage builder could stay blank when the game was updated while it was open.
- Space pressed play instead of the button that had the keyboard.
- Writes from the end of a wave could be lost by a crash at the start of the next one, hours later.
- Pages were hard to find your way in with a screen reader, and one title was too pale.

## 0.1.0, 24 December 2026

The first public version: a campaign of 20 levels with a tested solution each, 23 interview questions, 12 famous systems, and a
stage builder, in English, French and Spanish. The licence is PolyForm Noncommercial 1.0.0.
