# For AI assistants

System Design Game is a browser game that teaches system design. This file says how to draw an architecture with its
components, how to write an exercise, and how to change the code.

## Where to look

| For                                                         | Read                                         |
| ----------------------------------------------------------- | -------------------------------------------- |
| every component: what it does, and what it may be linked to | [docs/COMPONENTS.md](docs/COMPONENTS.md)     |
| the rules of the game, and what each one teaches            | [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)   |
| how the code is organised                                   | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| how to add a component, a level, a case or a translation    | [CONTRIBUTING.md](CONTRIBUTING.md)           |
| real architectures, written as text                         | `src/core/ops/library/`                      |

## Draw an architecture

1. Read [docs/COMPONENTS.md](docs/COMPONENTS.md). Use only the components it lists, by the name in `code`.
2. Write a JSON file. Positions are worked out for you.
3. Run `npm run diagram <file>`. The picture is an SVG file, next to yours.
4. If something is wrong, nothing is drawn, and each problem is explained. Correct the design, not only the text.

```json
{
  "title": "Photo sharing",
  "parts": {
    "edge": "cdn",
    "photos": ["storage", "Photos"],
    "balancer": "lb",
    "web": ["asg", "Web servers"],
    "popular": "cache",
    "accounts": ["db", "Accounts"]
  },
  "wires": [
    "www > edge balancer",
    "edge > photos",
    "balancer > web",
    "web > popular accounts photos"
  ]
}
```

- `parts`: a name of your choice, then the component, or `[component, label]`. A label has 28 characters at most.
- `wires`: `"web > cache db"` draws two links. They go from the one that asks to the one that answers.
- `www` is the users. For several regions, use `www`, `www2` and `www3`.
- `monitor` has no wires.

[docs/diagrams/url-shortener.json](docs/diagrams/url-shortener.json) is a longer example, and gives this:

![A URL shortener](docs/diagrams/url-shortener.svg)

### What makes a good diagram

- Start from what the system must do, and from numbers: how many requests, how much data, how fast.
- Each component answers a need that you can name. If you cannot, leave it out.
- Show what happens when one of them dies: a second server, a copy of the data.
- Put slow work behind a queue. Keep files away from the servers.
- Ten boxes are read, thirty are not. Say in words what you left out, and why.

## Write an exercise

A diagram stands still. A stage is played: traffic arrives, and a bad design fails. The MCP server of this repository
has the tools (`.mcp.json`, or `npx tsx scripts/mcp.ts`). Start with `stage_guide`, then use `save_stage`, which plays the
stage and says whether it can be won. The same server draws diagrams, with `diagram_guide` and `draw_diagram`.

## Change the code

- `npm run check` must pass: formatting, lint, types, tests and their coverage. `npm run fix` repairs the first two.
- `src/core` is deterministic, and never imports `src/client`.
- After a change to a component, run `npm run docs`. After a change to an English text, run `npm run i18n fr` and
  `npm run i18n es`, then translate what is empty.
- Teach something true. Simplify, but never state something that an engineer would call wrong.
- Write short, plain sentences.
