# DREAMFALL web on Cloudflare (Jan 1, 2027)

Vercel paused (402 on dreamfall.planet-x.co). Static Vite build only
(`apps/game/dist`, same outputDirectory as vercel.json); no env vars.
Multiplayer server stays on Render — unchanged. Build:
`pnpm install --frozen-lockfile && pnpm --filter @dreamfall/game build`.
Preview: https://dreamfall.xfactorxai.workers.dev — verify load/menu/
campaign join before attaching dreamfall.planet-x.co custom domain.
