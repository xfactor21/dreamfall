#!/usr/bin/env python3
"""DREAMFALL 0.20 character + weapon redesign, headless Blender.

Every playable character gets a distinct silhouette/proportions/outfit/prop
(not one body recoloured) and every weapon a distinct shape matching its
name. Characters export with Idle/Walk/Run/Jump/Hit/Death/Attack node
animation (joint empties). Front of character faces -Y in Blender, which
exports to +Z in glTF/three.js. Weapons lie along X for menu display.

Run: blender -b --python tools/blender-redesign-020.py -- [chars|weapons|all]
"""
import bpy, math, os, sys
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_OP = os.path.join(ROOT, "assets/authored")
OUT_WP = os.path.join(ROOT, "assets/authored")
os.makedirs(OUT_WP, exist_ok=True)
RENDER = "/tmp/dreamfall-020-renders"
os.makedirs(RENDER, exist_ok=True)

MATS = {}
def mat(name, hexcol, rough=0.55, metal=0.15, emit=0.0):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    c = tuple(int(hexcol[i:i+2], 16)/255 for i in (1, 3, 5))
    # sRGB -> linear approx
    c = tuple(v**2.2 for v in c)
    bsdf.inputs["Base Color"].default_value = (*c, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit:
        bsdf.inputs["Emission Color"].default_value = (*c, 1)
        bsdf.inputs["Emission Strength"].default_value = emit
    MATS[name] = m; return m

def clear():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
    for d in (bpy.data.meshes, bpy.data.curves):
        pass

def parent(obj, par):
    if par: obj.parent = par
    return obj

def finish(obj, material, par=None, smooth=True, bevel=0.0):
    if material: obj.data.materials.append(material)
    if smooth:
        for p in obj.data.polygons: p.use_smooth = True
    if bevel:
        mod = obj.modifiers.new("bev", 'BEVEL'); mod.width = bevel; mod.segments = 2
    return parent(obj, par)

def ell(name, loc, scale, material, par=None, rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    return finish(o, material, par)

def cyl(name, loc, r1, r2, depth, material, par=None, rot=(0,0,0), verts=22):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth,
                                    location=loc, rotation=rot)
    o = bpy.context.object; o.name = name
    return finish(o, material, par)

def box(name, loc, dims, material, par=None, rot=(0,0,0), bevel=0.02):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; o.dimensions = dims
    bpy.ops.object.transform_apply(scale=True)
    return finish(o, material, par, smooth=False, bevel=bevel)

def torus(name, loc, major, minor, material, par=None, rot=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=30, minor_segments=10,
        major_radius=major, minor_radius=minor, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name
    return finish(o, material, par)

def cone(name, loc, r, depth, material, par=None, rot=(0,0,0), verts=18):
    return cyl(name, loc, r, 0.001, depth, material, par, rot, verts)

def limb(name, a, b, r1, r2, material, par=None):
    """Tapered capsule-ish limb between two points."""
    a, b = Vector(a), Vector(b); mid = (a+b)/2; d = b-a
    o = cyl(name, tuple(mid), r1, r2, d.length, material, par)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0,0,1)).rotation_difference(d.normalized())
    ell(name+"_j1", tuple(a), (r1,)*3, material, par)
    ell(name+"_j2", tuple(b), (r2,)*3, material, par)
    return o

def x_mark(name, loc, size, material, par, thick=0.035):
    for s in (1,-1):
        box(name, loc, (size, thick, size*0.22), material, par,
            rot=(0, s*math.radians(45), 0), bevel=0.008)

def gear(name, loc, r, material, par, rot=(math.radians(90),0,0), teeth=9):
    g = cyl(name, loc, r, r, r*0.32, material, par, rot=rot, verts=28)
    # teeth in the gear plane (local XY before rot): place around loc
    for i in range(teeth):
        a = i/teeth*2*math.pi
        # gear faces -Y when rot x=90: ring lies in XZ plane
        p = (loc[0]+math.cos(a)*r*1.08, loc[1], loc[2]+math.sin(a)*r*1.08)
        box(name+"_tooth", p, (r*0.34, r*0.3, r*0.34), material, par,
            rot=(0, -a, 0), bevel=0.01)
    return g

def empty(name, loc, par=None):
    o = bpy.data.objects.new(name, None); o.empty_display_size = 0.08
    o.location = loc; bpy.context.collection.objects.link(o)
    return parent(o, par)

# ---------------------------------------------------------------- characters
# spec: height, bulk, palette, build fn name
CHARS = {}
def char(cid): 
    def deco(fn): CHARS[cid] = fn; return fn
    return deco

class Body:
    """Joint hierarchy + proportions. Front = -Y."""
    def __init__(self, h=1.85, bulk=1.0, leg=0.48, head_r=0.145):
        self.h, self.bulk = h, bulk
        hip_z = h*leg; self.hip_z = hip_z
        self.root = empty("root", (0,0,0))
        self.hips = empty("hips", (0,0,hip_z), self.root)
        self.torso = empty("torso", (0,0,hip_z), self.root)
        self.head = empty("head", (0,0,h-head_r*1.15), self.torso)
        # NOTE torso empty at hip height; children use absolute-ish offsets
        # relative to hips via helper P()
        self.sh_z = h*0.80; self.head_r = head_r
        self.armL = empty("armL", (-0.30*bulk, 0, self.sh_z), self.torso)
        self.armR = empty("armR", ( 0.30*bulk, 0, self.sh_z), self.torso)
        self.legL = empty("legL", (-0.13*bulk, 0, hip_z), self.root)
        self.legR = empty("legR", ( 0.13*bulk, 0, hip_z), self.root)
        # fix parenting offsets: empties created in world coords then parented
        # keep world transform
        for o in (self.hips, self.torso, self.head, self.armL, self.armR, self.legL, self.legR):
            pass
    def P(self, par, x, y, z):
        """World point -> local under par (par at known world offset, no rot)."""
        pw = par.matrix_world.translation if par else Vector((0,0,0))
        return (x-pw.x, y-pw.y, z-pw.z)

# Simpler: build everything in world coords, parent with matrix preserved.
def keep_parent(obj, par):
    if par is None: return obj
    mw = obj.matrix_world.copy(); obj.parent = par
    obj.matrix_parent_inverse = par.matrix_world.inverted()
    obj.matrix_world = mw
    return obj

# Patch helpers to preserve world transform when parenting.
_orig_finish = finish
def finish2(obj, material, par=None, smooth=True, bevel=0.0):
    if material: obj.data.materials.append(material)
    if smooth:
        for p in obj.data.polygons: p.use_smooth = True
    if bevel:
        mod = obj.modifiers.new("bev", 'BEVEL'); mod.width = bevel; mod.segments = 2
    return keep_parent(obj, par)
finish = finish2

def make_body(h, bulk, leg_frac=0.48, head_r=0.145, shoulder=0.30):
    b = Body.__new__(Body); b.h, b.bulk = h, bulk; b.head_r = head_r
    b.hip_z = h*leg_frac; b.sh_z = h*0.80
    b.root = empty("root", (0,0,0))
    b.hips = empty("hips", (0,0,b.hip_z)); keep_parent(b.hips, b.root)
    b.torso = empty("torso", (0,0,b.hip_z)); keep_parent(b.torso, b.root)
    b.head = empty("head", (0,0,h-head_r*1.1)); keep_parent(b.head, b.torso)
    b.armL = empty("armL", (-shoulder*bulk,0,b.sh_z)); keep_parent(b.armL, b.torso)
    b.armR = empty("armR", ( shoulder*bulk,0,b.sh_z)); keep_parent(b.armR, b.torso)
    b.legL = empty("legL", (-0.13*bulk,0,b.hip_z)); keep_parent(b.legL, b.root)
    b.legR = empty("legR", ( 0.13*bulk,0,b.hip_z)); keep_parent(b.legR, b.root)
    bpy.context.view_layer.update()
    return b

def legs(b, pants, boots, bulk=None, boot_big=1.0, skirt=None):
    bulk = bulk or b.bulk
    for leg, sx in ((b.legL,-1),(b.legR,1)):
        hip = (sx*0.13*bulk, 0, b.hip_z); knee = (sx*0.16*bulk, -0.01, b.hip_z*0.52)
        ank = (sx*0.17*bulk, 0, 0.10)
        limb("thigh", hip, knee, 0.105*bulk, 0.085*bulk, pants, leg)
        limb("shin", knee, ank, 0.082*bulk, 0.062*bulk, pants, leg)
        ell("knee", knee, (0.09*bulk,)*3, pants, leg)
        box("boot", (sx*0.17*bulk, -0.07, 0.055), (0.15*boot_big, 0.30*boot_big, 0.11),
            boots, leg, bevel=0.035)
    ell("pelvis", (0,0,b.hip_z+0.02), (0.24*bulk, 0.17*bulk, 0.16), pants, b.hips)

def torso(b, top, bulk=None, taper=1.0, chest=None):
    bulk = bulk or b.bulk
    z0, z1 = b.hip_z, b.sh_z+0.06
    # sculpted torso: stacked ellipsoids, waist -> chest -> shoulders
    ell("waist", (0,0,z0+0.14), (0.235*bulk*taper, 0.165*bulk, 0.20), top, b.torso)
    ell("chest", (0,0,(z0+z1)/2+0.08), (0.285*bulk, 0.185*bulk, 0.26), chest or top, b.torso)
    ell("shoulders", (0,0,z1-0.02), (0.32*bulk, 0.17*bulk, 0.15), top, b.torso)
    cyl("neck", (0,0,b.sh_z+0.13), 0.07, 0.08, 0.16, top, b.torso)

def arms(b, sleeve, glove, bulk=None, pose="hold", pad=None):
    bulk = bulk or b.bulk
    for arm, sx in ((b.armL,-1),(b.armR,1)):
        sh = (sx*0.30*bulk, 0, b.sh_z)
        if pose == "hold":  # both hands forward-down holding weapon
            el = (sx*0.40*bulk, -0.10, b.sh_z-0.30); wr = (sx*0.16*bulk, -0.34, b.sh_z-0.42)
        elif pose == "hero":  # one fist down, other bent
            el = (sx*0.44*bulk, -0.02, b.sh_z-0.32)
            wr = (sx*0.38*bulk, -0.16, b.sh_z-0.58) if sx<0 else (sx*0.20*bulk, -0.30, b.sh_z-0.40)
        else:  # relaxed
            el = (sx*0.42*bulk, 0.02, b.sh_z-0.34); wr = (sx*0.40*bulk, -0.08, b.sh_z-0.62)
        ell("shoulder", sh, (0.13*bulk,)*3, pad or sleeve, arm)
        limb("upperarm", sh, el, 0.095*bulk, 0.078*bulk, sleeve, arm)
        limb("forearm", el, wr, 0.075*bulk, 0.06*bulk, sleeve, arm)
        ell("glove", wr, (0.075,0.085,0.075), glove, arm)

def head_base(b, skin):
    hz = b.h - b.head_r*1.1
    ell("head", (0,0,hz), (b.head_r*0.92, b.head_r*0.98, b.head_r*1.12), skin, b.head)
    ell("jaw", (0,-0.02,hz-b.head_r*0.72), (b.head_r*0.72, b.head_r*0.8, b.head_r*0.62), skin, b.head)
    return hz

def eyes(b, hz, material, dx=0.055, r=0.016, x_eyes=False):
    for sx in (-1,1):
        if x_eyes:
            x_mark("xeye", (sx*dx, -b.head_r*0.98, hz+0.02), 0.075, material, b.head, 0.02)
        else:
            ell("eye", (sx*dx, -b.head_r*0.94, hz+0.02), (r, r*0.6, r*1.3), material, b.head)
    box("mouth", (0,-b.head_r*0.96,hz-b.head_r*0.55), (0.06,0.015,0.014),
        mat("mouth","#7a4636",0.7,0), b.head, bevel=0.005)

def goggles(b, hz, frame, lens, up=True, strap=True):
    z = hz + (0.13 if up else 0.02)
    box("goggle_frame", (0,-b.head_r*0.90,z), (0.27,0.06,0.095), frame, b.head, bevel=0.03)
    for sx in (-1,1):
        box("goggle_lens", (sx*0.070,-b.head_r*1.04,z), (0.115,0.04,0.075), lens, b.head, bevel=0.025)
        x_mark("goggle_x", (sx*0.070,-b.head_r*1.10,z), 0.065, lens, b.head, 0.018)
    if strap:
        torus("goggle_strap", (0,0,z), b.head_r*1.02, 0.022, frame, b.head,
              rot=(0,0,0))

SKIN = lambda: mat("skin","#d9a37e",0.6,0.0)
DARK = lambda: mat("dark","#17141f",0.5,0.3)

# ---- base 7 -------------------------------------------------------------
@char("gremlin")
def _():
    b = make_body(1.52, 0.82, leg_frac=0.44, head_r=0.16, shoulder=0.27)
    pink, cyan = mat("pink","#ff2d95",0.45,0.1,0.35), mat("cyan","#22d3ee",0.4,0.1,0.5)
    hoodie, pants = mat("mischief_hoodie","#241038",0.75,0.05), mat("mischief_pants","#1b2a4a",0.8,0.05)
    legs(b, pants, mat("shoe_pink","#ff2d95",0.5,0.1), boot_big=1.15)
    torso(b, hoodie, taper=1.25)  # oversized hoodie
    cyl("hoodie_skirt", (0,0,b.hip_z+0.10), 0.30, 0.24, 0.34, hoodie, b.torso)
    x_mark("chest_x", (0,-0.20,b.sh_z-0.16), 0.30, pink, b.torso)
    arms(b, hoodie, SKIN(), pose="hero")
    hz = head_base(b, SKIN()); eyes(b, hz, DARK())
    goggles(b, hz, DARK(), cyan)
    ell("haircap", (0,0.03,hz+0.07), (0.155,0.16,0.13), mat("hair_dark","#20142e",0.6,0.05), b.head)
    for sx, m in ((-1,pink),(1,cyan)):  # huge twin-tails
        limb("twintail", (sx*0.15,0.02,hz+0.10), (sx*0.34,0.10,hz-0.42), 0.085, 0.045, m, b.head)
        ell("hairtie", (sx*0.16,0,hz+0.12), (0.055,)*3, cyan if sx<0 else pink, b.head)
        cone("tail_tip", (sx*0.36,0.11,hz-0.52), 0.05, 0.22, m, b.head, rot=(0,sx*0.3,0))
    # spray can + sparkler in right hand
    cyl("spray", (0.17,-0.36,b.sh_z-0.36), 0.045, 0.045, 0.20, cyan, b.armR)
    cyl("spray_cap", (0.17,-0.36,b.sh_z-0.24), 0.032, 0.032, 0.06, pink, b.armR)
    for i in range(7):
        a = i*2.4
        ell("spark", (0.17+math.sin(a)*0.10, -0.40, b.sh_z-0.16+math.cos(a)*0.07),
            (0.018,)*3, mat("spark","#ffd166",0.3,0,1.6), b.armR)
    box("backpack", (0,0.24,b.sh_z-0.22), (0.34,0.16,0.44), mat("pack","#2e1650",0.7,0.1), b.torso, bevel=0.05)
    return b

@char("clock")
def _():
    b = make_body(2.04, 1.28, leg_frac=0.46, head_r=0.15, shoulder=0.34)
    brass = mat("brass","#b07f35",0.32,0.9); brass2 = mat("brass_dark","#6e4c1e",0.4,0.85)
    steel = mat("steel_dark","#2b2f3a",0.35,0.85); glow = mat("gear_glow","#22d3ee",0.3,0.2,1.4)
    legs(b, steel, brass2, boot_big=1.35)
    for sx in (-1,1):
        gear("knee_gear", (sx*0.20,-0.13,b.hip_z*0.52), 0.11, brass, b.legL if sx<0 else b.legR)
        ell("pauldron", (sx*0.40,0,b.sh_z+0.05), (0.21,0.20,0.19), brass, b.armL if sx<0 else b.armR)
        gear("shoulder_gear", (sx*0.46,0,b.sh_z+0.16), 0.13, brass2, b.armL if sx<0 else b.armR)
    torso(b, brass2, chest=brass)
    gear("chest_gear", (0,-0.27,b.sh_z-0.18), 0.20, brass, b.torso, teeth=10)
    ell("chest_core", (0,-0.32,b.sh_z-0.18), (0.07,0.05,0.07), glow, b.torso)
    for i in range(6):  # riveted belt plates
        a = (i/6-0.5)*2.2
        box("belt_plate", (math.sin(a)*0.34,-math.cos(a)*0.24,b.hip_z+0.10),
            (0.16,0.05,0.20), brass, b.hips, rot=(0,a,0), bevel=0.02)
    arms(b, steel, brass2, pose="hold", pad=brass)
    hz = head_base(b, steel)
    cyl("helm", (0,0,hz+0.05), 0.175, 0.155, 0.34, brass, b.head, verts=18)
    box("visor", (0,-0.15,hz+0.03), (0.24,0.05,0.07), DARK(), b.head, bevel=0.02)
    x_mark("helm_x_l", (-0.06,-0.185,hz+0.03), 0.07, glow, b.head, 0.018)
    x_mark("helm_x_r", ( 0.06,-0.185,hz+0.03), 0.07, glow, b.head, 0.018)
    gear("helm_crest", (0,0.02,hz+0.30), 0.13, brass, b.head, rot=(0,math.radians(90),0))
    gear("back_gear_big", (0,0.30,b.sh_z-0.10), 0.34, brass2, b.torso, teeth=12)
    gear("back_gear_small", (0.26,0.30,b.sh_z+0.22), 0.17, brass, b.torso)
    cyl("boiler", (-0.24,0.28,b.sh_z-0.34), 0.11, 0.11, 0.5, steel, b.torso)
    return b

@char("void")
def _():
    # 0.20.1 polish: Hex was plainest/darkest of base 7. Brighter violet
    # cloth, glowing trim everywhere, pauldrons, twin big daggers, gear.
    b = make_body(1.84, 0.82, leg_frac=0.52, head_r=0.14, shoulder=0.28)
    cloth = mat("void_cloth","#34206e",0.62,0.15); cloth2 = mat("void_cloth2","#1e1448",0.7,0.1)
    trim = mat("void_trim","#7c3aed",0.45,0.3,0.35)
    glow = mat("void_glow","#c084fc",0.25,0.1,2.2); cyan = mat("cyan","#22d3ee",0.35,0.1,1.0)
    silver = mat("void_silver","#c8d2ff",0.2,0.9)
    legs(b, cloth2, mat("void_boot","#241254",0.5,0.3), boot_big=1.0)
    for sx in (-1,1):  # glowing knee guards + boot trim + shin blades
        leg = b.legL if sx<0 else b.legR
        cone("knee_guard", (sx*0.13,-0.13,b.hip_z*0.52), 0.075, 0.16, trim, leg,
             rot=(-1.2,0,0), verts=4)
        box("boot_glow", (sx*0.14,-0.20,0.045), (0.13,0.05,0.035), glow, leg, bevel=0.01)
        cone("shin_fin", (sx*0.20,0.05,0.34), 0.04, 0.30, glow, leg, rot=(0.5,0,sx*0.3), verts=4)
    torso(b, cloth, taper=0.82, chest=trim)
    x_mark("chest_x", (0,-0.175,b.sh_z-0.13), 0.30, glow, b.torso, thick=0.045)
    # diagonal chest strap with glowing vials
    box("strap", (0,-0.175,b.sh_z-0.30), (0.62,0.045,0.09), cloth2, b.torso,
        rot=(0,0.65,0), bevel=0.015)
    for i in range(3):
        cyl("vial", (-0.14+i*0.14,-0.21,b.sh_z-0.39+i*0.09), 0.032, 0.032, 0.11,
            cyan if i%2 else glow, b.torso)
    # belt + pouches
    torus("belt", (0,0,b.hip_z+0.16), 0.21, 0.035, trim, b.hips)
    for sx in (-1,1):
        box("pouch", (sx*0.22,-0.08,b.hip_z+0.08), (0.13,0.10,0.16), cloth2, b.hips, bevel=0.03)
        ell("pouch_gem", (sx*0.22,-0.14,b.hip_z+0.10), (0.035,0.02,0.045), glow, b.hips)
    # split coat tails with glow tips (was one dark cone skirt)
    for sx in (-1,1):
        cone("coat_tail", (sx*0.14,0.14,b.hip_z-0.18), 0.16, 0.72, cloth, b.torso,
             rot=(0.28,0,sx*0.18), verts=6)
        cone("coat_tip", (sx*0.20,0.24,b.hip_z-0.52), 0.05, 0.20, glow, b.torso,
             rot=(0.28,0,sx*0.18), verts=4)
    arms(b, cloth, mat("void_glove","#2a1a5e",0.55,0.2), pose="hero", pad=trim)
    for sx in (-1,1):
        arm = b.armL if sx<0 else b.armR
        # spiked pauldron + glowing shoulder X
        ell("pauldron", (sx*0.25,0,b.sh_z+0.04), (0.15,0.14,0.13), trim, arm)
        cone("pauldron_spike", (sx*0.34,0.02,b.sh_z+0.16), 0.05, 0.26, glow, arm,
             rot=(0,sx*0.7,0), verts=4)
        x_mark("shoulder_x", (sx*0.27,-0.12,b.sh_z+0.03), 0.13, glow, arm, thick=0.03)
        cone("arm_fin", (sx*0.40,0.08,b.sh_z-0.40), 0.065, 0.44, glow,
             arm, rot=(math.radians(70),0,sx*0.4), verts=4)
        torus("wrist_ring", (sx*0.34,-0.13,b.sh_z-0.52), 0.075, 0.02, cyan, arm,
              rot=(1.1,0,0))
    hz = head_base(b, mat("void_skin","#a68fd0",0.55,0.05))
    ell("hood", (0,0.05,hz+0.06), (0.19,0.19,0.22), cloth, b.head)
    torus("hood_rim", (0,-0.07,hz+0.05), 0.14, 0.022, trim, b.head, rot=(math.radians(82),0,0))
    cone("hood_point", (0,0.18,hz+0.24), 0.10, 0.42, trim, b.head, rot=(0.9,0,0), verts=6)
    ell("hood_gem", (0,-0.16,hz+0.20), (0.04,0.025,0.055), cyan, b.head)
    box("mask", (0,-0.125,hz-0.06), (0.20,0.06,0.16), cloth2, b.head, bevel=0.03)
    for i in range(3):  # mask glow slits
        box("mask_slit", (-0.05+i*0.05,-0.16,hz-0.06), (0.018,0.015,0.09), glow, b.head, bevel=0.004)
    eyes(b, hz+0.035, glow, dx=0.055, r=0.022, x_eyes=True)
    for sx in (-1,1):  # scarf tails, brighter + glow tips
        limb("scarf", (sx*0.10,0.15,b.sh_z+0.03), (sx*0.30,0.38,b.sh_z-0.60), 0.065, 0.035, trim, b.torso)
        cone("scarf_tip", (sx*0.32,0.40,b.sh_z-0.70), 0.05, 0.22, glow, b.torso, rot=(0.4,0,sx*0.25), verts=4)
    # crossed back daggers (silhouette from behind/side)
    for sx in (-1,1):
        d = cone("back_dagger", (sx*0.10,0.24,b.sh_z-0.05), 0.05, 0.62, silver, b.torso,
                 rot=(0.15,sx*0.55,0), verts=4); d.scale=(1,0.35,1)
    # twin held void daggers, bigger, both hands
    for sx, hx, hy, hz2 in ((-1,-0.31,-0.16,b.sh_z-0.58),(1,0.16,-0.32,b.sh_z-0.40)):
        arm = b.armL if sx<0 else b.armR
        limb("dagger_grip", (hx,hy,hz2+0.10), (hx,hy-0.03,hz2-0.02), 0.028, 0.028, cloth2, arm)
        d = cone("dagger", (hx,hy-0.10,hz2-0.24), 0.055, 0.55, glow, arm,
                 rot=(math.radians(-115),0,0), verts=4); d.scale=(1.25,0.4,1)
        torus("dagger_guard", (hx,hy-0.03,hz2-0.03), 0.06, 0.016, silver, arm, rot=(1.2,0,0))
    return b

@char("xfactor-stock")
def _():
    b = make_body(1.96, 0.94, leg_frac=0.50, head_r=0.15, shoulder=0.30)
    hoodie = mat("xf_hoodie","#2a2138",0.75,0.05); pink = mat("pink","#ff2d95",0.45,0.1,0.55)
    cargos = mat("xf_cargos","#23202e",0.85,0.05)
    legs(b, cargos, mat("xf_shoe","#1a1a24",0.6,0.1), boot_big=1.1)
    for sx in (-1,1):
        box("cargo_pocket", (sx*0.24,-0.05,b.hip_z*0.62), (0.10,0.20,0.26), cargos,
            b.legL if sx<0 else b.legR, bevel=0.03)
        box("shoe_stripe", (sx*0.17,-0.20,0.06), (0.15,0.05,0.05), pink,
            b.legL if sx<0 else b.legR, bevel=0.015)
    torso(b, hoodie)
    for i in range(3):  # pink chest stripes, fitted to torso ellipse
        band = cyl("stripe", (0,0,b.sh_z-0.36+i*0.13), 0.285-i*0.01, 0.285-i*0.01, 0.055, pink, b.torso)
        band.scale = (1, 0.68, 1)
    x_mark("chest_x", (0,-0.215,b.sh_z-0.13), 0.26, pink, b.torso)
    x_mark("back_x", (0,0.215,b.sh_z-0.16), 0.44, pink, b.torso, 0.05)
    arms(b, hoodie, DARK(), pose="hold")
    for sx in (-1,1):
        for i in range(3):
            limb("sleeve_stripe", (sx*(0.345+i*0.02),-0.02-i*0.03,b.sh_z-0.14-i*0.11),
                 (sx*(0.365+i*0.02),-0.04-i*0.03,b.sh_z-0.21-i*0.11),
                 0.084, 0.080, pink, b.armL if sx<0 else b.armR)
    hz = head_base(b, DARK())
    ell("mask", (0,-0.035,hz), (0.145,0.13,0.175), mat("xf_mask","#0a0a12",0.45,0.2), b.head)
    x_mark("mask_x_l", (-0.062,-0.165,hz+0.035), 0.095, pink, b.head, 0.022)
    x_mark("mask_x_r", ( 0.062,-0.165,hz+0.035), 0.095, pink, b.head, 0.022)
    box("grin", (0,-0.16,hz-0.085), (0.17,0.02,0.022), pink, b.head, bevel=0.006)
    for i in range(5):
        box("stitch", (-0.06+i*0.03,-0.165,hz-0.085), (0.012,0.02,0.055), pink, b.head, bevel=0.004)
    ell("hood", (0,0.055,hz+0.06), (0.20,0.19,0.23), hoodie, b.head)
    # pink hood lining: slightly larger shell peeking around the mask
    ell("hood_lining", (0,0.035,hz+0.045), (0.185,0.175,0.215), pink, b.head)
    # crossbody strap + bag
    box("strap", (0,-0.20,b.sh_z-0.22), (0.09,0.035,0.78), DARK(), b.torso,
        rot=(0,0.65,0), bevel=0.015)
    box("bag", (-0.30,-0.14,b.hip_z+0.16), (0.30,0.14,0.24), DARK(), b.hips, bevel=0.05)
    x_mark("bag_x", (-0.30,-0.225,b.hip_z+0.16), 0.13, pink, b.hips, 0.02)
    return b

@char("wanderer")
def _():
    b = make_body(1.88, 1.02, leg_frac=0.49, head_r=0.15, shoulder=0.31)
    coat = mat("wand_coat","#4a3520",0.85,0.02); coat2 = mat("wand_coat2","#33240f",0.9,0.02)
    amber = mat("amber","#f59e0b",0.35,0.2,0.9); steel = mat("steel_dark","#2b2f3a",0.35,0.85)
    legs(b, mat("wand_pants","#2e2a24",0.9,0.02), mat("wand_boot","#241708",0.8,0.05), boot_big=1.2)
    torso(b, coat)
    cyl("coat_skirt", (0,0.02,b.hip_z+0.02), 0.40, 0.27, 0.62, coat, b.torso)
    for i in range(4):  # coat toggles
        ell("toggle", (0,-0.24,b.sh_z-0.08-i*0.16), (0.035,0.03,0.035), amber, b.torso)
    torus("scarf", (0,0,b.sh_z+0.10), 0.17, 0.06, mat("wand_scarf","#7a2e1e",0.85,0.02), b.torso)
    arms(b, coat, mat("wand_glove","#3a2812",0.8,0.05), pose="hero", pad=coat2)
    hz = head_base(b, SKIN()); eyes(b, hz, DARK())
    goggles(b, hz, mat("wand_goggle","#5a3a16",0.5,0.4), amber)
    ell("beard", (0,-0.07,hz-0.13), (0.13,0.11,0.16), mat("beard","#4a3220",0.9,0), b.head)
    ell("hair", (0,0.04,hz+0.09), (0.16,0.16,0.12), mat("beard","#4a3220",0.9,0), b.head)
    cone("hood", (0,0.09,hz+0.14), 0.22, 0.44, coat, b.head, rot=(0.4,0,0))
    for sx in (-1,1):  # crossed axes on back
        limb("axe_handle", (sx*0.08,0.26,b.sh_z-0.55), (sx*0.30,0.28,b.sh_z+0.28),
             0.028, 0.028, coat2, b.torso)
        cone("axe_head", (sx*0.34,0.28,b.sh_z+0.24), 0.11, 0.24, steel, b.torso,
             rot=(0,0,sx*-1.2), verts=4)
    # held axe
    limb("held_axe", (0.20,-0.34,b.sh_z-0.55), (0.26,-0.42,b.sh_z-0.08), 0.03, 0.03, coat2, b.armR)
    cone("held_axe_head", (0.30,-0.44,b.sh_z-0.04), 0.12, 0.27, steel, b.armR,
         rot=(0,0,-1.25), verts=4)
    box("satchel", (-0.34,0.05,b.hip_z+0.22), (0.14,0.30,0.36), coat2, b.hips, bevel=0.04)
    return b

@char("mono")
def _():
    b = make_body(2.20, 1.45, leg_frac=0.44, head_r=0.16, shoulder=0.38)
    stone = mat("rock","#3d3d4d",0.85,0.1); stone2 = mat("rock2","#2a2a38",0.9,0.1)
    glow = mat("rock_glow","#38bdf8",0.3,0.1,1.5)
    legs(b, stone2, stone, boot_big=1.6)
    for sx in (-1,1):
        ell("shin_rock", (sx*0.24,-0.10,b.hip_z*0.5), (0.17,0.15,0.24), stone,
            b.legL if sx<0 else b.legR)
        ell("pauldron_rock", (sx*0.52,0,b.sh_z+0.08), (0.27,0.25,0.24), stone,
            b.armL if sx<0 else b.armR)
        cone("shoulder_spike", (sx*0.58,0.05,b.sh_z+0.34), 0.10, 0.34, stone2,
             b.armL if sx<0 else b.armR, rot=(0,0,sx*-0.35), verts=6)
        x_mark("shoulder_x", (sx*0.52,-0.24,b.sh_z+0.08), 0.17, glow,
               b.armL if sx<0 else b.armR, 0.03)
    torso(b, stone2, chest=stone)
    ell("belly_rock", (0,-0.10,b.hip_z+0.28), (0.36,0.26,0.30), stone, b.torso)
    x_mark("chest_x", (0,-0.33,b.sh_z-0.16), 0.40, glow, b.torso, 0.055)
    for i in range(5):  # glowing cracks
        a = i*1.7
        box("crack", (math.sin(a)*0.30,-0.28,b.hip_z+0.25+i*0.13), (0.20,0.025,0.035),
            glow, b.torso, rot=(0,0,a), bevel=0.006)
    arms(b, stone, stone2, pose="hero", pad=stone)
    for sx in (-1,1):  # maul fists
        ell("maul_fist", (sx*0.55,-0.20,b.sh_z-0.66) if sx<0 else (sx*0.30,-0.42,b.sh_z-0.46),
            (0.16,0.16,0.18), stone, b.armL if sx<0 else b.armR)
    hz = head_base(b, stone2)
    box("slab_helm", (0,0.02,hz+0.08), (0.34,0.32,0.36), stone, b.head, bevel=0.05)
    x_mark("face_x_l", (-0.075,-0.17,hz+0.04), 0.10, glow, b.head, 0.025)
    x_mark("face_x_r", ( 0.075,-0.17,hz+0.04), 0.10, glow, b.head, 0.025)
    cone("crown_spike", (0,0.04,hz+0.38), 0.09, 0.34, stone2, b.head, verts=6)
    for sx in (-1,1):
        cone("back_spike", (sx*0.22,0.30,b.sh_z+0.10), 0.11, 0.5, stone2, b.torso,
             rot=(0.5,0,sx*-0.3), verts=6)
    return b

@char("keytar")
def _():
    b = make_body(1.80, 0.86, leg_frac=0.51, head_r=0.145, shoulder=0.28)
    jacket = mat("neon_jacket","#2a1a5e",0.55,0.25); galaxy = mat("galaxy","#4c1d95",0.5,0.3)
    glow = mat("neon_glow","#ff78dc",0.3,0.1,1.3); cyan = mat("cyan","#22d3ee",0.4,0.1,0.5)
    legs(b, mat("neon_pants","#1e1b3a",0.7,0.1), mat("neon_shoe","#e8e4ff",0.5,0.1), boot_big=1.0)
    torso(b, jacket, chest=galaxy)
    for i in range(8):  # star speckles
        a = i*2.3
        ell("star", (math.sin(a)*0.20,-0.185,b.hip_z+0.25+(i%4)*0.16), (0.02,0.012,0.02),
            cyan if i%2 else glow, b.torso)
    arms(b, jacket, SKIN(), pose="hold")
    hz = head_base(b, SKIN()); eyes(b, hz, DARK())
    goggles(b, hz, DARK(), glow)
    for i in range(6):  # mohawk fins
        cone("mohawk", (0,0.10-i*0.045,hz+0.20-i*0.012), 0.045, 0.20, glow, b.head,
             rot=(0.5-i*0.18,0,0), verts=4)
    ell("hair_side", (0,0.05,hz+0.08), (0.15,0.15,0.11), mat("neon_hair","#312e81",0.6,0.1), b.head)
    for sx in (-1,1):  # headphones
        cyl("headphone", (sx*0.16,0,hz+0.02), 0.075, 0.075, 0.05, DARK(), b.head,
            rot=(0,math.radians(90),0))
        ell("phone_glow", (sx*0.19,0,hz+0.02), (0.02,0.05,0.05), cyan, b.head)
    # KEYTAR held diagonal across body — the signature silhouette
    kt = empty("keytar", (0.02,-0.34,b.sh_z-0.34)); keep_parent(kt, b.torso)
    box("keytar_body", (0.02,-0.34,b.sh_z-0.34), (0.78,0.09,0.26), galaxy, kt,
        rot=(0,0,0.42), bevel=0.04)
    for i in range(10):
        t = -0.30+i*0.062
        box("key", (0.02+t*math.cos(0.42),-0.40,b.sh_z-0.34+t*math.sin(0.42)+0.045),
            (0.05,0.03,0.16), mat("key_white","#f5f0ff",0.4,0.05) if i%2==0 else DARK(),
            kt, rot=(0,0,0.42), bevel=0.008)
    box("keytar_neck", (0.42,-0.34,b.sh_z-0.12), (0.34,0.07,0.11), jacket, kt,
        rot=(0,0,0.42), bevel=0.03)
    ell("keytar_orb", (0.58,-0.34,b.sh_z-0.02), (0.06,)*3, glow, kt)
    return b

# ---- unlockable 6 -------------------------------------------------------
@char("rookie")
def _():
    b = make_body(1.76, 0.92, leg_frac=0.50, head_r=0.15, shoulder=0.29)
    top = mat("rookie_top","#155e75",0.7,0.1); glow = mat("rookie_glow","#67e8f9",0.3,0.1,1.0)
    legs(b, mat("rookie_pants","#1f2937",0.85,0.05), mat("rookie_shoe","#e8e4ff",0.55,0.1))
    torso(b, top); x_mark("chest_x", (0,-0.20,b.sh_z-0.15), 0.24, glow, b.torso)
    arms(b, top, SKIN(), pose="hold")
    hz = head_base(b, SKIN()); eyes(b, hz, DARK()); goggles(b, hz, DARK(), glow)
    ell("cap", (0,0.02,hz+0.09), (0.16,0.16,0.11), top, b.head)
    box("cap_brim", (0,-0.19,hz+0.07), (0.24,0.16,0.03), glow, b.head, bevel=0.015)
    box("backpack", (0,0.25,b.sh_z-0.24), (0.40,0.18,0.52), mat("rookie_pack","#0e3a4a",0.75,0.1), b.torso, bevel=0.06)
    cyl("pack_cell", (0,0.36,b.sh_z-0.24), 0.09, 0.09, 0.34, glow, b.torso)
    return b

@char("host")
def _():
    b = make_body(1.86, 0.90, leg_frac=0.50, head_r=0.145, shoulder=0.29)
    coat = mat("host_coat","#1e1430",0.65,0.15); gold = mat("gold","#ffc440",0.3,0.85,0.25)
    legs(b, mat("host_pants","#171226",0.8,0.05), DARK(), boot_big=1.05)
    torso(b, coat, chest=mat("host_vest","#3b1d5e",0.6,0.2))
    cyl("tailcoat", (0,0.12,b.hip_z-0.02), 0.34, 0.20, 0.66, coat, b.torso)
    for sx in (-1,1):
        cone("bowtie", (sx*0.07,-0.20,b.sh_z+0.02), 0.055, 0.13, gold, b.torso,
             rot=(0,0,sx*math.radians(90)), verts=4)
    arms(b, coat, mat("host_glove","#f5f0ff",0.6,0.05), pose="hero")
    hz = head_base(b, SKIN()); eyes(b, hz, DARK()); goggles(b, hz, DARK(), gold)
    cyl("hat_brim", (0,0,hz+0.14), 0.24, 0.24, 0.03, DARK(), b.head)
    cyl("top_hat", (0,0,hz+0.34), 0.155, 0.17, 0.38, DARK(), b.head)
    cyl("hat_band", (0,0,hz+0.20), 0.175, 0.18, 0.09, gold, b.head)
    ell("moustache", (0,-0.13,hz-0.075), (0.10,0.035,0.03), DARK(), b.head)
    # lantern in left hand, remote zapper right
    box("lantern", (-0.40,-0.18,b.sh_z-0.72), (0.16,0.16,0.24), DARK(), b.armL, bevel=0.03)
    ell("lantern_glow", (-0.40,-0.18,b.sh_z-0.72), (0.055,)*3, gold, b.armL)
    box("remote", (0.20,-0.38,b.sh_z-0.38), (0.09,0.16,0.05), DARK(), b.armR, bevel=0.02)
    ell("remote_btn", (0.20,-0.47,b.sh_z-0.34), (0.025,0.015,0.025),
        mat("red_btn","#ff2d55",0.35,0.1,1.0), b.armR)
    return b

@char("singer")
def _():
    b = make_body(1.82, 0.84, leg_frac=0.46, head_r=0.145, shoulder=0.27)
    gown = mat("singer_gown","#5b21b6",0.45,0.3); glow = mat("singer_glow","#ffd7ee",0.3,0.1,1.1)
    cyl("gown_skirt", (0,0,0.52), 0.52, 0.20, 1.04, gown, b.hips, verts=28)
    torus("gown_hem", (0,0,0.06), 0.50, 0.035, glow, b.hips)
    for i in range(9):
        a = i/9*2*math.pi
        ell("gown_star", (math.cos(a)*0.42,math.sin(a)*0.42,0.42), (0.035,)*3, glow, b.hips)
    torso(b, gown, taper=0.8)
    ell("bodice_star", (0,-0.19,b.sh_z-0.12), (0.07,0.04,0.09), glow, b.torso)
    arms(b, SKIN(), SKIN(), pose="hero")
    hz = head_base(b, SKIN()); eyes(b, hz, DARK()); goggles(b, hz, DARK(), glow)
    ell("hair", (0,0.06,hz+0.05), (0.165,0.16,0.17), mat("singer_hair","#2e1065",0.55,0.1), b.head)
    ell("bun", (0,0.10,hz+0.22), (0.09,)*3, mat("singer_hair","#2e1065",0.55,0.1), b.head)
    torus("circlet", (0,-0.02,hz+0.10), 0.15, 0.02, mat("gold","#ffc440",0.3,0.85,0.25),
          b.head, rot=(math.radians(75),0,0))
    # mic stand lance
    limb("mic_stand", (0.44,-0.28,0.05), (0.42,-0.32,b.sh_z+0.16), 0.022, 0.022, DARK(), b.armR)
    ell("mic", (0.42,-0.33,b.sh_z+0.24), (0.075,)*3, glow, b.armR)
    torus("mic_ring", (0.42,-0.33,b.sh_z+0.24), 0.10, 0.018, mat("gold","#ffc440",0.3,0.85,0.25), b.armR)
    return b

@char("surfer")
def _():
    b = make_body(1.84, 0.95, leg_frac=0.51, head_r=0.145, shoulder=0.30)
    suit = mat("surfer_suit","#0f4c5c",0.55,0.2); glow = mat("surfer_glow","#2dd4bf",0.3,0.1,1.1)
    legs(b, suit, mat("surfer_boot","#083344",0.6,0.15), boot_big=1.1)
    torso(b, suit)
    for i in range(3):
        torus("wave_band", (0,0,b.sh_z-0.36+i*0.15), 0.29-i*0.01, 0.026, glow, b.torso)
    arms(b, suit, SKIN(), pose="hero")
    hz = head_base(b, SKIN()); eyes(b, hz, DARK()); goggles(b, hz, DARK(), glow)
    cone("wave_hair", (0,0.06,hz+0.16), 0.17, 0.36, glow, b.head, rot=(0.55,0,0))
    ell("hair_base", (0,0.04,hz+0.07), (0.155,0.155,0.12), mat("surfer_hair","#134e4a",0.6,0.1), b.head)
    # dream board on back
    board = ell("board", (0,0.30,b.sh_z-0.18), (0.26,0.045,0.72), suit, b.torso)
    board.rotation_euler = (0,0,0.28)
    stripe = box("board_stripe", (0,0.36,b.sh_z-0.18), (0.09,0.03,1.25), glow, b.torso, bevel=0.015)
    stripe.rotation_euler = (0,0,0.28)
    cyl("wake_tank", (-0.26,0.24,b.sh_z-0.30), 0.09, 0.09, 0.44, glow, b.torso)
    return b

@char("burrow")
def _():
    b = make_body(1.58, 0.90, leg_frac=0.42, head_r=0.16, shoulder=0.27)
    cloth = mat("burrow_cloth","#1e4620",0.85,0.02); glow = mat("burrow_glow","#78ffaa",0.3,0.1,1.0)
    legs(b, mat("burrow_pants","#2c2416",0.9,0.02), mat("burrow_boot","#3a2812",0.85,0.02), boot_big=1.2)
    torso(b, cloth, taper=1.1)
    ell("belly", (0,-0.08,b.hip_z+0.24), (0.27,0.20,0.24), mat("burrow_belly","#d6c9a8",0.8,0.02), b.torso)
    arms(b, cloth, SKIN(), pose="hold")
    hz = head_base(b, SKIN()); eyes(b, hz, DARK()); goggles(b, hz, mat("burrow_goggle","#4a3520",0.6,0.2), glow)
    ell("mush_cap", (0,0,hz+0.13), (0.34,0.34,0.17), mat("mush","#2c8a5e",0.65,0.05), b.head)
    for i in range(7):
        a = i*2.4
        ell("mush_spot", (math.cos(a)*0.22,math.sin(a)*0.22,hz+0.26), (0.05,0.05,0.025), glow, b.head)
    box("satchel", (0.32,0.02,b.hip_z+0.24), (0.13,0.28,0.32), mat("satchel","#8a6a3f",0.85,0.02), b.hips, bevel=0.04)
    for i in range(3):
        ell("spore_pod", (-0.24+i*0.12,0.28,b.sh_z-0.30), (0.07,)*3, glow, b.torso)
    cyl("spore_tank", (0,0.27,b.sh_z-0.42), 0.11, 0.11, 0.36, cloth, b.torso)
    return b

@char("nightmare")
def _():
    b = make_body(1.98, 1.12, leg_frac=0.48, head_r=0.15, shoulder=0.33)
    shell = mat("night_shell","#2a1240",0.5,0.4); shell2 = mat("night_shell2","#170a28",0.55,0.35)
    glow = mat("night_glow","#a855f7",0.3,0.1,1.5)
    legs(b, shell2, DARK(), boot_big=1.3)
    torso(b, shell2, chest=shell)
    x_mark("chest_x", (0,-0.25,b.sh_z-0.16), 0.34, glow, b.torso, 0.045)
    for i in range(4):
        cone("spine_fin", (0,0.28,b.sh_z+0.08-i*0.24), 0.09, 0.42-i*0.05, shell, b.torso,
             rot=(0.65,0,0), verts=4)
    arms(b, shell, DARK(), pose="hero", pad=shell)
    for sx in (-1,1):
        cone("shoulder_horn", (sx*0.44,0.04,b.sh_z+0.22), 0.07, 0.4, shell2,
             b.armL if sx<0 else b.armR, rot=(0,0,sx*-0.5), verts=6)
        for f in range(3):  # claws
            cone("claw", (sx*0.40+(f-1)*0.06,-0.24,b.sh_z-0.68) if sx<0 else
                 (sx*0.22+(f-1)*0.06,-0.42,b.sh_z-0.52), 0.022, 0.20, glow,
                 b.armL if sx<0 else b.armR, rot=(math.radians(115),0,0), verts=5)
    hz = head_base(b, shell2)
    x_mark("eye_l", (-0.06,-0.145,hz+0.03), 0.085, glow, b.head, 0.02)
    x_mark("eye_r", ( 0.06,-0.145,hz+0.03), 0.085, glow, b.head, 0.02)
    box("jaw_teeth", (0,-0.14,hz-0.10), (0.16,0.03,0.05), mat("teeth","#e8e4ff",0.4,0.1), b.head, bevel=0.01)
    for sx in (-1,1):
        cone("horn", (sx*0.16,0.03,hz+0.24), 0.055, 0.46, shell2, b.head,
             rot=(0.25,0,sx*-0.55), verts=7)
    return b

@char("chris")
def _():
    b = make_body(1.90, 0.98, leg_frac=0.50, head_r=0.15, shoulder=0.31)
    tank = mat("chris_tank","#14101e",0.7,0.05); pink = mat("pink","#ff2d95",0.45,0.1,0.55)
    jeans = mat("chris_jeans","#1e3a5f",0.85,0.02)
    legs(b, jeans, mat("chris_shoe","#f5f0ff",0.55,0.05), boot_big=1.1)
    for sx in (-1,1):
        x_mark("shoe_x", (sx*0.17,-0.21,0.07), 0.10, pink, b.legL if sx<0 else b.legR, 0.02)
    torso(b, tank)
    x_mark("tank_x", (0,-0.215,b.sh_z-0.14), 0.30, pink, b.torso, 0.045)
    arms(b, SKIN(), SKIN(), pose="hold")  # bare tattooed arms
    for sx in (-1,1):
        for i in range(3):
            limb("tattoo", (sx*(0.355+i*0.022),-0.03-i*0.035,b.sh_z-0.16-i*0.11),
                 (sx*(0.375+i*0.022),-0.05-i*0.035,b.sh_z-0.23-i*0.11),
                 0.098, 0.095, DARK(), b.armL if sx<0 else b.armR)
    hz = head_base(b, SKIN()); eyes(b, hz, DARK()); goggles(b, hz, DARK(), pink)
    ell("hair_base", (0,0.04,hz+0.08), (0.155,0.155,0.115), mat("chris_hair_dark","#1a1030",0.6,0.05), b.head)
    for i in range(9):
        a = (i/8-0.5)*1.9
        cone("hair_spike", (math.sin(a)*0.13,0.02,hz+0.24), 0.045, 0.24,
             pink if i%2 else mat("chris_hair_dark","#1a1030",0.6,0.05), b.head,
             rot=(0.2,0,-math.sin(a)*0.6), verts=6)
    ell("beard", (0,-0.06,hz-0.12), (0.115,0.10,0.13), mat("chris_beard","#2a1c14",0.9,0), b.head)
    return b


# ---- 0.20.2 all-character upgrade pass -----------------------------------
# Chris: "one more pass all characters upgrading new direction" — every
# character gets brighter trim, shoulder/knee/belt detail and a bigger
# signature prop read, tailored per character (not one kit recoloured).
def upgrade(cid, b):
    if cid == "void": return  # already polished in 0.20.1
    P = {
      "gremlin": ("#ff2d95","#22d3ee"), "clock": ("#ffc440","#22d3ee"),
      "xfactor-stock": ("#ff2d95","#f5f0ff"), "wanderer": ("#f59e0b","#7a2e1e"),
      "mono": ("#38bdf8","#a5f3fc"), "keytar": ("#ff78dc","#22d3ee"),
      "rookie": ("#67e8f9","#f5f0ff"), "host": ("#ffc440","#ff2d55"),
      "singer": ("#ffd7ee","#ffc440"), "surfer": ("#2dd4bf","#a5f3fc"),
      "burrow": ("#78ffaa","#d6c9a8"), "nightmare": ("#c084fc","#ff2d95"),
      "chris": ("#ff2d95","#22d3ee"),
    }.get(cid, ("#ff2d95","#22d3ee"))
    A = mat(f"up_{cid}_a", P[0], 0.35, 0.2, 1.1)
    B = mat(f"up_{cid}_b", P[1], 0.4, 0.2, 0.7)
    D = mat(f"up_{cid}_dark", "#1a1430", 0.55, 0.3)
    bulk = b.bulk
    for sx in (-1,1):
        arm = b.armL if sx<0 else b.armR; leg = b.legL if sx<0 else b.legR
        # shoulder pad cap + accent stud
        ell("up_pauldron", (sx*0.31*bulk,0,b.sh_z+0.07), (0.145*bulk,0.135*bulk,0.11), D, arm)
        ell("up_stud", (sx*0.31*bulk,-0.12*bulk,b.sh_z+0.09), (0.045,0.03,0.045), A, arm)
        # knee guard + boot glow strip
        cone("up_knee", (sx*0.16*bulk,-0.13,b.hip_z*0.52), 0.085*bulk, 0.17, A if sx<0 else B, leg,
             rot=(-1.2,0,0), verts=5)
        box("up_bootglow", (sx*0.17*bulk,-0.21,0.04), (0.14,0.045,0.035), A, leg, bevel=0.01)
        # wrist band
        torus("up_wrist", (sx*0.36*bulk,-0.10,b.sh_z-0.50), 0.08, 0.022, B, arm, rot=(1.1,0,0))
    # belt + front buckle emblem
    torus("up_belt", (0,0,b.hip_z+0.17), 0.23*bulk, 0.034, D, b.hips)
    ell("up_buckle", (0,-0.20*bulk,b.hip_z+0.17), (0.07,0.035,0.07), A, b.hips)
    # chest trim V (two angled bars) — reads as outfit detail, not plain torso
    for sx in (-1,1):
        box("up_trim", (sx*0.11*bulk,-0.20*bulk,b.sh_z-0.02), (0.05,0.03,0.34), B, b.torso,
            rot=(0,sx*0.45,0), bevel=0.01)
    # ---- signature extras per character ----
    if cid == "gremlin":
        for sx,m in ((-1,A),(1,B)):  # star hair clips + shoe wings
            cone("up_clip", (sx*0.17,-0.10,b.h-0.02), 0.055, 0.14, m, b.head, rot=(0,0,sx*0.8), verts=4)
            cone("up_wing", (sx*0.26,0.06,0.10), 0.06, 0.26, m, b.legL if sx<0 else b.legR,
                 rot=(0.9,0,sx*0.9), verts=4)
        box("up_pocket", (0,-0.24,b.hip_z+0.28), (0.30,0.06,0.20), D, b.torso, bevel=0.04)
        limb("up_antenna", (0.12,0.30,b.sh_z+0.05), (0.22,0.36,b.sh_z+0.42), 0.018, 0.012, B, b.torso)
        ell("up_ant_star", (0.23,0.37,b.sh_z+0.46), (0.055,)*3, A, b.torso)
    elif cid == "clock":
        cyl("up_gauge", (0.24,-0.24,b.sh_z-0.34), 0.075, 0.075, 0.05, B, b.torso, rot=(1.57,0,0))
        for sx in (-1,1):
            limb("up_pipe", (sx*0.30,0.26,b.sh_z-0.45), (sx*0.38,0.30,b.sh_z+0.18), 0.04, 0.04, D, b.torso)
            ell("up_steam", (sx*0.40,0.32,b.sh_z+0.30), (0.07,0.07,0.09), B, b.torso)
    elif cid == "xfactor-stock":
        torus("up_hoodrim", (0,-0.06,b.h-0.14), 0.165, 0.03, A, b.head, rot=(math.radians(80),0,0))
        for i in range(5):  # belt chain links
            torus("up_chain", (-0.16+i*0.08,-0.20,b.hip_z+0.06-abs(i-2)*0.015), 0.032, 0.01, B, b.hips)
    elif cid == "wanderer":
        box("up_lantern", (-0.38,-0.10,b.hip_z+0.02), (0.15,0.15,0.22), D, b.hips, bevel=0.03)
        ell("up_lant_glow", (-0.38,-0.10,b.hip_z+0.02), (0.05,)*3, A, b.hips)
        for sx in (-1,1):
            cyl("up_cuff", (sx*0.17,0,0.20), 0.105, 0.115, 0.14, B, b.legL if sx<0 else b.legR)
    elif cid == "mono":
        for sx in (-1,1):
            cone("up_crystal", (sx*0.52,-0.05,b.sh_z+0.38), 0.09, 0.42, A,
                 b.armL if sx<0 else b.armR, rot=(0,0,sx*-0.3), verts=5)
            cone("up_fistcrys", (sx*0.55,-0.28,b.sh_z-0.60) if sx<0 else (sx*0.30,-0.50,b.sh_z-0.40),
                 0.06, 0.28, B, b.armL if sx<0 else b.armR, rot=(-1.0,0,0), verts=5)
        ell("up_core", (0,-0.36,b.sh_z-0.16), (0.09,0.05,0.09), B, b.torso)
    elif cid == "keytar":
        box("up_zipper", (0,-0.20,b.sh_z-0.22), (0.045,0.03,0.52), B, b.torso, bevel=0.01)
        torus("up_orbring", (0.58,-0.34,b.sh_z-0.02), 0.11, 0.02, B, b.torso, rot=(0,1.57,0))
        for sx in (-1,1):
            cyl("up_phone2", (sx*0.17,0,b.h-0.16), 0.09, 0.09, 0.055, A, b.head, rot=(0,1.57,0))
    elif cid == "rookie":
        for sx in (-1,1):
            box("up_vest", (sx*0.14,-0.20,b.sh_z-0.28), (0.20,0.05,0.38), D, b.torso, bevel=0.03)
            box("up_pouch", (sx*0.26,-0.06,b.hip_z+0.05), (0.13,0.12,0.17), D, b.hips, bevel=0.03)
        x_mark("up_cap_x", (0,-0.20,b.h-0.06), 0.11, A, b.head, 0.025)
    elif cid == "host":
        for i in range(4):
            ell("up_button", (0,-0.22,b.sh_z-0.14-i*0.15), (0.032,0.025,0.032), A, b.torso)
        cone("up_feather", (0.16,0.05,b.h+0.18), 0.05, 0.42, B, b.head, rot=(0.3,0,-0.5), verts=4)
        limb("up_cane", (-0.42,-0.20,b.sh_z-0.62), (-0.46,-0.24,0.06), 0.024, 0.024, D, b.armL)
        ell("up_cane_top", (-0.42,-0.20,b.sh_z-0.58), (0.05,)*3, A, b.armL)
    elif cid == "singer":
        torus("up_necklace", (0,-0.10,b.sh_z+0.04), 0.13, 0.018, B, b.torso, rot=(1.25,0,0))
        ell("up_pendant", (0,-0.20,b.sh_z-0.06), (0.05,0.03,0.07), A, b.torso)
        for sx in (-1,1):
            cone("up_hair_star", (sx*0.16,-0.08,b.h-0.04), 0.05, 0.16, B, b.head, rot=(0,0,sx*0.7), verts=4)
            ell("up_gown_gem", (sx*0.30,-0.30,0.30), (0.045,)*3, A, b.hips)
    elif cid == "surfer":
        x_mark("up_chest_x", (0,-0.21,b.sh_z-0.16), 0.26, A, b.torso, 0.04)
        cone("up_fin", (0,-0.24,b.hip_z+0.30), 0.07, 0.30, B, b.torso, rot=(-0.7,0,0), verts=4)
        cyl("up_gauge", (-0.26,-0.02,b.sh_z-0.10), 0.06, 0.06, 0.04, B, b.torso, rot=(1.57,0,0))
    elif cid == "burrow":
        torus("up_caprim", (0,0,b.h-0.10), 0.33, 0.035, A, b.head)
        torus("up_scarf", (0,0,b.sh_z+0.08), 0.16, 0.055, B, b.torso)
        box("up_lantern", (0.30,-0.22,b.hip_z+0.10), (0.14,0.14,0.20), D, b.hips, bevel=0.03)
        ell("up_lant_glow", (0.30,-0.22,b.hip_z+0.10), (0.05,)*3, A, b.hips)
    elif cid == "nightmare":
        ell("up_core", (0,-0.28,b.sh_z-0.16), (0.08,0.05,0.10), B, b.torso)
        cone("up_tail", (0,0.34,b.hip_z-0.05), 0.09, 0.85, D, b.hips, rot=(1.15,0,0), verts=6)
        cone("up_tail_tip", (0,0.72,b.hip_z-0.38), 0.055, 0.30, A, b.hips, rot=(1.3,0,0), verts=4)
        for sx in (-1,1):
            cone("up_elbow", (sx*0.50,0.10,b.sh_z-0.34), 0.055, 0.36, A,
                 b.armL if sx<0 else b.armR, rot=(0.8,0,sx*0.5), verts=4)
    elif cid == "chris":
        torus("up_neckline", (0,-0.05,b.sh_z+0.06), 0.15, 0.028, A, b.torso, rot=(1.3,0,0))
        x_mark("up_pendant", (0,-0.22,b.sh_z-0.02), 0.11, B, b.torso, 0.025)
        limb("up_mic", (0.18,-0.36,b.sh_z-0.42), (0.24,-0.44,b.sh_z-0.20), 0.032, 0.032, D, b.armR)
        ell("up_mic_head", (0.25,-0.45,b.sh_z-0.14), (0.075,)*3, A, b.armR)
        for sx in (-1,1):
            cyl("up_cuff", (sx*0.17,0,0.18), 0.10, 0.11, 0.12, B, b.legL if sx<0 else b.legR)

# animation -----------------------------------------------------------------
def animate(b):
    joints = {"hips": b.hips, "torso": b.torso, "head": b.head,
              "armL": b.armL, "armR": b.armR, "legL": b.legL, "legR": b.legR}
    base = {k: (o.location.copy(), o.rotation_euler.copy()) for k, o in joints.items()}
    # clips: name -> list of (frame, {joint:(dloc, drot_deg)})
    D = math.radians
    clips = {
      "Idle": [(0, {}), (24, {"torso": ((0,0,0.015),(2,0,0)), "armL": ((0,0,0),(4,0,3)),
                              "armR": ((0,0,0),(4,0,-3)), "head": ((0,0,0),(0,6,0))}),
               (48, {})],
      "Walk": [(0, {"legL": ((0,0,0),(-26,0,0)), "legR": ((0,0,0),(26,0,0)),
                    "armL": ((0,0,0),(18,0,0)), "armR": ((0,0,0),(-18,0,0))}),
               (12, {"hips": ((0,0,-0.03),(0,0,0))}),
               (24, {"legL": ((0,0,0),(26,0,0)), "legR": ((0,0,0),(-26,0,0)),
                     "armL": ((0,0,0),(-18,0,0)), "armR": ((0,0,0),(18,0,0))}),
               (36, {"hips": ((0,0,-0.03),(0,0,0))}),
               (48, {"legL": ((0,0,0),(-26,0,0)), "legR": ((0,0,0),(26,0,0)),
                     "armL": ((0,0,0),(18,0,0)), "armR": ((0,0,0),(-18,0,0))})],
      "Run": [(0, {"legL": ((0,0,0),(-48,0,0)), "legR": ((0,0,0),(42,0,0)),
                   "armL": ((0,0,0),(38,0,0)), "armR": ((0,0,0),(-38,0,0)),
                   "torso": ((0,0,0),(10,0,0))}),
              (8, {"hips": ((0,0,0.05),(0,0,0)), "torso": ((0,0,0),(12,0,0))}),
              (16, {"legL": ((0,0,0),(42,0,0)), "legR": ((0,0,0),(-48,0,0)),
                    "armL": ((0,0,0),(-38,0,0)), "armR": ((0,0,0),(38,0,0)),
                    "torso": ((0,0,0),(10,0,0))}),
              (24, {"hips": ((0,0,0.05),(0,0,0)), "torso": ((0,0,0),(12,0,0))}),
              (32, {"legL": ((0,0,0),(-48,0,0)), "legR": ((0,0,0),(42,0,0)),
                    "armL": ((0,0,0),(38,0,0)), "armR": ((0,0,0),(-38,0,0)),
                    "torso": ((0,0,0),(10,0,0))})],
      "Jump": [(0, {"legL": ((0,0,0),(24,0,0)), "legR": ((0,0,0),(-14,0,0)),
                    "armL": ((0,0,0),(-50,0,24)), "armR": ((0,0,0),(-50,0,-24)),
                    "torso": ((0,0,0.04),(-6,0,0))}),
               (18, {})],
      "Hit": [(0, {"torso": ((0,0.05,0),(-14,0,6)), "head": ((0,0,0),(-18,0,0)),
                   "armL": ((0,0,0),(-30,0,30)), "armR": ((0,0,0),(-30,0,-30))}),
              (14, {})],
      "Death": [(0, {}),
                (20, {"hips": ((0,0,-0.35),(0,0,0)), "torso": ((0,0,0),(38,0,0)),
                      "legL": ((0,0,0),(-70,0,0)), "legR": ((0,0,0),(-55,0,0))}),
                (44, {"hips": ((0,0.25,-b.hip_z+0.18),(0,0,0)),
                      "torso": ((0,0,0),(82,0,0)), "head": ((0,0,0),(24,0,0)),
                      "armL": ((0,0,0),(-70,0,55)), "armR": ((0,0,0),(-70,0,-55)),
                      "legL": ((0,0,0),(-12,0,8)), "legR": ((0,0,0),(8,0,-8))})],
      "Attack": [(0, {"armR": ((0,0,0),(26,0,-10)), "torso": ((0,0,0),(0,-14,0))}),
                 (7, {"armR": ((0,-0.06,0.02),(-58,0,6)), "torso": ((0,0,0),(8,16,0))}),
                 (16, {})],
    }
    scene = bpy.context.scene; scene.render.fps = 24
    for name, keys in clips.items():
        act = bpy.data.actions.new(name)
        for o in joints.values():
            if not o.animation_data: o.animation_data_create()
            o.animation_data.action = act
        for frame, pose in keys:
            for jname, o in joints.items():
                loc, rot = base[jname]
                dloc, drot = pose.get(jname, ((0,0,0),(0,0,0)))
                o.location = (loc.x+dloc[0], loc.y+dloc[1], loc.z+dloc[2])
                o.rotation_euler = (rot.x+D(drot[0]), rot.y+D(drot[1]), rot.z+D(drot[2]))
                o.keyframe_insert("location", frame=frame)
                o.keyframe_insert("rotation_euler", frame=frame)
        # push to NLA on root holder so exporter emits named clips
        for o in joints.values():
            track = o.animation_data.nla_tracks.new(); track.name = name
            strip = track.strips.new(name, 0, act)
            strip.frame_start = 0
            o.animation_data.action = None
        # reset pose
        for jname, o in joints.items():
            o.location, o.rotation_euler = base[jname]

def export_glb(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB',
        export_apply=True, export_animations=True,
        export_animation_mode='NLA_TRACKS', export_yup=True)
    print("EXPORTED", path, os.path.getsize(path))

def render_png(path, cam_loc=(2.6,-4.2,1.5), look=(0,0,0.95), ortho=2.6, ground_z=-0.03):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device='CPU'; scene.cycles.samples=20
    scene.cycles.use_denoising=False
    scene.render.resolution_x = scene.render.resolution_y = 640
    scene.render.film_transparent = False
    world = bpy.data.worlds.new("W"); scene.world = world; world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.012,0.008,0.05,1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    cam_data = bpy.data.cameras.new("cam"); cam_data.type = 'ORTHO'
    cam_data.ortho_scale = ortho
    cam = bpy.data.objects.new("cam", cam_data); scene.collection.objects.link(cam)
    cam.location = cam_loc
    direction = Vector(look) - Vector(cam_loc)
    cam.rotation_euler = direction.to_track_quat('-Z','Y').to_euler()
    scene.camera = cam
    for loc, energy, col in (((3,-4,5),1600,(1,0.9,1)), ((-4,-2,3),700,(0.6,0.8,1)),
                             ((0,4,4),900,(1,0.4,0.8))):
        ld = bpy.data.lights.new("L",'POINT'); ld.energy = energy; ld.color = col
        lo = bpy.data.objects.new("L", ld); lo.location = loc
        scene.collection.objects.link(lo)
    # ground disc
    cyl("ground", (0,0,ground_z), 0.95, 1.05, 0.06, mat("ground","#1d0f3d",0.5,0.5))
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    # remove render-only objects
    for o in list(scene.objects):
        if o.name.startswith(("cam","L","ground")):
            bpy.data.objects.remove(o, do_unlink=True)

def build_characters(only=None):
    for cid, fn in CHARS.items():
        if only and cid not in only: continue
        clear(); MATS.clear()
        b = fn(); upgrade(cid, b); animate(b)
        render_png(os.path.join(RENDER, f"char-{cid}.png"),
                   ortho=max(2.5, b.h*1.28), look=(0,0,b.h*0.48))
        export_glb(os.path.join(OUT_OP, f"{cid}.glb"))

# ---------------------------------------------------------------- weapons
# Built along X (muzzle +X), grip down. Distinct silhouette per weapon.
def wmat(hexcol, rough=0.4, metal=0.7, emit=0.0):
    return mat(f"w_{hexcol}_{emit}", hexcol, rough, metal, emit)

def grip(x, material, par=None, tilt=0.35):
    limb("grip", (x,0,-0.02), (x-0.07,0,-0.30), 0.045, 0.04, material, par)
    box("trigger_guard", (x+0.10,0,-0.13), (0.16,0.03,0.10), material, par, bevel=0.02)

def barrel(x0, x1, r, material, par=None, y=0, z=0.06):
    cyl("barrel", ((x0+x1)/2,y,z), r, r, x1-x0, material, par,
        rot=(0,math.radians(90),0))

def sight_open(x, material, glow, z=0.20):
    for sy in (-1,1):
        box("sight_post", (x,sy*0.055,z), (0.035,0.03,0.13), material, bevel=0.01)
    torus("sight_ring", (x,0,z+0.05), 0.055, 0.012, glow, rot=(0,math.radians(90),0))

WEAPONS = {}
def weapon(wid):
    def deco(fn): WEAPONS[wid] = fn; return fn
    return deco

@weapon("pulse-rifle")
def _():
    body, trim, glow = wmat("#241640"), wmat("#8a5f2c",0.3,0.9), wmat("#ff2d95",0.3,0.2,1.4)
    ell("receiver", (-0.05,0,0.05), (0.42,0.09,0.13), body)
    barrel(0.30,0.78,0.035,trim); barrel(0.30,0.62,0.055,body,z=0.02)
    for i in range(3): torus("coil", (0.42+i*0.14,0,0.06), 0.075, 0.02, glow, rot=(0,math.radians(90),0))
    box("cell", (-0.05,0,0.20), (0.34,0.10,0.07), glow, bevel=0.03)
    box("stock", (-0.52,0,0.02), (0.30,0.07,0.16), body, rot=(0,0.12,0), bevel=0.04)
    grip(-0.18, body); box("mag", (0.12,0,-0.16), (0.09,0.07,0.30), trim, rot=(0,0.18,0), bevel=0.03)
    sight_open(0.55, body, glow)

@weapon("scattergun")
def _():
    body, wood, brass = wmat("#2b2f3a"), wmat("#6e4520",0.8,0.05), wmat("#b07f35",0.3,0.9)
    barrel(-0.1,0.72,0.062,body,z=0.09); barrel(-0.1,0.66,0.045,brass,z=-0.015)
    cyl("muzzle_bell", (0.76,0,0.09), 0.085, 0.062, 0.12, brass, rot=(0,math.radians(90),0))
    ell("pump", (0.34,0,0.0), (0.20,0.085,0.085), wood)
    for i in range(4): torus("pump_rib", (0.22+i*0.08,0,0), 0.088, 0.014, brass, rot=(0,math.radians(90),0))
    ell("receiver", (-0.22,0,0.05), (0.24,0.09,0.12), body)
    box("stock", (-0.58,0,-0.02), (0.42,0.08,0.20), wood, rot=(0,0.22,0), bevel=0.05)
    grip(-0.30, wood); ell("bead", (0.70,0,0.19), (0.025,)*3, wmat("#ff2d95",0.3,0.2,1.2))

@weapon("keytar-blaster")
def _():
    body, glow, cyan = wmat("#4c1d95",0.45,0.3), wmat("#ff78dc",0.3,0.1,1.3), wmat("#22d3ee",0.35,0.1,0.9)
    box("keytar", (-0.05,0,0), (0.95,0.10,0.30), body, rot=(0,0,0.10), bevel=0.05)
    for i in range(11):
        box("key", (-0.42+i*0.075,-0.065,0.055+(i*0.075)*0.10), (0.06,0.035,0.19),
            wmat("#f5f0ff",0.4,0.05) if i%2==0 else wmat("#14101e"), rot=(0,0,0.10), bevel=0.01)
    box("neck", (0.55,0,0.10), (0.36,0.08,0.13), body, rot=(0,0,0.10), bevel=0.035)
    ell("orb", (0.76,0,0.15), (0.075,)*3, glow)
    torus("orb_ring", (0.76,0,0.15), 0.11, 0.018, cyan, rot=(0,math.radians(90),0))
    grip(-0.28, body); box("strap", (-0.1,0.09,0.12), (0.7,0.03,0.06), cyan, rot=(0,0,0.35), bevel=0.01)

@weapon("monolith-lance")
def _():
    stone, glow = wmat("#5a5a72",0.8,0.2), wmat("#38bdf8",0.3,0.1,1.5)
    limb("shaft", (-0.58,0,0), (0.45,0,0.02), 0.062, 0.055, stone)
    cone("lance_tip", (0.74,0,0.03), 0.16, 0.62, stone, rot=(0,math.radians(-90),0), verts=6)
    for sy in (-1,1):
        cone("prong", (0.55,sy*0.13,0.03), 0.045, 0.42, stone,
             rot=(sy*0.28,math.radians(-90),0), verts=5)
    ell("core", (0.30,0,0.03), (0.09,0.07,0.09), glow)
    x_mark("lance_x", (0.02,-0.075,0.02), 0.16, glow, None, 0.03)
    grip(-0.30, stone)

@weapon("glitch-smg")
def _():
    body, glow = wmat("#1d2b4a",0.45,0.6), wmat("#22d3ee",0.3,0.1,1.4)
    box("receiver", (0,0,0.05), (0.60,0.14,0.26), body, bevel=0.05)
    barrel(0.26,0.52,0.04,body); box("suppressor", (0.58,0,0.06), (0.20,0.11,0.11), body, bevel=0.04)
    for i in range(5):  # glitch blocks offset
        box("glitch", (-0.20+i*0.11,(0.07 if i%2 else -0.07),0.16), (0.08,0.04,0.08),
            glow if i%2 else body, bevel=0.012)
    box("mag", (0.05,0,-0.22), (0.09,0.08,0.34), body, rot=(0,0.25,0), bevel=0.03)
    grip(-0.16, body); box("fold_stock", (-0.40,0,0.10), (0.30,0.04,0.05), glow, rot=(0,-0.3,0), bevel=0.015)
    sight_open(0.30, body, glow, z=0.22)

@weapon("echo-burst-rifle")
def _():
    body, trim, glow = wmat("#1c2a4a"), wmat("#c8d2ff",0.3,0.85), wmat("#67e8f9",0.3,0.1,1.2)
    ell("receiver", (-0.08,0,0.05), (0.40,0.085,0.12), body)
    barrel(0.28,0.86,0.028,trim)
    for i in range(3):
        torus("echo_ring", (0.48+i*0.16,0,0.06), 0.085-i*0.012, 0.016, glow, rot=(0,math.radians(90),0))
    cyl("scope", (-0.02,0,0.24), 0.055, 0.065, 0.34, body, rot=(0,math.radians(90),0))
    torus("scope_ring", (0.16,0,0.24), 0.06, 0.014, glow, rot=(0,math.radians(90),0))  # open lens ring
    box("stock", (-0.54,0,0.0), (0.32,0.07,0.18), body, rot=(0,0.15,0), bevel=0.04)
    grip(-0.20, body); box("mag", (0.10,0,-0.15), (0.08,0.07,0.28), trim, rot=(0,0.15,0), bevel=0.03)

@weapon("comet-bazooka")
def _():
    body, brass, glow = wmat("#3a1a66",0.45,0.6), wmat("#b07f35",0.3,0.9), wmat("#ffb3d9",0.3,0.1,1.3)
    cyl("tube", (0,0,0.08), 0.14, 0.15, 1.15, body, rot=(0,math.radians(90),0), verts=26)
    cyl("bell", (0.66,0,0.08), 0.20, 0.145, 0.24, brass, rot=(0,math.radians(90),0), verts=26)
    cone("warhead", (0.82,0,0.08), 0.10, 0.34, brass, rot=(0,math.radians(-90),0))
    ell("comet_tip", (1.0,0,0.08), (0.05,)*3, glow)
    cyl("vent", (-0.66,0,0.08), 0.10, 0.15, 0.22, body, rot=(0,math.radians(90),0))
    for x in (-0.4,0,0.4): torus("band", (x,0,0.08), 0.155, 0.025, brass, rot=(0,math.radians(90),0))
    box("sight_box", (0.25,0,0.30), (0.20,0.09,0.12), body, bevel=0.03)
    sight_open(0.25, body, glow, z=0.40)
    grip(-0.25, body); grip(0.30, body)

@weapon("nightmare-sword")
def _():
    steel, glow, brass = wmat("#d8dcff",0.18,0.92), wmat("#a855f7",0.3,0.1,1.4), wmat("#8a5f2c",0.3,0.9)
    blade = cone("blade", (0.40,0,0.02), 0.13, 1.12, steel, rot=(0,math.radians(-90),0), verts=4)
    blade.scale = (1,0.38,1.15)
    limb("fuller", (-0.05,0,0.02), (0.72,0,0.02), 0.014, 0.008, glow)
    for sy in (-1,1):
        cone("guard_horn", (-0.16,sy*0.13,0.02), 0.035, 0.30, brass,
             rot=(sy*1.15,math.radians(-90),0), verts=8)
    ell("eye", (-0.18,0,0.02), (0.055,0.045,0.055), glow)
    limb("handle", (-0.48,0,0.02), (-0.20,0,0.02), 0.04, 0.04, wmat("#170a28",0.6,0.2))
    ell("pommel", (-0.54,0,0.02), (0.06,0.05,0.06), glow)

@weapon("prism-beam")
def _():
    body, glow = wmat("#241640"), wmat("#ff78dc",0.25,0.1,1.6)
    ell("receiver", (-0.15,0,0.05), (0.40,0.13,0.18), body)
    box("mag", (-0.02,0,-0.18), (0.10,0.09,0.30), glow, rot=(0,0.15,0), bevel=0.03)
    for i in range(4):
        torus("prism_ring", (0.18+i*0.15,0,0.06), 0.11-i*0.012, 0.022,
              wmat(["#ff2d95","#a855f7","#22d3ee","#78ffaa"][i],0.3,0.1,1.3),
              rot=(0,math.radians(90),0))
    cone("prism", (0.86,0,0.06), 0.09, 0.26, glow, rot=(0,math.radians(-90),0), verts=6)
    grip(-0.28, body); box("stock", (-0.56,0,0), (0.28,0.07,0.17), body, rot=(0,0.15,0), bevel=0.04)
    sight_open(0.05, body, glow)

@weapon("chaos-sparkler")
def _():
    pink, cyan = wmat("#ff2d95",0.4,0.15,0.6), wmat("#22d3ee",0.4,0.15,0.7)
    cyl("spray_can", (-0.05,0,0.02), 0.14, 0.14, 0.50, cyan, rot=(0,math.radians(90),0))
    cyl("can_cap", (0.22,0,0.02), 0.075, 0.09, 0.14, pink, rot=(0,math.radians(90),0))
    cone("nozzle", (0.38,0,0.02), 0.045, 0.20, wmat("#ffd166",0.3,0.4,0.8),
         rot=(0,math.radians(-90),0))
    x_mark("can_x", (-0.05,-0.115,0.02), 0.17, pink, None, 0.03)
    for i in range(9):
        a = i*2.4
        ell("spark", (0.52+ (i%3)*0.10, math.sin(a)*0.11, 0.02+math.cos(a)*0.11),
            (0.022,)*3, wmat("#ffd166",0.3,0,1.7))
    grip(-0.18, pink)

@weapon("x-shuriken-launcher")
def _():
    body, pink = wmat("#14101e",0.5,0.5), wmat("#ff2d95",0.3,0.2,1.3)
    ell("receiver", (-0.10,0,0.05), (0.36,0.09,0.13), body)
    barrel(0.22,0.62,0.045,body)
    for i in range(3):  # shuriken discs in top magazine
        disc = cyl("shuriken", (-0.22+i*0.16,0,0.24), 0.11, 0.11, 0.025, pink, verts=4)
        disc.rotation_euler = (0,0,math.radians(45))
    cone("loaded_star", (0.74,0,0.06), 0.13, 0.05, pink, rot=(0,math.radians(90),0), verts=4)
    x_mark("side_x", (-0.10,-0.10,0.05), 0.18, pink, None, 0.03)
    grip(-0.24, body); box("stock", (-0.54,0,0), (0.28,0.07,0.16), body, rot=(0,0.15,0), bevel=0.04)
    sight_open(0.35, body, pink)

@weapon("void-needle")
def _():
    body, glow = wmat("#1c1440",0.5,0.4), wmat("#a855f7",0.3,0.1,1.5)
    ell("receiver", (-0.18,0,0.05), (0.34,0.10,0.15), body)
    box("stock", (-0.56,0,0.0), (0.30,0.08,0.18), body, rot=(0,0.15,0), bevel=0.04)
    box("mag", (-0.02,0,-0.17), (0.09,0.08,0.28), glow, rot=(0,0.18,0), bevel=0.03)
    x_mark("side_x", (-0.18,-0.105,0.05), 0.20, glow, None, 0.035)
    for sy in (-1,0,1):  # triple needle barrels
        barrel(0.08,0.82,0.030,glow,y=sy*0.075,z=0.06+ (0.045 if sy==0 else 0))
        cone("needle_tip", (0.92,sy*0.075,0.06+(0.045 if sy==0 else 0)), 0.045, 0.24, glow,
             rot=(0,math.radians(-90),0), verts=5)
    cone("hood_fin", (-0.30,0,0.20), 0.07, 0.34, body, rot=(0,0.7,0), verts=4)
    grip(-0.30, body); sight_open(0.10, body, glow, z=0.20)

@weapon("gear-repeater")
def _():
    brass, brass2, glow = wmat("#b07f35",0.3,0.9), wmat("#6e4c1e",0.4,0.85), wmat("#22d3ee",0.3,0.1,1.3)
    ell("receiver", (-0.12,0,0.05), (0.34,0.11,0.15), brass2)
    barrel(0.18,0.78,0.04,brass)
    gear("side_gear", (-0.05,-0.13,0.06), 0.16, brass, None)
    gear("side_gear2", (0.24,-0.12,0.16), 0.10, brass2, None)
    cyl("drum", (-0.02,0,-0.18), 0.15, 0.15, 0.11, brass, rot=(math.radians(90),0,0))
    ell("core", (-0.05,-0.20,0.06), (0.05,0.03,0.05), glow)
    grip(-0.32, brass2); box("stock", (-0.58,0,0), (0.30,0.08,0.18), brass2, rot=(0,0.18,0), bevel=0.04)
    sight_open(0.45, brass2, glow)

@weapon("spore-burster")
def _():
    body, glow = wmat("#1e4620",0.7,0.1), wmat("#78ffaa",0.3,0.1,1.2)
    ell("pod_body", (-0.05,0,0.05), (0.38,0.14,0.17), body)
    cone("mush_cap", (0.05,0,0.24), 0.24, 0.20, wmat("#2c8a5e",0.65,0.05))
    for i in range(5):
        a=i*2.2; ell("cap_spot", (0.05+math.cos(a)*0.14,math.sin(a)*0.14,0.31), (0.04,0.04,0.02), glow)
    barrel(0.28,0.66,0.07,body); cyl("muzzle", (0.72,0,0.06), 0.10, 0.075, 0.14, glow,
                                    rot=(0,math.radians(90),0))
    for i in range(4):
        ell("spore", (-0.30+i*0.16,0.13,0.14), (0.055,)*3, glow)
    grip(-0.28, body)

@weapon("obsidian-shardcaster")
def _():
    stone, glow = wmat("#2a2a38",0.7,0.3), wmat("#38bdf8",0.3,0.1,1.4)
    ell("receiver", (-0.15,0,0.05), (0.40,0.14,0.19), stone)
    for i in range(5):  # jagged shard barrel
        cone("shard", (0.22+i*0.13,(0.05 if i%2 else -0.05),0.06+(0.04 if i%2 else -0.02)),
             0.075, 0.36, stone, rot=(0,math.radians(-90),0), verts=5)
    cone("big_shard", (0.88,0,0.06), 0.08, 0.38, glow, rot=(0,math.radians(-90),0), verts=5)
    x_mark("side_x", (-0.15,-0.12,0.05), 0.18, glow, None, 0.03)
    grip(-0.32, stone); sight_open(0.05, stone, glow)

@weapon("dread-talon")
def _():
    shell, glow = wmat("#2a1240",0.5,0.4), wmat("#a855f7",0.3,0.1,1.5)
    ell("receiver", (-0.15,0,0.05), (0.40,0.13,0.18), shell)
    for sy in (-1,0,1):  # three curved talons
        cone("talon", (0.52,sy*0.13,0.05), 0.065, 0.72, glow,
             rot=(sy*0.22,math.radians(-90),0), verts=6)
    cone("back_spike", (-0.42,0,0.18), 0.06, 0.34, shell, rot=(0,0.8,0), verts=5)
    x_mark("side_x", (-0.15,-0.11,0.05), 0.17, glow, None, 0.03)
    grip(-0.32, shell)

@weapon("dream-popper")
def _():
    body, glow = wmat("#155e75",0.55,0.3), wmat("#67e8f9",0.3,0.1,1.2)
    ell("round_body", (-0.05,0,0.05), (0.36,0.16,0.20), body)
    barrel(0.20,0.58,0.055,body)
    ell("bubble_muzzle", (0.68,0,0.06), (0.11,0.11,0.11), glow)
    for i in range(4):
        ell("bubble", (0.84+i*0.09,(0.07 if i%2 else -0.07),0.10+i*0.03), (0.035+i*0.008,)*3, glow)
    torus("pop_ring", (0.58,0,0.06), 0.09, 0.02, glow, rot=(0,math.radians(90),0))
    grip(-0.24, body); sight_open(0.15, body, glow)

@weapon("heart-lance")
def _():
    # Now the Shadow Spade lance (Heart removed by Chris): violet crystal blade
    gold, glow = wmat("#b07f35",0.3,0.9), wmat("#b45cff",0.25,0.1,1.5)
    limb("shaft", (-0.55,0,0), (0.35,0,0.02), 0.04, 0.038, gold)
    blade = cone("spade_blade", (0.68,0,0.03), 0.14, 0.62, glow,
                 rot=(0,math.radians(-90),0), verts=4)
    blade.scale = (1,0.35,1.25)
    ell("spade_pip", (0.30,-0.07,0.03), (0.07,0.03,0.09), glow)
    torus("guard", (0.34,0,0.02), 0.11, 0.025, gold, rot=(0,math.radians(90),0))
    grip(-0.32, gold)

@weapon("starlight-aria")
def _():
    body, glow, gold = wmat("#5b21b6",0.45,0.35), wmat("#ffd7ee",0.3,0.1,1.3), wmat("#ffc440",0.3,0.85,0.3)
    limb("mic_stand", (-0.58,0,-0.30), (0.35,0,0.10), 0.045, 0.045, body)
    ell("stand_base", (-0.58,0,-0.32), (0.16,0.13,0.05), gold)
    ell("mic_head", (0.54,0,0.17), (0.17,0.17,0.17), glow)
    torus("mic_ring", (0.52,0,0.16), 0.17, 0.025, gold, rot=(0,math.radians(90),0))
    cone("star", (0.52,0,0.42), 0.07, 0.20, gold, verts=4)
    for i in range(4):
        ell("note", (0.72+i*0.10,(0.09 if i%2 else -0.09),0.24+i*0.05), (0.035,)*3, glow)
    grip(-0.30, body)

@weapon("wake-cannon")
def _():
    body, glow = wmat("#0f4c5c",0.5,0.35), wmat("#2dd4bf",0.3,0.1,1.3)
    cyl("tank", (-0.15,0,0.10), 0.14, 0.14, 0.62, body, rot=(0,math.radians(90),0), verts=24)
    barrel(0.16,0.66,0.06,body,z=0.02)
    cone("wave_nozzle", (0.78,0,0.02), 0.13, 0.26, glow, rot=(0,math.radians(-90),0))
    for i in range(3):
        torus("wave_ring", (0.30+i*0.16,0,0.02), 0.10, 0.02, glow, rot=(0,math.radians(90),0))
    cyl("pressure_gauge", (-0.05,0,0.30), 0.07, 0.07, 0.04, glow)
    grip(-0.30, body)

@weapon("channel-zapper")
def _():
    body, gold = wmat("#1e1430",0.5,0.4), wmat("#ffc440",0.3,0.85,0.4)
    box("remote", (0,0,0.02), (0.82,0.17,0.27), body, rot=(0,0.06,0), bevel=0.05)
    ell("big_button", (0.22,-0.075,0.06), (0.07,0.03,0.07), wmat("#ff2d55",0.35,0.1,1.1))
    for i in range(6):
        ell("btn", (-0.24+i*0.11,-0.075,-0.03), (0.032,0.02,0.032),
            gold if i%2 else wmat("#22d3ee",0.35,0.1,0.9))
    limb("antenna", (0.36,0,0.12), (0.66,0,0.40), 0.026, 0.016, gold)
    ell("antenna_tip", (0.64,0,0.36), (0.04,)*3, gold)
    for i in range(3):
        torus("signal", (0.72+i*0.11,0,0.36), 0.07+i*0.035, 0.014, gold,
              rot=(0,math.radians(90),0))
    grip(-0.26, body)

@weapon("mirror-shard-fan")
def _():
    gold, glass, glow = wmat("#b07f35",0.3,0.9), wmat("#bfefff",0.15,0.6,0.7), wmat("#4fe3ff",0.3,0.1,1.4)
    # OPEN mirror ring — nothing filled where you aim
    torus("mirror_ring", (0.30,0,0.12), 0.30, 0.045, gold, rot=(0,math.radians(90),0))
    for i in range(5):  # orbiting shards around ring
        a = i/5*2*math.pi
        cone("orbit_shard", (0.30,math.cos(a)*0.37,0.12+math.sin(a)*0.37), 0.06, 0.26,
             glow, rot=(a,0,0), verts=4)
    for i in range(5):  # fan blades behind
        a = (i-2)*0.38
        blade = cone("fan_blade", (-0.05,math.sin(a)*0.22,0.10+math.cos(a)*0.05), 0.06, 0.42,
                     glass, rot=(a,math.radians(-90),0), verts=4)
        blade.scale = (1,0.3,1)
    limb("handle", (-0.46,0,-0.26), (0.05,0,0.02), 0.05, 0.055, gold)
    ell("heart_gem", (-0.02,-0.06,0.10), (0.05,0.03,0.065), wmat("#ff2d55",0.3,0.1,1.0))

@weapon("x-mic-cannon")
def _():
    body, pink = wmat("#14101e",0.5,0.5), wmat("#ff2d95",0.3,0.2,1.3)
    cyl("cannon", (0,0,0.06), 0.13, 0.15, 0.85, body, rot=(0,math.radians(90),0), verts=24)
    ell("mic_head", (0.56,0,0.06), (0.17,0.17,0.17), wmat("#2a2a38",0.6,0.4))
    for i in range(3):
        torus("mic_grille", (0.48+i*0.08,0,0.06), 0.16-i*0.015, 0.018, pink,
              rot=(0,math.radians(90),0))
    x_mark("side_x", (-0.10,-0.155,0.06), 0.22, pink, None, 0.04)
    box("amp_box", (-0.30,0,0.26), (0.34,0.16,0.14), body, bevel=0.04)
    for i in range(3):
        ell("amp_light", (-0.40+i*0.11,-0.09,0.26), (0.03,0.02,0.03), pink)
    grip(-0.28, body); grip(0.22, body)

@weapon("throwable-axes")
def _():
    wood, steel, amber = wmat("#4a3520",0.85,0.02), wmat("#c8d2ff",0.25,0.9), wmat("#f59e0b",0.35,0.2,0.9)
    for dx, dz, rz in ((0.15,0.05,-0.5), (-0.28,-0.05,0.45)):
        limb("axe_handle", (dx-0.32,0,dz-0.30), (dx+0.18,0,dz+0.32), 0.048, 0.048, wood)
        head = cone("axe_head", (dx+0.32,0,dz+0.32), 0.24, 0.50, steel,
                    rot=(0,0,-1.15+rz*0.2), verts=4)
        head.scale = (1,0.30,1)
        ell("axe_gem", (dx+0.16,-0.045,dz+0.28), (0.04,0.02,0.04), amber)
    torus("throw_ring", (0.62,0,0.42), 0.10, 0.018, amber, rot=(0,math.radians(90),0))

def build_weapons(only=None):
    for wid, fn in WEAPONS.items():
        if only and wid not in only: continue
        clear(); MATS.clear(); fn()
        render_png(os.path.join(RENDER, f"wp-{wid}.png"),
                   cam_loc=(1.15,-2.75,1.25), look=(0.05,0,0.0), ortho=2.12, ground_z=-0.42)
        export_glb(os.path.join(OUT_WP, f"{wid}.glb"))

if __name__ == "__main__":
    what = sys.argv[sys.argv.index("--")+1] if "--" in sys.argv else "all"
    kind, _, rest = what.partition(":")
    only = set(rest.split(",")) if rest else None
    if kind in ("chars","all"): build_characters(only)
    if kind in ("weapons","all"): build_weapons(only)
    print("DONE", what)
