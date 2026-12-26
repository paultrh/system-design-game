# System Design Game

Learn system design by playing. A browser tower defense where the towers are servers, the monsters are traffic, and the
lives are your uptime. Practise for interviews, or just enjoy the outages.

**[Play it now](https://paultrh.github.io/system-design-game/)**, free and without an account.

![A server drowns in traffic. A load balancer, two more servers and a cache save it](docs/images/play.gif)

You place components, draw the links between them, and go live. Every request is simulated: you see it find its way, wait,
or fail. A bad design breaks for the same reasons as in production.

## What is inside

- **Campaign.** 24 outages, each with one new idea to survive: from load balancing and caching to attacks, sharding, hot keys,
  safe failover and load shedding. Stuck? Every level has a tested solution, to read or to watch.
- **Interview.** 23 classic questions, such as a URL shortener, a news feed or payments. Clarify, estimate, design,
  survive a load test, defend your choices, and read your scorecard.
- **Library.** 12 famous systems, such as YouTube, Uber or Stripe, running in front of you, with links to the papers and
  talks they come from. Then rebuild them from memory.
- **Stage builder.** Make your own exercise and share it as a file. Draw it, or describe it to an AI.

![Uber in the library: the path of a read, and the ideas behind the design](docs/images/library.png)

![The solution of a level: what to add before each wave, and why](docs/images/solution.png)

In English, French and Spanish. There is no account and no server: your progress stays in your browser.

It plays on a phone held on its side, like any tower defense, or with the keyboard alone: arrows choose a square, Enter selects or places, C connects.

![On a phone: the title screen, the road of the campaign, a short briefing, and a level under load](docs/images/phone.png)

## Run it

You need Node.js 22 or later.

```sh
npm install
npm run dev      # http://localhost:5173
```

## Ask an AI for an exercise

In the stage builder, describe what you want to practise, copy the request into any assistant, and paste its answer back.

From your editor, use the MCP server in this repository. Claude Code finds it by itself. For other tools, the command is
`npx tsx scripts/mcp.ts`, run in this folder. Then ask:

> Make a stage about hot keys for juniors, in three waves. A celebrity joins our app.

The assistant writes the stage, tries its own solution in the simulation, and gives you a link to play it.

## Draw an architecture

Describe a system in a few lines of text, or let your assistant do it, and get a picture:

```sh
npm run diagram docs/diagrams/url-shortener.json
```

![A URL shortener, from the users to the statistics](docs/diagrams/url-shortener.svg)

A design that no engineer would accept, such as a database open to the internet, is refused with the reason.
[AGENTS.md](AGENTS.md) explains the format to people and assistants alike.

## Contribute

Levels, interview questions and famous systems are plain data files, so you can add one without touching the engine.

- [CONTRIBUTING.md](CONTRIBUTING.md): set up, add something, host your own copy, and what is still missing
- [docs/COMPONENTS.md](docs/COMPONENTS.md): every component, what it does, and what it may be linked to
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the code is organised
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md): the rules, and what each one teaches

## Licence

Copyright © 2026 paultrh. Everything here, code, texts and artwork, is under one licence: the
[PolyForm Noncommercial License 1.0.0](LICENSE). In short:

- **Free** to play, study, change and share, for yourself, at school, and for any other noncommercial purpose.
- **Credit the author**: keep the copyright line at the top of [LICENSE](LICENSE), with its link to this page.
- **Commercial use**: ask first, by [opening an issue](https://github.com/paultrh/system-design-game/issues).

The Overpass typefaces are under the SIL Open Font License 1.1. Every copy of the game has the licences of all that it is made
of in `licences.txt`. The way of working is inspired by
[OpenFront](https://github.com/openfrontio/OpenFrontIO), with no affiliation and none of its code or assets. The companies
in the library have nothing to do with this game.
