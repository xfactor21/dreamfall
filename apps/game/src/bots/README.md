# Bots

Three bot systems, one FSM brain (`nextBotState` in `dummies.ts`):

- `dummies.ts` — campaign/Practice enemies: patrol → engage → strafe →
  cover → retreat, telegraphed return fire, boss nova, per-spawn enemy
  archetype tuning (speed/fire/damage/aggro/preferred range) used by the
  linear campaign's 3-enemy-types-per-level (`worlds/linear/enemies.ts`).
- `br.ts` — Battle Royale player-avatar bots: operator skins + callsigns,
  target each other and the player, shrinking dream ring, kill feed,
  placements, last-dreamer-standing win. Pure `BrMatch` core + `BrBots`
  Three wrapper (Dummies-shaped interface). Offline bots only — no
  multiplayer.
- Arena waves (`gameplay/beta2.ts` `arenaWave`) are **Practice**, not a
  headline mode. See `docs/LINEAR-AND-BR.md` for the mode taxonomy,
  design and Game.ts integration notes.

Honest limits: no navmesh/obstacle avoidance, ground-plane movement,
hit-chance bot aim in BR. Tests: `bots.test.ts`, `br.test.ts`.
