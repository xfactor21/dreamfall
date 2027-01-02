import {CH4_WONDERLAND} from '../../game/src/worlds/linear/levels';
import {geometryForChapter} from '../../game/src/worlds/linear/geometry';

export const DREAMFALL_CH4_RUNTIME={
 level:CH4_WONDERLAND,
 geometry:geometryForChapter(4)
};
export type DreamfallRuntimeData=typeof DREAMFALL_CH4_RUNTIME;
