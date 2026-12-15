# DREAMFALL — Beta Audit Protocol

**Dec 14, 2026 · Docs only.** Companion to
[`BETA-5-PHASE-PLAN.md`](./BETA-5-PHASE-PLAN.md). Chris's rules, operationalized:
**audit between every phase; a full audit at beta-complete; the full audit
produces a second 5-phase plan; then fix the errors and re-audit.** This doc
defines how audits are scored, evidenced, gated, and turned into the next plan
— so "audit" is a measurement, not an opinion.

---

## 1. Audit cadence

| Audit | When | Scope | Blocks |
|---|---|---|---|
| **A0 baseline** | Before B1 starts | Current Phase-1 build, all categories (§2) | B1 entry |
| **A1–A4 mini-audits** | End of B1–B4 | Phase's exit gates + regression sweep (§4) | Next phase entry |
| **A5 full audit** | End of B5 | Everything: all categories, all gates, backup trio, playtest verdict | Beta-complete declaration |
| **Re-audit** | After fix-errors pass (§5) | Every fixed finding + regression sweep | Second-plan Phase 1 entry |

Rules: an audit is written to `docs/audits/A<n>-<date>.md` (created when run,
not before); scores without evidence links don't count; the auditor states
what was **not** tested as plainly as what was; Chris can waive a named gate
in writing — the waiver, its reason, and its expiry (which phase it must be
revisited by) are recorded in the audit, never verbal-only.

## 2. Scorecard (10 = shipped AAA, e.g. Halo/COD/Fortnite)

Scored at A0 and A5 in full; mini-audits score their phase categories plus
any category that regressed. Anchors keep scores honest across audits:

| Category | 3 looks like | 6 looks like | 8 looks like |
|---|---|---|---|
| Menu & flow (frozen grammar) | Tabs exist, dead ends | One-tap play, unlock states clear, all inputs | Party/social-grade polish within freeze |
| Input parity (mouse/touch/Xbox) | One device fully works | All three + pause + rearrange, prompts live | Remap, curves, haptics, zero stuck-input |
| Graphics & worlds | Primitive boxes, one look | 3 distinct worlds, rivers, real lighting/post | LOD/streaming, vista-grade, phone holds 30 fps |
| Campaign (Halo-linear) | Wave arena with text | 6 authored chapters, checkpoints, boss | Set-pieces, difficulty tiers, replay hooks |
| Arena & unlock loop | One arena, no progression | Correspondence matrix + alternate earn paths | Mastery tracks, variants, seasonal rotation |
| Skins/weapons preview & store | Static icons | 3D turntable/inspect, stat-true, FREE loop complete | Preview-in-world, inspect animations, collections |
| Gameplay feel | Systems exist, unproven | Human-playtested gunfeel/movement, Resonance readable | Tuning data-driven, balance-sim verified |
| Audio | Oscillator placeholder | Adaptive 120 BPM, sampled SFX, river/proximity beds | Voice, dynamic stems, spatial mix |
| Performance & platform | Unmeasured | Budgets met laptop + phone, scaler works | 60 fps p95 broad device matrix, <10 s to fight |
| Accessibility | Defaults only | Remap, reduced flash/motion, subtitles, colorblind | Full audit vs WCAG-informed game checklist |
| Code & content architecture | One file | Pure sim, data-driven content, ≥80% sim coverage | Editor tooling, replay/soak harness |
| Beta operations | "Demo" label, no feedback path | Versioned, bug report, known issues, save migration | Opt-in telemetry, crash recovery, rollback proven |
| Multiplayer / online | 0 — bots only (honest label) | — (out of beta scope; scored 0, excluded from beta average, never hidden) | — |

**Beta-complete bar (A5):** overall ≥6.5/10 across in-scope categories, no
in-scope category <5, zero open P0/P1 defects (§3), backup trio verified.
For reference: v5 scored ~4.5/10 overall; Phase 1 is the A0 baseline to beat,
category by category — **any category scoring below its previous audit is an
automatic finding**, even if the phase "wasn't about that."

## 3. Defect severity & evidence

| Sev | Definition | Gate effect |
|---|---|---|
| **P0** | Crash, soft-lock, save loss/corruption, unplayable input path, dishonest player-facing claim | Blocks everything; fix before any new work |
| **P1** | Gate metric missed (fps, load, 2-minute rule, unlock dead end), broken preview/equip, pause failure on any device | Blocks phase exit / beta-complete |
| **P2** | Visual/audio defect, balance outlier, accessibility gap with workaround | Logged with owner + target phase; ≤10 open at A5 |
| **P3** | Polish, copy, minor inconsistency | Backlog; triaged into second plan |

Every finding records: ID (`A5-001`…), severity, category, **evidence**
(test name/output, screenshot path, timing log, playtest note — at least
one), repro steps, suspected cause, fix estimate, and the gate it blocks.
"Feels off" becomes a finding only when tied to an observable (e.g. "3/5
testers missed dash in 2-minute rule" — that's evidence; "dash feels weird"
alone is a playtest quote, filed as input to tuning).

## 4. Mini-audit procedure (A1–A4, between phases)

1. **Gate check:** run the phase's exit gates from the plan verbatim; record
   pass/fail per gate with evidence. Partial pass = fail with findings.
2. **Regression sweep (every time, no exceptions):** `pnpm qa` (structure
   audit + Vitest), typecheck, build, menu-freeze screenshot baselines,
   switch-device-mid-match E2E, pause/resume state-hash test, save
   load/migrate test, bundle-size check vs budget.
3. **Playtest input:** Chris's verdict on the phase build (or explicit
   "not yet played" — which caps the audit at *provisional* and blocks
   declaring the phase done, though non-dependent prep may continue).
4. **Score + findings:** update affected categories, file defects per §3,
   list waivers.
5. **Verdict:** PASS (next phase may start) / PASS WITH WAIVERS (named,
   expiring) / FAIL (fix list becomes the only work until re-audit of the
   failed gates — scoped re-audit, not a full redo).

## 5. Full audit (A5) → second 5-phase plan → fix errors

1. **Full audit:** all §2 categories scored with evidence; every B1–B5 gate
   re-verified (not trusted from mini-audits); device matrix (mid laptop,
   mid phone, Xbox pad, touch-only session); 2-minute-rule playtest with
   ≥5 first-time testers; accessibility checklist; secrets/license scan;
   backup trio verification (zip restore test in clean dir, tag↔zip SHA
   match, Vercel immutable URL smoke test + rollback drill).
2. **Second 5-phase plan:** drafted *from findings*, in this priority order —
   (a) P0/P1 fixes, (b) lowest-scoring categories, (c) Chris's playtest
   priorities, (d) deferred scope (multiplayer/accounts/payments remain
   spend-gated decision packets, never assumed). Each phase of plan #2 gets
   the same treatment as plan #1: entry/exit gates, measurable bars,
   non-goals, audit between phases. Plan #2 is a new doc
   (`BETA2-5-PHASE-PLAN.md` or as Chris names it), presented for his approval
   before any of it starts.
3. **Fix errors:** P0/P1 findings fixed first, each fix landed with a
   regression test or screenshot baseline that would have caught it;
   P2s fixed or explicitly scheduled into plan #2 phases; no fix may break
   the menu freeze or honest label — if a fix seems to require it, that's a
   Chris decision, not an auditor shortcut.
4. **Re-audit:** every fixed finding re-verified against its original
   evidence method; regression sweep (§4.2) re-run; scores updated;
   remaining waivers re-confirmed or expired. Only then is the beta
   declared complete and plan #2 Phase 1 unblocked.

## 6. Measurable gate index (single source of truth)

Collected from the plan so an auditor never hunts: menu ≤2 inputs / ≤5 s to
gameplay (§1); prompt re-label ≤1 frame, pause state-hash identical,
rearrange round-trip ±2 px (§2); 60 fps p95 laptop 1080p, ≥30 fps p95 phone,
draw calls ≤250 arena / ≤400 vista, download <25 MB, click-to-fight <10 s,
no frame >50 ms, arena GLB 3–8 MB, river ≤1.5 ms GPU, ≥70% unique world
assets (§3); chapters 8–12 min, ≥3 checkpoints, restart ≤90 s, 2-minute rule
≥80% of ≥5 testers, unlock graph acyclic/reachable (§4); preview <1 s, zero
placeholder assets, preview stats test-pinned to sim (§5); crash-free ≥99%
scripted sessions, sim coverage ≥80%, zero P0/P1 at A5 (§§3–6). A gate number
changes only by editing the plan + this index together, with Chris's approval
noted — never by quietly re-measuring until it passes.

## 7. Audit report template

```markdown
# A<n> Audit — <phase> — <date>
Verdict: PASS | PASS WITH WAIVERS | FAIL | PROVISIONAL (awaiting playtest)
Build: <version + hash> · Devices tested: <list> · Not tested: <list>
## Gates
| Gate | Result | Evidence |
## Scores (vs previous audit)
| Category | Prev | Now | Why (evidence) |
## Findings
| ID | Sev | Category | Finding | Evidence | Blocks | Fix est. |
## Waivers
| Gate | Waived by | Reason | Revisit by |
## Playtest verdict (Chris, verbatim where possible)
## Next step (exactly one, named)
```

## 8. Standing rules

- Headless QA proves flows, not fun — no audit passes a feel category
  without human playtest evidence.
- Scores compare to AAA honestly; inflating a score to pass a gate is a P1
  finding against the audit itself.
- Multiplayer stays scored 0 and visible until it exists; excluding it from
  the beta average is arithmetic, not concealment — the honest label ships.
- Audits are docs; running one authorizes no code change, deploy, push, or
  spend. Fixes and backups happen only under Chris's go at the time.
