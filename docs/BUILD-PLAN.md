
# Build plan (from FRAMEWORK-SETUP-PLAN.md, Dec 14 2026)
P1 feel/visuals in one arena: scaffold (this) + sim extraction + input layer
+ asset pipeline + QA harness. P2 arenas/content (Rapier decision). P3
accounts/marketplace (Neon+Stripe, spend decision). P4 Colyseus multiplayer
(hosting spend decision). P5 polish/live-ops. $0 through P2.
Stack: TS strict + Vite + pnpm; Three (WebGPU/TSL target, WebGL2 fallback —
renderer seam in apps/game/src/engine); custom capsule controller P1, Rapier
when dreamweave structures need it; Howler+Tone 120 BPM; Vitest+Playwright.
Rejected: Babylon, R3F for scene, cannon-es, hand-rolled sockets, Unity web.
Gate: Chris v5 playtest verdict sets P1 fix order. No deploy without his go.

Phase 1 arena pass BUILT Dec 14 (pre-playtest): Clockwork Tower layered
greybox+visuals, movement feel, weapon viewmodels/feedback, dummies, HUD —
see docs/PHASE1.md for contents, limits, and Chris's playtest questions.
