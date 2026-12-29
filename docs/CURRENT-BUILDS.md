# DREAMFALL — CURRENT BUILDS (always-current pointer)

**Standing rule (Chris, Dec 26, 2026):** Every new DREAMFALL build, upload EXE + APK + Map Editor to Drive `07-Builds/Current` and update this file's links in the same run. Never leave the newest build only on local disk — Chris's PC (Ghost) cannot access Ego's local files; Drive is the shared source.

- **Version:** 0.24.26
- **Date:** Dec 27, 2026
- **GitHub main:** push pending approval (local `ed8b76b` = 0.24.26, includes 0.24.25 `d0b44df`+`872db05`; remote still `3e85f9bf0092f2a8abebb132d8ca6517532c1767` = 0.24.24 — snapshot-push approval card timed out again Dec 27 evening, retry needs Chris's tap; web dreamfall.vercel.app auto-deploys from main, so web is still 0.24.24 until the push lands)
- **Drive folder (07-Builds/Current):** https://drive.google.com/drive/folders/1v9ZgyVyuEKZYK-hSu8hWfttCrhNoNCDD
- **This file on Drive:** https://drive.google.com/file/d/1VUHZBu8p02bv-ZXtjJxitjCTPiXlvUZl/view?usp=drivesdk

## Downloads

- **EXE (Windows win-x64 unpacked zip, unsigned — portable OOM, unzip and run `DREAMFALL ARENA.exe`):** https://drive.google.com/file/d/1OwnlzhHLH6e8I4BGND0u0U8f5c8uk4Hl/view?usp=drivesdk (249,619,514 B)
- **APK (tablet, versionCode 2426 / 0.24.26):** https://drive.google.com/file/d/1iOJJsXKckPr99LaKhVyT7o9IAcwOIICi/view?usp=drivesdk (101,262,920 B)
  - Repacked from 0.24.25 shell, resources.arsc Stored, zipaligned, same debug cert (apksigner verify v1/v2/v3 true) — installs over top. Delete old APK download before fresh install.
- **Map Editor (standalone zip):** https://drive.google.com/file/d/1F8tlBJtiLRI4G9tLtuLvkhzOyMlJ-AYm/view?usp=drivesdk (7,279,240 B)
  - Editor content unchanged from 0.24.24 (no editor changes in 0.24.25/0.24.26; Ch.4 changes are game-side). README packaging note updated.

0.24.26 = Ch.4 visual quality pass on top of 0.24.25 Tree Path: forest thinned 397→355 (front colliders unchanged), smooth near geometry (detail-2 canopy, lathed mushroom stems/caps, tapered bent trunks), boss arena un-buried (flush checker floor top 0.81, covers/hoops/throne reseated, black poles excluded from castle), checker tiles raised, tea river shifted. See docs/CH4-QUALITY-0.24.26.md + docs/CH4-TREEPATH-0.24.25.md. Chris playtest verdict owed.
