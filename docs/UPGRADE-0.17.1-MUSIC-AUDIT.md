# DREAMFALL 0.17.1 — music + 3-pass audit (Dec 21, 2026)
Music (Chris supplied, Suno): menu vocal theme "Dreamfall" (2:45 after
trim, mp3 112k, loudnorm -16 LUFS) loops in menus; gameplay instrumental
(3:01, mp3 96k, -18 LUFS, gain 0.42 vs menu 0.9) loops under gameplay.
Routed through musicBus: master volume/mute settings + event ducking
apply; pause ducks to 0.35; tab-hidden pauses, visible resumes; synth
beat silences while a track plays and resumes as fallback on load/decode
error. First tap/key starts menu music (browser gesture rule). SW v5
precaches both tracks for offline PWA.
Audit pass 1 (new enhancements): grenades/ammo/menu cards verified by
411 tests; BUILD_VERSION stale 0.16.3 fixed to 0.17.1 everywhere.
Pass 2 (gameplay/details): placeholder Queen/Alice dialogue replaced
with final lines; special moves remain design+cooldown data (existing
operator ability system is what plays) — wiring 9 specials is next.
Pass 3 (menu/build): SW music caching, version stamps, dist contains
music/ (4.3 MB), typecheck clean. Honest: not playtested; MP grenades
off; secrets one-time caches; unsigned EXE / debug APK.
