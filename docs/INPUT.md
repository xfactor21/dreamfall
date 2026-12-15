
# Input (Chris requirement, P1)
Controller + keyboard/mouse + touch ALL usable at all times, auto-detected,
no mode lock-in; prompts re-label live (Enter/Esc ↔ A=select/B=back, LB/RB
tabs ↔ 1–4). Unified action map (input/actions.ts); InputManager merges all
devices every frame. Gamepad in-game: dual-stick aim, triggers fire/ADS.
Premium virtual gamepad: floating left stick, drag-look right, clustered
FIRE/ADS/JUMP/DASH/WEAVE/ABILITY, safe-area aware (stub — customization,
haptics, aim-assist curves, remapping screens are P1 tuning).
Phase 1 bindings live: Shift sprint / Alt dash / Ctrl·C slide / Space jump /
LMB·RMB fire·ADS / 1–4 weapons / R reload; gamepad LB dash, RB weapon,
L3 sprint, B slide, A jump; touch stick push-far sprint + SLIDE/WEAPON/
RELOAD buttons. In-match prompt bar re-labels per active device.
