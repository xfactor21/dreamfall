import {CH4_WONDERLAND} from '../../game/src/worlds/linear/levels';
import {geometryForChapter} from '../../game/src/worlds/linear/geometry';
import {RELIC_ANCHORS} from '../../game/src/worlds/linear/schematic';

export const DREAMFALL_CH4_RUNTIME={
 level:CH4_WONDERLAND,
 geometry:geometryForChapter(4),
 relicAnchors:RELIC_ANCHORS[4]
};
export type DreamfallRuntimeData=typeof DREAMFALL_CH4_RUNTIME;
