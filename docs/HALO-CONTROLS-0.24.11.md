# DREAMFALL 0.24.11 — Halo controller, no deployables, pause menu

Chris Dec 24: controller resemble Halo exactly (same default layout),
remove deployable walls/ramps, in-game menu too much + controller
didn't work on it.

## Halo Infinite default (Xbox standard mapping)
LS move · RS look · RT fire · LT zoom/ADS · LB throw grenade ·
RB use equipment (ability) · A jump · B crouch/slide · X reload ·
Y switch weapon · L3 sprint · R3 melee · Menu pause.
D-pad extras only (no Halo core button taken): ▲ dash (DREAMFALL-only),
◀ prev weapon, ▶ next weapon, ▼ ability alt. View unbound (Halo scoreboard).
Keyboard aligned where applicable: Q ability, F melee, G grenade, R reload.
Touch: wall/ramp buttons removed, melee button added.

## Deployable walls/ramps removed
Dreamweave wall/ramp actions, Q/E + D-pad bindings, touch buttons,
spawnWeave + weave meshes/solids, HUD matter bar, free-wall ability
(Spore Bloom now shield restore) all deleted. Level/enemy/mission
hints rewritten to cover/dash/thread-bridge routes. Ch.5 crossing
uses thread bridges / trench floor (no weave needed).

## Pause menu
Was one giant scroll (resume→sliders→full map→settings→save).
Now: MAIN list (Resume / Restart / Controls / Settings / Save-Exit),
sub-sections with Back. Controller: D-pad/stick navigate, A select,
B back to main before resume, LB/RB cycle sections, Menu resume.
Focus ring now on :focus (programmatic pad focus may not match
:focus-visible — likely why it looked dead), first item auto-focused
on open and on section change.
