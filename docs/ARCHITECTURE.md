# Architecture

```
src/core     the rules: pure, deterministic TypeScript, no I/O
  ops/       campaign simulation, components, levels, advisor
  interview/ interview questions, load tests built from answers, scoring
  shared/    seeded random numbers, result type, translations
src/client   the browser: Lit for panels, Canvas 2D for the board
```

There is no server: the build is a folder of plain files. `client` may import `core`, never the reverse.
Interviews build on the campaign, which knows nothing of them. `eslint.config.js` enforces both.

The same seed always gives the same run, so that a test can replay an outage. The linter keeps clocks, unseeded
randomness and browser features out of `core`.

## Campaign simulation

`OpsSim` advances 20 times per second. Every request is an object that travels along links, waits
in queues and **holds a slot in each component that is waiting for an answer**. Most of what the
campaign teaches is not scripted; it follows from that one rule:

- A slow database fills up the servers that call it, so the failure appears one layer up.
- A cache helps because hits never take a database slot. It starts cold, so losing it hurts twice.
- A queue helps because the caller is released at once and the work waits its turn.

A level may list `regions`. The first is home, and each of the others is an area of the board with its own
internet entry (`sim.sources`) and a round trip in milliseconds. `regions.ts` holds the one rule of
geography: a wire between two regions is longer by that distance. Everything else follows from the travel
time of requests, so the simulation has no special case for CDNs. A file that comes back too late is counted
in `totals.slow` and costs `SLOW_PENALTY`. Without `regions` none of this runs, and not even a random number
is drawn for it.

With two regions or more, `shoresOf` also gives the users near home a place, `NEAR_PING` away.

With `zones`, the home region starts at column `REGION_LEFT`. `canStand` keeps machines inside it, and `inBothZones` says what
survives the loss of one.

“Under the hood” draws the same simulation without the lane: `flat.ts` says which machines a part stands for, and where they go.

Other rules are switched on by a level in the same way, and cost nothing elsewhere: `copiesLag` (databases are
Fast or Safe), `retries` (people press refresh), `ceilings` (rate limiters shed load), and `hot` and
`cold` on a spawn. A new rule of this kind needs a field in `level.ts`, a test in `tests/ops/sim.test.ts`, and an
insight in `advisor.ts` that names the problem in plain words.

`components.ts` says everything about each component in one entry: price, speed, links, colour, texts, and
what it may evolve into. The rest of the code asks what a part does (`runsCode`, `instances`, `copy`)
and uses its name only for what is one of a kind.

`incidents.ts` holds what goes wrong by plan or by monkey (power cuts, crashes, a cut line), and `bugs.ts` what a bad
release brings. Both act on the simulation through a small interface, and know nothing of requests.

`tape.ts` bundles arrows for the eye. It only adds and reads links, so the simulation never asks about it.

`arrivals.ts` decides who comes and when, `scaling.ts` how groups grow and shrink, and `outcome.ts` what a run was worth.
`node.ts` says what a new part looks like, and what a quiet night does to it.

`routing.ts` decides how a component picks the next hop. `advisor.ts` reads
the state of the simulation and turns it into plain-language advice. Levels are data
(`levels/act*.ts`).

`diary.ts` records, during a wave, where each failure began: a server that only waits for a slow database is not to blame.
`post-mortem.ts` reads it after a defeat, to say what to fix first.

`solutions/act*.ts` holds one design per level, as steps that a player could take. `solution.ts` takes these steps on a
simulation, and tells what changed on the board. The tests, the solution screen and its live demonstration all use it,
so what players are shown is what was tested.

In the browser, `ops-screen.ts` runs the clock and shows the panels, `board-input.ts` turns pointers into commands and
selections, `board-cursor.ts` does the same for the keyboard, and `board-renderer.ts` draws. They share one `BoardView`, which
the renderer only reads.

## Stages

A stage is a scenario that a player built. `src/core/ops/stage.ts` owns the file format: a zod schema
with limits, since files come from strangers, and a `version` for later changes. `reviewStage` lists what
cannot be answered, and `rehearse` runs the starting board with nobody playing. In the browser,
`src/client/builder` puts forms next to the same board screen as the campaign, through its `design`
property. Each stage is stored in `localStorage` as the file that an export would give.

The famous systems in `library/` are data too: named parts, wires as text (`'web > cache queue'`), ideas and sources.
`asLevel` turns one into a level. To add one, copy a neighbour. The tests play it.

`stage-guide.ts` explains the format to a language model, with every part and price taken from the game's data. The stage
builder copies it for any assistant, and `scripts/mcp.ts` serves it over MCP. What comes back is a stranger's file
like any other, so it goes through `importStage`.

If you add a field to `Scenario` that authors should control, add it to the schema as optional, so that
older files still open.

## Diagrams

`scripts/diagram` draws an architecture from text, for `npm run diagram` and the MCP server. It uses the names, icons, colours
and links of the game. `docs/COMPONENTS.md` is written by `npm run docs` from the same data, and `tests/docs.test.ts`
fails when a component is missing from it.

## Interviews

An `Interview` is plain data (`cases/*.ts`). `load-test.ts` applies the effects of everything answered
so far and returns a scenario for the same `OpsSim` the campaign uses, along with the reasons shown to
the player. `scoring.ts` reads the finished simulation
into a `RunReport`, picks the follow-up questions that this run calls for, and grades the whole.
`promises` in a case link an answer to the component it implies. `missingParts` compares them with the
board, and the first contradiction becomes a follow-up question.
Options are shuffled on each attempt.

## Languages

`shared/i18n.ts` holds the chosen language and its texts. English is written in the code, and is the key to its
translations in `src/locales`, so a new level is still one file, and an English text that changes shows up as a missing
translation. `client/main.ts` loads the language before it loads the rest of the game. That is why a text can be translated
where it is defined, once, and why changing the language reloads the page. Whatever `main.ts` needs before that, such as the
save, must not load a module that holds texts.

## Client

The campaign is a map. `campaign/path.ts` lays out the road of one world: across in shares of the width, down in pixels, so
nothing has to be measured. `atlas.ts` joins the worlds, once for upright phones and once for wider screens, `progress.ts` says which level is
where, and `map.ts` draws it. `walk.ts` moves the founder along the same curves. The save remembers the last stop (`stop`), so that a win
is followed by a walk.

The pictures of the campaign are in `campaign/scenes`, one file per act, and `roadside.ts` for what stands along the road. A scene is a function of the difficulty: `only`
draws what belongs to one of them. `ink.ts` has the brushes, `cast.ts` the people and the monkeys, `props.ts` the rest.

Components extend `LightElement`: Lit without shadow DOM, so one set of stylesheets and design
tokens (`styles/tokens.css`) applies everywhere. Canvas code cannot read those cheaply, so
`ui/theme.ts` mirrors them.

Renderers read the simulation and never modify it. All changes go through its public methods.

**Keyboard and screen readers.** The board is a canvas, so it says nothing by itself. `BoardCursor` moves a square with the
arrow keys, and puts what is on it into words, in a line that only screen readers see. Whatever a mouse can do to a design has
a key as well, except tape, which is only for the eye. `tests/e2e/accessibility.spec.ts` checks every page.

**Updates.** Files have new names in each version, and the old ones disappear. `ui/update.ts` loads the page again when a file of
an old page is gone.

**Phones.** A stage is made to be played with the phone on its side. `ops/phone-hud.ts` then replaces the top bar and the panels: the
board fills the screen between two rails, the parts under the left thumb and the big button under the right one. A touched part shows what
can be done with it, and its numbers one tap later. Whatever nobody needs during a wave is behind the settings button. Held upright, the
phone is asked to turn (`ui/device.ts` does it where the browser allows it). Those who refuse get a board that pans sideways, with
the parts below it. The home page and the campaign keep one big button in sight, and `styles/phone.css` has the rest. A tap does what a click does. `BoardInput` tells a finger that pans from one that takes hold of
a part.
