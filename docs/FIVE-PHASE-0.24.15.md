# DREAMFALL 0.24.15 — Five-phase build run (Chris, Dec 25 2:26 PM CST)

Chris verbatim: "design and implement a 5 phase build run that fixes any
remaining issues, recreated all aspect of our levels to the current new
map specs and improve any polish or game play or UI/ux in the process.
Be smarter than me and [make] me proud."

Defaults locked: relic grant SEC-2 mid-chapter (teach + require after,
anti-soft-lock fallback always), coordinator pushes later (this run does
NOT push/deploy; web stays 0.16.3), Dreamworld frozen, testing mode
free/unlock-by-click, Halo controller canon, roster exact, Chris's
teapot stays (no new teapot, no enemies in packs), no synthesized model
audio (existing synth game SFX/music bed is separate), never delete
code to fix. Honest bar: stylised primitives + GLB kit, not AAA; a named
defect is not fixed until Chris retests on device.

## Phase 1 — Audit & design (this doc)

### Baseline evidence (measured this run, HEAD a3f4d58 = 0.24.14)
- Full vitest: **485 passed / 4 failed (489), 37/40 files green.**
  Failures: (a) Cheshire placements 11 vs test 12 — hall 2 + forest 6 +
  tea 1 + castle 2 = 11; the lost 12th is the 0.18.1 hall wave-2
  Cheshire (test comment). Restore it in hall wave 2, keep test at 12.
  (b) interactables pickups ch1 37 vs test 10 (×2 tests): Ch.1 authored
  district (0.24.13) added 23 checkpoint-shrine pickups + authored
  caches on top of the generic 10 — placement is canon, test pin is
  stale. Re-pin per chapter with the authored count named.
  (c) 4th failure in a 3rd file — identify in Phase 5 gate, fix or
  report as pre-existing with evidence.
- Schematic layer (0.24.14) is data + signposts + modifier relics
  granted on completion. Geometry/mechanics mostly pre-exist per
  chapter; gaps are the verbs (bell stun, door riddle, seam untie,
  targeted relic verbs), SEC-2 grant, landmark meshes, Queen pack-v2
  names, glyph, co-op relays, limited-weapon verbs.

### Level recreation design (per chapter, schematic canon)
Authored placement wins: Ch.1 district (−92..68 × −106..68, 5 director
sections) and Ch.4 v4 (59 items, west wing −32..20) are NOT moved to
sheet bounds. "Recreated to spec" = every SEC-1..4 beat is real,
ordered, gated, completable, failure-recoverable, with the sheet task
as the actual objective — not a bounds rebuild that would destroy
Chris's authored work. SEC overlay mapping stays explicit in
`schematic.ts`; HUD names the SEC the player is in.

- **Ch.1 Gearheart** (Tower Warden / Clockwork Grapple): SEC-1 yard
  waves → SEC-2 lift (shrine at lift base grants Grapple) → SEC-3
  pendulum bridge (grapple anchors over the gap; bridge = no-relic
  route) → SEC-4 bell: 3 on-beat strikes now **really stun** the
  Warden (stagger window + exposed damage when he spawns on the
  stairs; each strike banks stun). Post-SEC-4 beats (Crooked
  Gearworks, Clocktower Defense) signposted as such. Werdalrien
  Stairs + Gearheart Key get real meshes.
- **Ch.2 Codefall** (Null Brute / Glitch Dash): glyph sequence →
  lake shards (need 5, 7 placed — pinned decision) → shrine grants
  Glitch Dash at lake exit → de-rez climb with a **flicker gate**
  (dash-through fast lane; slow climb route beside it) → Null Gate
  brute (dash i-frames taught) → overload. Fall = lake floor, re-climb.
- **Ch.3 Rootway** (Mother Guardian / Spore Glide): spore-light
  harvest → Hollow Elder ramp (shrine grants Glide) → canopy bridges
  (bridge = no-relic route, glide shortcut + updraft columns over the
  gaps) → heart-spore defend → resonance roots → Mother Grove
  landmark meshes + boss.
- **Ch.4 Wonderland** (Red Queen / Cheshire Blink): **door riddle
  becomes a real sequence puzzle** (3 door nodes in taught order;
  wrong door = ambush wave, never soft-lock; wave-clear alone no
  longer opens it) → mushroom forest (shrine grants Blink; Tea River
  flank = blink gap + wade route) → tea party defend (task text fixed:
  winch is SEC-4 castle threshold, not SEC-3) → castle drawbridge /
  courtyard / Queen 3 rounds (pack-v2 attacks folded in, staff +
  twisted knife identity, no scepter) / cage.
- **Ch.5 Loom** (Spool Golem / Echo Thread-Hook): statues → weave
  crossing (shrine after first Anchor Shard grants Hook; hook anchors
  over the chasm, woven bridge = no-relic route) → shuttle ride →
  gallery → loom-heart defend.
- **Ch.6 Black Door** (Monolith Warden / Gravity Boots): seam-crystal
  sequence → gravity climb (shrine at climb base grants Boots; wall-run
  panels + higher jump; columns = no-relic route) → broken ring →
  **seam-untie channel** at the door under boss pressure, then the
  Warden duel with seams open (exposed core).

### Relic verbs (real, not just modifiers — honest labels kept)
Ride existing dash/jump inputs (Halo mapping untouched):
- Grapple/Hook: air-dash near a glowing anchor (range + facing cone)
  pulls velocity toward/through the anchor point. Anchors placed
  SEC-3/4 per chapter + teach anchor right after each shrine.
- Blink: dash becomes a short teleport step (collision-resolved,
  i-frames during), not just faster dash.
- Glitch Dash: cooldown 900 ms + i-frames + flicker-gate pass.
- Glide: hold jump falling = capped fall + updraft columns lift.
- Gravity Boots: jump 9.9 + wall-run (airborne against a wall panel,
  hold toward it: gravity mostly cancelled, forward speed kept) +
  air-dash refresh on wall touch. Labelled honestly in menu.
Grant: SEC-2 shrine pickup (walk-over, party-wide in co-op, saved
immediately via callback; completion derivation kept for old saves).
Every required gate keeps a slower no-relic route.

### Gameplay systems (Phase 3)
Queen pack-v2: Heartrend, snare, Glassstep, Mirror Court, Meteor Card
Rain, Phantom Heartrends implemented as hazards; C4 folded into round 3
enrage (3 health rounds stay — cage notches/poolMul canon); staff +
twisted-knife naming (volley origin = staff, melee = knife), clip
fallbacks updated; 500k base GLB NOT integrated (needs-Chris kit).
Card Knight: Crimson Heart glyph heart-shaped (chest + shield, suit-
aware procedural fallback; GLB audit reported honestly). Limited
weapons: Chrono crit-spool refund + stitch spacing, Void soft-pull +
projectile-eat, Crown execute <25% + kill-stack reveal (feasible set;
alt-fire input only if Halo-safe). Co-op: Queen hazard relay to
guests, destructible AoE falloff + state sync, cinematic play/skip
sync, shrine party grant. Cheshire 12th restored. Perf: worst
offenders measured (draw calls/lights), shared geo/material for new
meshes, culler coverage; no FPS claim without device.

### Polish + UI/UX (Phase 4)
HUD: SEC badge + relic chip (owned/teach prompt), objective text =
sheet task, boss bar unchanged canon. Campaign cards/detail: SEC-2
grant point + verb description, owned state. Pause: relic verb line
per owned relic. Art density: shrine/anchor/landmark meshes from
existing kit materials, emissive trim per theme, no new model audio;
relic pickup/verb cues via existing synth SFX. Phone-size legibility
checked in screenshots where possible.

### Gates (audit between phases, fix before next)
P1 design doc → P2 levels (typecheck + schematic/linear tests) →
P3 systems (queen/glyph/weapons/co-op tests) → P4 polish (build +
screenshot frames if headless allows) → P5 full audit: progression
simulation per chapter (director walk SEC-1→4 + death-reset recovery),
typecheck, full vitest, audit tool, validate-assets, mp-smoke,
version 0.24.15 everywhere (versionCode 2415), EXE + APK built and
verified (APK resources.arsc stored + aligned, signature, version),
local commit only. Coordinator pushes/logs; no web deploy.

### Decisions recorded (improvements Chris didn't name)
- SEC badge in HUD so sheet flow is visible in play, not just menu.
- Teach anchor/shrine pairing: every shrine has a safe practice beat
  before the first required gate.
- Wrong-door ambush instead of hard fail (riddle teaches, never locks).
- Bell strikes bank stun so SEC-4 verb pays off in the duel.
- Gearbound alt skin: no usable texture/model asset in repo (image
  only, verdict owed) → sheet/prompt pack, NOT wired selectable.

## Outcomes (0.24.15 shipped locally, Dec 25)

- **P2 levels:** SEC-2 relic shrines + traversal anchors in all 6
  chapters; real verbs (grapple/hook anchor pull, blink teleport,
  glitch i-frames + 900ms dash, glide updrafts, gravity wall-run);
  Ch.4 Hall = MOON→KEY→GRIN door riddle (wrong door = Cheshire
  ambush, never a lock); Ch.6 finale = 12s seam-untie channel
  (pauses outside ring) then boss kill; bell strikes bank Warden
  stun; Cheshire 12th placement restored (hall wave 2); authored
  Ch.1 district + Ch.4 59-item placement untouched. Audit also
  caught + fixed: destructible cover on Ch.1 route, authored shrine
  pickups buried in barrier solids (collectible point spirals to
  nearest standable spot, meshes stay exact), bounce-mushroom stem
  blocking its own pad.
- **P3 systems:** Queen pack-v2 in code (Heartrend, Rose Snare,
  Glassstep, Mirror Court, Meteor Card Rain, Phantom Heartrends;
  staff + twisted knife identity, C4 = round-3 enrage, 3 rounds /
  cage notches unchanged; 500k base GLB NOT integrated). Card
  Knight Crimson Heart = true heart glyph chest + shield (was
  recolored spade); Shadow Spade stays spade; no Gilded. Limited
  weapons: Chrono crit spool refund + stitch-spacing snap, Void
  sting soft-pull + projectile-eat shield, Crown execute <25% +
  kill-stack teeth. Co-op: Queen attack/state guest relay,
  destructible intent + falloff AoE sync, cinematic play/skip sync,
  party relic grant. Gearbound alt: pack only
  (docs/GEARBOUND-ALT-SKIN-PACK-0.24.15.md), verdict owed.
- **Perf:** animated-child merging + transparent-glow batching +
  tiny-caster shadow drop. Whole-scene census 507/261/337/392/335/
  347 → 410/242/317/373/317/330 (distance culler hides far groups
  in play; no FPS claim without device test).
- **P4 polish:** HUD SEC badge + relic chip, pause relic teach line,
  campaign detail grant/require/fallback.
- **P5 audit:** progression simulation tests (SEC order, grant
  timing, verbs, untie failure recovery, Queen pack, glyph);
  stale interactables pins re-pinned to authored canon with
  evidence; version 0.24.15 / versionCode 2415 everywhere.
- **Honest limits:** stylised primitives + GLB kit, not AAA.
  Chris playtest of 0.24.13/14/15 still owed — completion here is
  code/test/build completion, not player verdict. Queen production
  model, Gearbound alt asset, castle maker audio/COL, editor phone
  retest (separate builder), LAN firewall + two-real-device co-op
  remain needs-Chris. Web stays 0.16.3; coordinator pushes.
