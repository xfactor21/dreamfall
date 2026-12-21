# DREAMFALL ARENA — Android tablet APK

Capacitor wrap of `apps/game/dist` (models bundled locally in the APK, no
Vercel transfer). EXE remains primary; web deploys only at milestones.
Always push repo changes.

- App id: `co.planetx.dreamfall`, version tracks the game (0.16.3 / code 163)
- Landscape, touch starts Low/Medium quality (0.16.3 performance pass)
- Multiplayer still uses the Render server (internet required for join-by-code);
  campaign/bots work offline from bundled assets

## Install (tablet sideload)
1. Download `DREAMFALL-ARENA-<version>-tablet-debug.apk` from Drive.
2. Open it on the tablet; allow "install unknown apps" for your browser/Files
   app when Android asks.
3. Install, launch DREAMFALL ARENA, play landscape.

Debug-signed for testing only — not a Play Store release build.

## Build (normal machine)
```
# build the game first
pnpm --filter @dreamfall/game build
cd apps/mobile
npm install
npx cap sync android
cd android && ./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```
Requires JDK 21 + Android SDK 35. In the Muse sandbox the Gradle daemon has
no network, so the 0.16.3 APK was assembled manually (aapt2 + javac + d8 +
zipalign + apksigner) from the same Capacitor project — same contents,
debug-signed, signature verified.
