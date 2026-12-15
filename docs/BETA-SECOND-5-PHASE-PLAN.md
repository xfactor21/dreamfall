# DREAMFALL — Second 5-Phase Plan (post-integration audit)

**Dec 14, 2026 · Produced by the integration audit (`BETA-INTEGRATION-AUDIT.md`)
per Chris's rule: full audit → second 5-phase plan → fix P0/P1 → re-audit.**
P0/P1 findings from that audit were fixed in the same pass; this plan is what
comes next. No deploy/push/spend authorized by this doc.

**State entering this plan:** Ch.1 Gearheart Run is playable end-to-end
(linear A→B, 4 encounters, checkpoints, Point B finish, Clock arena unlock
persisted); fresh saves have no arena (Quick Play = Chapter 1); operator +
weapon-look previews swap live on the menu turntable and equip persists;
pause semantics locked (campaign frozen, arena live); mouse/touch/gamepad
all live. Honest label unchanged: premium-stylized browser beta, bots only,
no multiplayer/accounts/payments.

---

## Phase C1 — Playtest hardening (Chris gate)
*Entry:* Chris plays Gearheart Run + Clock arena on phone and desktop.
*Build:* fix his P0/P1 list only; tune encounter health/damage, par time,
checkpoint placement from his run; aim-assist curve for pad/touch if he
asks; audio slice 1 (120 BPM beat track + fire/hit/kill/checkpoint stingers)
because Resonance is currently visual-only.
*Exit:* Chris clears Ch.1 without help, ≤2 tutorial lines on screen at once
(2-minute rule), no soft-locks in 3 consecutive runs per device.
*Non-goals:* new chapters, new worlds. *Risk:* tuning without his verdict —
this phase waits for it.

## Phase C2 — Chapters 2–3 + arena correspondence completed
*Entry:* C1 exit. *Build:* Ch.2 Beat Drop (Neon Void corridor, dash/slide +
Scattergun + river-ford holdout) unlocks Void arena; Ch.3 Shard Run
(Burrow Floor, shard collection route) unlocks Burrow arena. Same
objective/checkpoint/finish machinery as Ch.1 (data-driven levels), comms
lines per objective, stars/par per chapter. Locked-tile UI already shipped.
*Exit:* unlock-graph test green for all 3 arenas; each chapter completable
in scripted + human runs; no checkpoint restart >90 s.
*Non-goals:* Ch.4–6, boss. *Risk:* Void/Burrow collision is v5 blocks —
corridor routes must be authored against real geometry, verified by a
route-walk sim test (spawn → each waypoint reachable).

## Phase C3 — Real bots + arena modes
*Entry:* C2 exit. *Build:* replace target dummies with bot FSM (patrol →
engage → strafe/cover → retreat), nav over platform graph (bridges/towers
included), difficulty tiers; Arena Slayer waves with wave-clear rewards and
bestWave persistence; abilities [X] implemented (Nova first), dreamweave
wall/ramp (Q/E) as the Ch.5 teacher. LOS cover rule (shipped) applies to
all bot fire.
*Exit:* bots navigate Clock bridges without falling/sticking in 10-min soak;
wave 5 clearable; ability cooldowns data-driven from content.
*Non-goals:* multiplayer (server authority stays Phase-4 placeholder).
*Risk:* nav on layered arena — platform graph from PHASE1_PLATFORMS data,
not a navmesh bake.

## Phase C4 — Chapters 4–6, boss, store/preview completion
*Entry:* C3 exit. *Build:* Ch.4 Gearheart Guard (survive), Ch.5
Dreamweaver Trial (weave), Ch.6 Nightmare Monolith boss (nova + enrage);
weapon inspect (rotate/zoom/ADS sight picture, stat bars pinned to content
numbers), operator skin variants in preview, banner equip/display, Dream
Pass tier track (free), wallet earn loop (campaign/arena coins actually
spendable on looks — still no real money).
*Exit:* campaign completable start→finish; preview stat test pinned to sim;
claim→preview→equip→in-match E2E screenshot per weapon.
*Non-goals:* payments, trading, accounts. *Risk:* boss scope — one arena,
two phases, reuse bot FSM.

## Phase C5 — Beta release hardening + backup trio
*Entry:* C4 exit + Chris go for deploy. *Build:* quality scaler/dynamic
resolution (phone ≥30 fps p95), bundle code-split (menu before arena),
save export/import + corruption fallback, in-game bug report (build hash,
device, world/chapter, screenshot), known-issues page, version/build hash
on menu footer, accessibility pass (focus order, reduced flash/motion,
contrast). Then the backup trio: source zip + SHA-256 + restore test, git
tag matching zip manifest, immutable Vercel deployment + rollback, smoke
test on deployed URL.
*Exit:* full audit (BETA-AUDIT.md A5 bar): overall ≥6.5/10, no category
<5, zero open P0/P1, backup trio verified. That audit produces the third
plan if Chris wants one.
*Non-goals:* public launch marketing (separate decision).
*Risk:* phone GPU — scaler tiers by measured frame time, not device names.

---

## Standing rules carried through every phase
Menu grammar frozen (PLAY | CAMPAIGN | OPERATORS | STORE — FREE); arena
unlocks earned by campaign, deep-link bypass for playtests only; pause =
campaign frozen / arena live; all inputs live at all times, prompts
re-label; nothing listed or labelled that can't actually be played;
audit between phases, P0/P1 fixed before the next phase starts.
