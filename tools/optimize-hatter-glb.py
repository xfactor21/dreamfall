#!/usr/bin/env python3
"""Join Mad Hatter v3 GLB primitives by material (218 -> ~31 meshes).

The .blend only retained the summon_hare action (others had no fake
user), so re-exporting from Blender would lose 7 clips. This merges
skinned primitives directly in the GLB: same skin, same material,
identity node transforms. Meshes weighted to the `hat` joint stay in
their own group so the game can hide the hat while it is thrown.
Animations, skin, materials and node hierarchy are untouched except
mesh nodes are replaced by one node per merged group.
"""
import json, struct, sys, collections

src, dst = sys.argv[1], sys.argv[2]
data = open(src, 'rb').read()
ln = struct.unpack('<I', data[12:16])[0]
g = json.loads(data[20:20+ln])
off = 20 + ln
blen, btype = struct.unpack('<I4s', data[off:off+8])
binbuf = bytearray(data[off+8:off+8+blen])

CT = {5126: ('f', 4), 5123: ('H', 2), 5125: ('I', 4), 5121: ('B', 1)}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def read_accessor(i):
    a = g['accessors'][i]
    bv = g['bufferViews'][a['bufferView']]
    fmt, size = CT[a['componentType']]
    n = NC[a['type']]
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride', size * n)
    out = []
    for k in range(a['count']):
        out.append(struct.unpack_from('<' + fmt * n, binbuf, start + k * stride))
    return out, a

hat_joint = None
hare_joints = set()
for idx, node_idx in enumerate(g['skins'][0]['joints']):
    name = g['nodes'][node_idx].get('name', '')
    if name == 'hat':
        hat_joint = idx
    if name.startswith('hare'):
        hare_joints.add(idx)

groups = collections.OrderedDict()  # (material, is_hat) -> list of prims
mesh_nodes = []
for ni, node in enumerate(g['nodes']):
    if 'mesh' not in node:
        continue
    mesh_nodes.append(ni)
    for prim in g['meshes'][node['mesh']]['primitives']:
        joints, _ = read_accessor(prim['attributes']['JOINTS_0'])
        weights, _ = read_accessor(prim['attributes']['WEIGHTS_0'])
        is_hat = any(w > 0.5 and j == hat_joint
                     for js, ws in zip(joints, weights) for j, w in zip(js, ws))
        is_hare = any(w > 0.5 and j in hare_joints
                      for js, ws in zip(joints, weights) for j, w in zip(js, ws))
        # floor material excluded from the game model
        mat_name = g['materials'][prim['material']].get('name', '')
        if mat_name == 'floor':
            continue
        groups.setdefault((prim['material'], is_hat, is_hare), []).append(prim)

# Build merged attribute blobs appended to the binary chunk.
new_views, new_accessors = [], []

def add_accessor(rows, comp_type, typ, minmax=False):
    fmt, size = CT[comp_type]
    blob = b''.join(struct.pack('<' + fmt * len(r), *r) for r in rows)
    while len(binbuf) % 4:
        binbuf.append(0)
    view = {'buffer': 0, 'byteOffset': len(binbuf), 'byteLength': len(blob)}
    binbuf.extend(blob)
    g['bufferViews'].append(view)
    acc = {'bufferView': len(g['bufferViews']) - 1,
           'componentType': comp_type, 'count': len(rows), 'type': typ}
    if minmax:
        acc['min'] = [min(r[i] for r in rows) for i in range(len(rows[0]))]
        acc['max'] = [max(r[i] for r in rows) for i in range(len(rows[0]))]
    g['accessors'].append(acc)
    return len(g['accessors']) - 1

new_meshes, new_nodes = [], []
for (mat, is_hat, is_hare), prims in groups.items():
    pos, nor, uv, joints, weights, indices = [], [], [], [], [], []
    for prim in prims:
        at = prim['attributes']
        base = len(pos)
        pos += read_accessor(at['POSITION'])[0]
        nor += read_accessor(at['NORMAL'])[0]
        uv += read_accessor(at['TEXCOORD_0'])[0] if 'TEXCOORD_0' in at else [(0.0, 0.0)] * len(read_accessor(at['POSITION'])[0])
        joints += read_accessor(at['JOINTS_0'])[0]
        weights += read_accessor(at['WEIGHTS_0'])[0]
        idx = [r[0] + base for r in read_accessor(prim['indices'])[0]]
        indices += [(i,) for i in idx]
    prim = {'attributes': {
        'POSITION': add_accessor(pos, 5126, 'VEC3', True),
        'NORMAL': add_accessor(nor, 5126, 'VEC3'),
        'TEXCOORD_0': add_accessor(uv, 5126, 'VEC2'),
        'JOINTS_0': add_accessor(joints, 5121, 'VEC4'),
        'WEIGHTS_0': add_accessor(weights, 5126, 'VEC4'),
    }, 'indices': add_accessor(indices, 5125, 'SCALAR'), 'material': mat}
    name = g['materials'][mat].get('name', f'mat{mat}')
    suffix = '-hat' if is_hat else '-hare' if is_hare else ''
    new_meshes.append({'name': f"hatter-{name}{suffix}",
                       'primitives': [prim]})
    new_nodes.append({'name': new_meshes[-1]['name'],
                      'mesh': len(new_meshes) - 1, 'skin': 0})

# Replace mesh nodes: keep non-mesh nodes (bones/root) at same indices so
# animation channel targets stay valid; blank removed mesh nodes.
first = mesh_nodes[0]
for ni in mesh_nodes:
    g['nodes'][ni] = {'name': 'merged-away'}
for i, node in enumerate(new_nodes):
    if i < len(mesh_nodes):
        g['nodes'][mesh_nodes[i]] = node
    else:
        g['nodes'].append(node)
        g['scenes'][g.get('scene', 0)]['nodes'].append(len(g['nodes']) - 1)
g['meshes'] = new_meshes

# Compact: drop bufferViews/accessors no longer referenced (old prims).
used_acc = set()
for m in g['meshes']:
    for p in m['primitives']:
        used_acc.update(p['attributes'].values())
        used_acc.add(p['indices'])
for skin in g.get('skins', []):
    if 'inverseBindMatrices' in skin:
        used_acc.add(skin['inverseBindMatrices'])
for anim in g.get('animations', []):
    for s in anim['samplers']:
        used_acc.add(s['input']); used_acc.add(s['output'])
acc_map, new_accs = {}, []
for old in sorted(used_acc):
    acc_map[old] = len(new_accs)
    new_accs.append(g['accessors'][old])
for m in g['meshes']:
    for p in m['primitives']:
        p['attributes'] = {k: acc_map[v] for k, v in p['attributes'].items()}
        p['indices'] = acc_map[p['indices']]
for skin in g.get('skins', []):
    if 'inverseBindMatrices' in skin:
        skin['inverseBindMatrices'] = acc_map[skin['inverseBindMatrices']]
for anim in g.get('animations', []):
    for s in anim['samplers']:
        s['input'] = acc_map[s['input']]; s['output'] = acc_map[s['output']]
used_views = sorted({a['bufferView'] for a in new_accs if 'bufferView' in a} |
                    {im['bufferView'] for im in g.get('images', []) if 'bufferView' in im})
view_map, new_bin = {}, bytearray()
for old in used_views:
    bv = g['bufferViews'][old]
    start = bv.get('byteOffset', 0)
    blob = bytes(binbuf[start:start + bv['byteLength']])
    while len(new_bin) % 4:
        new_bin.append(0)
    view_map[old] = len(view_map)
    bv = dict(bv); bv['byteOffset'] = len(new_bin)
    new_bin.extend(blob)
    used_views[used_views.index(old)] = bv
g['bufferViews'] = used_views
for a in new_accs:
    if 'bufferView' in a:
        a['bufferView'] = view_map[a['bufferView']]
for im in g.get('images', []):
    if 'bufferView' in im:
        im['bufferView'] = view_map[im['bufferView']]
g['accessors'] = new_accs
binbuf = new_bin
g['buffers'][0]['byteLength'] = len(binbuf)

js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4:
    js += b' '
while len(binbuf) % 4:
    binbuf.append(0)
out = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(binbuf))
out += struct.pack('<I4s', len(js), b'JSON') + js
out += struct.pack('<I4s', len(binbuf), b'BIN\x00') + bytes(binbuf)
open(dst, 'wb').write(out)
print(f"meshes {len(mesh_nodes)} -> {len(new_meshes)}, bytes {len(data)} -> {len(out)}")
