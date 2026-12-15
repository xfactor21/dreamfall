# @dreamfall/server — private-room multiplayer server

Zero-dependency Node server: serves the built website AND the room
WebSocket on one port (default 8932). Bots fill empty slots to 8
combatants. Private room-code test only — no public matchmaking,
no accounts, no anti-cheat claim.

```bash
pnpm build          # from repo root, builds apps/game/dist
pnpm mp:server      # or: pnpm --filter @dreamfall/server start
```

Env: `PORT` (default 8932), `DREAMFALL_DIST` (web build path override).
`GET /health` → `{ok, rooms, players}`.

Full Chris + friend test steps, LAN/internet options and architecture:
`../../docs/MULTIPLAYER-PRIVATE-ROOM.md`. Room logic is pure and
unit-tested (`src/room.test.ts`); two-client smoke:
`node tools/mp-smoke.mjs` from the repo root.
