/** Linear COD-style campaign (distinct from arenas + BR + Practice waves).
 *  levels.ts = authored A→B missions · enemies.ts = 3 distinct enemy
 *  types per level · director.ts = pure section/objective state machine.
 *  Integration: docs/LINEAR-AND-BR.md. */
export * from './enemies';
export * from './levels';
export * from './director';
export * from './topology';
