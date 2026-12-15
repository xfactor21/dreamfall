# DREAMFALL — Beta 5-Phase Plan

**Dec 14, 2026 · Docs only · No code, deploy, push, or spend authorized by this plan.**
Basis: Chris's Dec 14 feedback, `docs/DESIGN.md`, `docs/PHASE1.md`,
`docs/INPUT.md`, `docs/QA.md`, and the v5 audit. Companion:
[`BETA-AUDIT.md`](./BETA-AUDIT.md) — every phase below ends at its audit gate;
**no gate, no next phase** (Chris may waive a named criterion explicitly, in
writing, with the waiver logged in the audit doc).

---

## 0. Feedback → locked interpretation

| Chris said | Locked meaning in this plan |
|---|---|
| Menu locked | The v5/Phase-1 menu grammar is **frozen** (§1). Fill it, fix it, make it accessible — do not redesign it. |
| Mouse / touch / Xbox, rearrange, pause | Full input parity: keyboard+mouse, premium touch, and Xbox-layout gamepad all live at all times; touch HUD is **rearrangeable** by the player; a real **pause** system works identically on every device (§2, Phase B1). |
| Graphics, worlds, rivers, code | Visual upgrade + three genuinely distinct worlds + flowing dream-rivers as a world feature + code-quality hardening (§3, Phase B2). |
| Campaign–arena correspondence, unlock, Halo-linear, 2 min | Each campaign chapter maps 1:1 to an arena/variant and **unlocks** it; campaign is authored, linear, Halo-style encounters; the **2-minute rule** governs onboarding (§4, Phase B3). |
| Skins/weapons preview | Real 3D preview/inspect for operator skins and weapons before equip/claim (§5, Phase B4). |
| Beta, not demo | This is a **beta**: versioned, save-migrating, bug-reportable, honestly labelled. The word "demo" is retired from player-facing surfaces (§6). |
| Audit between phases | A scored mini-audit closes **every** phase; a **full audit** closes the beta; that audit produces a **second 5-phase plan**, then errors get fixed and re-audited (`BETA-AUDIT.md`). |
| Zip / repo / Vercel backup | Every beta milestone ships with a verified backup trio: source zip + checksum, git tag in the repo, immutable Vercel deployment + rollback path (§7, Phase B5). Backup ≠ public launch; deploys still need Chris's go. |

**Flagged assumptions for Chris to confirm (plan proceeds either way):**
1. **"2 min"** is interpreted as the 2-minute onboarding rule (§4.3), *not* a
   2-minute campaign. If Chris meant 2-minute missions, B3 scope shrinks and
   chapter count rises — say so before B3 starts.
2. **"Rivers"** is literal: flowing water/energy rivers in-world (§3.3), not
   just flow routes. If he meant flow only, B2 gets cheaper.
3. **Xbox** = Xbox-layout gamepad glyphs/prompts as the reference pad
   (PlayStation/Nintendo glyph sets remain a later add, per `INPUT.md`).

**Honest label (unchanged, non-negotiable):** premium-stylized browser game,
bots only — no multiplayer, accounts, or payments in this beta. Nothing in
player-facing copy may imply otherwise.

---

## 1. Menu freeze (locked)

Frozen grammar (from `DESIGN.md`): **PLAY | CAMPAIGN | OPERATORS | STORE**,
Quick Play default, one tap in, wallet (Chaos Coins ● / X Shards ◆) top-right,
prompt bar bottom, full-bleed live world behind, palette follows selected
world, angled cuts, no pills.

- **Allowed without re-approval:** bug fixes, accessibility (focus order,
  contrast, reduced flash/motion), performance, filling existing slots with
  real content (previews §5, unlock states §4), copy corrections that keep
  the honest label.
- **Requires Chris's explicit approval:** adding/removing/reordering tabs,
  moving wallet or prompt bar, changing Quick Play's position or default,
  new top-level screens, palette/typography system changes.
- **Freeze test (measurable):** menu screenshot baselines at 360×640,
  768×1024, 1920×1080 diff-clean except for approved content fills; keyboard,
  Xbox pad, and touch each reach gameplay from cold menu in **≤2 inputs**
  (select Quick Play → confirm) and **≤5 s** after load; zero focus traps in
  a scripted tab/DPad traversal of every menu screen.

## 2. Input parity, rearrangeable touch, pause (Phase B1 core)

All devices live at all times, auto-detected, prompts re-label live — the
existing `INPUT.md` contract, completed to beta standard:

- **Mouse:** pointer-lock look, sensitivity + invert-Y + ADS sensitivity
  multiplier, raw-input feel (no smoothing by default), mouse side-buttons
  bindable, wheel weapon-cycle optional. Pointer-lock loss **auto-pauses**
  (never leaves the player exposed while unlocked).
- **Xbox pad:** dual-stick with response curve + radial deadzone (adjustable
  0.05–0.30), RT/LT fire/ADS, A select / B back / LB·RB tabs in menus,
  in-match prompt bar shows Xbox glyphs, vibration on damage/kill (toggleable,
  intensity slider), **controller disconnect auto-pauses** with a reconnect
  prompt; reconnect resumes without losing state.
- **Touch:** floating left stick (push-far = sprint), drag-look, clustered
  FIRE/ADS/JUMP/DASH/SLIDE/WEAPON/WEAVE/ABILITY/RELOAD. **Rearrange mode:**
  long-press or Settings → Controls → "Rearrange HUD" enters an editor where
  every button/stick zone can be dragged, resized (0.7×–1.6×), and set
  opacity (0.25–1.0); snap-to-grid optional; safe-area clamped; layouts save
  per-device-profile (phone/tablet) and survive reload; one-tap reset to
  default; editor itself is fully touch-operable and cannot soft-lock
  (always-visible Done/Reset).
- **Remapping:** keyboard and pad bindings remappable with conflict
  detection (duplicate binding = inline warning + swap/clear choice, never a
  silent overwrite); settings persist and migrate across beta versions.
- **Pause (all devices, identical state machine):** Esc / P / Xbox Menu
  button / on-screen pause button → sim halts (bots, timers, Resonance clock,
  projectiles), audio ducks, menu offers Resume / Settings / Restart /
  Quit-to-Menu; resume has a 0.5 s input grace so the un-pause press never
  fires a weapon; pause works in campaign, arena, and preview screens;
  pausing is impossible to trigger accidentally from rearrange mode.
- **Aim assist (pad + touch only):** documented curve, capped strength,
  disabled in any future competitive mode; mouse gets none. Values are data
  in `packages/content`, tunable without code changes.

**B1 input gates:** switch-device-mid-match E2E passes for all 6 device-pair
transitions; prompt glyphs correct within 1 frame of device change in
scripted tests; pause→resume state hash identical to pre-pause hash in sim
tests; rearrange layout round-trips (save → reload → pixel-identical button
positions ±2 px); zero stuck-input bugs in a 10-min scripted soak per device.

## 3. Graphics, worlds, rivers, code (Phase B2 core)

### 3.1 Graphics bar — premium-stylized, measured, not vibes
- Style bible locked before production: hot pink / violet / cyan + brass,
  ✕-eyes identity, emissive trim language, silhouette-first readability
  (enemy readable at 40 m against every world palette).
- Lighting/post: ACES tone mapping, shadow-casting key light, hemisphere +
  accent points (Phase-1 baseline), bloom/vignette/grade on the WebGPU path
  with a WebGL2 fallback that is *visually* baselined, not assumed.
- **Perf budgets (hard gates):** 60 fps p95 (≤16.7 ms frame) on a mid laptop
  at 1080p; ≥30 fps p95 on a mid phone via dynamic resolution + quality
  scaler; draw calls ≤250/frame in arena, ≤400 in campaign vista; initial
  download <25 MB, click-to-first-fight <10 s on broadband; no frame >50 ms
  during normal play (streaming hitches counted, not excused).
- Asset budgets: arena GLB 3–8 MB, KTX2 textures, gltfpack/meshopt,
  Khronos validator zero errors, per-asset provenance in `assets/CREDITS.md`.
  Nothing ships stock-looking; CC0 bases get the planet.X restyle.

### 3.2 Three worlds, genuinely distinct
Neon Void / Burrow Floor / Clockwork Tower each get: unique silhouette
skyline, palette + fog + sky, material set, ambient audio bed, landmark
readable from spawn, and a movement identity (e.g. Clockwork = vertical
bridges/towers as built; Burrow = warm, low, burrow-tunnel loops; Void =
floating platforms + long sightlines). A world is not a recolor: audit
checks ≥70% unique geometry/materials per world by asset manifest.

### 3.3 Rivers
Each world gets a flowing dream-river as a navigable feature, not wallpaper:
- Animated flow shader (direction-readable current), banks/bridges/fords,
  reflections or fake-reflection gradient per quality tier, foam/edge glow
  in world palette, ambient audio tied to proximity.
- Gameplay contract: river is **traversable** (wading slows movement 25%,
  current pushes gently downstream, no insta-death), bots path around/through
  fords (nav data includes river cost), dreamweave can bridge it, falling in
  never soft-locks (exit ramps at least every 15 m of bank).
- Perf: river shader cost measured in isolation; ≤1.5 ms GPU on mid laptop,
  simplified material on low tier; WebGL2 fallback baselined.
- Campaign use: at least one river set-piece (defend the ford / ride the
  current / bridge under fire) so the feature earns its budget.

### 3.4 Code quality (the fourth word Chris said)
- `packages/sim` stays pure/deterministic (no DOM/Three imports — audit
  enforces), fixed-tick, seeded RNG; rendering reads sim, never owns it.
- Content is data: new weapon/skin/arena = content entry + asset, zero
  engine code. Unlock graph, river nav costs, aim-assist curves all data.
- No per-frame allocations in hot loops (pooled tracers/particles/projectiles
  — Phase-1 pattern extended); strict TS, zero `any` in sim/protocol;
  bundle code-split so menu loads before arena assets stream.
- Test floor: sim/content unit coverage ≥80% lines; every tuning number in
  `packages/content` pinned by a test; Playwright E2E for menu→play→pause→
  quit on all three input families.

## 4. Campaign ↔ arena correspondence, unlocks, Halo-linear (Phase B3 core)

### 4.1 Correspondence matrix (1 chapter → 1 arena unlock)
| Chapter | World | Campaign teaches | Unlocks on completion |
|---|---|---|---|
| Ch.1 First Burrow | Burrow Floor | Move, sprint, jump, Pulse Rifle, Resonance beat | Burrow Floor arena + Burrow operator skin |
| Ch.2 Neon Crossing | Neon Void | Dash/slide, Scattergun, river ford defense | Neon Void arena + Keytar Blaster skin |
| Ch.3 Clockwork Ascent | Clockwork Tower | Verticality, bridges, Monolith Lance ADS | Clockwork Tower arena (full) + Lance skin |
| Ch.4 Burrow Deep | Burrow Floor (nightmare variant) | Dreamweave wall/ramp, echo clone | Burrow Deep arena variant + ability variant |
| Ch.5 Voidfall | Neon Void (storm variant) | Full kit, mixed bot classes, river current ride | Voidfall arena variant + operator skin |
| Ch.6 Nightmare Monolith | Monolith | Boss (nova + enrage), everything | Monolith arena + boss skin set |

- **No dead ends (smarter than a hard lock):** one starter arena (Clockwork
  Tower base, already built) is always open from first launch; campaign
  unlocks the rest, **and** every locked arena has an alternate earn path
  (arena mastery: e.g. clear Wave 5 / 50 kills) so a player who hates
  campaign is never walled out of content. Unlock state is data-driven,
  shown on the menu tiles (locked = silhouette + exact unlock condition,
  never a mystery), and validated by an unlock-graph test (no unreachable
  nodes, no cycles, every reward reachable by ≥1 path).
- Completion is recorded per chapter with difficulty; replaying never
  re-locks anything; save migration preserves unlocks across beta versions.

### 4.2 Halo-linear campaign design
Authored, linear, encounter-driven — not open-world, not wave-arena with a
story skin: directed path with landmarks ("see the tower, go to the tower"),
checkpointed encounters (ambush / holdout / push / set-piece), weapon drops
placed to teach then test, brief comms beats (EGO/leXy text/voice per lore
rules), difficulty tiers that change bot count/aggression, not just HP.
Each chapter: 8–12 min first clear, ≥3 checkpoints, no fail state that
restarts more than 90 s of progress, objective marker always unambiguous.

### 4.3 The 2-minute rule
Within **120 seconds** of first-ever launch the player has: moved, sprinted,
jumped, fired, killed something, seen a Resonance beat reward, and knows
the current objective — with ≤2 lines of tutorial text on screen at once.
Measured in playtest: ≥80% of first-time testers hit all six beats inside
2:00 without help; any beat missed by >20% of testers is a B3 audit finding,
not a player failure. Quick Play's first run routes into Ch.1's opening
encounter (skippable after first clear), so the rule and the unlock loop
start together.

## 5. Skins & weapons preview (Phase B4 core)

- **Operators:** 3D turntable preview in the OPERATORS tab (live model,
  menu lighting), rotate by drag/stick, idle animation, skin variants
  switchable in preview, rarity + unlock condition + equipped state shown,
  "preview in world" drops the skin into the menu's live arena backdrop
  lighting so menu-lighting lies are impossible.
- **Weapons:** inspect view (rotate/zoom, ADS sight picture preview),
  stat bars from real `packages/content` numbers (damage/rate/range/
  Resonance window — same numbers the sim uses, pinned by test so preview
  can never drift from reality), skin variants, fire-sound preview button.
- **Store:** everything FREE in beta with struck-through prices (existing
  grammar); claim → equip → preview loop complete; no dark patterns, no
  fake countdowns, no currency that implies real money. Wallet persists.
- **Gates:** preview loads <1 s from tab select (assets pre-streamed);
  12 operators × skins and 4 weapons × skins all previewable with zero
  missing-asset placeholders; preview stat values test-pinned to sim values;
  equip from preview reflects in-match viewmodel/model on next spawn, verified
  by E2E screenshot.

## 6. Beta, not demo — beta operating standard (all phases)

- **Naming/versioning:** player-facing "DREAMFALL Beta" + semver build
  (e.g. `0.5.0-beta.1`) + build hash on menu footer and pause screen; the
  word "demo" removed from all player-facing copy (internal v5 references
  stay as history).
- **Save integrity:** versioned save schema with one-time importers
  (v5 `dreamfall-demo-v2` progress carries in), corruption fallback to last
  good save, export/import save file for testers.
- **Feedback loop:** in-game bug-report button (pause + menu) capturing
  build hash, device/input family, world/chapter, screenshot, and repro
  text; known-issues list shipped in-repo and linked from the menu footer;
  crash handler shows a recoverable screen, never a white page.
- **Telemetry (opt-in, off by default):** session length, chapter
  completion/fail points, input family, fps tier — aggregated, no PII,
  documented in one plain-language paragraph. If it isn't opt-in, it
  doesn't ship.
- **Honesty:** bots-only / no-multiplayer / free-beta labels stay visible;
  feature flags for anything half-built (flagged off = invisible, not broken).

## 7. Backup trio — zip / repo / Vercel (Phase B5, then every milestone)

At beta-complete (and every later milestone), all three, verified:
1. **Zip:** source archive excluding `node_modules`/caches, with
   `MANIFEST.md` (build hash, date, contents, restore steps) and SHA-256
   checksum; restore test = unzip to a clean directory, `pnpm install &&
   pnpm qa && pnpm build` passes.
2. **Repo:** committed + tagged (`beta-0.5.0` style) in the dreamfall repo;
   tag points at the exact tree the zip was cut from (zip manifest records
   the commit SHA — they must match).
3. **Vercel:** production deployment of that tag + immutable deployment URL
   recorded in the manifest; previous deployment retained as one-click
   rollback; smoke test on the deployed URL (menu loads, Quick Play starts,
   pause works) before calling it backed up. Vercel hosts the static client
   only — it is not a game server, and this beta needs none.
- Secrets scan before any zip/push (no keys in tree, `.env` excluded);
  asset licenses verified in `CREDITS.md` before the zip leaves the machine.
- **This plan authorizes none of it.** Each deploy/push still needs Chris's
  go at the time, per standing rules.

---

## 8. The five phases

### B1 — Input, pause & menu-freeze foundation
*Entry:* Chris confirms §0 assumptions (or corrects them); baseline audit A0
scored. *Build:* §2 complete (mouse/Xbox/touch parity, rearrange editor,
remapping, pause state machine, auto-pause on lock-loss/disconnect),
menu-freeze baselines (§1), beta naming/version/save-schema groundwork (§6).
*Exit gates:* all §2 gates; menu ≤2-input/≤5 s test; A1 audit ≥ baseline in
every category, input category ≥7/10. *Non-goals:* new worlds, campaign
content, store changes. *Risk:* touch editor complexity — timebox: drag/
resize/opacity/reset only, no per-button shape editing.

### B2 — Graphics, worlds & rivers
*Entry:* A1 passed. *Build:* style bible, lighting/post completion, Burrow +
Void rebuilt to Clockwork's standard, rivers in all three worlds (§3.3),
quality scaler + dynamic resolution, code-quality pass (§3.4).
*Exit gates:* §3.1 perf/asset budgets on laptop + phone; ≥70% unique-asset
rule; river traversal/nav/soft-lock tests; visual baselines both render
backends; A2 audit visuals ≥6/10, perf ≥7/10. *Non-goals:* campaign scripting,
new weapons/operators. *Risk:* phone GPU — scaler tiers decided by measured
frame times, not device names.

### B3 — Campaign ↔ arena, unlocks, Halo-linear chapters
*Entry:* A2 passed; Chris confirms 2-minute interpretation. *Build:* six
chapters per §4 matrix (scripted encounters, checkpoints, comms), unlock
graph + alternate earn paths, locked-tile UI, difficulty tiers, boss.
*Exit gates:* every chapter completable start→finish in scripted + human
runs; 2-minute rule ≥80% in ≥5 first-time testers; unlock-graph test green;
no checkpoint restart >90 s; A3 audit gameplay ≥7/10, campaign ≥6/10.
*Non-goals:* multiplayer, co-op, open world. *Risk:* content volume — chapters
reuse arena geometry with campaign dressing/paths (correspondence is a
feature: players learn the arena by playing its chapter).

### B4 — Skins, weapons preview & beta store loop
*Entry:* A3 passed. *Build:* §5 complete (operator turntable, weapon inspect,
stat-pinned previews, claim/equip loop), wallet persistence, preview-in-world
lighting. *Exit gates:* §5 gates; zero placeholder assets; store loop E2E
(claim→preview→equip→in-match verified); A4 audit store/preview ≥7/10.
*Non-goals:* real payments, accounts, trading — FREE beta loop only, spend
decision stays parked for a later plan. *Risk:* skin asset volume — palette/
material variants + attachments, not 12 unique rigs.

### B5 — Beta hardening, full audit & backup trio
*Entry:* A4 passed. *Build:* bug-report + known-issues + crash recovery (§6),
accessibility pass (colorblind modes, reduced flash/motion, subtitles for
comms, remapping verified), perf soak, device-matrix sweep, then the
**full audit** and **backup trio** (§7) exactly as `BETA-AUDIT.md` specifies.
*Exit gates:* full-audit overall ≥6.5/10 with no category <5 and zero open
P0/P1 defects; crash-free ≥99% of scripted sessions; backup trio verified
(restore test + tag match + deployed smoke test); Chris playtest verdict
recorded. *Output:* beta build + audit report + **second 5-phase plan**
drafted from audit findings (fix-errors first — see `BETA-AUDIT.md` §5).
*Non-goals:* public launch marketing, multiplayer, payments.

## 9. Standing rules for all five phases

- Audit between phases is mandatory; a failed gate stops the line — fix or
  get Chris's written waiver, never silently proceed.
- Nothing deployed, pushed, or spent without Chris's go at the time.
- Menu freeze (§1) and honest label (§0) bind every phase.
- Every claim in an audit needs evidence (test output, screenshot, timing) —
  "looks fine" is not a gate result.
- Human playtest is a gate input, not a courtesy: headless QA ≠ fun.
