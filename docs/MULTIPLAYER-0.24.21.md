# DREAMFALL multiplayer — code-only pairing (0.24.21, Dec 27 2026)

## How it works now (the only steps anyone does)

1. Host: 🌐 ONLINE → **＋ CREATE ROOM**. Wait for **✅ READY** next to
   the 6-letter code (first time can take up to a minute — the free
   room server sleeps when idle and the game now retries by itself;
   the lobby says "waking… retrying automatically", don't re-tap).
2. Guest (same Wi-Fi or across the internet — same flow): 🌐 ONLINE →
   type **just the 6-letter code** → **JOIN**.
3. Both DROP IN. No IP addresses, no server address, no discovery
   step. LAN auto-discovery (exe FIND LAN GAMES / HOST ON LAN) still
   exists as a bonus for internet-free play; address entry is buried
   under "Advanced (diagnostics only)".

## Why it failed Chris before (diagnosed Dec 27, live evidence)

- Render free server asleep: first `/health` returned **HTTP 502 in
  0.68s**, next request 200 after 12.6s. The old client treated the
  fast 502 socket-close as final failure ("LOCAL ONLY" / join error)
  instead of waiting out the wake — the 65s timeout never got a
  chance because the socket closed immediately.
- Guest race: host shares the code while CREATE is still waking;
  guest JOIN got "No room with code…" and stopped permanently.
- The deployed Render server was an old build: live two-client test
  showed co-op payloads `queen-attack`, `relic`, `cinematic`,
  `destructible` **silently dropped** (server allowlist predated
  those kinds). No protocol version handshake existed to surface it.
- Tablet APK: `allowMixedContent:false` + https WebView scheme
  blocked `ws://` LAN joins before any packet left the device.
- LAN-hosted web page defaulted to the Render server instead of the
  host that served the page.
- Lobby told players to wait for "READY" that the UI never displayed.

## Fixes in 0.24.21

- Client auto-retries pre-welcome through the wake window (~90s
  remote / ~12s LAN) with plain-English status; "No room yet" joins
  retry the same code while the host room appears.
- Protocol v2 handshake: client sends it, server echoes in
  welcome + `/health`, newer-client mismatch gets a plain update
  message. Server coop allowlist completed + sync test vs protocol.
- ✅ READY badge; code-only copy; Advanced section demoted.
- APK mixed-content/cleartext enabled for LAN ws (needs a real
  Gradle rebuild — repacked shell cannot carry native config).
- LAN page defaults to its own host; bare IP gets :8932 (diagnostic).

## Verified

- Unit: mp 24/24, protocol-sync 2/2; full suite 549/550 (sole fail
  = pre-existing perf census ch.4).
- `tools/mp-smoke.mjs` PASS (create/join/state/shot/rejoin/coop/LAN
  discovery unverified in sandbox UDP).
- Live Render two-client code-only create+join PASS when awake;
  coop-kind drops on the OLD deployed server proven (above).

## Still owed

- **Push to main (Chris tap)** → Render autoDeploy picks up server
  fixes; until then live server still drops newer coop kinds.
- EXE/APK/Drive refresh per standing rule; APK needs Gradle rebuild
  for the mixed-content fix.
- Two real devices, same Wi-Fi + one off Wi-Fi, code-only.
- Web stays milestone-only (0.16.3) until Chris says deploy.
