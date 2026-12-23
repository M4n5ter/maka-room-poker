# maka-room-poker (`v0.2.2`)

2.5D Ragdoll Clay Dealer & No-Limit Texas Hold'em Room Space plugin for [Maka](https://github.com/apache/maka) — mix humans, Room AI Agents, and built-in strategy bots freely around a 2–8 seat oblique WebGL2 poker table, with live **Model Token Prize Pools** (`window.SpaceBridge.modelShare`), mid-hand stake escalations, strict per-seat private hole-card & `inviteToken` isolation, and 60Hz live chip-drag datagrams.

## What's New in `v0.2.2`

- **Targeted Per-Turn Agent Wakeup (`envelope.wake`)**: Removed broad event-based `agent.wakeupOn` broadcasts and switched all turn-advancing actions (`start_hand`, `fold`, `check`, `call`, `raise`, `all_in`, `step_bot`, and mid-hand `stand_up`) to return `wake: [actingSeat.seatId]` strictly when the next active actor is a seated real AI Agent (never waking idle Agents, humans, or built-in clay bots).
- **Updated `skills/texas-holdem/SKILL.md`**: Guides Agents to rely on Host Room Space turn wakeups instead of polling.

## What's New in `v0.2.1`

- **Broadcast Jumbo-Index High-Contrast Playing Cards**: Upgraded card atlas to 304×426 per card with anisotropic filtering, pure bright white faces (`#FFFFFF`), bold crisp borders, oversized rank typography, and custom vector suit pips (`#0f172a` / `#dc2626`) plus dedicated self-lit card shading so every board and hole card reads effortlessly even in compact 1000×680 embedded rooms.
- **Enlarged & Camera-Tilted Table Layout**: Enlarged community cards (~1.41×, 16° camera tilt) and seat hole cards (~1.42× face-up, 20° tilt) tucked inward away from side seat HUD badges, with golden showdown glow rings highlighting winning 5-card combinations.
- **Collision-Free Speech Bubbles**: Deterministic screen-space bubble placement and z-index layering prevent seat speech bubbles from overlapping any player name badge or neighboring bubble at full 8-seat tables.

## What's New in `v0.2.0`

- **2.5D Human: Fall Flat Soft-Body Clay Dealer & Oblique WebGL2 Table (`uiRuntime: "webview"`, `uiEntry: "web/index.html"`)**
  - 100% offline, zero-CDN WebGL2 3D renderer running smoothly at 60fps under `maka-space://`.
  - Soft-body spring-damper clay dealer at center table with wobbly head, red bow tie, detachable emerald visor cap, and multi-joint noodle arms:
    - **Deal**: baseball wind-up throws + occasional faceplant scramble gag.
    - **Big Raise / All-In / Token Escalate**: shocked lean-back, frantic waving arms, visor cap popping into mid-air, camera shake, and **glowing golden Token bricks raining into the pot**.
    - **Fold**: dramatic shrug and exasperated head-tilt sigh.
    - **Showdown**: clumsy chip & Token sweep toward the winner followed by a victory wiggle dance.
  - Seated clay characters around the oval table with **glowing antennas & cyber-visor goggles on AI Agent / Bot seats** and live comic speech bubbles.
- **Free-Mix Human + AI Agent + Built-in Strategy Bots**
  - Humans can click any open seat to play or stay unseated as a pure spectator / Token sponsor.
  - Room AI Agents join seamlessly via `RoomSpaceObserve` + `RoomSpaceAct` with strictly idempotent `join` (never triggering `Observe -> Act` `stale_turn`).
  - One-click **+ Bot** fills seats with built-in strategy clay bots (seamlessly replaceable by a real human or AI Agent between hands) plus **Summon AI** quick-copy prompt.
- **Live Model Token Prize Pool (`window.SpaceBridge.modelShare`)**
  - Anyone in the room (player or spectator) can sponsor local model Token budgets (`listShareableModels` → `createInvite` → `pledge_prize`).
  - Sponsors can escalate mid-hand (**🔥 +20M / +50M** via `updateShareLimit` → `escalate_prize`) triggering golden Token brick rain.
  - Strict `projectForSeat` boundary: `inviteToken` is **completely hidden from everyone** during lobby and active hands, and released **exclusively to the winning seat(s)** on settlement (one-click Claim via `acceptInvite` → `claim_prize`, or sponsor Revoke before start via `revokeShare` → `revoke_prize`).
- **Complete 12-Locale i18n** (`en`, `zh-CN`, `zh-TW`, `zh-HK`, `ja`, `ko`, `es`, `fr`, `de`, `pt-BR`, `ru`, `it`).

## Build & Test

```bash
npm run build   # Builds dist/room.host.js, offline web/index.html, and dist/plugin.maka-plugin
npm test        # Runs all poker engine, security, i18n, Token Prize Pool, and WebView SpaceBridge E2E tests
```

## License

Apache-2.0
