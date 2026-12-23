#!/bin/sh
# 0.19 GLB pipeline: Blender (authoring) -> glTF Transform optimize
# (meshopt + WebP textures <=1024, no simplify = no tri loss).
# Runtime: MeshoptDecoder wired in apps/game/src/assets/gltfLoader.ts.
# Usage: sh tools/optimize-glb.sh <file.glb> [...]
set -e
for f in "$@"; do
  tmp="$f.opt.glb"
  npm exec --yes @gltf-transform/cli@latest -- optimize "$f" "$tmp" \
    --compress meshopt --texture-compress webp --texture-size 1024 --simplify false
  npm exec --yes @gltf-transform/cli@latest -- validate "$tmp" >/dev/null
  mv "$tmp" "$f"
  echo "optimized $f"
done
