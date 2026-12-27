# DREAMFALL — CURRENT BUILDS (always-current pointer)

**Standing rule (Chris, Dec 26, 2026):** Every new DREAMFALL build, upload EXE + APK + Map Editor to Drive `07-Builds/Current` and update this file's links in the same run. Never leave the newest build only on local disk — Chris's PC (Ghost) cannot access Ego's local files; Drive is the shared source.

- **Version:** 0.24.20
- **Date:** Dec 26, 2026
- **Drive folder (07-Builds/Current):** https://drive.google.com/drive/folders/1v9ZgyVyuEKZYK-hSu8hWfttCrhNoNCDD

## Downloads

- **EXE (Windows portable, unsigned):** https://drive.google.com/file/d/1MYe1EDa3xof53iFr9mT1t-3TqyXtizbg/view?usp=drivesdk
- **APK (tablet):** https://drive.google.com/file/d/1L3YjUQ45L7HHAy1HUPy0xBzWZA2shkqL/view?usp=drivesdk
  - **Delete the old APK download before fresh install.**
  - Note: Gradle daemon TCP is blocked in the build sandbox, so this APK was repacked from the 0.24.19 shell (native code unchanged) with the new 0.24.20 web assets, manifest patched to versionCode 2420 / 0.24.20, resources.arsc Stored, zipaligned, signed with the same debug key (cert verified). Rebuild via Gradle when the daemon works again.
- **Map Editor (standalone zip):** https://drive.google.com/file/d/1A4UA7RZAYg5y3-ExymeCQFBnwpiuKElD/view?usp=drivesdk
  - Editor geometry/models unchanged from v4 (0.24.16 layouts, 0.24.18 castle, 0.24.19 Queen); editor enemy seeds predate the 0.24.20 redistribution — game levels.ts is source of truth.

0.24.20 = enemy redistribution into flanks/bridges/loops all chapters (65/175 moved, counts unchanged), big simple task text, corner radar (nearby enemies + objective), 3D spring-physics objective arrow + destination ring/beam, audio engine fixes (crossfade silence, scheduler burst, stop/start, menu cap, voice windows). See docs/NAV-SPREAD-0.24.20.md. Web remains 0.16.3 (milestone deploys only). Chris playtest verdict owed.
