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

## 0.15 Phase B — code generation fix (Dec 20 playtest)

Chris: "multiplayer not working, generating a code just not working
at all." Root cause: production is static Vercel hosting with no room
server behind it, CREATE ROOM tried `wss://<the static site>`, failed,
and the client retry-looped "reconnecting" forever without ever
showing a code. Now:

- CREATE ROOM generates the 6-letter code **client-side, immediately**
  and shows it while the server connection is attempted. A server
  welcome replaces it with the server's code.
- If no room server answers (refused or 6s timeout), the lobby lands
  in an honest **LOCAL ONLY** state: code + bot-filled roster on this
  device, DROP IN vs BOTS in the chosen arena, RETRY SERVER button.
  A friend still cannot join that code — that needs the server app
  deployed to a persistent Node host (option 1 above), a LAN host, or
  a tunnel. Nothing in the UI claims otherwise.
- JOIN to an unreachable server fails plainly with RETRY (no fake
  lobby, no infinite reconnect). Reconnect-with-backoff only runs
  after a real server welcome (the 90s slot hold).
- Verified headlessly: `apps/game/src/net/mp.test.ts` (code gen,
  local fallback, timeout, welcome replacement, join error, rejoin)
  + `node tools/mp-smoke.mjs` two-client real-server flow PASS.

**Infra still owed for internet play:** deploy `apps/server` to an
always-on Node host (Render/Railway/Fly-style, honours `PORT`), then
paste its `https://…` address as the server address in the lobby (or
bake it as the production default once it exists). Vercel alone
cannot host it.

## Deploy-ready configs (Dec 21, prepared, NOT deployed)

Repo root now carries `Dockerfile` + `.dockerignore` (WS-only image:
node:22-alpine + tsx + `apps/server/src`; runtime imports are node
builtins + `./room`, protocol is type-only — no workspace install, no
game build, static 404s, `/health` + WS upgrade only; honours `PORT`),
plus `render.yaml` (Free instance), `railway.json` (Dockerfile build,
/health check) and `fly.toml` (shared-cpu-1x 256 MB, auto-suspend).
Standalone layout verified locally Dec 21: `/health` ok, WS create
returned a room code with bot fill to 8, no dist present.

$0 ranking (Dec 2026 pricing, verify at signup): **Railway Free** —
$5/mo usage credit, no card, sleeps after 5–10 min without outbound
traffic, wakes on next request; **Render Free** — $0, 512 MB, sleeps
after 15 min idle, ~1 min wake (longer than the client's 6 s CREATE
timeout, so first attempt lands LOCAL ONLY, RETRY SERVER then works),
750 instance-hours/mo. Fly smallest always-on ~$2.19/mo (possible
$5/mo personal-org credit with card — reports conflict). Koyeb free
instance exists but new signups are pushed to Pro $29/mo + card hold.
Oracle Always Free VM is truly always-on $0 but needs card + VM/TLS
ops. Cloud Run free tier ~67 vCPU-hours and WS capped at 60 min.

After deploy: paste the host `https://…` URL as server address in the
lobby (client upgrades to wss://, saved in localStorage), or bake it
into `defaultServerUrl()` in `apps/game/src/net/mp.ts` and redeploy
Vercel. Client pre-warm shipped Dec 21 (still 0.15.0, no version
bump): opening the online lobby fires a best-effort `GET /health`
(`prewarmMpServer`/`mpHealthUrl` in `apps/game/src/net/mp.ts`,
no-cors, never throws/blocks; re-pings debounced if the server
address is edited while open; no-op for the same-origin Vercel
default) so free-tier wake overlaps reading/typing instead of
CREATE ROOM's 6 s timeout. Hitting CREATE instantly on a sleeping
host can still land LOCAL ONLY — RETRY SERVER then works.
