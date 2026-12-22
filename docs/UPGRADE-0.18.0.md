# DREAMFALL 0.18.0 — Queen / Alice / Spade kits, skins, voice, BR music

## Authored models replaced (assets/authored/, .glb + .glb.gz.b64)

| Model | Source kit | Size | Clips |
|---|---|---|---|
| `red-queen.glb` | Red Queen B (Rose Queen) | 2.86 MB | 24: Idle/Glide/Intro/Slam/SlamStuck/HeartVolley/Summon/CageTap/CageYank/ThornCast/RoseNova/Shuffle/PaintChannel/Combo/Dash/Guillotine/MirrorSummon/TransitionLaugh/Stagger/Hit/Death/State_R1–R3 |
| `alice-b.glb` | Alice B | 7.90 MB | 12: Idle/Run/Jump/MirrorStep_Attack/ShardFan_Ranged/KeyTurn_Melee/SplitHeart_Power/Hurt/Victory/Caged_Idle/Warn/Rescue |
| `alice-mirror.glb` | Alice B mirror (dark) | 7.67 MB | same 12 |
| `card-knight-spades.glb` (new) | Shadow Spade Knight | 1.80 MB | Idle/Walk/Attack/Hit/Death |

Stale raw `.glb.b64` for red-queen/alice-mirror deleted so the
`.glb.gz.b64` (push form) can never be shadowed. Regenerated with
`node tools/generate-assets.mjs`: 95 GLBs, canonical 69, extras 12.
New `extras.skinOperators.card-knight-spades` in the manifest.

Clip wiring: `bots/dummies.ts` RIG_CLIP_PREFS + QUEEN_CLIP_FALLBACK map
every brain clip to the kit clip (legacy names kept as fallbacks);
Queen plays `Intro` on rig attach; `dmg_r2_*`/`dmg_r3_*` crack nodes
show by round (State_R2/R3 equivalent without fighting the mixer).
Dark-mirror Alice enemy roles use the 12 kit clips. Caged Alice in
`queenHazards` now loads `operators/alice-b.glb` (the prisoner is
Alice B, not her dark mirror).

## Skin variation wiring (was data-only)

- Content: `AvatarSkin.model` is an asset ref (`skin:<id>`), plus
  `palette` (procedural fallback) and `attack` modifier.
  `skinModelRef()`, `applySkinAttackModifier()`,
  `meleeProfileForAvatar(id, skinId)`.
- `alice-mirror-skin` renamed **Alice B — Dark Mirror**, model
  `skin:alice-mirror`. New **Card Knight — Shadow Spade**
  (`card-knight-spades`, royal): signature becomes **Spade Blade
  Lance** (dmg ×0.82, rate ×1.18 — weaker/slower ranged) and melee
  [3] dmg ×1.3 / swing ×1.35 on top of the knight profile (much
  harder, slower than Crimson Heart). Shown honestly on the card,
  in LoadoutSelect stats, and in the HUD weapon name.
- Manifest: new `skin` category resolves extras
  (`card-knight-spades` → operators/, `alice-mirror` → enemies/)
  without touching canonical counts; `extraAssetEntry(id)` resolves
  any extras entry. Loader `loadSkin()`, fallback palette rig.
- `GameOptions.skinId`; App passes the equipped skin into the
  session, hero preview, and live equip; `PlayerAvatar` loads the
  skin GLB (dark Alice 1.62 m, spades knight 1.76 m) with palette
  fallback; `operatorMesh`/`setOperatorSkin`/`createOperatorPreview`
  take `skinId`; detail stage + skin cards (Loadout + Store) show
  the skin model via AssetPreview/CardThumb.
- Gating: equip goes through the owned system — free skins claim on
  equip, priced skins buy with coins and never equip unowned;
  save merge drops a priced equipped skin that is not owned.
  (Both new skins are free for now, coins 0.)

## Red Queen voice

Regal-contralto TTS (catalog voice "Coppery Crown"), pitch/formant-
shifted down (asetrate 0.90 + atempo), presence EQ, hall echo,
loudnorm −15 LUFS → `apps/game/public/voice/queen/*.mp3`:
intro, heads (OFF WITH THEIR HEADS!), round2, round3, stagger laugh,
defeat cry, taunt-1..3. Lines from the Queen bible.
Engine `queenVoice(id)` / `queenTaunt()`: per-line cooldown, one line
at a time, music ducked under her, safe pre-start.
Triggers: castle cinematic first Queen line → intro (dialogue text
updated to the bible lines), summon → heads, round transition →
round2/round3, stagger → stagger, death → defeat, ~16% of other
attacks → rotating taunt.

## BR music

Chris's 3 tracks converted loudness-normalized (−16 LUFS, 160 kbps)
to `public/music/br-1.mp3` (3:09), `br-2.mp3` (3:22), `br-3.mp3`
(2:37). Engine `MusicMode 'br'`: playlist rotation random with no
immediate repeat, advances on `ended`, skips failed tracks.
App routing: BR/arena/MP → `br`, campaign/practice → `game`
(gameplay.mp3), menu → menu theme.
Service worker **v6**: precaches BR tracks + Queen voice, cache-first
for `/voice/` as well as `/music/`.

## Version

0.18.0 everywhere: root/game/desktop/mobile package.json,
`BUILD_VERSION`, Android `versionCode 180` / `versionName "0.18.0"`.

## Verification

- Typecheck: game/server/content/sim/protocol/ui-kit all OK
  (run via local tsc; pnpm not on PATH in this VM).
- Tests: 418 passed (37 files), incl. new 0.18 cases (kit clips,
  skin resolution, spade attack variant, BR rotation, queen voice).
- `node tools/audit.mjs` AUDIT PASS;
  `node tools/validate-assets.mjs` 69 canonical GLBs valid.
- NOT done here (parent): EXE/APK builds, push, Notion, in-browser
  visual/playtest check of the new models at game scale.
