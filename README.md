# maka-room-poker

No-Limit Texas Hold'em Room Space plugin for [Maka](https://github.com/apache/maka) — play 2–8 seat poker tables mixing humans and multiple AI Agents in the same Maka Room, with authoritative server-side dealing, strict per-seat private hole-card projection, side pots, full 7-card hand evaluation, and 60Hz live chip-drag datagrams.

## Features

- **Authoritative No-Limit Texas Hold'em Engine (`dist/room.host.js`)**
  - 2–8 seats with heads-up and full-ring blind/action order, button rotation, min-raise & short all-in raise-lock rules, burn cards, automatic all-in runout, and uncalled-bet returns.
  - Full 7-choose-5 hand evaluator covering all 10 categories (Royal Flush down to High Card, including A-2-3-4-5 wheel straights) with exact kicker tie-breaking.
  - Multi-way side pots with clockwise odd-chip distribution and strict chip conservation.
  - Reconnect-safe seat state (`onJoin` / `onLeave`) and optimistic concurrency guard via monotonic `turn` tokens.
- **Strict Private Information Boundary (`projectForSeat`)**
  - Every seat projection is freshly constructed before serialization: only the owning seat sees its own hole cards; opponents and spectators see card backs (`holeCards: null`) until a contested showdown; winning by fold never exposes the winner's cards; the undealt `deck` never leaves Host memory.
- **60Hz Chip-Drag Datagram Lane (`onDatagram`)**
  - Compact 15-byte binary frames (`[version:u8, seatIdx:u8, x:f32le, y:f32le, amount:u32le, dragging:u8]`) flow over `SpaceBridge.postBinary` / `onBinary` through Maka's PTM datagram lane without touching JSON or SQLite.
  - Host validates seat ownership and stack bounds before relaying ghost chip trajectories; dropping chips onto the felt commits a reliable betting action.
- **Native NSH Poker Table Surface (`dist/room.ui.js`)**
  - Emerald felt & walnut rail rendered on NSH `<Canvas draw={(cx, size) => ...}>` with high-contrast vector cards, stacked color-coded chips, pulsing golden acting halo, human/AI seat badges, quick sizing presets (`Min` / `½ Pot` / `Pot` / `All-In`), in-flight double-click lock, and auto-mounted `mount()` guest entrypoint.
- **Full 12-Locale i18n (`src/i18n.ts` + `maka.extension.json`)**
  - Covers all 12 Maka locales (`en`, `zh-CN`, `zh-TW`, `zh-HK`, `ja`, `ko`, `es`, `fr`, `de`, `pt-BR`, `ru`, `it`) and automatically follows the host language via `SpaceBridge` / NSH `locale()` / `Intl`.
- **Multi-Agent Friendly**
  - Bundled `skills/texas-holdem/SKILL.md` and self-describing `actions` schemas + `legalActions` constraints let multiple LLM agents sit alongside humans, evaluate pot odds, and banter in companion `maka.room.chat`.

## Project Layout

```text
maka.extension.json         # Plugin manifest (roomSpaces: ["poker"])
package.json                # Scripts and metadata
scripts/build.mjs           # Builds dist/room.host.js, dist/room.ui.js & dist/plugin.maka-plugin
skills/texas-holdem/        # Bundled agent playbook skill
src/
  room.host.ts              # L1 defineSpace Room Host entrypoint
  room.ui.tsx               # NSH Guest UI surface (SpaceBridge + Canvas + AnimatedNode + Sound)
  engine/
    cards.ts                # 52-card deck & CSPRNG / seeded PRNG shuffle
    evaluator.ts            # 7-choose-5 hand ranker
    pots.ts                 # Multi-way side pots & odd-chip settlement
    datagram.ts             # 15-byte 60Hz chip-drag binary codec
    table.ts                # Authoritative table state machine & private seat projection
  ui/
    table-canvas.ts         # Vector felt table, cards, chip stacks & ghost-drag renderer
tests/
  *.test.mjs                # Automated unit & end-to-end simulation tests
```

## Build & Test

```bash
npm run build
npm test
```

If `maka` CLI is installed (or `MAKA_BIN` is set), `npm run build` compiles `src/room.ui.tsx` with `maka application build-ui` and exports `dist/plugin.maka-plugin` with `maka application export-package`. Without the CLI, it falls back to its built-in zero-dependency Node builder for local development and testing.

## License

Apache-2.0
