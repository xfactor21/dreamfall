# DREAMFALL 0.24.7 — Campaign co-op + LAN (invite multiplayer in campaign)

## How to play
🌐 ONLINE → 🤝 CAMPAIGN CO-OP → pick chapter → CREATE ROOM → share code.
Friend: 🌐 ONLINE → JOIN with code → DROP IN CO-OP. Up to 4 humans,
any chapter 1-6, drop-in mid-chapter at the party checkpoint.
Host should drop in first (or guest waits at checkpoint sync).

## Authority model (honest)
Host-authoritative, server = relay + player positions:
- Host client runs LinearDirector + enemy AI (enemies target nearest
  human). Host broadcasts world snapshots 10 Hz: section/phase/waves,
  checkpoint, counters (shards/objective hits/resonant/kills), timers,
  every enemy transform/health/death.
- Guests replicate enemies as puppets (no local AI), send damage /
  AoE / objective-hit / shard intents; host applies and confirms via
  snapshot. Guest death = shared checkpoint, section does not reset.
  Host death resets section for the party (epoch bump, guests re-seek).
- Reach/defend/charge/trigger objectives count ANY human in the ring.
- Enemy shots aimed at a guest relay damage; guest applies own
  cover/env multipliers. No friendly fire. No bots in co-op rooms.
- Host leaves/disconnects: first connected human promoted (director
  continues from replicated state; epoch bump).
- Finish: host completion finishes the chapter for everyone; each
  client saves rewards locally.

## Limits (not faked)
- Production room server must run this build for co-op relay; older
  server ignores coop messages (arena still works). Render deploy of
  apps/server required after push.
- Guest grenade/ability/projectile damage routes through host intents;
  guest destructible AoE is flat-amount approx. Queen hazards/nova and
  Hatter riddle toasts are host-simulated (guest sees replicated Queen
  health/position; hazard damage to guests not relayed yet).
- Cinematics play per-client; a guest in a cutscene can fall behind
  (checkpoint teleport on next section change catches them up).
- Private-test trust model unchanged: room code only, no anti-cheat.
- Two-real-devices playtest still owed. Automated audit Dec 24:
  typecheck clean all packages; targeted mp/lan/room/discovery/bots/
  linear 109/110 (1 pre-existing Cheshire placement count 11 vs 12);
  `node tools/mp-smoke.mjs` PASS — arena BR two-client (create/join/
  state/shot/rejoin/bad-code) AND campaign two-client (ch4 room, no
  bots, hello/world/damage relay, no friendly fire). LAN UDP reply
  unverified in the build sandbox (UDP loopback blocked even
  same-process; smoke reports UNVERIFIED, `MP_SMOKE_STRICT_LAN=1`
  requires it on a real PC). AUDIT PASS.

## LAN discovery + hosting (0.24.7, PC exe)
- 🏠 HOST ON LAN (in 🌐 ONLINE): the exe starts the real room server
  embedded in the game (apps/server bundled to
  apps/desktop/src/mp-server.cjs by tools/build-desktop-server.mjs),
  port 8932 (ephemeral fallback if taken). CREATE ROOM as usual —
  arena or campaign co-op, same code flow, no Render/internet needed.
- 📡 FIND LAN GAMES: other exes on the same Wi-Fi/LAN UDP-broadcast
  (port 8933, apps/server/src/discovery.ts); hosts answer with name,
  room/player counts, version. Tap host -> JOIN with room code.
- Browser friends on the same Wi-Fi can open http://<host-ip>:8932
  (the LAN host serves the web build) and join with the code.
  Browsers cannot scan (no UDP) — LAN buttons only exist in the exe.
- Windows Firewall will likely prompt on first HOST/scan: allow
  Private networks. Guest Wi-Fi/AP isolation can block discovery and
  direct connections; typing ws://<host-ip>:8932 is the fallback.
- The standalone server (`pnpm mp:server`) also answers discovery.
