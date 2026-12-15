# DREAMFALL — Integration Audit (campaign/arena/preview wiring)

**Dec 14, 2026.** Scope: integrate Ch.1 Gearheart Run, arena gating, and
operator/weapon preview+equip into the Phase-1 framework; audit, fix
P0/P1, produce the second 5-phase plan (`BETA-SECOND-5-PHASE-PLAN.md`).
Evidence: unit tests (24), typecheck (6 packages), vite build, headless
screenshots in `docs/screenshots/beta-*.png` (SwiftShader — real GPU will
look smoother/brighter). Not tested: human playtest (Chris), real phone
perf, gamepad hardware. No deploy/push.

## What shipped in this pass
- **Campaign Ch.1 Gearheart Run playable**: linear A (South Gate) → B
  (North Gate), 4 authored objectives/encounter waves (Gear Yard clear →
  ring bridge clear → plaza Resonance kills → North Gate reach), objective
  HUD (label/progress/distance/bearing arrow/hint/EGO-leXy comms), timer
  vs 2:00 par, checkpoints = cleared objectives (death respawns there,
  encounter resets, shield/health restore), finish overlay (stars, time,
  reward, unlock banner), completion persists (coins once, stars, Ch.2
  unlocked, Clock arena unlocked).
- **Arena gating (Chris)**: fresh save = no arena; Quick Play routes to
  Chapter 1; Arena Slayer + world tiles locked with exact unlock
  condition; unlock derives from `campaign.completed` (single source of
  truth). `?play=1&world=…` / `?campaign=1` deep links bypass for
  playtests/screenshots only — exiting to menu re-locks honestly.
- **Preview/equip**: menu turntable hero + weapon preview swap live on
  hover/focus (operators + store), camera reframes for preview tabs;
  equip persists (`equippedSkin`, new `equippedWeaponLook`), re-skins hero,
  viewmodel palette/pattern and operator accent without world rebuild;
  stock-finish option; claim-everything now actually claims everything.
- **Preserved**: locked menu grammar, pause semantics (campaign frozen
  solid incl. world clock; arena live menu), mouse/touch/gamepad all live,
  rearrange/settings, drag-look fallback.

## Findings — P0/P1 fixed in this pass
| ID | Sev | Finding | Fix |
|---|---|---|---|
| INT-01 | P0 | Dead dummies counted as alive once corpse timer expired (`aliveCount` used `deadMs<=0`) — campaign "clear" objectives could never complete reliably | Explicit `dead` flag; alive/isAlive/damage use it |
| INT-02 | P0 | Campaign menu buttons started the arena; chapters 2–6 buttons would have started Ch.1 (dishonest) | Real campaign session; Ch.2–6 labelled LOCKED / IN BUILD, disabled |
| INT-03 | P0 | Arena open to fresh saves (contradicts Chris: campaign first) | Gating above; Quick Play = Ch.1 until Clock unlocked |
| INT-04 | P1 | Weapon-look pattern applied to every weapon slot, not just its weapon | Look applies only to its bound weapon; other slots stock |
| INT-05 | P1 | Enemy return fire ignored cover (shot through walls/tower) | LOS raycast vs world colliders blocks damage |
| INT-06 | P1 | Corpses ate player shots (tracer/hit stopped on dead dummy) | Shot resolves to first living enemy or world hit |
| INT-07 | P1 | Dishonest copy: "clear Wave 5", "boss-class bots", claim-everything skipped weapon looks/banners/bundles | Copy corrected to what's playable; claim grants all |
| INT-08 | P1 | Save merge replaced nested campaign, no id validation, no equipped-look field | Defensive `mergeSave` + tests; completion implies next unlock |
| INT-09 | P1 | Spawn view obstructed by props (campaign + clock arena) | South-corridor spawn (0,34/36) with landmark sightline |
| INT-10 | P1 | Preview/equip swaps leaked GPU geometry/materials on every hover | Dispose on swap (operator, weapon view, weapon preview, dummy waves) |
| INT-11 | P1 | Store preview camera framed hero behind panel/inside cover geometry (screenshot evidence) | Preview stage moved to plaza edge, camera pulled back, subject framed right-of-panel |
| INT-12 | P1 | Enemies could shoot player during click-to-play prompt; campaign timer ran pre-start | Click gate: sim/timer/enemies wait for first click (keyboard); arena live-menu unaffected |

## Findings — open P2/P3 (into second plan)
- P2: no audio — Resonance is visual-only (C1). Abilities [X]/dreamweave
  not implemented, loadout line shows equipped ability name (C3).
- P2: arena is target dummies with return fire, no waves/bot FSM; bestWave
  never updates (C3). Campaign kills counter re-counts re-kills after death.
- P2: bundle 882 kB / 249 kB gzip, no code-split (C5). Phone perf unmeasured.
- P3: objective bearing glyph renders as a square in some fonts; comms
  lines rotate by objective index only (3 lines, 4 objectives).
- P3: `pnpm` not on PATH in this environment — qa run via
  `node tools/audit.mjs` + local vitest/tsc/vite binaries (same checks).

## Verification
- `node tools/audit.mjs` PASS · vitest 24/24 (content 6, sim 10,
  campaign/save 8 new) · `tsc --noEmit` all 6 packages · `vite build` OK.
- Screenshots: `beta-menu-locked.png` (fresh-save gating),
  `beta-campaign.png` (objective HUD at Point A), `beta-arena-clock.png`,
  `beta-arena-void.png`, `beta-arena-burrow.png` (deep-link bypass),
  `beta-store-preview.png`, `beta-operators-preview.png` (live preview swap).
- Re-audit after P0/P1 fixes: same test/typecheck/build suite re-run green
  (see commit-less working tree; parent handles push/deploy).
