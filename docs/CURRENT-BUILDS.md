# DREAMFALL — CURRENT BUILDS (always-current pointer)

**Standing rule (Chris, Dec 26, 2026):** Every new DREAMFALL build, upload EXE + APK + Map Editor to Drive `07-Builds/Current` and update this file's links in the same run. Never leave the newest build only on local disk — Chris's PC (Ghost) cannot access Ego's local files; Drive is the shared source.

- **Version:** 0.24.28 (local commit, push pending Chris tap; EXE/APK rebuild pending — Drive downloads below are still 0.24.27)
- **Date:** Dec 28, 2026
- **GitHub main:** `c0caa481` = 0.24.27 pushed Dec 28, 2026 evening (Chris tap), Vercel production READY (dpl_7DNP1JAB5m4k1Q8YirhdF1BbSi7m), web dreamfall.vercel.app live at 0.24.27.
- **Drive folder (07-Builds/Current):** https://drive.google.com/drive/folders/1v9ZgyVyuEKZYK-hSu8hWfttCrhNoNCDD
- **This file on Drive:** https://drive.google.com/file/d/1VUHZBu8p02bv-ZXtjJxitjCTPiXlvUZl/view?usp=drivesdk

## Downloads

- **EXE (Windows win-x64 unpacked zip, unsigned — portable OOM, unzip and run `DREAMFALL ARENA.exe`):** https://drive.google.com/file/d/1CSn3v9sTd0KXYMf8_pcdNPQvq_Ip_6MA/view?usp=drivesdk (256,001,562 B)
- **APK (tablet, versionCode 2427 / 0.24.27):** https://drive.google.com/file/d/1r3qfBs0X8HOhKXbgZ7JuAKBiM8gDA5ml/view?usp=drivesdk (101,267,164 B)
  - Repacked from 0.24.26 shell (Gradle daemon cannot run in sandbox), resources.arsc Stored, zipalign -p 4, same debug cert (apksigner verify v1/v2/v3 true) — installs over top. Delete old APK download before fresh install.
- **Map Editor (standalone zip):** https://drive.google.com/file/d/1F8tlBJtiLRI4G9tLtuLvkhzOyMlJ-AYm/view?usp=drivesdk (7,279,240 B)
  - Editor content unchanged from 0.24.24 (no editor changes in 0.24.25/0.24.26; Ch.4 changes are game-side). README packaging note updated.

0.24.28 = castle pack v0.4.0 final pass wired: exterior/hall/causeway LODs re-exported under same shell ids (lifted stone, cloth banners, heart pulse, hall light shafts), animated drawbridge LOD0/1/2 (raised at load, lowers on winch phase, raises on reset; bridge-thud cue at deck landing, 16/44 castle WAVs wired). Painted sky skipped, grounds dressing skipped (Ch.4 Tree Path environment untouched). EXE/APK rebuild + Drive upload pending; web deploy follows push.

0.24.27 = Mischief kit v6 wired (Chaos Sparkler weapon second pass + WEAPON_* clips, optimized 3.42 MB meshopt/WebP, same sockets/clips/morphs as v5; maker v7 fixes still owed: muzzle pink rings, left-hand grip, tri budget/LODs). EXE/APK rebuilt Dec 28, 2026 evening and uploaded to Drive Current.

0.24.26 = Ch.4 visual quality pass on top of 0.24.25 Tree Path: forest thinned 397→355 (front colliders unchanged), smooth near geometry (detail-2 canopy, lathed mushroom stems/caps, tapered bent trunks), boss arena un-buried (flush checker floor top 0.81, covers/hoops/throne reseated, black poles excluded from castle), checker tiles raised, tea river shifted. See docs/CH4-QUALITY-0.24.26.md + docs/CH4-TREEPATH-0.24.25.md. Chris playtest verdict owed.
