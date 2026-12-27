# DREAMFALL 0.24.24 — Mischief kit v5 (Chris model, Dec 27)

Chris uploaded `Mischief_3d_12-27_14_1uwu.zip` ("still not done but
pretty good"). Wired as base-roster Mischief (`gremlin`, permanent
top-7 leftmost), replacing the Dec 23 kit in loadout preview +
gameplay avatar. Weapons/abilities/stats/equip confirmation/testing
mode unchanged (content untouched).

## Model verdict — clear upgrade, same lineage
- Kit v5 GLB 9.77 MB raw: 79,140 tris total (64.7k character per
  bible, over 45–58k budget), 79 joints (Mixamo 52 + hair chains +
  goggles + WeaponSocket_R/L + BackSocket + MuzzleSocket_1..3),
  1.45 m body / 1.707 m bbox incl. twin-tails, feet origin, +Z.
- vs previous in-game kit (63,792 tris, 67 joints, 15 clips, no
  face): adds `face` mesh with 5 blendshapes (grin/laugh/focus/
  surprised/hurt), baked Chaos Sparkler (4.9k tris, triple muzzle,
  antenna), and clips CROUCH_SLIDE/MELEE/DEATH + 5 WEAPON_* clips
  (IDLE/AIM/FIRE/RELOAD/EQUIP) = 23 clips total.
- Optimized via pipeline (meshopt + WebP ≤1024, no simplify):
  3.41 MB shipped (was 7.11 MB), all clips/morphs/sockets preserved.
  Shipped as `assets/authored/gremlin.glb` + 3 gz.b64 parts.

## Wiring
- Clip map: gun=WEAPON_FIRE, aim=WEAPON_AIM, death=DEATH (real
  death now, was HURT fallback); idle IDLE, run/walk RUN, jump
  JUMP, hit HURT. Unit test added.
- `attachSignatureWeapon` skips kits with a baked `chaos_sparkler`
  mesh — no double-gun (weapon_root is scale-animated by clips).
- Face morphs live: grin on fire, hurt on hit, focus while aiming.
- Height normalization unchanged (bbox 1.707 m → 1.79 m authored).
- BR bots keep the procedural operatorMesh body (all operators do;
  79k tris × bot count is not phone-safe). Loadout + player avatar
  + co-op player body get kit v5.

## Honest limits
- Weapon first pass per kit bible: drum long/thin vs sheet, block
  grip, soft X label, sits high in aim (near chin), left hand posed
  not gripped. No LODs; 79k tris phone perf untested.
- Expressions are morphs only, no animated face tracks / blink.
- Voice slots in kit are empty by design (Ego/Chris supply); game
  voice unchanged. Kit SFX WAVs not wired this pass.
- Chris playtest owed: loadout look, weapon aim height, morphs.
