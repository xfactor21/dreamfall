# DREAMFALL beta7 — transparent brand + splash (5-phase build)

1. **Concept/storyboard** — Falling Shard icon drops in, base operator +
   epic Royal Card Knight back-to-back rise under it, DREAMFALL ARENA
   logo reveals on the beat, tagline, planet.X sign-off. 6.5s, 120 BPM.
2. **Transparent assets** — real-alpha icon, logo, wordmark-only
   (ARENA line removed), horizontal icon+logo lockup, planet.X logo.
   Masters + multi-width exports in the brand folder
   (`dreamfall-brand-dec14/assets/transparent/`); web copies in
   `apps/game/public/brand/` for promo/video reuse.
3. **Key art** — generated duo (keytar operator / card-cape knight,
   pink-left cyan-right X eyes), graded, luminance-matted over the
   ringed-planet starfield so black drops out cleanly.
4. **Animation + audio** — 1920×1080/30fps render (shard drop, duo
   push-in, beat pulses, drifting shards, logo glow reveal, fade out)
   + original 120 BPM synth (riser, kick/hat, bass, logo hit).
   1080p master + 720p in-game file + poster.
5. **QA/integration** — QA frames visually checked (duo scale fixed
   twice), splash overlay skippable (tap/key), muted autoplay,
   reduced-motion skips, never blocks menu; PWA icons + favicon +
   apple-touch + exe icon.ico/icon.png all use the shard icon;
   icon generator keeps committed brand icons (procedural fallback only).

Honest limits: alpha is matte-derived (not vector redraw), splash is
animated key art (not real-time 3D), exe unsigned/cross-built.
