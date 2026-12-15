# DREAMFALL online — private room test (website + PC together)

Beta 0.3.0-beta.3. **Private-room test only**: no public matchmaking, no
accounts, no anti-cheat. Anyone with the server address + room code can join,
so share both only with your friend.

## How Chris + a friend play (same Wi-Fi / LAN — works today)

1. On the host PC, from the repo root:
   ```bash
   pnpm install --frozen-lockfile
   pnpm build
   pnpm mp:server
   ```
   The server prints `http://localhost:8932` and serves BOTH the website
   and the room WebSocket on that one port. Zero extra dependencies.
2. Find the host PC's LAN address (Windows: `ipconfig` → IPv4, e.g.
   `192.168.1.42`). The shareable address is `http://192.168.1.42:8932`.
   Allow Node through Windows Firewall when prompted (private network).
3. Chris: open that address in a browser **or** launch the PC exe. In
   PLAY → 🌐 ONLINE — PRIVATE ROOM, set name + arena, paste the server
   address, hit **＋ CREATE ROOM**. You get a 6-letter code.
4. Friend: open the same address (browser) or the exe, paste the same
   server address + the code, hit **JOIN**.
5. Both hit **▶ DROP IN**. Bots fill the room to 8 combatants; a bot
   leaves each time a human joins. Kills/deaths, health/shield and
   respawns (3 s) are server-owned. If someone's connection drops, the
   client auto-reconnects and the slot + score are held for 90 s.

Same-PC test: browser tab + exe, server `http://localhost:8932`, create in
one, join with the code in the other. Deep link prefill:
`?mp=ABC234&server=http://192.168.1.42:8932`.

## Internet play (needs a public server address)

A room code alone does not make a home PC reachable. Options, in order:

1. **Persistent Node host (recommended, free tiers exist):** deploy this
   repo to any always-on Node host (Render/Railway/Fly-style). Build:
   `pnpm install --frozen-lockfile && pnpm build`. Start:
   `pnpm mp:server` (honours `PORT`; `DREAMFALL_DIST` overrides the web
   build path). Then everyone uses that host's `https://…` address as the
   server address — the client upgrades to `wss://` automatically.
   Vercel alone cannot host the room server (serverless, no long-lived
   WebSocket); Vercel can host the static website, which then needs the
   separate `wss://` server address pasted in. Note: an HTTPS page cannot
   connect to a plain `http://` LAN server (mixed-content blocking) —
   internet play needs the TLS host.
2. **Port forwarding:** forward TCP 8932 on the router to the host PC and
   share `http://<public-IP>:8932`. Works, but exposes the port; only
   while testing, and only with people you trust.
3. **Tunnel:** a temporary tunnel (e.g. Cloudflare Tunnel) to
   `localhost:8932` gives an `https://` address with no router changes.

### Deploy status (Dec 14 evening, honest)

Web deploy to Vercel was attempted via the connected Vercel account
(team planetX): no existing DREAMFALL project, and this repo has no git
remote, so there is nothing for Vercel to pull. The connector's
inline-files deploy cannot carry the ~5.9 MB build (per-argument size
limit). Unblock, either: (a) push this repo to GitHub and create/link a
Vercel project (build `pnpm --filter @dreamfall/game build`, output
`apps/game/dist` — `vercel.json` already says this), or (b) run
`vercel deploy --prod` from the repo root on a PC with the Vercel CLI.
The room server still needs option 1/2/3 above either way. No paid
resource was created.

## Architecture (honest)

- `apps/server` — zero-dependency Node http + hand-rolled RFC6455
  WebSocket. Serves the web build and rooms on one port (`PORT`, default
  8932). `/health` returns room/player counts.
- `apps/server/src/room.ts` — pure room logic, unit-tested: codes, bot
  fill/leave, server-owned health/shield/kills/respawn, ray-vs-sphere
  shot resolution (headshot ×1.8, damage capped), movement speed clamp,
  disconnect hold + token rejoin, bot AI (chase/strafe/fire).
- Client (`apps/game/src/net/mp.ts` + Game/App): 15 Hz state send,
  10 Hz snapshots, interpolated remote avatars with name tags + health
  bars, server tracer/hit events, kill feed, scoreboard HUD, ping,
  auto-reconnect with backoff.
- Trust model: movement is client-reported with a speed clamp; shots are
  server-resolved against player spheres but **not** occluded by arena
  cover, and server bots run on the ground plane without arena collision.
  Fine for a private test with a friend; not a public-matchmaking claim.
- Verified: room unit tests (8) + `node tools/mp-smoke.mjs` two-client
  WebSocket smoke (create/join/bot-fill/state sync/shot/rejoin/bad-code/
  static serving) — PASS Dec 14.
