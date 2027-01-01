# Contributing

Bug reports, levels, balance ideas and code are all welcome. Please be kind: see the [code of conduct](CODE_OF_CONDUCT.md). For anything bigger than a small fix,
open an issue first so we can agree on the approach. Keep each pull request to one subject.

## Set up

You need Node.js 22 or later.

```sh
npm install
npm run dev      # http://localhost:5173, reloads as you type
npm run check    # formatting, lint, types, unit tests and their coverage: run it before you push
npm run fix      # repairs formatting and what the linter can repair
```

`npx vitest tests/ops` reruns the tests of one folder as you type. CI runs `npm run check`, then plays
the production build in a real browser. To do the same:

```sh
npx playwright install chromium  # once
npm run test:e2e
```

In Firefox, add `-- --browser=firefox` and the names of the tests, such as `keyboard campaign`. The tests of phones and of the
clipboard need Chromium.

If players will notice your change, add a line to [CHANGELOG.md](CHANGELOG.md).

## Pick a task

| I want to…                                      | Files to touch                                                              | What tells you what you forgot                    |
| ----------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------- |
| [add a node type](#add-a-node-type)             | `types.ts` and `components.ts` in `src/core/ops/`, `src/client/ui/icons.ts` | the compiler, then `tests/ops/components.test.ts` |
| [add a campaign level](#add-a-campaign-level)   | `src/core/ops/levels/`, `src/core/ops/solutions/`                           | `tests/ops/levels.test.ts`                        |
| [correct or add a translation](#translate)      | `src/locales/`                                                              | `tests/i18n.test.ts`                              |
| [add a famous system](#add-a-famous-system)     | `src/core/ops/library/`                                                     | `tests/ops/library.test.ts`                       |
| [add an interview case](#add-an-interview-case) | `src/core/interview/cases/` and `index.ts`, `tests/interview/plans.ts`      | `tests/interview/interview.test.ts`               |

### Add a famous system

Copy a neighbour in `src/core/ops/library/` and edit it. `FamousSystem` in `system.ts` documents each field. Use only
public figures, and link to what the engineers published. `npx vitest tests/ops/library.test.ts` checks that it
survives its worst hour and a power cut.

### Translate

English is written in the code, and each language is a folder in `src/locales` with JSON files:

```json
"Survive {waves} waves with error budget to spare": "Survivre à {waves} vagues sans épuiser le budget d’erreur"
```

- **Correct a text**: change the right-hand side. Keep the `{holes}`: the game fills them.
- **After a change to an English text**: `npm run i18n fr` (then `es`) adds what is new, removes what is gone, and leaves
  the new texts empty for you to fill. The tests fail until all are filled.
- **Add a language**: add it to `LANGUAGES` in `src/core/shared/i18n.ts` and to the save in `src/client/ui/storage.ts`, then
  run `npm run i18n de`.

In the code, a text for players goes through `t('Wave {number}', { number })`. Write whole sentences: pieces glued together
rarely survive another grammar. Levels, cases and systems need nothing, because their lists are translated as a whole.

Write like a native, not like a dictionary. Engineers say “load balancer” in French too.

### Add a node type

A new part must teach an idea that no existing part teaches. A bigger version of one is an upgrade. A
part that replaces a simpler one is an evolution: name it in the simple one's `evolvesInto`.

1. `src/core/ops/types.ts`: add its name to `ComponentKind`. `npm run typecheck` now points at the two
   places below until they are complete.
2. `src/core/ops/components.ts`: add its entry to `COMPONENTS`: price, speed, texts, colour (`helps`) and
   links (`calls`, `calledBy`). `ComponentSpec` documents each field. The order of the entries is the order
   of the palette.
3. `src/client/ui/icons.ts`: draw an icon, 24×24, lines only.
4. Introduce it in a level, as below.
5. `npm run docs` adds it to [docs/COMPONENTS.md](docs/COMPONENTS.md). The tests fail until it is there.
6. Run `npx vitest tests/ops/components.test.ts`. It says in words what types cannot see, such as a
   part that nothing can be wired to.

The simulation handles what an entry can say. A part that behaves like no other also needs code in
`src/core/ops/routing.ts` or `sim.ts`, and a test in `tests/ops/sim.test.ts`.

### Add a campaign level

1. Copy a level in `src/core/ops/levels/act*.ts` and edit it. The `Level` type in
   `src/core/ops/level.ts` documents each field. Each part is introduced by one level only: a level that
   gives a known part a new use lists it in `revisits`.
   A level that `earns` a part hands it over to the provider for the levels that follow. Until then it is a machine of the player,
   which `src/core/ops/levels/index.ts` works out from the order of the levels.
2. In `unlocked`, list what the level needs and the mistakes worth making, such as a replica where writes are
   the problem. Leave out what has nothing to do there: a CDN where nobody asks for files is noise, and the
   tests refuse it. One such mistake is enough. What stands on the board already and needs no second one goes
   in `given` too: it is only offered to those who removed theirs.
3. In `src/core/ops/solutions/act*.ts`, write the solution. Players can read it and watch it, so it has an
   `answer` to the question of the level (`clue`), what to build before each wave, and `why`. A wave that needs
   nothing begins with "Nothing to add." Where arrows would cross, add tape: `'web api > cache db @ 9 5'` goes around
   these links, and sits on that square.
4. Run `npx vitest tests/ops/solution.test.ts tests/ops/levels.test.ts`. It checks that the solution wins with
   the money of the level, twenty times out of twenty and mostly with three stars, that building nothing
   loses, and that random players who avoid the part you introduce cannot master the level. If they
   can, it does not teach its lesson.
5. `npm run balance` shows how both builds fare, wave by wave. Then play it.
6. On the map, the level stands near an office. To give it a building of its own, draw one in `src/client/campaign/city/companies.ts`.
   The road is laid again, and `tests/client/campaign-map.test.ts` checks that nothing covers it.

You can sketch a level in the stage builder first (`#/builder`). The exported file uses the same fields as a
level, so `waves`, `prebuilt` and `regions` can be copied over. A level also needs what it teaches: `introduces`,
`clue`, `estimate`, `debrief`, `quiz` and a solution. The numbers in an `estimate` that come from the board are checked in
`tests/ops/estimates.test.ts`.

### Add an interview case

1. Copy a file in `src/core/interview/cases/` and add it to `INTERVIEWS` in
   `src/core/interview/index.ts`. The `Interview` type documents each part.
2. In `tests/interview/plans.ts`, write a sound design and name the part it cannot do without.
3. Run `npx vitest tests/interview`. It checks that the design passes, and fails without that part.
   `npm run balance:interviews -- <id>` shows how both fare.

These rules keep a case honest:

- Mark an option `weak` only if you can explain why in one sentence. If it depends, it is `fair`.
- Answers have consequences: list them under `loadTest.effects`, with the reason in plain words.
- An answer that implies a part belongs in `promises`, so that the board can be checked. If several
  parts would do, list them all.
- Players also meet the case after the levels of its `act`. An option about a part that is taught later has a `later`: the
  answer that stands there until then. A follow-up has `needs`. `tests/interview/campaign.test.ts` checks both.
- Mark an estimate `exact` when it is a small count and only the right number deserves full marks.
- The steps of `trace` have one defensible order. Steps that could be swapped go in a group.
- The best answer must not stand out by its length. A test compares them over all cases.

## What is still missing

The game stays with core concepts, so nothing is specific to a cloud vendor or an orchestrator. That is by choice. The rest
is a good place to help:

- Losing a whole region, and writing in several at once
- Consensus and leader election
- Splitting a product into services, and how they find each other
- Query plans, isolation levels, and other kinds of NoSQL store
- Social graphs, recommendations and ranking
- Identity, permissions, encryption and privacy
- Backups, and moving data without downtime

## Host your own copy

`npm run build` makes a folder of plain files, `dist`, that any web host can serve. `npm start` shows it on
http://localhost:3000. The [licence](LICENSE) allows it: keep its text with your copy. Set
`VITE_SOURCE_URL` to the address of your source when you build, and the home page links to it.

`.github/workflows/pages.yml` publishes to GitHub Pages on each push to `main`, once the repository is public and
Settings → Pages → Source is “GitHub Actions”.

Any folder of any host will do, and there is nothing to configure. To install the game and to play it offline, browsers ask for `https`.
The host must serve the files as they are: if it rewrites one, the game still runs, but only with a network.

A stage saved as `public/stages/<name>.stage.json` opens for all your players at `#/import/<name>`.

## Rules of the code base

1. **`src/core` is deterministic.** The same seed gives the same outage, so tests can replay it: no clock,
   no `Math.random`, no browser. ESLint tells you.
2. **A change in `src/core` comes with a test.**
3. **Teach something true.** Simplify, but never state something an engineer would call wrong.
4. **One colour code.** Colour tells the kind of traffic (`src/core/ops/flows.ts`). Green, amber and
   red outlines tell health. Colour is never the only signal.
5. **Everybody can play.** What a mouse can do has a key too, and the browser tests check every page for accessibility.
6. **The licences of others travel with the game.** The build collects them in `licences.txt`, and stops if one is missing.

By contributing you agree that your work is published under the [licence of the project](LICENSE), MIT.

Found a security problem? Please follow [SECURITY.md](SECURITY.md) instead of opening an issue.
