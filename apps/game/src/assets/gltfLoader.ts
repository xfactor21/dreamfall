import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
/** One shared loader factory (0.19): Meshopt wired everywhere so
 *  gltfpack/gltf-transform compressed GLBs load instead of silently
 *  falling back to procedural rigs. */
export const createGltfLoader=()=>new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
