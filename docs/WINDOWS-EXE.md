# DREAMFALL ARENA — Windows .exe (local install)

Electron shell in `apps/desktop/` wrapping the built game (`apps/game/dist`).
The shell serves the dist over a privileged `dreamfall://` protocol (not
`file://`), so the Vite bundle's absolute `/assets/...` paths and the
relative `models/*.glb` fetches behave exactly like the web build. No game
code changes were needed. Pointer lock and gamepad work through Chromium;
**F11** toggles fullscreen (Esc stays the game's pause key).

## Status — Dec 14, 2026

- Shell + electron-builder config landed: `apps/desktop/src/main.cjs`,
  `apps/desktop/electron-builder.yml`, icon in `apps/desktop/build/`
  (hot-pink X on dark violet, from `assets/icons/x-mark.svg`).
- Pinned exact versions, both well past the 24h pnpm `minimumReleaseAge`
  policy (do not relax it): **electron 45.7.0** (published Dec 9, 2026),
  **electron-builder 26.18.0** (published Oct 20, 2026).
- `pnpm-workspace.yaml` now allows Electron's postinstall
  (`allowBuilds: electron: true`) — it downloads the prebuilt binary.
- A Windows zip + portable .exe were cross-built on the Linux VM (see
  "Linux cross-build" below for the one caveat), both in
  `apps/desktop/release/` and `workspace/game-concept/`:
  `DREAMFALL-ARENA-0.1.0-win-x64.zip`, 148 MB, SHA-256
  `b25a0f5587cb906acfe1f1425f749a3d178a7b8560124332730c1081474e787a`;
  `DREAMFALL-ARENA-0.1.0-portable.exe`, 106 MB, PE32 GUI NSIS
  self-extracting, SHA-256
  `24c7b218024b79b3e0f9ed8425f4607f3655f197e814ab010cd7d6429c6236dd`
  (double-click, no install). Verified:
  contains `DREAMFALL ARENA.exe` (PE32 GUI) + `resources/game-dist/`
  with the wired BR/linear bundle (`index-CsVt5ULG.js`, dist built
  Dec 14 21:46 UTC) and GLB models. Unzip → double-click the exe.
  The NSIS installer target is configured and ready; build it on Windows
  for the real local install (embedded icon + shortcuts).
- The packaged game is whatever `apps/game/dist` contained at build time;
  rebuild after any game change (`pnpm desktop:build` does both steps).

## Build on Chris's Windows PC (the real install)

From the repo root (`dreamfall/`), PowerShell:

```powershell
pnpm install
pnpm desktop:build
```

That builds the game, then produces all three in `apps\desktop\release\`:

| Artifact | What it is |
|---|---|
| `DREAMFALL-ARENA-0.1.0-Setup.exe` | NSIS installer — per-user install, desktop + Start Menu shortcuts, choose install folder |
| `DREAMFALL-ARENA-0.1.0-portable.exe` | Single-file portable — double-click, no install |
| `DREAMFALL-ARENA-0.1.0-win-x64.zip` | Unzip anywhere, run `DREAMFALL ARENA.exe` |

Variants: `pnpm desktop:portable` (portable only), `pnpm desktop:pack`
(unpacked folder only, fastest smoke test), `pnpm desktop:dev` (run the
shell against the current `apps/game/dist` without packaging).

First `pnpm install` downloads Electron (~110 MB) plus electron-builder's
Windows tooling; later builds are cached. If pnpm's minimum-release-age
policy objects to any transitive version, let pnpm resolve an older one —
never relax the policy for this.

## First run / SmartScreen

The exe is **not code-signed** (no certificate yet), so Windows SmartScreen
will warn: **More info → Run anyway**. That's expected for a local build.
Signing is a later step if DREAMFALL ships publicly (certificate cost +
identity verification — Chris decision, not assumed).

## Linux cross-build (what the VM can/can't do)

```bash
pnpm --filter @dreamfall/game build
pnpm --filter @dreamfall/desktop dist:win:cross   # portable + zip
```

- Portable + zip cross-build fine on Linux **only** with
  `-c.win.signAndEditExecutable=false` (already in the `dist:win:cross`
  script): embedding the icon/version info into the .exe needs
  rcedit/wine, which the VM doesn't have. Consequence: a Linux-built exe
  keeps the default Electron icon and metadata in Explorer, but the game
  itself runs identically (window title/icon inside the app are DREAMFALL).
  A Windows-built exe embeds the real icon — prefer that for anything
  Chris keeps.
- NSIS installer: configured in `electron-builder.yml`; build it on
  Windows (`pnpm desktop:build`). Not attempted on the VM (wine).
- VM gotcha: `/tmp` here is a 512 MB tmpfs — electron-builder unpacking
  Electron blows past it (`ENOSPC`). Build with `TMPDIR` on the home disk,
  e.g. `TMPDIR=$HOME/.cache/dreamfall-tmp`.

## Layout / how it fits together

- `apps/desktop/package.json` — pinned devDeps only; **no `build` or
  `typecheck` script on purpose**, so root `pnpm -r build` / `typecheck`
  don't try to package the desktop app on every game build.
- `electron-builder.yml` — `files: src/** + package.json`; the game dist
  ships unpacked via `extraResources` to `resources/game-dist`, streamed
  off disk by the protocol handler (GLBs included). `publish: null` — no
  auto-update; local install only for now.
- `src/main.cjs` — single-instance, sandboxed renderer
  (`contextIsolation`, no `nodeIntegration`), external links open in the
  real browser, navigation locked to `dreamfall://`. Dev overrides:
  `DREAMFALL_GAME_DIST=<path>`, `DREAMFALL_DEV_URL=<vite dev server URL>`
  (run `pnpm dev` in one terminal, then
  `$env:DREAMFALL_DEV_URL="http://localhost:5173"; pnpm desktop:dev`).
  If the dist is missing, the window shows build instructions instead of
  a blank screen.
- Version: desktop `0.1.0` matches the game package; bump both together
  when cutting a named beta (artifact names carry the version).

## Honest limits

- Offline bots only — **no multiplayer** in the exe either; it's the same
  game as the web/play-HTML build, in a window.
- GLB assets are the procedural starter set (swap-ready 1:1 by filename);
  the exe doesn't change asset quality.
- Unsigned → SmartScreen warning (above). No auto-update.
- ~200 MB installed (Electron runtime); the game itself is ~6 MB.
- Not yet playtested by Chris on Windows — first run is the test
  (pointer lock, gamepad, fullscreen, GLB loading).
