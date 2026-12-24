# Weapons pack v3 (Dec 24, 2026 — 0.24.2, local only, web not deployed)

Chris's `dreamfall-weapons-pack-v3.0.0` (cumulative A+B+C): Pulse Rifle,
Scattergun, Monolith Lance, Glitch SMG, Echo Burst, Comet Bazooka,
Prism Beam, Nightmare Sword, Chrono Loom. Bundle scripts were NOT run;
conversion was done with our own wrapper + glTF Transform optimize.

## Conversion
- View + world GLBs per weapon wrapped in `dreamfall-forward`
  (pack +Z forward -> game muzzle -Z, grip origin; sockets ride the
  wrapper, so eject mirrors to +X), optimized meshopt + WebP <=1024,
  simplify/flatten/join/instance/palette/prune/weld off (prune off
  keeps the empty socket nodes).
- Result: view 409-606 KB, world 585-793 KB (world carries LOD0+1+2).
  `assets/authored/<id>.glb` + `<id>-view.glb`, each with `.gz.b64`.
  Echo Burst maps to game id `echo-burst-rifle`.
- Runtime three.js loader verified all 18: muzzle/sight/grip sockets
  at pack positions in game space (muzzle z: pulse -0.586, scatter
  -0.589, lance -1.000, glitch -0.352, echo -0.606, comet -0.628,
  prism -0.555, sword -0.966, chrono -0.598), clip durations match
  the pack JSON. Muzzle-flash node scale after quantization is
  ~1/1000 of visible size; the existing kick() `base*1000` restores it.

## LOD switching
- World GLBs ship LOD0 (animated part_* children) + LOD1 + LOD2, all
  visible in the file. `applyWeaponLods` (assets/loader.ts) wraps
  them in a `THREE.LOD` on every weapon/weaponView/packWeapon clone:
  LOD0 < 18 m, LOD1 < 45 m, else LOD2, exactly one visible.
  `setWeaponLodLevel(group, 0|1|2|null)` forces a level for
  previews/tests. View GLBs are LOD0-only and untouched.

## Wiring
- `WEAPON_PACK_SPECS` now all nine, refreshed from v3 JSON (glitch,
  echo and comet sockets/flash changed vs v2; prism/sword/chrono new).
- Manifest regenerated: `extras.weaponViews` nine; Chrono Loom world
  GLB under new `extras.packWeapons` (category `packWeapon`,
  `assets.loadPackWeapon`) because Chrono is not in the 24-weapon
  roster yet. Extras count 24 -> 28.
- Sword kick cycles authored swing1/2/3 clips; prism/sword/chrono
  view GLBs swap in like the other six.

## Skins
- Nightmare / Wonderland Court / Starlight Chrome PBR sets ship as
  WebP (108 files, ~7.4 MB) in
  `apps/game/public/weapons/skins/<id>/<skin>/{basecolor,mr,normal,emissive}.webp`.
- `applyWeaponPackSkin` clones the body material (loader clones share
  cache materials) and swaps maps; flash material untouched.
- Store looks mapped to the closest pack finish (`PACK_SKIN_BY_LOOK`:
  w-nightmare/w-royal/w-gold/w-comet/w-gearheart -> wonderland-court,
  w-prism/w-echo/w-neonx -> starlight-chrome, w-void/w-burrow/w-glitch
  -> nightmare). Mapped looks now render the authored GLB + skin
  instead of the procedural palette build; unmapped looks (keytar)
  keep procedural. Look names/prices unchanged.

## Audio
- All 201 per-skin WAV cues converted to 96 kbps mono MP3 (~2.3 MB)
  in `apps/game/public/weapons/audio/<id>/<skin>/<cue>.mp3`.
- Pack ships no default-finish cues: default maps to the nightmare
  set (`PACK_DEFAULT_AUDIO_SKIN` in audio/engine.ts).
- `fire()`/`reload()` prefer the decoded sample (SFX bus, spatial
  pan/gain) and fall back to the synth voice until decoded / on load
  failure. Prism held-fire drives beam_start + beam_loop + beam_stop
  (stops 140 ms after the last tick); sword cycles swing1/2/3;
  bazooka keeps its music duck. `audio.setWeaponSkin` is called by
  the viewmodel on equip and preloads fire/reload.
- equip/inspect/impact/charge/vent/backblast/rewind/lunge/idle_loop
  cues ship and play via `audio.weaponCue(id, cue)`; no call sites yet.

## Honest limits / owed
- Chrono Loom is NOT playable yet: no roster entry. Its sheet stats
  (86 dmg, 8 rpm = 7.5 s between shots, mag 5) would be broken next
  to the lance (95 dmg / 1.05 s), and the time-stitch/rewind mechanic
  is not implemented — needs a design/balance decision, then a
  weapons.json entry (spec/GLBs/skins/audio already wired).
- Not playtested: grip/hand alignment, ADS sight picture (comet sight
  y=0.34 is high; sword sight socket is a compatibility anchor),
  skin look mapping taste, sample mix levels, LOD pop distances,
  phone perf — Chris verdict.
- Pack is a review build per its own manifest (Blender LOD2 warning,
  synthetic unauditioned audio, proposed recoil/VFX values).
- Version 0.24.1 -> 0.24.2. Local commit only; parent pushes/builds
  the final EXE after the tea-party work. Web NOT deployed.
