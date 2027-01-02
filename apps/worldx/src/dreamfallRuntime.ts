import {CH4_WONDERLAND} from '../../game/src/worlds/linear/levels';
import {geometryForChapter} from '../../game/src/worlds/linear/geometry';
import {RELIC_ANCHORS} from '../../game/src/worlds/linear/schematic';
import type {WorldXAudioZone,WorldXNavigationGrid} from '../../game/src/worlds/linear/worldxRuntime';
import type {WorldXRuntimeTerrain} from '../../game/src/worlds/linear/worldxTerrain';
import type {MissionGraph} from './missionGraph';

export const DREAMFALL_CH4_RUNTIME={
 level:CH4_WONDERLAND,
 geometry:geometryForChapter(4),
 relicAnchors:RELIC_ANCHORS[4]
};
export type DreamfallRuntimeData=typeof DREAMFALL_CH4_RUNTIME & {terrain?:WorldXRuntimeTerrain|null;audioZones?:WorldXAudioZone[];missionGraph?:MissionGraph;navigation?:WorldXNavigationGrid|null;schema?:'worldx-dreamfall-runtime/v1';version?:1;placement?:unknown};
