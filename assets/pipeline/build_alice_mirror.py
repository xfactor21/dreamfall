"""
Alice B — Mirror Alice v4 (0.15.4 playable legendary + cage) face/proportion pass (DREAMFALL), somber/haunted per Chris:
NOT smiley in the cage. Downcast brows, flat downturned mouth, tear streak,
one cyan glowing eye. Split half blonde/blue + half black/black-red,
torn half-white/half-black apron with bleeding heart, red/black bows,
cracked hand mirror, key choker, striped/torn stockings, dark Mary Janes.
Shadow double behind (toggleable via 'shadow' bone scale) and a birdcage
prop on its own 'cage' bone group (hide/scale in engine) with heart lock.
Faces -Y. Blonde/blue half = -X (viewer left), black/red half = +X.
Mirror in right hand (-X). Cyan eye on black half (+X).

3-phase sculpt:
  Phase 1 blockout: split-half proportions, dress silhouette, cage volume.
  Phase 2 detail:   hair strands, torn hems/apron, stitches, mirror cracks,
                    stocking stripes, cage bars/chain/heart lock.
  Phase 3 face/mat: somber expression, tear, eye glow, shadow double,
                    materials, animation polish.
"""
import bpy, math, random, os
from mathutils import Vector, Euler
random.seed(11)
OUT = os.environ.get('WL_OUT', os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True
scene.render.resolution_x = 700; scene.render.resolution_y = 900
world = bpy.data.worlds.new('W'); scene.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.04, 0.03, 0.08, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = 0.55

def mat(name, rgb, rough=.62, metal=0.0, emit=None, emit_s=0.7, alpha=1.0, sheen=None,
        tex=9.0, bump=0.18):
    """Procedural noise bump + roughness variation. Base Color stays UNLINKED
    on purpose: a linked base color makes the glTF exporter drop
    baseColorFactor (white GLB). Bump/roughness nodes enrich Blender renders;
    GLB keeps the flat base color (documented limit)."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if bump > 0:
        tc = nt.nodes.new('ShaderNodeTexCoord')
        noise = nt.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = tex
        noise.inputs['Detail'].default_value = 4.0
        noise.inputs['Roughness'].default_value = 0.72
        nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])
        bmp = nt.nodes.new('ShaderNodeBump')
        bmp.inputs['Strength'].default_value = bump
        bmp.inputs['Distance'].default_value = 0.012
        nt.links.new(noise.outputs['Fac'], bmp.inputs['Height'])
        nt.links.new(bmp.outputs['Normal'], b.inputs['Normal'])
        ramp = nt.nodes.new('ShaderNodeMapRange')
        ramp.inputs['From Min'].default_value = 0.25; ramp.inputs['From Max'].default_value = 0.85
        ramp.inputs['To Min'].default_value = max(0.05, rough - 0.16)
        ramp.inputs['To Max'].default_value = min(1.0, rough + 0.14)
        nt.links.new(noise.outputs['Fac'], ramp.inputs['Value'])
        nt.links.new(ramp.outputs['Result'], b.inputs['Roughness'])
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = emit_s
    if alpha < 1.0:
        b.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception:
            try: m.blend_method = 'BLEND'
            except Exception: pass
    if sheen:
        try:
            b.inputs['Sheen Weight'].default_value = 0.4
            b.inputs['Sheen Color'].default_value = (*sheen, 1)
            b.inputs['Sheen Roughness'].default_value = 0.45
        except Exception: pass
    return m

SKIN   = mat('skin_pale', (0.58, 0.40, 0.335), .52, tex=14, bump=0.07)
BROW   = mat('brow_brown', (0.055, 0.032, 0.018), .55, bump=0.05)
BROW_L = mat('brow_dark_blonde', (0.14, 0.085, 0.035), .55, bump=0.05)
SKIN_D = mat('skin_shadow', (0.50, 0.34, 0.28), .58, tex=14, bump=0.07)
BLONDE = mat('hair_blonde', (0.56, 0.38, 0.14), .46, sheen=(1, .85, .5), tex=22, bump=0.12)
BLONDE_D = mat('hair_blonde_dark', (0.30, 0.185, 0.055), .52, tex=22, bump=0.12)
BLONDE_L = mat('hair_blonde_light', (0.66, 0.47, 0.20), .42, sheen=(1, .9, .6), tex=22, bump=0.10)
HAIR_B = mat('hair_black', (0.015, 0.012, 0.02), .40, sheen=(.5, .2, .7), tex=22, bump=0.12)
HAIR_B2 = mat('hair_black_violet', (0.024, 0.017, 0.038), .40, sheen=(.5, .2, .7), tex=22, bump=0.12)
BLUE   = mat('dress_blue', (0.020, 0.11, 0.34), .56, sheen=(.5, .75, 1), tex=16, bump=0.30)
BLUE_D = mat('dress_blue_dark', (0.009, 0.042, 0.13), .60, tex=16, bump=0.30)
BLACK  = mat('dress_black', (0.004, 0.0035, 0.006), .56, sheen=(.35, .06, .10), tex=16, bump=0.30)
RED    = mat('heart_red', (0.34, 0.008, 0.02), .4)
RED_D  = mat('red_dark', (0.17, 0.006, 0.014), .55, sheen=(.9, .15, .2))
BLOOD  = mat('wet_blood', (0.40, 0.004, 0.012), .12)
APRON_W = mat('apron_white', (0.66, 0.61, 0.52), .70, tex=18, bump=0.34)
APRON_B = mat('apron_black', (0.010, 0.009, 0.015), .66, tex=18, bump=0.34)
WHITE  = mat('white', (0.78, 0.76, 0.70), .4)
GOLD   = mat('gold_aged', (0.70, 0.44, 0.095), .34, .85, tex=26, bump=0.22)
SILVER = mat('silver', (0.68, 0.71, 0.76), .3, .9)
IRON   = mat('cage_iron', (0.05, 0.05, 0.065), .42, .75, tex=20, bump=0.25)
IRON_D = mat('cage_iron_dark', (0.025, 0.025, 0.035), .5, .6)
SHOE   = mat('shoe_black', (0.02, 0.018, 0.025), .32)
EYE_DIM = mat('eye_icy_dim', (0.10, 0.32, 0.62), .16, emit=(0.10, 0.38, 0.80), emit_s=0.45)
EYE_CYAN = mat('eye_cyan_glow', (0.04, 0.42, 0.52), .15, emit=(0.06, 0.80, 0.90), emit_s=1.15)
PUPIL  = mat('pupil', (0.004, 0.01, 0.02), .2)
MOUTH  = mat('mouth_somber', (0.07, 0.008, 0.012), .5)
TEAR   = mat('tear_streak', (0.08, 0.26, 0.38), .12, emit=(0.04, 0.30, 0.45), emit_s=0.30, alpha=0.62, bump=0)
MASCARA = mat('mascara_smudge', (0.012, 0.03, 0.05), .35, alpha=0.72, bump=0)
LIP    = mat('lip_muted_rose', (0.26, 0.055, 0.060), .42, tex=16, bump=0.08)
LACE   = mat('lace_pale', (0.72, 0.68, 0.60), .72, tex=30, bump=0.4)
UNDEREYE = mat('under_eye_shadow', (0.40, 0.27, 0.30), .68, alpha=0.38, bump=0)
CHEEK  = mat('cheek_faint', (0.52, 0.28, 0.24), .62, alpha=0.16, bump=0)
GLASS  = mat('mirror_glass_cracked', (0.09, 0.028, 0.055), .08, .55, emit=(0.22, 0.02, 0.04), emit_s=0.32, tex=8, bump=0.10)
GLASS2 = mat('mirror_glass_shard', (0.16, 0.07, 0.10), .06, .6, emit=(0.30, 0.04, 0.06), emit_s=0.28, bump=0)
CRACK  = mat('mirror_crack', (0.45, 0.48, 0.52), .25, emit=(0.3, 0.38, 0.45), emit_s=0.25)
SHADOW = mat('shadow_double', (0.004, 0.003, 0.012), .82, alpha=0.26, sheen=(.3, .1, .6), tex=7, bump=0.35)
SHADOW_EYE = mat('shadow_eye_cyan', (0.4, 1.0, 1.0), .15, emit=(0.1, 0.95, 1.0), emit_s=1.2, bump=0)
STOCK_W = mat('stocking_pale', (0.52, 0.54, 0.56), .65)

parts = []
def finish(o, bone, material, smooth=True):
    if material: o.data.materials.append(material)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    parts.append((o, bone)); return o

def sculpt(o, amp=0.006, freq=6.0):
    me = o.data
    for v in me.vertices:
        p = v.co
        n = math.sin(p.x*freq*3.1+1.7)*math.sin(p.y*freq*2.3)*math.sin(p.z*freq*2.7+0.6)
        d = Vector((p.x, p.y, 0))
        if d.length > 1e-5:
            d.normalize(); v.co = p + d*(n*amp)
    me.update()

def ellipsoid(name, loc, scale, material, bone, rot=(0, 0, 0), amp=0.004, seg=20, rings=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    sculpt(o, amp)
    return finish(o, bone, material)

def tube(name, p1, p2, r1, r2, material, bone, amp=0.003, verts=12):
    p1, p2 = Vector(p1), Vector(p2); d = p2-p1; L = d.length
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=L, location=(p1+p2)/2)
    o = bpy.context.object; o.name = name
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    sculpt(o, amp)
    return finish(o, bone, material)

def box(name, loc, scale, material, bone, rot=(0, 0, 0), bevel=True):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        bev = o.modifiers.new('bev', 'BEVEL'); bev.width = min(scale)*0.45; bev.segments = 2
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=bev.name)
    sculpt(o, 0.002)
    return finish(o, bone, material, smooth=bevel)

def raw_box(name, loc, scale, material, bone, rot=(0, 0, 0)):
    return box(name, loc, scale, material, bone, rot, bevel=False)

def torus(name, loc, major, minor, material, bone, rot=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_segments=28, minor_segments=8, major_radius=major,
                                     minor_radius=minor, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, bone, material)

def cone(name, loc, r, h, material, bone, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=9, radius1=r, radius2=0.003, depth=h, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; sculpt(o, 0.004)
    return finish(o, bone, material)

def prism_xz(name, outline, thick, material, bone, loc=(0, 0, 0)):
    n = len(outline); verts = []
    for (x, z) in outline: verts.append((x, -thick/2, z))
    for (x, z) in outline: verts.append((x, thick/2, z))
    faces = [tuple(range(n-1, -1, -1)), tuple(range(n, 2*n))]
    for i in range(n):
        j = (i+1) % n; faces.append((i, j, j+n, i+n))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); o.location = loc
    return finish(o, bone, material, smooth=False)

def heart(name, loc, size, material, bone, thick=0.026):
    pts = []
    for i in range(28):
        t = 2*math.pi*i/28
        x = 16*math.sin(t)**3
        y = 13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t)
        pts.append((x/32*size, (y+3)/32*size))
    return prism_xz(name, pts, thick, material, bone, loc=loc)

def half_lathe(name, profile, a0, a1, material, bone, scale_xy=(1, 0.82), fold=0.012,
               fold_freq=9, seg=16, hem_jag=0.0, loc=(0, 0, 0)):
    """Lathe over angle range a0..a1 (rad; x=cos, y=sin, front=-Y at -pi/2).
    profile = [(r,z),...] bottom->top. hem_jag: torn zigzag on bottom row."""
    verts = []; faces = []
    for j, (r, z) in enumerate(profile):
        for i in range(seg+1):
            a = a0 + (a1-a0)*i/seg
            rr = r + fold*math.sin(a*fold_freq + j*0.8)
            zz = z
            if j == 0 and hem_jag:
                zz = z + hem_jag*(0.5+0.5*math.sin(i*2.7+1.3)) + (0.05 if i % 3 == 0 else 0.0)
            verts.append((math.cos(a)*rr*scale_xy[0], math.sin(a)*rr*scale_xy[1], zz))
    for j in range(len(profile)-1):
        for i in range(seg):
            a = j*(seg+1)+i; b = a+1; c = a+seg+2; d = a+seg+1
            faces.append((a, b, c, d))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); o.location = loc
    sculpt(o, 0.004)
    return finish(o, bone, material)

def grid_panel(name, rows, material, bone):
    """rows: list of list of (x,y,z) points, top row first."""
    verts = []; faces = []
    for row in rows: verts.extend(row)
    w = len(rows[0])
    for j in range(len(rows)-1):
        for i in range(w-1):
            a = j*w+i; faces.append((a, a+1, a+w+1, a+w))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    return finish(o, bone, material)


def sweep(name, points, radii, material, bone, sides=8, flat=1.0, cap=True):
    """Smooth tapered tube along a point path (hair locks, brows, lashes,
    claws, fingers). flat<1 flattens the cross-section front-to-back."""
    pts = [Vector(p) for p in points]
    if isinstance(radii, (int, float)): radii = [radii]*len(pts)
    verts = []; faces = []
    for i, p in enumerate(pts):
        if i == 0: tan = pts[1]-pts[0]
        elif i == len(pts)-1: tan = pts[-1]-pts[-2]
        else: tan = pts[i+1]-pts[i-1]
        tan.normalize()
        ref = Vector((0, 1, 0)) if abs(tan.y) < 0.85 else Vector((1, 0, 0))
        n1 = tan.cross(ref); n1.normalize()
        n2 = tan.cross(n1); n2.normalize()
        for j in range(sides):
            a = 2*math.pi*j/sides
            off = n1*(math.cos(a)*radii[i]) + n2*(math.sin(a)*radii[i]*flat)
            verts.append(tuple(p+off))
    for i in range(len(pts)-1):
        for j in range(sides):
            a = i*sides+j; b = i*sides+(j+1) % sides
            faces.append((a, b, b+sides, a+sides))
    if cap:
        tip = tuple(pts[-1] + (pts[-1]-pts[-2]).normalized()*radii[-1]*1.6)
        verts.append(tip); ti = len(verts)-1; base = (len(pts)-1)*sides
        for j in range(sides):
            faces.append((base+j, base+(j+1) % sides, ti))
        verts.append(tuple(pts[0])); ci = len(verts)-1
        for j in range(sides):
            faces.append(((j+1) % sides, j, ci))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    return finish(o, bone, material)

def hair_lock(name, x0, y0, z0, length, mat_, bone, r=0.034, sway=0.05, phase=0.0,
              drift=0.03, curl=1.0):
    """One wavy tapered hair clump: 8-ring sweep, flattened, pointed tip.
    Replaces v1 segmented bamboo tubes."""
    pts = []; radii = []; n = 8
    for i in range(n):
        t = i/(n-1)
        pts.append((x0 + math.sin(t*5.4*curl+phase)*sway*t + drift*t*t*(1 if x0 >= 0 else -1),
                    y0 + math.cos(t*4.4*curl+phase*1.3)*0.022*t - 0.020*t*t,
                    z0 - length*t))
        radii.append(r*(1-t*0.78)*(0.66+0.34*math.sin(min(t*2.0, 1)*math.pi/2)))
    return sweep(name, pts, radii, mat_, bone, sides=9, flat=0.90)

def ribbon(name, points, width, material, bone, thick=0.006):
    """Flat wavy ribbon (bow tails, hem streamers, sash tails)."""
    pts = [Vector(p) for p in points]
    verts = []; faces = []
    for i, p in enumerate(pts):
        if i == 0: tan = pts[1]-pts[0]
        elif i == len(pts)-1: tan = pts[-1]-pts[-2]
        else: tan = pts[i+1]-pts[i-1]
        side = tan.cross(Vector((0, 1, 0)))
        if side.length < 1e-5: side = Vector((1, 0, 0))
        side.normalize()
        w = width*(1-0.35*i/(len(pts)-1))/2
        for dy in (-thick/2, thick/2):
            verts.append(tuple(p-side*w+Vector((0, dy, 0))))
            verts.append(tuple(p+side*w+Vector((0, dy, 0))))
    for i in range(len(pts)-1):
        a = i*4
        faces += [(a, a+1, a+5, a+4), (a+2, a+6, a+7, a+3),
                  (a, a+4, a+6, a+2), (a+1, a+3, a+7, a+5)]
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    return finish(o, bone, material)

def x_stitch(name, loc, size, material, bone, tilt=0.45):
    """Cross-stitch X (two thin bars) lying on a front-facing surface."""
    for k, rz in enumerate((0.7, -0.7)):
        raw_box(f'{name}_{k}', loc, (size, 0.004, size*0.15), material, bone, rot=(tilt, 0, rz))


HEAD_PROF = [
        (1.552, 0.020, -0.060, -0.016), (1.566, 0.048, -0.072,  0.000),
        (1.586, 0.068, -0.076,  0.030), (1.606, 0.080, -0.079,  0.050),
        (1.626, 0.089, -0.082,  0.064), (1.650, 0.098, -0.084,  0.076),
        (1.672, 0.103, -0.086,  0.084), (1.694, 0.104, -0.088,  0.088),
        (1.716, 0.100, -0.090,  0.090), (1.746, 0.095, -0.088,  0.090),
        (1.776, 0.086, -0.082,  0.086), (1.806, 0.072, -0.068,  0.078),
        (1.830, 0.048, -0.042,  0.062), (1.845, 0.015, -0.008,  0.036),
    ]
def head_prof_at(z):
    pr = HEAD_PROF
    if z <= pr[0][0]: return pr[0][1:]
    for i in range(len(pr)-1):
        if pr[i][0] <= z <= pr[i+1][0]:
            t = (z-pr[i][0])/(pr[i+1][0]-pr[i][0])
            return tuple(pr[i][j] + (pr[i+1][j]-pr[i][j])*t for j in (1, 2, 3))
    return pr[-1][1:]

def hair_cap(sx, material, bone):
    """Hair shell following the head profile with a shaped hairline edge:
    high at the forehead center (1.775), sweeping down at the temples,
    sideburns at 1.68, long at the back. Split blonde/black at x=0."""
    NA, NR = 26, 12; verts = []; faces = []
    a0, a1 = (math.pi/2, 3*math.pi/2) if sx < 0 else (-math.pi/2, math.pi/2)
    for j in range(NR+1):
        t = j/NR
        for i in range(NA+1):
            a = a0 + (a1-a0)*i/NA; ca, sa = math.cos(a), math.sin(a)
            front, back, side = max(0.0, -sa), max(0.0, sa), abs(ca)
            edge = 1.700 + 0.078*(front**1.5)*(1-0.55*side) - 0.105*(back**1.2) - 0.020*side
            z = edge + (1.854-edge)*(t**0.92)
            rx, fy, by = head_prof_at(min(z, 1.843))
            cy, ry = (fy+by)/2, (by-fy)/2
            off = 0.0135*(1-0.35*t) + 0.0035*math.sin(a*7+sx)*t
            x = (rx+off) * math.copysign(abs(ca)**0.82, ca)
            y = cy + (ry+off) * math.copysign(abs(sa)**0.88, sa)
            verts.append((x, y, z))
    for j in range(NR):
        for i in range(NA):
            a = j*(NA+1)+i; b = a+1
            faces.append((a, b, b+NA+1, a+NA+1) if sx > 0 else (b, a, a+NA+1, b+NA+1))
    me = bpy.data.meshes.new(f'hair_cap{sx}'); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(f'hair_cap{sx}', me); scene.collection.objects.link(o)
    return finish(o, bone, material)

def head_mesh():
    prof = HEAD_PROF
    # Catmull-Rom sample the profile for a smooth sculpt surface
    rings = []
    ext = [prof[0]] + prof + [prof[-1]]
    for i in range(len(prof) - 1):
        p0, p1, p2, p3 = ext[i], ext[i+1], ext[i+2], ext[i+3]
        for k in range(4):
            t = k / 4
            rings.append(tuple(0.5*((2*p1[j]) + (-p0[j]+p2[j])*t +
                (2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t*t +
                (-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t*t*t) for j in range(4)))
    rings.append(prof[-1])
    SEG = 40; verts = []; faces = []
    def gauss(x, z, cx, cz, sx, sz):
        return math.exp(-(((x-cx)/sx)**2 + ((z-cz)/sz)**2))
    for (z, rx, fy, by) in rings:
        cy, ry = (fy+by)/2, (by-fy)/2
        for i in range(SEG):
            a = 2*math.pi*i/SEG; ca, sa = math.cos(a), math.sin(a)
            # superellipse: flatter face plane + sides than a pure ellipse
            x = rx * math.copysign(abs(ca)**0.82, ca)
            y = cy + ry * math.copysign(abs(sa)**0.88, sa)
            if sa < -0.15:  # front of face only
                for sx in (-1, 1):
                    # cheekbone prominence, hollow beneath it
                    y -= 0.009 * gauss(x, z, sx*0.066, 1.648, 0.034, 0.030)
                    x += sx * 0.004 * gauss(x, z, sx*0.082, 1.652, 0.024, 0.028)
                    y -= 0.003 * gauss(x, z, sx*0.056, 1.616, 0.030, 0.022)  # soft round cheek
                    # eye socket: gentle recess so eyes sit IN, not on
                    y += 0.007 * gauss(x, z, sx*0.042, 1.690, 0.027, 0.022)
                    # jaw angle definition
                    x += sx * 0.0015 * gauss(x, z, sx*0.062, 1.588, 0.024, 0.026)
                y -= 0.004 * gauss(x, z, 0, 1.714, 0.070, 0.016)   # brow ridge
                y -= 0.004 * gauss(x, z, 0, 1.558, 0.026, 0.016)   # chin pad
                y += 0.003 * gauss(x, z, 0, 1.585, 0.030, 0.010)   # under-lip crease
            verts.append((x, y, z))
    for j in range(len(rings) - 1):
        for i in range(SEG):
            a = j*SEG+i; b = j*SEG+(i+1) % SEG
            faces.append((a, b, b+SEG, a+SEG))
    # bottom + top caps
    verts.append((0, -0.040, 1.540)); bi = len(verts)-1
    for i in range(SEG): faces.append(((i+1) % SEG, i, bi))
    top = (len(rings)-1)*SEG
    verts.append((0, 0.014, 1.847)); ti = len(verts)-1
    for i in range(SEG): faces.append((top+i, top+(i+1) % SEG, ti))
    me = bpy.data.meshes.new('head'); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new('head', me); scene.collection.objects.link(o)
    return finish(o, 'head', SKIN)

# ================= PHASE 1: BLOCKOUT — split-half proportions =================
# Legs: finer striped stockings (blue/pale -X, black/red +X), torn patches, Mary Janes
for side, sx, cols in (('R', -1, (BLUE, STOCK_W)), ('L', 1, (BLACK, RED_D))):
    hip = (sx*0.100, 0, 0.96); knee = (sx*0.125, -0.015, 0.54); ankle = (sx*0.140, -0.01 if sx < 0 else 0.03, 0.13)
    tube(f'thigh_skin_{side}', hip, (sx*0.115, -0.01, 0.74), 0.068, 0.054, SKIN, f'thigh.{side}')
    torus(f'stock_top_band_{side}', (sx*0.116, -0.01, 0.735), 0.054, 0.011, cols[0], f'thigh.{side}', scale=(1, 0.92, 1))
    for i in range(4):  # thigh stocking stripes
        t0, t1 = i/4, (i+1)/4
        p = lambda t: (sx*(0.115+0.01*t), -0.01-0.005*t, 0.73-0.19*t)
        tube(f'stock_thigh_{side}{i}', p(t0), p(t1), 0.054-0.006*t0, 0.054-0.006*t1, cols[i % 2], f'thigh.{side}')
    for i in range(9):  # finer shin stripes
        t0, t1 = i/9, (i+1)/9
        p = lambda t: (knee[0]+(ankle[0]-knee[0])*t, knee[1]+(ankle[1]-knee[1])*t, knee[2]+(ankle[2]-knee[2])*t)
        tube(f'stock_shin_{side}{i}', p(t0), p(t1), 0.047-0.013*t0, 0.047-0.013*t1, cols[(i+1) % 2], f'shin.{side}')
    # torn holes: skin showing through + frayed threads curling away
    ellipsoid(f'stock_tear_{side}', (sx*0.148, -0.042, 0.38), (0.024, 0.014, 0.038), SKIN, f'shin.{side}', seg=10, rings=7)
    ellipsoid(f'stock_tear2_{side}', (sx*0.132, -0.048, 0.24), (0.016, 0.010, 0.024), SKIN, f'shin.{side}', seg=10, rings=7)
    for k in range(3):
        sweep(f'stock_thread_{side}{k}',
              [(sx*0.16, -0.045, 0.40-k*0.03), (sx*0.185, -0.06, 0.35-k*0.03), (sx*0.195, -0.055, 0.29-k*0.03)],
              [0.0035, 0.0028, 0.0015], cols[1], f'shin.{side}', sides=5)
    # Mary Jane: tapered toe, heel, strap with framed buckle, small bow
    fy = ankle[1]
    ellipsoid(f'shoe_{side}', (sx*0.140, fy-0.050, 0.055), (0.054, 0.108, 0.046), SHOE, f'foot.{side}')
    ellipsoid(f'shoe_toe_{side}', (sx*0.140, fy-0.148, 0.042), (0.046, 0.048, 0.034), SHOE, f'foot.{side}')
    box(f'shoe_sole_{side}', (sx*0.140, fy-0.065, 0.013), (0.056, 0.125, 0.013), IRON_D, f'foot.{side}')
    box(f'shoe_heel_{side}', (sx*0.140, fy+0.032, 0.026), (0.042, 0.032, 0.026), SHOE, f'foot.{side}')
    torus(f'shoe_strap_{side}', (sx*0.140, fy-0.028, 0.102), 0.049, 0.009, SHOE, f'foot.{side}', scale=(1, 0.8, 1))
    for k, (dy, dz, sy_, sz_) in enumerate([(0, 0.016, 0.026, 0.006), (0, -0.016, 0.026, 0.006),
                                            (-0.013, 0, 0.006, 0.016), (0.013, 0, 0.006, 0.016)]):
        raw_box(f'shoe_buckle_{side}{k}', (sx*0.192, fy-0.028+dy, 0.102+dz), (0.007, sy_, sz_), GOLD, f'foot.{side}')
    for w in (-1, 1):
        ellipsoid(f'shoe_bow_{side}{w}', (sx*0.140+w*0.022, fy-0.105, 0.082), (0.024, 0.012, 0.014),
                   RED_D if sx > 0 else BLACK, f'foot.{side}', rot=(0, w*0.3, w*0.7), seg=10, rings=7)

# Skirt: torn split halves, deeper folds, black side longer/more ragged (concept)
half_lathe('skirt_blue', [(0.50, 0.48), (0.485, 0.60), (0.43, 0.74), (0.345, 0.90), (0.24, 1.04), (0.205, 1.10)],
           math.pi/2, 3*math.pi/2, BLUE, 'skirt', fold=0.026, fold_freq=11, hem_jag=0.15, seg=22)
half_lathe('skirt_black', [(0.52, 0.38), (0.50, 0.52), (0.445, 0.70), (0.35, 0.88), (0.24, 1.04), (0.205, 1.10)],
           -math.pi/2, math.pi/2, BLACK, 'skirt', fold=0.026, fold_freq=11, hem_jag=0.19, seg=22)
half_lathe('underskirt_red', [(0.44, 0.42), (0.41, 0.56), (0.35, 0.74), (0.27, 0.92)],
           -math.pi/2, math.pi/2, RED_D, 'skirt', fold=0.028, fold_freq=12, hem_jag=0.14, seg=20)
half_lathe('underskirt_pale', [(0.42, 0.52), (0.385, 0.66), (0.32, 0.84)],
           math.pi/2, 3*math.pi/2, LACE, 'skirt', fold=0.028, fold_freq=12, hem_jag=0.11, seg=20)
# fold shadow ridges running down the skirt surface (alternating dark seams)
for i in range(14):
    a = -2.9 + i*0.42
    if abs(a + math.pi/2) < 0.25: continue  # keep center front for apron/stitches
    pts = []
    for (r, z) in [(0.225, 1.06), (0.32, 0.88), (0.41, 0.68), (0.465, 0.50)]:
        rr = r + 0.020*math.sin(a*11)
        pts.append((math.cos(a)*rr, math.sin(a)*rr*0.82, z))
    sweep(f'skirt_fold{i}', pts, [0.004, 0.006, 0.0075, 0.008],
          BLUE_D if math.cos(a) < 0 else APRON_B, 'skirt', sides=5, flat=0.5)
for i in range(9):  # torn hem streamers as flat ribbons
    a = random.uniform(-2.7, 1.0)
    x, y = math.cos(a)*0.45, math.sin(a)*0.37
    ln = random.uniform(0.10, 0.22)
    ribbon(f'hem_ribbon{i}', [(x, y, 0.54), (x*1.03, y*1.03, 0.54-ln*0.55),
           (x*1.06+random.uniform(-0.02, 0.02), y*1.05, 0.54-ln)],
           0.045, RED_D if x > 0 else BLUE_D, 'skirt')
for i in range(8):  # center-seam cross-stitches down skirt front
    z = 1.02 - i*0.062; r = 0.24 + (1.06-z)*0.44
    x_stitch(f'skirt_stitch{i}', (0, -r*0.84-0.014, z), 0.016, RED, 'skirt')

# Bodice: shaped waist/bust (not a barrel), split halves, lace neckline
half_lathe('bodice_blue', [(0.205, 1.06), (0.185, 1.16), (0.195, 1.28), (0.215, 1.38), (0.195, 1.45)],
           math.pi/2, 3*math.pi/2, BLUE, 'chest', fold=0.008, fold_freq=9, seg=18, scale_xy=(1, 0.78))
half_lathe('bodice_black', [(0.205, 1.06), (0.185, 1.16), (0.195, 1.28), (0.215, 1.38), (0.195, 1.45)],
           -math.pi/2, math.pi/2, BLACK, 'chest', fold=0.008, fold_freq=9, seg=18, scale_xy=(1, 0.78))
# vertical princess seams
for sx, m in ((-1, BLUE_D), (1, APRON_B)):
    sweep(f'bodice_seam{sx}', [(sx*0.105, -0.148, 1.08), (sx*0.10, -0.142, 1.22),
          (sx*0.115, -0.150, 1.36), (sx*0.10, -0.135, 1.44)],
          [0.0038]*4, m, 'chest', sides=5, flat=0.5)
torus('waist_sash', (0, 0, 1.075), 0.20, 0.016, APRON_W, 'hips', scale=(1, 0.80, 1))
torus('waist_sash_red', (0, 0, 1.045), 0.205, 0.008, RED_D, 'hips', scale=(1, 0.80, 1))
for s_, m in ((-1, APRON_W), (1, APRON_B)):  # sash bow at back, ribbon tails
    ellipsoid(f'sash_bow{s_}', (s_*0.105, 0.185, 1.09), (0.10, 0.032, 0.052), m, 'hips', rot=(0, 0, s_*0.35))
    ribbon(f'sash_tail{s_}', [(s_*0.05, 0.20, 1.06), (s_*0.09, 0.235, 0.92), (s_*0.07, 0.25, 0.78)],
           0.07, m, 'hips')
ellipsoid('sash_knot', (0, 0.185, 1.09), (0.038, 0.032, 0.038), RED_D, 'hips')
for i in range(6):  # bodice center cross-stitches
    x_stitch(f'bodice_stitch{i}', (0, -0.172+0.004*abs(i-2.5), 1.40-i*0.058), 0.0135, RED, 'chest', tilt=0.1)
heart('brooch_heart', (0, -0.185, 1.435), 0.062, RED, 'chest', thick=0.018)
ellipsoid('chest_cap_blue', (-0.085, 0, 1.448), (0.10, 0.11, 0.034), BLUE, 'chest')
ellipsoid('chest_cap_black', (0.085, 0, 1.448), (0.10, 0.11, 0.034), BLACK, 'chest')
for _sx, _m in ((-1, BLUE), (1, BLACK)):  # shoulder slope into the puff
    ellipsoid(f'shoulder_slope{_sx}', (_sx*0.138, 0.002, 1.426), (0.072, 0.064, 0.028), _m, 'chest',
              rot=(0, 0, -_sx*0.44))
ellipsoid('neckline_skin', (0, -0.032, 1.462), (0.050, 0.062, 0.030), SKIN, 'chest')

# Apron: folded grid panels (9 cols), torn hem, edge stitching, hearts
def apron_rows(x0, x1, jag):
    rows = []
    spec = [(1.07, 0.185, -0.175), (0.98, 0.225, -0.225), (0.88, 0.27, -0.285),
            (0.78, 0.31, -0.345), (0.69, 0.34, -0.39), (0.63, 0.355, -0.42)]
    for ri, (z, hw, y) in enumerate(spec):
        row = []
        for i in range(9):
            t = i/8; x = (x0 + (x1-x0)*t) * (hw/0.355)
            zz = z + (jag[i] if ri == len(spec)-1 else 0)
            fold_y = -0.020*math.sin(t*math.pi*3 + (0 if x0 < 0 else 1.2)) * (0.3+0.7*ri/5)
            row.append((x, y + fold_y - 0.015*math.sin(t*math.pi), zz))
        rows.append(row)
    return rows
grid_panel('apron_white', apron_rows(-0.355, 0.0, [0.12, 0.03, 0.15, 0.05, 0.10, 0.02, 0.13, 0.04, 0.0]), APRON_W, 'apron')
grid_panel('apron_black', apron_rows(0.0, 0.355, [0.0, 0.06, 0.16, 0.03, 0.11, 0.05, 0.17, 0.04, 0.13]), APRON_B, 'apron')
# apron bib top edge + waist ties
heart('apron_bleeding_heart', (0.155, -0.365, 0.88), 0.165, BLOOD, 'apron', thick=0.020)
for i, (dx, ln) in enumerate([(-0.05, 0.15), (-0.015, 0.24), (0.03, 0.19), (0.06, 0.10)]):
    sweep(f'apron_drip{i}', [(0.155+dx, -0.395, 0.815), (0.155+dx*1.1, -0.415, 0.815-ln*0.6),
          (0.155+dx*1.15, -0.425, 0.815-ln)], [0.010, 0.0075, 0.011], BLOOD, 'apron', sides=6, flat=0.55)
# outline heart on white half: tube following heart curve (not filled)
hpts = []
for i in range(25):
    t = 2*math.pi*i/24
    hx = 16*math.sin(t)**3; hy = 13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t)
    hpts.append((-0.165+hx/32*0.115, -0.375-0.01*abs(hx)/16, 0.865+(hy+3)/32*0.115))
sweep('apron_outline_heart', hpts, [0.0045]*len(hpts), BLACK, 'apron', sides=5)
for i in range(7):  # apron center cross-stitches
    x_stitch(f'apron_stitch{i}', (0, -0.215-i*0.030, 1.04-i*0.058), 0.015, RED, 'apron')
for side_x, m in ((-1, BLUE_D), (1, RED)):  # dashed stitching along apron side edges
    for i in range(6):
        t = i/5
        raw_box(f'apron_edge_stitch{side_x}_{i}',
                (side_x*(0.175+0.155*t), -0.20-0.20*t, 1.05-0.38*t),
                (0.020, 0.005, 0.006), m, 'apron', rot=(0.5, 0, side_x*0.5))
for i in range(7):  # grime / blood specks on white apron
    ellipsoid(f'apron_speck{i}', (random.uniform(-0.29, -0.04), -0.32-random.uniform(0, 0.07),
              random.uniform(0.70, 0.97)), (0.013, 0.005, 0.013), BLOOD if i % 2 else BLUE_D, 'apron', seg=8, rings=6)
# torn hole in black apron with frayed edge threads
ellipsoid('apron_hole', (0.26, -0.40, 0.72), (0.035, 0.010, 0.045), BLACK, 'apron', seg=10, rings=7)
for k in range(3):
    sweep(f'apron_fray{k}', [(0.24+k*0.02, -0.415, 0.70), (0.235+k*0.022, -0.43, 0.64), (0.24+k*0.02, -0.425, 0.59)],
          [0.003, 0.0024, 0.0012], APRON_B, 'apron', sides=5)

# Arms: gathered puff sleeves split colors; R (-X) raised holding mirror, L clutching apron
ARMS = {
 'R': dict(sx=-1, sleeve=BLUE, sleeve_d=BLUE, cuff=LACE, sh=(-0.225, 0, 1.40), el=(-0.42, -0.05, 1.13), wr=(-0.405, -0.17, 1.32)),
 'L': dict(sx=1, sleeve=BLACK, sleeve_d=BLACK, cuff=RED_D, sh=(0.225, 0, 1.40), el=(0.39, -0.03, 1.11), wr=(0.28, -0.19, 0.93)),
}
for side, A in ARMS.items():
    ellipsoid(f'puff_sleeve_{side}', (A['sx']*0.240, 0, 1.398), (0.066, 0.062, 0.082), A['sleeve'], f'upper_arm.{side}')
    tube(f'upper_arm_{side}', A['sh'], A['el'], 0.048, 0.037, A['sleeve'], f'upper_arm.{side}')
    torus(f'sleeve_cuff_{side}', (A['el'][0], A['el'][1], A['el'][2]+0.03), 0.047, 0.012, A['cuff'],
          f'upper_arm.{side}', rot=(0.3, A['sx']*0.5, 0))
    for k in range(7):  # lace scallops on cuff
        a = k/7*2*math.pi
        ellipsoid(f'cuff_lace_{side}{k}', (A['el'][0]+math.cos(a)*0.052, A['el'][1]+math.sin(a)*0.045,
                  A['el'][2]+0.015), (0.014, 0.011, 0.013), A['cuff'], f'upper_arm.{side}', seg=8, rings=6)
    tube(f'forearm_{side}', A['el'], A['wr'], 0.035, 0.027, SKIN, f'forearm.{side}')
    ellipsoid(f'wrist_{side}', A['wr'], (0.030, 0.028, 0.032), SKIN, f'hand.{side}', seg=10, rings=7)
    ellipsoid(f'hand_{side}', (A['wr'][0], A['wr'][1]-0.018, A['wr'][2]-0.025), (0.034, 0.036, 0.050), SKIN, f'hand.{side}')
    for i in range(4):  # curled clutching fingers (swept, knuckled)
        fx = A['wr'][0] - 0.024 + i*0.016
        sweep(f'finger_{side}{i}',
              [(fx, A['wr'][1]-0.040, A['wr'][2]-0.050), (fx, A['wr'][1]-0.062, A['wr'][2]-0.082),
               (fx, A['wr'][1]-0.052, A['wr'][2]-0.108)],
              [0.0085, 0.008, 0.006], SKIN, f'hand.{side}', sides=6)
    sweep(f'thumb_{side}',
          [(A['wr'][0]-A['sx']*0.032, A['wr'][1]-0.025, A['wr'][2]-0.030),
           (A['wr'][0]-A['sx']*0.042, A['wr'][1]-0.052, A['wr'][2]-0.058),
           (A['wr'][0]-A['sx']*0.036, A['wr'][1]-0.062, A['wr'][2]-0.082)],
          [0.0095, 0.0085, 0.0065], SKIN, f'hand.{side}', sides=6)

# ================= PHASE 2: DETAIL — mirror, choker, hair, bows =================
# Cracked hand mirror in right hand: double gold frame, beading, shard facets
MC = (-0.445, -0.20, 1.60)  # mirror center
tube('mirror_handle', (-0.405, -0.18, 1.26), (-0.452, -0.20, 1.44), 0.019, 0.015, GOLD, 'mirror')
for k in range(4):  # wrapped grip rings
    t = k/3
    torus(f'mirror_grip{k}', (-0.415-0.03*t, -0.185-0.012*t, 1.30+0.10*t), 0.020, 0.006,
          RED_D if k % 2 else BLACK, 'mirror', rot=(0.25, 0.15, 0))
ellipsoid('mirror_pommel', (-0.40, -0.18, 1.235), (0.028, 0.028, 0.033), RED, 'mirror')
torus('mirror_frame', MC, 0.155, 0.021, GOLD, 'mirror', rot=(math.radians(90), 0, 0), scale=(0.82, 1, 1.18))
torus('mirror_frame_inner', (MC[0], MC[1]-0.010, MC[2]), 0.138, 0.008, RED_D, 'mirror',
      rot=(math.radians(90), 0, 0), scale=(0.82, 1, 1.18))
ellipsoid('mirror_glass', (MC[0], MC[1]+0.008, MC[2]), (0.116, 0.013, 0.166), GLASS, 'mirror')
for i in range(16):  # beaded frame ornament
    a = i/16*2*math.pi
    ellipsoid(f'mirror_bead{i}', (MC[0]+math.cos(a)*0.130, MC[1]-0.016, MC[2]+math.sin(a)*0.184),
              (0.013, 0.011, 0.013), GOLD, 'mirror', seg=8, rings=6)
for s_ in (-1, 1):  # crest scrolls
    torus(f'mirror_scroll{s_}', (MC[0]+s_*0.045, MC[1]-0.012, MC[2]+0.205), 0.026, 0.008, GOLD,
          'mirror', rot=(math.radians(90), 0, s_*0.5))
ellipsoid('mirror_crest', (MC[0], MC[1]-0.01, MC[2]+0.218), (0.027, 0.018, 0.034), GOLD, 'mirror')
heart('mirror_crest_heart', (MC[0], MC[1]-0.026, MC[2]+0.218), 0.046, RED, 'mirror', thick=0.014)
# shard facets on the glass (flat triangles, alternating sheen)
for i, (dx, dz, sz, rz) in enumerate([(-0.05, 0.07, 0.055, 0.4), (0.045, -0.06, 0.06, -0.7),
                                      (-0.03, -0.10, 0.045, 1.2), (0.06, 0.09, 0.04, 2.0)]):
    prism_xz(f'mirror_shard{i}', [(0, sz), (sz*0.8, -sz*0.7), (-sz*0.8, -sz*0.7)], 0.004,
             GLASS2, 'mirror', loc=(MC[0]+dx, MC[1]-0.012, MC[2]+dz))
# crack web: branched radial + two rings, blood impact, faint ghost eye in glass
crack_c = (MC[0]+0.02, MC[1]-0.018, MC[2]+0.03)
for i in range(7):
    a = i/7*2*math.pi + 0.4 + (0.18 if i % 2 else -0.1)
    mid = (crack_c[0]+math.cos(a)*0.045, crack_c[1], crack_c[2]+math.sin(a)*0.062)
    end = (crack_c[0]+math.cos(a)*(0.075+0.010*i), crack_c[1], crack_c[2]+math.sin(a)*(0.105+0.012*i))
    sweep(f'crack_rad{i}', [crack_c, mid, end], [0.0030, 0.0022, 0.0012], CRACK, 'mirror', sides=5)
    ba = a + 0.55  # branch crack
    sweep(f'crack_branch{i}', [mid, (mid[0]+math.cos(ba)*0.035, crack_c[1], mid[2]+math.sin(ba)*0.048)],
          [0.0018, 0.0009], CRACK, 'mirror', sides=5)
for ring_r in (0.038, 0.068):
    for i in range(5):
        a0, a1 = i/5*2*math.pi+0.3, (i+0.75)/5*2*math.pi+0.3
        sweep(f'crack_ring{ring_r}_{i}',
              [(crack_c[0]+math.cos(a0)*ring_r, crack_c[1], crack_c[2]+math.sin(a0)*ring_r*1.4),
               (crack_c[0]+math.cos((a0+a1)/2)*ring_r*1.06, crack_c[1], crack_c[2]+math.sin((a0+a1)/2)*ring_r*1.48),
               (crack_c[0]+math.cos(a1)*ring_r, crack_c[1], crack_c[2]+math.sin(a1)*ring_r*1.4)],
              [0.0022]*3, CRACK, 'mirror', sides=5)
ellipsoid('crack_impact', crack_c, (0.013, 0.006, 0.013), BLOOD, 'mirror', seg=8, rings=6)
sweep('mirror_blood_smear', [(crack_c[0], crack_c[1]-0.002, crack_c[2]-0.01),
      (crack_c[0]+0.012, crack_c[1]-0.002, crack_c[2]-0.07), (crack_c[0]+0.02, crack_c[1]-0.002, crack_c[2]-0.12)],
      [0.009, 0.006, 0.008], BLOOD, 'mirror', sides=6, flat=0.4)
ellipsoid('mirror_ghost_eye', (MC[0]-0.045, MC[1]-0.016, MC[2]+0.085), (0.011, 0.005, 0.008), EYE_CYAN, 'mirror', seg=8, rings=6)

# Neck, key choker (v3: slimmer neck with visible length below the chin)
tube('neck', (0, -0.004, 1.435), (0, -0.014, 1.575), 0.037, 0.032, SKIN, 'head')
ellipsoid('throat', (0, -0.030, 1.520), (0.028, 0.026, 0.042), SKIN, 'head')
torus('choker', (0, -0.010, 1.492), 0.041, 0.0085, BLACK, 'head', scale=(1, 0.92, 1))
torus('key_ring', (0, -0.082, 1.478), 0.016, 0.0045, GOLD, 'head', rot=(math.radians(90), 0, 0))
tube('key_stem', (0, -0.086, 1.464), (0, -0.150, 1.388), 0.0055, 0.0055, GOLD, 'head')
raw_box('key_tooth1', (0.013, -0.150, 1.410), (0.013, 0.005, 0.007), GOLD, 'head')
raw_box('key_tooth2', (0.010, -0.150, 1.393), (0.010, 0.005, 0.007), GOLD, 'head')
heart('choker_heart', (0, -0.058, 1.496), 0.032, RED, 'head', thick=0.011)

# Hair v3: caps follow the new crown; swept fringe locks lie ALONG the
# hairline (no headband band); rounder, closer locks frame cheeks/ears.
hair_cap(-1, BLONDE, 'hair_blonde')
hair_cap(1, HAIR_B, 'hair_black')
ellipsoid('hair_back_blonde', (-0.068, 0.100, 1.40), (0.100, 0.072, 0.33), BLONDE_D, 'hair_blonde')
ellipsoid('hair_back_black', (0.068, 0.100, 1.38), (0.100, 0.072, 0.35), HAIR_B, 'hair_black')
sweep('hair_part', [(0, -0.068, 1.800), (0, -0.020, 1.850), (0, 0.052, 1.842)],
      [0.0045, 0.0055, 0.0045], HAIR_B, 'hair_black', sides=5, flat=0.5)
for sx, mats, bone in ((-1, (BLONDE, BLONDE_L, BLONDE_D), 'hair_blonde'),
                       (1, (HAIR_B, HAIR_B2, HAIR_B), 'hair_black')):
    # two fine hairline wisps lying flat along the cap edge (temple sweep)
    for k in range(2):
        sweep(f'fringe{sx}_{k}',
              [(sx*(0.020+0.016*k), -0.084+0.004*k, 1.766-0.008*k),
               (sx*(0.058+0.014*k), -0.082+0.005*k, 1.742-0.010*k),
               (sx*(0.088+0.008*k), -0.068+0.007*k, 1.708-0.010*k)],
              [0.0055, 0.0065, 0.004], mats[(k+1) % 3], bone, sides=7, flat=0.55)
    # clumps: front frame just outside the cheek, side, back (closer in,
    # gentler wave than v2's flat ribbons)
    clumps = [
        (0.112, -0.056, 1.710, 0.50, 0.019, 0.046, 0.0),
        (0.122, -0.034, 1.728, 0.64, 0.022, 0.054, 1.3),
        (0.132, -0.002, 1.740, 0.74, 0.024, 0.058, 2.6),
        (0.130, 0.038, 1.736, 0.70, 0.022, 0.050, 4.0),
        (0.120, 0.078, 1.724, 0.80, 0.024, 0.044, 5.2),
        (0.096, 0.110, 1.708, 0.76, 0.022, 0.040, 0.7),
        (0.106, -0.062, 1.694, 0.36, 0.014, 0.048, 3.1),
        (0.140, 0.020, 1.720, 0.58, 0.018, 0.060, 1.9),
        (0.100, -0.070, 1.694, 0.32, 0.012, 0.040, 4.4),
        (0.105, -0.020, 1.684, 0.30, 0.012, 0.034, 2.2),
        (0.126, -0.048, 1.716, 0.56, 0.016, 0.052, 5.8),
        (0.108, 0.058, 1.712, 0.66, 0.018, 0.042, 1.7),
    ]
    for i, (x, y, z, ln, r, sway, ph) in enumerate(clumps):
        hair_lock(f'lock{sx}_{i}', sx*(x-0.008), y+0.006, z+0.045, (ln+0.045)*(1.04 if sx > 0 else 1.0), mats[i % 3], bone,
                  r=r*1.45, sway=sway*1.25, phase=ph + (0.9 if sx > 0 else 0), drift=0.020, curl=1.0)
# Bows: pinched torus loops + knot + ribbon tails. Black on blonde, red on black.
for sx, m, knot_m, bone in ((-1, BLACK, RED_D, 'hair_blonde'), (1, RED, BLACK, 'hair_black')):
    bx, by, bz = sx*0.082, -0.022, 1.838
    for w in (-1, 1):
        ellipsoid(f'bow_loop{sx}_{w}', (bx+w*0.032, by, bz+0.004), (0.036, 0.013, 0.019),
                  m, bone, rot=(0.15, w*0.35, w*0.85), seg=12, rings=8)
    box(f'bow_knot{sx}', (bx, by-0.006, bz), (0.014, 0.014, 0.016), knot_m, bone)
    ribbon(f'bow_tail{sx}a', [(bx-0.012, by+0.012, bz-0.028), (bx-0.028, by+0.032, bz-0.11),
           (bx-0.020, by+0.045, bz-0.185)], 0.020, m, bone)
    ribbon(f'bow_tail{sx}b', [(bx+0.015, by+0.012, bz-0.028), (bx+0.033, by+0.030, bz-0.095),
           (bx+0.045, by+0.042, bz-0.155)], 0.018, m, bone)

# ================= PHASE 3: SOMBER FACE v3 (defined, NOT smiley) =================
# Natural proportions on the shaped head mesh: almond eyes seated in sockets
# (wider than tall, same size/height both sides), defined nose, cheekbones,
# jaw, downturned lips. Cyan eye = iris colour/glow only, NOT a bigger eye.
head_mesh()
# nose: narrow bridge from between the brows, defined tip, alae, nostrils
sweep('nose_bridge', [(0, -0.083, 1.702), (0, -0.087, 1.676), (0, -0.092, 1.656)],
      [0.0048, 0.0058, 0.0070], SKIN, 'head', sides=8, flat=0.82)
ellipsoid('nose_tip', (0, -0.091, 1.650), (0.009, 0.0085, 0.008), SKIN, 'head', seg=12, rings=9)
ellipsoid('nose_base', (0, -0.086, 1.637), (0.016, 0.009, 0.0075), SKIN, 'head', seg=12, rings=8)
for sx in (-1, 1):
    ellipsoid(f'ala{sx}', (sx*0.0135, -0.085, 1.640), (0.0078, 0.007, 0.0065), SKIN_D, 'head', seg=10, rings=7)
    ellipsoid(f'nostril{sx}', (sx*0.0075, -0.089, 1.634), (0.0036, 0.0032, 0.0028), MOUTH, 'head', seg=8, rings=6)
    sweep(f'nasolabial{sx}', [(sx*0.020, -0.080, 1.636), (sx*0.027, -0.076, 1.618), (sx*0.029, -0.074, 1.604)],
          [0.0022, 0.0026, 0.0022], SKIN_D, 'head', sides=5, flat=0.5)
    # ear: outer shell + inner shadow + lobe, level with eyes/nose
    ellipsoid(f'ear{sx}', (sx*0.094, -0.002, 1.674), (0.013, 0.020, 0.029), SKIN, 'head',
              rot=(0.08, sx*0.22, sx*0.06))
    ellipsoid(f'ear_inner{sx}', (sx*0.103, -0.004, 1.678), (0.006, 0.011, 0.017), SKIN_D, 'head',
              rot=(0.08, sx*0.22, sx*0.06), seg=10, rings=7)
    ellipsoid(f'ear_lobe{sx}', (sx*0.094, -0.004, 1.644), (0.010, 0.013, 0.011), SKIN, 'head', seg=10, rings=7)
    # cheek: faint wash ON the cheekbone + soft hollow below (no doll balls)
    ellipsoid(f'cheek_blush{sx}', (sx*0.060, -0.073, 1.646), (0.023, 0.007, 0.014), CHEEK, 'head',
              rot=(0, -sx*0.55, sx*0.15), seg=10, rings=7)
    # --- eye: socket shadow, almond white, iris/pupil/highlight, lids, lashes
    ellipsoid(f'eye_socket{sx}', (sx*0.044, -0.079, 1.690), (0.029, 0.010, 0.0175), SKIN_D, 'head',
              rot=(0, -sx*0.18, 0))
    ellipsoid(f'eye_white{sx}', (sx*0.044, -0.083, 1.688), (0.025, 0.0105, 0.0135), WHITE, 'head',
              rot=(0, -sx*0.18, 0))
    iris_m = EYE_CYAN if sx > 0 else EYE_DIM
    ellipsoid(f'iris{sx}', (sx*0.044, -0.091, 1.687), (0.012, 0.0055, 0.012), iris_m, 'head', seg=14, rings=10)
    ellipsoid(f'pupil{sx}', (sx*0.044, -0.095, 1.687), (0.0056, 0.004, 0.0056), PUPIL, 'head', seg=10, rings=7)
    ellipsoid(f'eye_highlight{sx}', (sx*0.0385, -0.0935, 1.6935), (0.0026, 0.0018, 0.0026), WHITE, 'head', seg=8, rings=6)
    ellipsoid(f'eye_highlight2{sx}', (sx*0.046, -0.0925, 1.685), (0.0016, 0.0012, 0.0016), WHITE, 'head', seg=8, rings=6)
    # heavy upper lid shell over the top of the eye (half-lidded, somber)
    ellipsoid(f'eyelid{sx}', (sx*0.044, -0.084, 1.698), (0.027, 0.011, 0.0115), SKIN_D, 'head',
              rot=(0.35, -sx*0.18, -sx*0.10))
    sweep(f'lid_crease{sx}',
          [(sx*0.022, -0.084, 1.701), (sx*0.042, -0.087, 1.704), (sx*0.062, -0.080, 1.700)],
          [0.0018, 0.0022, 0.0018], SKIN_D, 'head', sides=5)
    # lash line on the lid margin + short fanned lashes (outer longer)
    sweep(f'lash_line{sx}',
          [(sx*0.021, -0.085, 1.691), (sx*0.042, -0.089, 1.695), (sx*0.063, -0.082, 1.691)],
          [0.0028, 0.0034, 0.0026], BLACK, 'head', sides=5)
    for k in range(5):
        t = k/4; lx = sx*(0.028+0.032*t)
        sweep(f'lash{sx}_{k}',
              [(lx, -0.088+0.006*t, 1.694-0.003*t),
               (lx+sx*0.004, -0.093+0.006*t, 1.702+0.003*t)],
              [0.0020, 0.0009], BLACK, 'head', sides=5)
    # lower lid margin + soft under-eye shadow (haunted, not cute)
    sweep(f'lower_lid{sx}',
          [(sx*0.024, -0.083, 1.681), (sx*0.042, -0.086, 1.6785), (sx*0.060, -0.079, 1.681)],
          [0.0020]*3, MASCARA, 'head', sides=5)
    # somber brow: inner end raised, gentle arch, outer tail droops; sits
    # just above the lid, following the brow ridge curve
    sweep(f'brow{sx}',
          [(sx*0.015, -0.086, 1.718), (sx*0.038, -0.088, 1.721),
           (sx*0.058, -0.084, 1.717), (sx*0.072, -0.077, 1.709)],
          [0.0042, 0.0050, 0.0042, 0.0022], BROW_L if sx < 0 else BROW, 'head', sides=6, flat=0.55)
# cyan flare = soft glow disc behind the eye (eye_flare bone scales it)
GLOW = mat('eye_flare_glow', (0.05, 0.55, 0.65), .2, emit=(0.06, 0.85, 0.95), emit_s=1.0, alpha=0.22, bump=0)
ellipsoid('eye_flare_glow', (0.042, -0.081, 1.689), (0.024, 0.004, 0.015), GLOW, 'eye_flare', seg=14, rings=10)
# mascara smudge + tear streaks hugging the cheek surface
ellipsoid('tear_drop', (0.052, -0.080, 1.668), (0.005, 0.004, 0.0075), TEAR, 'head', seg=10, rings=8)
# lips: defined cupid bow + fuller lower lip, corners DOWN — not a smile
for sx in (-1, 1):
    ellipsoid(f'upper_lip{sx}', (sx*0.0125, -0.079, 1.6075), (0.015, 0.007, 0.0044), LIP, 'head',
              rot=(0, -sx*0.15, -sx*0.30), seg=12, rings=8)
    sweep(f'mouth_corner{sx}', [(sx*0.024, -0.076, 1.602), (sx*0.029, -0.072, 1.596)],
          [0.0024, 0.0014], MOUTH, 'head', sides=5)
ellipsoid('lower_lip', (0, -0.078, 1.5965), (0.0155, 0.007, 0.0062), LIP, 'head', seg=12, rings=8)
ellipsoid('lip_highlight', (0, -0.084, 1.594), (0.007, 0.003, 0.0028), LIP, 'head', seg=8, rings=6)
sweep('mouth_line', [(-0.026, -0.074, 1.599), (-0.012, -0.080, 1.6035), (0, -0.081, 1.6045),
      (0.012, -0.080, 1.6035), (0.026, -0.074, 1.599)], [0.0024]*5, MOUTH, 'head', sides=5)
sweep('philtrum', [(0, -0.083, 1.630), (0, -0.081, 1.616)], [0.0018, 0.0022], SKIN_D, 'head', sides=5, flat=0.5)

# Shadow double behind (+Y, offset +X), taller, translucent; toggle = shadow bone scale.
# Subtler than v1: lower alpha, almond slit eyes, faint asymmetric grin only.
SX, SY = 0.34, 0.60
half_lathe('shadow_dress', [(0.40, 0.28), (0.33, 0.72), (0.235, 1.12), (0.20, 1.42), (0.155, 1.60)],
           -math.pi, math.pi, SHADOW, 'shadow', scale_xy=(1, 0.8), fold=0.024, fold_freq=8, seg=20,
           hem_jag=0.18, loc=(SX, SY, 0))
ellipsoid('shadow_hair', (SX, SY+0.04, 1.76), (0.155, 0.115, 0.34), SHADOW, 'shadow')
for i in range(8):  # long shadow hair locks
    a = -1.05 + i*0.30
    hair_lock(f'shadow_lock{i}', SX+math.sin(a)*0.14, SY+0.03, 1.96, 0.78, SHADOW, 'shadow',
              r=0.027, sway=0.06, phase=i*1.4, drift=0.06)
for sx in (-1, 1):  # long shadow arms reaching around her, swept claws
    sweep(f'shadow_arm{sx}', [(SX+sx*0.19, SY, 1.52), (SX+sx*0.32, SY-0.14, 1.28), (SX+sx*0.35, SY-0.24, 1.04)],
          [0.038, 0.030, 0.022], SHADOW, 'shadow', sides=7)
    for i in range(3):
        sweep(f'shadow_claw{sx}{i}',
              [(SX+sx*0.35-0.028+i*0.028, SY-0.26, 1.02),
               (SX+sx*0.35-0.036+i*0.036, SY-0.32, 0.93),
               (SX+sx*0.35-0.040+i*0.040, SY-0.34, 0.86)],
              [0.0085, 0.006, 0.0025], SHADOW, 'shadow', sides=5)
    # almond slit eye, slanted — not a round cute dot
    ellipsoid(f'shadow_eye{sx}', (SX+sx*0.048, SY-0.078, 1.862), (0.018, 0.008, 0.0085),
              SHADOW_EYE, 'shadow', rot=(0, 0, sx*0.38), seg=10, rings=7)
# Cage prop: birdcage, own bone group (hide/scale in engine), heart lock, chain
half_lathe('cage_base', [(0.60, 0.02), (0.63, 0.07), (0.60, 0.13)], -math.pi, math.pi,
           IRON_D, 'cage', scale_xy=(1, 1), fold=0.0, seg=28)
torus('cage_base_rim', (0, 0, 0.14), 0.605, 0.020, IRON, 'cage')
torus('cage_mid_ring', (0, 0, 1.02), 0.605, 0.014, IRON, 'cage')
torus('cage_top_ring', (0, 0, 1.92), 0.605, 0.018, IRON, 'cage')
torus('cage_dome_ring', (0, 0, 2.18), 0.40, 0.014, IRON, 'cage')
NB = 16
for i in range(NB):
    a = i/NB*2*math.pi + 0.12
    x, y = math.cos(a)*0.605, math.sin(a)*0.605
    tube(f'cage_bar{i}', (x, y, 0.13), (x, y, 1.92), 0.0115, 0.0115, IRON, 'cage', amp=0, verts=7)
    # dome curve: two segments converging to finial
    tube(f'cage_dome{i}a', (x, y, 1.92), (math.cos(a)*0.40, math.sin(a)*0.40, 2.18), 0.010, 0.009, IRON, 'cage', amp=0, verts=7)
    tube(f'cage_dome{i}b', (math.cos(a)*0.40, math.sin(a)*0.40, 2.18), (0, 0, 2.38), 0.009, 0.006, IRON, 'cage', amp=0, verts=7)
    ellipsoid(f'cage_rivet{i}', (x, y, 1.02), (0.018, 0.018, 0.018), GOLD, 'cage')
ellipsoid('cage_finial', (0, 0, 2.42), (0.045, 0.045, 0.055), GOLD, 'cage')
torus('cage_hang_ring', (0, 0, 2.52), 0.055, 0.012, IRON, 'cage', rot=(math.radians(90), 0, 0))
for i in range(5):  # chain links up out of frame
    torus(f'cage_chain{i}', (0, 0, 2.62+i*0.11), 0.042, 0.010, IRON_D, 'cage',
          rot=(math.radians(90), 0, 0) if i % 2 else (0, math.radians(90), 0), scale=(1, 1, 1.35))
# front door frame + heart lock
for s in (-1, 1):
    tube(f'cage_door_side{s}', (s*0.27, -0.545, 0.16), (s*0.27, -0.545, 1.88), 0.016, 0.016, IRON, 'cage', amp=0, verts=8)
tube('cage_door_top', (-0.27, -0.545, 1.88), (0.27, -0.545, 1.88), 0.016, 0.016, IRON, 'cage', amp=0, verts=8)
for i, z in enumerate((0.45, 1.55)):
    box(f'cage_hinge{i}', (-0.29, -0.55, z), (0.03, 0.02, 0.06), GOLD, 'cage')
heart('cage_heart_lock', (0, -0.60, 1.02), 0.17, RED, 'cage', thick=0.045)
heart('cage_lock_inner', (0, -0.63, 1.02), 0.11, GOLD, 'cage', thick=0.03)
torus('cage_lock_shackle', (0, -0.60, 1.16), 0.045, 0.011, SILVER, 'cage', rot=(math.radians(90), 0, 0))
ellipsoid('cage_keyhole', (0, -0.645, 1.03), (0.014, 0.008, 0.020), BLACK, 'cage')
for i in range(6):  # thorn/rose accents on cage base (Queen's touch)
    a = i/6*2*math.pi + 0.5; x, y = math.cos(a)*0.62, math.sin(a)*0.62
    cone(f'cage_thorn{i}', (x, y, 0.20), 0.016, 0.09, IRON_D, 'cage', rot=(math.sin(a)*0.7, -math.cos(a)*0.7, 0))
    if i % 2 == 0:
        ellipsoid(f'cage_rose{i}', (x*1.01, y*1.01, 0.16), (0.035, 0.035, 0.030), RED_D, 'cage')

# ---------- JOIN BY MATERIAL PER BONE + DECIMATE ----------
# v1 shipped 375 meshes / 48k tris. Group rigid parts by (bone, material),
# join into one mesh each, then collapse-decimate big groups (face/mirror
# protected). Rig, clips, cage/shadow/eye_flare toggles unchanged: every
# joined mesh is still rigidly weighted to exactly one bone.
import collections
pre_parts = len(parts)
pre_tris = sum(len(o.data.polygons) for o, _ in parts)
groups = collections.OrderedDict()
for o, bone in parts:
    mname = o.data.materials[0].name if o.data.materials else 'none'
    groups.setdefault((bone, mname), []).append(o)
DECIMATE_RATIO = {'head': 1.0, 'eye_flare': 1.0, 'mirror': 0.94, 'cage': 0.85,
                  'shadow': 0.88, 'hair_blonde': 1.0, 'hair_black': 1.0,
                  'skirt': 0.94, 'apron': 0.95, 'chest': 0.95}
joined = []
for (bone, mname), objs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = (bone + '__' + mname).replace('.', '_')
    ratio = DECIMATE_RATIO.get(bone, 0.94)
    if ratio < 1.0 and len(o.data.polygons) > 350:
        dec = o.modifiers.new('decimate', 'DECIMATE')
        dec.ratio = ratio; dec.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=dec.name)
    joined.append((o, bone))
parts = joined
print('JOINED meshes', pre_parts, '->', len(joined), 'tris', pre_tris, '->',
      sum(len(o.data.polygons) for o, _ in joined))

# ---------- ARMATURE ----------
arm_data = bpy.data.armatures.new('AliceMirrorRig')
arm = bpy.data.objects.new('AliceMirror', arm_data); scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
bones = {
 'root': ((0, 0, 0.0), (0, 0, 0.30), None),
 'hips': ((0, 0, 0.95), (0, 0, 1.10), 'root'),
 'spine': ((0, 0, 1.10), (0, 0, 1.26), 'hips'),
 'chest': ((0, 0, 1.26), (0, 0, 1.45), 'spine'),
 'head': ((0, 0, 1.45), (0, -0.01, 1.72), 'chest'),
 'eye_flare': ((0.042, -0.095, 1.689), (0.042, -0.18, 1.689), 'head'),
 'hair_blonde': ((-0.07, 0.04, 1.80), (-0.10, 0.06, 1.45), 'head'),
 'hair_black': ((0.07, 0.04, 1.80), (0.10, 0.06, 1.45), 'head'),
 'upper_arm.R': ((-0.235, 0, 1.40), (-0.43, -0.05, 1.13), 'chest'),
 'forearm.R': ((-0.43, -0.05, 1.13), (-0.415, -0.17, 1.32), 'upper_arm.R'),
 'hand.R': ((-0.415, -0.17, 1.32), (-0.42, -0.20, 1.20), 'forearm.R'),
 'mirror': ((-0.42, -0.19, 1.30), (-0.47, -0.20, 1.62), 'hand.R'),
 'upper_arm.L': ((0.235, 0, 1.40), (0.40, -0.03, 1.11), 'chest'),
 'forearm.L': ((0.40, -0.03, 1.11), (0.29, -0.19, 0.93), 'upper_arm.L'),
 'hand.L': ((0.29, -0.19, 0.93), (0.28, -0.22, 0.82), 'forearm.L'),
 'skirt': ((0, 0, 1.06), (0, 0, 0.55), 'hips'),
 'apron': ((0, -0.20, 1.04), (0, -0.38, 0.68), 'hips'),
 'thigh.R': ((-0.105, 0, 0.96), (-0.13, -0.015, 0.54), 'root'),
 'shin.R': ((-0.13, -0.015, 0.54), (-0.145, -0.01, 0.13), 'thigh.R'),
 'foot.R': ((-0.145, -0.01, 0.13), (-0.145, -0.16, 0.04), 'shin.R'),
 'thigh.L': ((0.105, 0, 0.96), (0.13, -0.015, 0.54), 'root'),
 'shin.L': ((0.13, -0.015, 0.54), (0.145, 0.03, 0.13), 'thigh.L'),
 'foot.L': ((0.145, 0.03, 0.13), (0.145, -0.12, 0.04), 'shin.L'),
 'shadow': ((0.27, 0.48, 0.30), (0.27, 0.48, 1.80), 'root'),
 'cage': ((0, 0, 0.0), (0, 0, 1.0), None),
}
for name, (h, t, parent) in bones.items():
    b = arm_data.edit_bones.new(name); b.head = h; b.tail = t
    if parent: b.parent = arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for o, bone in parts:
    vg = o.vertex_groups.new(name=bone); vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
    mod = o.modifiers.new('Armature', 'ARMATURE'); mod.object = arm
    o.parent = arm

# ---------- ANIMATION ----------
# Root-bone loc axes: (x=side, y=up, z=forward). Rot X: thigh/arm negative =
# swing forward/up, shin positive = fold back, spine/head positive = bow fwd.
for pb in arm.pose.bones: pb.rotation_mode = 'XYZ'
def key(action_name, frame, poses):
    act = bpy.data.actions.get(action_name) or bpy.data.actions.new(action_name)
    arm.animation_data_create(); arm.animation_data.action = act
    for bone, (loc, rot) in poses.items():
        pb = arm.pose.bones[bone]
        if loc is not None: pb.location = loc; pb.keyframe_insert('location', frame=frame)
        if rot is not None:
            pb.rotation_euler = Euler([math.radians(a) for a in rot])
            pb.keyframe_insert('rotation_euler', frame=frame)
    return act
ALL = list(bones.keys())
SPECIAL = ('shadow', 'cage', 'eye_flare')
def bone_scale(action, frame, bone, s, loc=None):
    act = bpy.data.actions.get(action) or bpy.data.actions.new(action)
    arm.animation_data.action = act
    pb = arm.pose.bones[bone]; pb.scale = (s, s, s); pb.keyframe_insert('scale', frame=frame)
    if loc is not None: pb.location = loc; pb.keyframe_insert('location', frame=frame)
def rest(action, frame):
    key(action, frame, {b: ((0, 0, 0), (0, 0, 0)) for b in ALL})
    for b in SPECIAL: bone_scale(action, frame, b, 1.0)

KNEEL = {'root': ((0, -0.36, -0.02), None),
 'hips': (None, (8, 0, 0)), 'spine': (None, (10, 0, 0)), 'chest': (None, (9, 0, 0)),
 'head': (None, (16, 0, 4)),
 'thigh.R': (None, (-30, 0, -6)), 'shin.R': (None, (108, 0, 0)), 'foot.R': (None, (40, 0, 0)),
 'thigh.L': (None, (-30, 0, 6)), 'shin.L': (None, (108, 0, 0)), 'foot.L': (None, (40, 0, 0)),
 'skirt': (None, (10, 0, 0)), 'apron': (None, (8, 0, 0)),
 'hair_blonde': (None, (10, 0, 3)), 'hair_black': (None, (10, 0, -3))}

# CAGE_IDLE_SOMBER (48f loop): kneeling, clutching chest/bars, shivering, head bowed
rest('cage_idle_somber', 1); rest('cage_idle_somber', 49)
for f, shiver, sway in ((1, 0, 0), (7, 1.6, 1.2), (13, -1.4, -1.0), (19, 1.8, 1.4),
                        (25, -1.2, -0.6), (31, 1.5, 0.8), (37, -1.6, -1.2), (43, 1.2, 0.6)):
    p = dict(KNEEL)
    p.update({'root': ((shiver*0.004, -0.36+abs(shiver)*0.004, -0.02), (0, 0, shiver*0.5)),
              'chest': (None, (9+shiver, 0, shiver*0.6)), 'head': (None, (16+shiver*1.2, shiver*2, 4)),
              'upper_arm.R': (None, (-35, 0, -15)), 'forearm.R': (None, (-58, 0, 0)),
              'mirror': (None, (55, 0, 24)),
              'upper_arm.L': (None, (-60, 0, 25)), 'forearm.L': (None, (-38, 0, 0)),
              'cage': (None, (sway*0.4, 0, sway))})
    key('cage_idle_somber', f, p)
    bone_scale('cage_idle_somber', f, 'shadow', 0.92+0.05*math.sin(f))
    bone_scale('cage_idle_somber', f, 'eye_flare', 1.0+0.18*math.sin(f*0.7))
key('cage_idle_somber', 49, dict(KNEEL, **{'upper_arm.R': (None, (-35, 0, -15)),
    'forearm.R': (None, (-58, 0, 0)), 'mirror': (None, (55, 0, 24)),
    'upper_arm.L': (None, (-60, 0, 25)), 'forearm.L': (None, (-38, 0, 0))}))

# REACH_BARS (40f): rises from kneel, left hand reaches through bars, pleading, sinks back
rest('reach_bars', 1)
key('reach_bars', 1, dict(KNEEL, **{'upper_arm.R': (None, (-35, 0, -15)), 'forearm.R': (None, (-58, 0, 0)),
    'mirror': (None, (55, 0, 24)), 'upper_arm.L': (None, (-50, 0, -8)), 'forearm.L': (None, (-40, 0, 0))}))
key('reach_bars', 14, {'root': ((0, -0.26, 0.10), None),
 'hips': (None, (10, 0, 0)), 'spine': (None, (10, 0, 0)), 'chest': (None, (8, -8, 0)),
 'head': (None, (6, -6, 3)),
 'thigh.R': (None, (-30, 0, -6)), 'shin.R': (None, (96, 0, 0)),
 'thigh.L': (None, (-52, 0, 8)), 'shin.L': (None, (70, 0, 0)),
 'upper_arm.L': (None, (-78, 0, 42)), 'forearm.L': (None, (-6, 0, 0)), 'hand.L': (None, (-14, 0, 0)),
 'upper_arm.R': (None, (-30, 0, 22)), 'forearm.R': (None, (-80, 0, 0)), 'mirror': (None, (60, 0, 26)),
 'cage': (None, (0, 0, 1.6))})
key('reach_bars', 22, {'root': ((0, -0.24, 0.13), None), 'head': (None, (2, -4, 2)),
 'upper_arm.L': (None, (-84, 0, 46)), 'forearm.L': (None, (2, 0, 0)), 'hand.L': (None, (-22, 0, 0)),
 'chest': (None, (9, -10, 0)), 'cage': (None, (0.6, 0, 2.2))})
bone_scale('reach_bars', 22, 'eye_flare', 1.7)
key('reach_bars', 34, dict(KNEEL, **{'upper_arm.L': (None, (-56, 0, -10)), 'forearm.L': (None, (-44, 0, 0)),
    'upper_arm.R': (None, (-35, 0, -15)), 'forearm.R': (None, (-58, 0, 0)), 'mirror': (None, (55, 0, 24)),
    'cage': (None, (0, 0, -1.0))}))
bone_scale('reach_bars', 34, 'eye_flare', 1.0)
key('reach_bars', 41, dict(KNEEL, **{'upper_arm.L': (None, (-50, 0, -8)), 'forearm.L': (None, (-40, 0, 0)),
    'upper_arm.R': (None, (-35, 0, -15)), 'forearm.R': (None, (-58, 0, 0)), 'mirror': (None, (55, 0, 24))}))

# EYE_FLARE (36f): bowed, then head lifts, cyan eye flares, shadow swells behind
rest('eye_flare', 1); rest('eye_flare', 37)
BOWED = {'root': ((0, -0.06, 0), None), 'spine': (None, (12, 0, 0)), 'chest': (None, (10, 0, 0)),
 'head': (None, (20, 0, 5)), 'upper_arm.R': (None, (-14, 0, 10)), 'forearm.R': (None, (-30, 0, 0)),
 'mirror': (None, (30, 0, 14)), 'upper_arm.L': (None, (-10, 0, -12)), 'forearm.L': (None, (-24, 0, 0)),
 'thigh.R': (None, (-10, 0, 0)), 'shin.R': (None, (16, 0, 0)),
 'thigh.L': (None, (-10, 0, 0)), 'shin.L': (None, (16, 0, 0))}
key('eye_flare', 1, BOWED); bone_scale('eye_flare', 1, 'shadow', 0.8); bone_scale('eye_flare', 1, 'eye_flare', 0.7)
key('eye_flare', 12, {'root': ((0, -0.04, 0.02), None), 'spine': (None, (8, 0, 0)), 'chest': (None, (6, 0, 0)),
 'head': (None, (14, -6, 3)), 'upper_arm.R': (None, (-22, 0, 14)), 'forearm.R': (None, (-44, 0, 0))})
bone_scale('eye_flare', 12, 'eye_flare', 1.6); bone_scale('eye_flare', 12, 'shadow', 0.95)
key('eye_flare', 20, {'root': ((0, -0.01, 0.05), None), 'spine': (None, (2, 0, 0)), 'chest': (None, (0, 6, 0)),
 'head': (None, (-4, -12, 6)), 'upper_arm.R': (None, (-34, 0, 22)), 'forearm.R': (None, (-58, 0, 0)),
 'mirror': (None, (18, 0, 20)), 'upper_arm.L': (None, (-26, 0, -26)), 'forearm.L': (None, (-36, 0, 0)),
 'hair_blonde': (None, (-8, 0, 6)), 'hair_black': (None, (-8, 0, -6))})
bone_scale('eye_flare', 20, 'eye_flare', 3.0); bone_scale('eye_flare', 20, 'shadow', 1.14)
key('eye_flare', 27, {'head': (None, (-2, -10, 5)), 'chest': (None, (1, 5, 0))})
bone_scale('eye_flare', 27, 'eye_flare', 2.4); bone_scale('eye_flare', 27, 'shadow', 1.10)
key('eye_flare', 37, BOWED); bone_scale('eye_flare', 37, 'shadow', 0.8); bone_scale('eye_flare', 37, 'eye_flare', 0.7)

# MIRROR_RAISE (40f): lifts cracked mirror before her face, shadow looms, recoils
rest('mirror_raise', 1); rest('mirror_raise', 41)
key('mirror_raise', 1, {'head': (None, (16, 0, 3)), 'chest': (None, (6, 0, 0)),
 'upper_arm.R': (None, (-8, 0, 8)), 'forearm.R': (None, (-18, 0, 0)), 'mirror': (None, (24, 0, 10))})
bone_scale('mirror_raise', 1, 'shadow', 0.85)
key('mirror_raise', 16, {'root': ((0, -0.02, 0.03), None), 'chest': (None, (2, -8, 0)),
 'head': (None, (4, 14, -4)), 'upper_arm.R': (None, (-12, 0, -30)), 'forearm.R': (None, (-30, 0, 0)),
 'mirror': (None, (-16, 18, 8)), 'upper_arm.L': (None, (-30, 0, -18)), 'forearm.L': (None, (-52, 0, 0))})
bone_scale('mirror_raise', 16, 'shadow', 1.05); bone_scale('mirror_raise', 16, 'eye_flare', 1.8)
key('mirror_raise', 24, {'head': (None, (-2, 18, -6)), 'chest': (None, (0, -10, 0)),
 'upper_arm.R': (None, (-18, 0, -42)), 'forearm.R': (None, (-58, 0, 0)), 'mirror': (None, (-22, 24, 10)),
 'upper_arm.L': (None, (-44, 0, -24)), 'forearm.L': (None, (-66, 0, 0))})
bone_scale('mirror_raise', 24, 'shadow', 1.16); bone_scale('mirror_raise', 24, 'eye_flare', 2.4)
key('mirror_raise', 33, {'root': ((0, -0.05, -0.06), None), 'head': (None, (20, 6, 6)),
 'chest': (None, (10, 4, 0)), 'upper_arm.R': (None, (-26, 0, 16)), 'forearm.R': (None, (-40, 0, 0)),
 'mirror': (None, (20, 0, 16))})
bone_scale('mirror_raise', 33, 'shadow', 0.92); bone_scale('mirror_raise', 33, 'eye_flare', 1.1)

# WALK_SOMBER (32f loop): slow shuffle, head bowed, mirror dangling, skirt sway
rest('walk_somber', 1); rest('walk_somber', 33)
def walk_pose(f, phase):
    s = math.sin(phase)
    key('walk_somber', f, {
     'root': ((s*0.02, -0.035+abs(math.cos(phase))*0.02, 0), (0, 0, s*2.5)),
     'hips': (None, (6, s*5, 0)), 'spine': (None, (10, -s*4, 0)), 'chest': (None, (9, s*4, 0)),
     'head': (None, (15, s*3, 3)),
     'thigh.R': (None, (-30*s-4, 0, -2)), 'shin.R': (None, (20+18*max(0, -s), 0, 0)),
     'foot.R': (None, (-8*s, 0, 0)),
     'thigh.L': (None, (30*s-4, 0, 2)), 'shin.L': (None, (20+18*max(0, s), 0, 0)),
     'foot.L': (None, (8*s, 0, 0)),
     'upper_arm.R': (None, (10*s-6, 0, 10)), 'forearm.R': (None, (-16, 0, 0)),
     'mirror': (None, (38+8*s, 0, 16)),
     'upper_arm.L': (None, (-10*s-6, 0, -10)), 'forearm.L': (None, (-22, 0, 0)),
     'skirt': (None, (4, 0, s*5)), 'apron': (None, (3, 0, -s*4)),
     'hair_blonde': (None, (6+3*s, 0, 3)), 'hair_black': (None, (6-3*s, 0, -3))})
    bone_scale('walk_somber', f, 'shadow', 0.94+0.04*math.cos(phase))
for f in (1, 9, 17, 25, 33):
    walk_pose(f, (f-1)/32*2*math.pi)

# RESCUE_DROP (48f): cage rises away, Alice drops, lands crouched, stands free
rest('rescue_drop', 1)
key('rescue_drop', 1, dict(KNEEL, **{'upper_arm.R': (None, (-35, 0, -15)), 'forearm.R': (None, (-58, 0, 0)),
    'mirror': (None, (55, 0, 24)), 'upper_arm.L': (None, (-60, 0, 25)), 'forearm.L': (None, (-38, 0, 0))}))
key('rescue_drop', 10, {'root': ((0, -0.40, -0.02), None), 'head': (None, (2, 0, 2)),
 'chest': (None, (6, 0, 0)), 'upper_arm.L': (None, (-70, 0, -16)), 'forearm.L': (None, (-30, 0, 0)),
 'cage': ((0, 0.18, 0), (0, 0, 2.0))})
key('rescue_drop', 18, {'root': ((0, -0.52, 0.10), (-6, 0, 3)),
 'hips': (None, (4, 0, 0)), 'spine': (None, (-4, 0, 0)), 'chest': (None, (-6, 0, 0)),
 'head': (None, (-14, 0, 0)),
 'thigh.R': (None, (-24, 0, -8)), 'shin.R': (None, (52, 0, 0)),
 'thigh.L': (None, (-40, 0, 10)), 'shin.L': (None, (66, 0, 0)),
 'upper_arm.R': (None, (-95, 0, -45)), 'forearm.R': (None, (-24, 0, 0)), 'mirror': (None, (-10, 0, 20)),
 'upper_arm.L': (None, (-95, 0, 45)), 'forearm.L': (None, (-20, 0, 0)),
 'skirt': (None, (-14, 0, 4)), 'apron': (None, (-10, 0, -4)),
 'hair_blonde': (None, (-20, 0, 8)), 'hair_black': (None, (-20, 0, -8)),
 'cage': ((0, 0.85, -0.25), (0, 0, 5.0))})
bone_scale('rescue_drop', 18, 'eye_flare', 2.2); bone_scale('rescue_drop', 18, 'shadow', 0.6)
key('rescue_drop', 27, {'root': ((0, -0.38, 0.16), None),
 'hips': (None, (20, 0, 0)), 'spine': (None, (22, 0, 0)), 'chest': (None, (18, 0, 0)),
 'head': (None, (10, 0, 4)),
 'thigh.R': (None, (-62, 0, -8)), 'shin.R': (None, (92, 0, 0)), 'foot.R': (None, (-24, 0, 0)),
 'thigh.L': (None, (-58, 0, 10)), 'shin.L': (None, (96, 0, 0)), 'foot.L': (None, (-24, 0, 0)),
 'upper_arm.R': (None, (-44, 0, 30)), 'forearm.R': (None, (-52, 0, 0)), 'mirror': (None, (30, 0, 22)),
 'upper_arm.L': (None, (-48, 0, -32)), 'forearm.L': (None, (-40, 0, 0)),
 'skirt': (None, (12, 0, 0)), 'cage': ((0, 1.35, -0.45), (0, 0, 7.0))})
bone_scale('rescue_drop', 27, 'shadow', 0.25); bone_scale('rescue_drop', 27, 'eye_flare', 1.5)
key('rescue_drop', 40, {'root': ((0, -0.04, 0.18), None),
 'hips': (None, (4, 0, 0)), 'spine': (None, (6, 0, 0)), 'chest': (None, (5, 0, 0)),
 'head': (None, (8, -8, 3)),
 'thigh.R': (None, (-8, 0, -3)), 'shin.R': (None, (12, 0, 0)),
 'thigh.L': (None, (-6, 0, 4)), 'shin.L': (None, (10, 0, 0)),
 'upper_arm.R': (None, (-24, 0, 16)), 'forearm.R': (None, (-48, 0, 0)), 'mirror': (None, (26, 0, 18)),
 'upper_arm.L': (None, (-16, 0, -16)), 'forearm.L': (None, (-36, 0, 0)),
 'cage': ((0, 1.70, -0.60), (0, 0, 8.0))})
bone_scale('rescue_drop', 40, 'shadow', 0.55); bone_scale('rescue_drop', 40, 'eye_flare', 1.2)
key('rescue_drop', 49, {'root': ((0, 0, 0.18), None), 'head': (None, (12, -6, 3)),
 'chest': (None, (6, 0, 0)), 'upper_arm.R': (None, (-18, 0, 12)), 'forearm.R': (None, (-40, 0, 0)),
 'mirror': (None, (30, 0, 14)), 'cage': ((0, 1.85, -0.65), (0, 0, 8.5))})
bone_scale('rescue_drop', 49, 'shadow', 0.7)

# HURT (30f): recoil, guard with mirror, eye pulse, sink back bowed
rest('hurt', 1); rest('hurt', 31)
key('hurt', 1, {'head': (None, (18, 0, 3)), 'chest': (None, (8, 0, 0)),
 'upper_arm.R': (None, (-16, 0, 12)), 'forearm.R': (None, (-36, 0, 0)), 'mirror': (None, (34, 0, 16))})
key('hurt', 8, {'root': ((0.03, -0.08, -0.20), (0, 0, -5)),
 'hips': (None, (12, -10, 0)), 'spine': (None, (14, -12, 0)), 'chest': (None, (12, -14, 0)),
 'head': (None, (34, 16, 10)),
 'thigh.R': (None, (-20, 0, -8)), 'shin.R': (None, (34, 0, 0)),
 'thigh.L': (None, (14, 0, 8)), 'shin.L': (None, (20, 0, 0)),
 'upper_arm.R': (None, (-40, 0, -30)), 'forearm.R': (None, (-55, 0, 0)), 'mirror': (None, (-6, 0, 28)),
 'upper_arm.L': (None, (-60, 0, 35)), 'forearm.L': (None, (-40, 0, 0)),
 'hair_blonde': (None, (16, 0, 10)), 'hair_black': (None, (16, 0, -10)),
 'cage': (None, (0, 0, -2.4))})
bone_scale('hurt', 8, 'eye_flare', 2.6); bone_scale('hurt', 8, 'shadow', 1.08)
key('hurt', 16, {'root': ((0.015, -0.10, -0.14), (0, 0, -3)),
 'chest': (None, (14, -8, 0)), 'head': (None, (38, 10, 8)),
 'upper_arm.R': (None, (-52, 0, 28)), 'forearm.R': (None, (-70, 0, 0))})
bone_scale('hurt', 16, 'eye_flare', 1.6)
key('hurt', 31, {'head': (None, (20, 0, 3)), 'chest': (None, (9, 0, 0)),
 'upper_arm.R': (None, (-16, 0, 12)), 'forearm.R': (None, (-36, 0, 0)), 'mirror': (None, (34, 0, 16))})
bone_scale('hurt', 31, 'eye_flare', 1.0); bone_scale('hurt', 31, 'shadow', 1.0)


# ---------- 0.15.4 PLAYABLE CLIPS (legendary avatar) ----------
# Cage prop scaled away in every playable clip; shadow self only swells
# for split_heart / both_of_her. Poses from alice-b reference sheet.
def playable(action, shadow=0.35):
    for f in (1, 41):
        bone_scale(action, f, 'cage', 0.001)
        bone_scale(action, f, 'shadow', shadow)
# IDLE: mirror held out, sway, hair lag
rest('idle',1); rest('idle',41); playable('idle')
for f,sw in ((1,0),(11,1),(21,0),(31,-1),(41,0)):
    key('idle',f,{'root':((sw*0.012,0.01*abs(sw),0),(0,0,sw*1.6)),
      'head':(None,(7,sw*5,2)),'chest':(None,(3,sw*3,0)),
      'upper_arm.R':(None,(-38,0,-24)),'forearm.R':(None,(-52,0,0)),'mirror':(None,(18,0,14)),
      'upper_arm.L':(None,(-12,0,18)),'forearm.L':(None,(-26,0,0)),
      'skirt':(None,(2,0,sw*3)),'hair_blonde':(None,(4,0,sw*4)),'hair_black':(None,(5,0,-sw*5))})
# RUN: faster gait than walk_somber, mirror pumped, skirt flare
rest('run',1); rest('run',25); playable('run')
for f in (1,7,13,19,25):
    ph=(f-1)/24*2*math.pi; sn=math.sin(ph)
    key('run',f,{'root':((sn*0.03,-0.02+abs(math.cos(ph))*0.05,0.04),(0,0,sn*4)),
      'hips':(None,(10,sn*8,0)),'spine':(None,(13,-sn*6,0)),'chest':(None,(11,sn*6,0)),
      'head':(None,(6,sn*4,2)),
      'thigh.R':(None,(-58*sn-6,0,-3)),'shin.R':(None,(34+44*max(0,-sn),0,0)),'foot.R':(None,(-14*sn,0,0)),
      'thigh.L':(None,(58*sn-6,0,3)),'shin.L':(None,(34+44*max(0,sn),0,0)),'foot.L':(None,(14*sn,0,0)),
      'upper_arm.R':(None,(34*sn-24,0,-18)),'forearm.R':(None,(-64,0,0)),'mirror':(None,(26,0,18)),
      'upper_arm.L':(None,(-34*sn-18,0,20)),'forearm.L':(None,(-58,0,0)),
      'skirt':(None,(-9,0,sn*8)),'apron':(None,(-7,0,-sn*6)),
      'hair_blonde':(None,(-12+4*sn,0,7)),'hair_black':(None,(-13-4*sn,0,-8))})
# JUMP: crouch, launch mirror high, tuck, land
rest('jump',1); playable('jump')
key('jump',1,{'root':((0,-0.16,0),None),'hips':(None,(18,0,0)),'head':(None,(10,0,2)),
  'thigh.R':(None,(-42,0,-5)),'shin.R':(None,(66,0,0)),'thigh.L':(None,(-42,0,5)),'shin.L':(None,(66,0,0)),
  'upper_arm.R':(None,(18,0,-16)),'forearm.R':(None,(-30,0,0)),'mirror':(None,(34,0,14))})
key('jump',9,{'root':((0,0.22,0.08),(-5,0,0)),'spine':(None,(-7,0,0)),'head':(None,(-9,0,2)),
  'thigh.R':(None,(-18,0,-7)),'shin.R':(None,(28,0,0)),'thigh.L':(None,(12,0,7)),'shin.L':(None,(44,0,0)),
  'upper_arm.R':(None,(-132,0,-34)),'forearm.R':(None,(-18,0,0)),'mirror':(None,(-24,0,16)),
  'upper_arm.L':(None,(-64,0,48)),'forearm.L':(None,(-24,0,0)),
  'skirt':(None,(-16,0,5)),'hair_blonde':(None,(-22,0,9)),'hair_black':(None,(-23,0,-10))})
key('jump',18,{'root':((0,0.10,0.12),None),'thigh.R':(None,(-48,0,-8)),'shin.R':(None,(82,0,0)),
  'thigh.L':(None,(-30,0,9)),'shin.L':(None,(70,0,0)),
  'upper_arm.R':(None,(-96,0,-28)),'mirror':(None,(-8,0,18)),'upper_arm.L':(None,(-40,0,42))})
key('jump',27,{'root':((0,-0.14,0.14),None),'hips':(None,(16,0,0)),'head':(None,(9,0,2)),
  'thigh.R':(None,(-44,0,-6)),'shin.R':(None,(70,0,0)),'thigh.L':(None,(-44,0,6)),'shin.L':(None,(70,0,0)),
  'upper_arm.R':(None,(-36,0,-22)),'forearm.R':(None,(-48,0,0)),'mirror':(None,(20,0,14))})
key('jump',33,{'root':((0,0,0.14),None),'head':(None,(6,0,2)),
  'upper_arm.R':(None,(-38,0,-24)),'forearm.R':(None,(-52,0,0)),'mirror':(None,(18,0,14))})
# VICTORY: mirror raised high (sheet pose 12)
rest('victory',1); playable('victory',0.55)
key('victory',1,{'head':(None,(8,0,2)),'upper_arm.R':(None,(-30,0,-20)),'forearm.R':(None,(-44,0,0)),'mirror':(None,(22,0,14))})
key('victory',14,{'root':((0,0.05,0),None),'spine':(None,(-5,0,0)),'head':(None,(-7,-6,3)),
  'upper_arm.R':(None,(-158,0,-26)),'forearm.R':(None,(-10,0,0)),'mirror':(None,(-30,0,18)),
  'upper_arm.L':(None,(-16,0,52)),'forearm.L':(None,(-72,0,0)),
  'skirt':(None,(-6,0,4)),'hair_blonde':(None,(-10,0,7)),'hair_black':(None,(-11,0,-8))})
bone_scale('victory',14,'eye_flare',1.8)
key('victory',26,{'root':((0,0.02,0),None),'head':(None,(-5,-4,3)),
  'upper_arm.R':(None,(-150,0,-22)),'mirror':(None,(-26,0,16)),'upper_arm.L':(None,(-14,0,48)),'forearm.L':(None,(-68,0,0))})
key('victory',37,{'head':(None,(-6,-5,3)),'upper_arm.R':(None,(-156,0,-25)),'mirror':(None,(-29,0,18)),
  'upper_arm.L':(None,(-15,0,50)),'forearm.L':(None,(-70,0,0))})
# MIRROR_STEP: lunge through mirror, shadow decoy left behind
rest('mirror_step',1); playable('mirror_step',0.8)
key('mirror_step',1,{'root':((0,-0.08,-0.06),None),'head':(None,(9,0,2)),
  'upper_arm.R':(None,(-24,0,-18)),'forearm.R':(None,(-58,0,0)),'mirror':(None,(26,0,14))})
key('mirror_step',10,{'root':((0.06,-0.04,0.34),(0,-14,4)),'spine':(None,(16,-16,0)),'head':(None,(2,10,3)),
  'thigh.R':(None,(-64,0,-8)),'shin.R':(None,(30,0,0)),'thigh.L':(None,(38,0,10)),'shin.L':(None,(52,0,0)),
  'upper_arm.R':(None,(-88,0,-52)),'forearm.R':(None,(-16,0,0)),'mirror':(None,(-18,26,10)),
  'upper_arm.L':(None,(30,0,44)),'forearm.L':(None,(-30,0,0)),
  'skirt':(None,(-14,0,9)),'hair_blonde':(None,(-18,0,12)),'hair_black':(None,(-20,0,-13))})
bone_scale('mirror_step',10,'eye_flare',2.6); bone_scale('mirror_step',10,'shadow',1.15)
key('mirror_step',19,{'root':((0.03,0,0.52),(0,-6,2)),'head':(None,(5,4,2)),
  'thigh.R':(None,(-34,0,-6)),'shin.R':(None,(44,0,0)),'thigh.L':(None,(-8,0,7)),'shin.L':(None,(30,0,0)),
  'upper_arm.R':(None,(-58,0,-34)),'forearm.R':(None,(-42,0,0)),'mirror':(None,(6,12,14))})
key('mirror_step',27,{'root':((0,0,0.55),None),'head':(None,(7,0,2)),
  'upper_arm.R':(None,(-38,0,-24)),'forearm.R':(None,(-52,0,0)),'mirror':(None,(18,0,14))})
# SHARD_FAN: both arms throw mirror shards in a fan
rest('shard_fan',1); playable('shard_fan',0.5)
key('shard_fan',1,{'root':((0,-0.05,0),(0,10,0)),'chest':(None,(5,14,0)),'head':(None,(6,-8,2)),
  'upper_arm.R':(None,(-20,0,28)),'forearm.R':(None,(-88,0,0)),'mirror':(None,(30,0,20)),
  'upper_arm.L':(None,(-24,0,-30)),'forearm.L':(None,(-84,0,0))})
key('shard_fan',9,{'root':((0,0.02,0.10),(0,-8,0)),'chest':(None,(8,-18,0)),'head':(None,(3,8,2)),
  'upper_arm.R':(None,(-86,0,-58)),'forearm.R':(None,(-8,0,0)),'mirror':(None,(-16,20,8)),
  'upper_arm.L':(None,(-82,0,54)),'forearm.L':(None,(-10,0,0)),
  'thigh.R':(None,(-26,0,-9)),'shin.R':(None,(36,0,0)),'thigh.L':(None,(16,0,10)),'shin.L':(None,(28,0,0)),
  'skirt':(None,(-8,0,-7)),'hair_blonde':(None,(-14,0,10)),'hair_black':(None,(-15,0,-11))})
bone_scale('shard_fan',9,'eye_flare',2.2)
key('shard_fan',20,{'root':((0,0,0.12),None),'head':(None,(6,0,2)),
  'upper_arm.R':(None,(-52,0,-36)),'forearm.R':(None,(-40,0,0)),'mirror':(None,(8,8,14)),
  'upper_arm.L':(None,(-44,0,34)),'forearm.L':(None,(-42,0,0))})
key('shard_fan',28,{'head':(None,(7,0,2)),'upper_arm.R':(None,(-38,0,-24)),'forearm.R':(None,(-52,0,0)),'mirror':(None,(18,0,14))})
# KEY_TURN: key pendant thrust + twist, lock-light pose
rest('key_turn',1); playable('key_turn',0.45)
key('key_turn',1,{'head':(None,(12,0,2)),'upper_arm.L':(None,(-34,0,-6)),'forearm.L':(None,(-72,0,0)),
  'upper_arm.R':(None,(-26,0,-16)),'forearm.R':(None,(-54,0,0)),'mirror':(None,(24,0,14))})
key('key_turn',11,{'root':((0,-0.03,0.14),(0,-10,0)),'chest':(None,(9,-14,0)),'head':(None,(4,8,3)),
  'upper_arm.L':(None,(-92,0,8)),'forearm.L':(None,(-6,0,0)),'hand.L':(None,(0,0,-70)),
  'upper_arm.R':(None,(-48,0,-38)),'forearm.R':(None,(-46,0,0)),'mirror':(None,(4,16,12)),
  'thigh.R':(None,(-34,0,-8)),'shin.R':(None,(42,0,0)),'thigh.L':(None,(10,0,9)),'shin.L':(None,(24,0,0))})
bone_scale('key_turn',11,'eye_flare',2.0)
key('key_turn',18,{'root':((0,-0.02,0.16),(0,-6,0)),'chest':(None,(8,-9,0)),
  'upper_arm.L':(None,(-90,0,6)),'hand.L':(None,(0,0,55))})
key('key_turn',28,{'head':(None,(7,0,2)),'upper_arm.L':(None,(-30,0,14)),'forearm.L':(None,(-40,0,0)),
  'upper_arm.R':(None,(-38,0,-24)),'forearm.R':(None,(-52,0,0)),'mirror':(None,(18,0,14))})
# SPLIT_HEART / BOTH_OF_HER: shadow self separates and looms
for act,peak in (('split_heart',1.18),('both_of_her',1.34)):
    rest(act,1); playable(act,0.6)
    key(act,1,{'head':(None,(14,0,4)),'chest':(None,(8,0,0)),
      'upper_arm.R':(None,(-18,0,-12)),'forearm.R':(None,(-44,0,0)),'mirror':(None,(28,0,14)),
      'upper_arm.L':(None,(-14,0,16)),'forearm.L':(None,(-34,0,0))})
    key(act,13,{'root':((0,0.03,0.05),None),'spine':(None,(-4,8,0)),'head':(None,(-3,-14,7)),
      'upper_arm.R':(None,(-64,0,-66)),'forearm.R':(None,(-24,0,0)),'mirror':(None,(-12,22,10)),
      'upper_arm.L':(None,(-58,0,62)),'forearm.L':(None,(-28,0,0)),
      'skirt':(None,(-10,0,6)),'hair_blonde':(None,(-14,0,10)),'hair_black':(None,(-18,0,-14))})
    bone_scale(act,13,'shadow',peak); bone_scale(act,13,'eye_flare',3.0)
    key(act,24,{'root':((0,0.01,0.06),None),'head':(None,(-1,-10,6)),
      'upper_arm.R':(None,(-52,0,-52)),'mirror':(None,(-4,16,12)),'upper_arm.L':(None,(-46,0,50))})
    bone_scale(act,24,'shadow',peak-0.08)
    key(act,36,{'head':(None,(6,-4,3)),'upper_arm.R':(None,(-38,0,-24)),'forearm.R':(None,(-52,0,0)),'mirror':(None,(18,0,14)),
      'upper_arm.L':(None,(-24,0,20)),'forearm.L':(None,(-36,0,0))})
    bone_scale(act,36,'shadow',0.75 if act=='split_heart' else 0.95)

# ---------- LIGHTS / CAMERA / GROUND ----------
def light(name, loc, energy, color, size=3):
    ld = bpy.data.lights.new(name, 'AREA'); ld.energy = energy; ld.color = color
    ld.shape = 'DISK'; ld.size = size
    o = bpy.data.objects.new(name, ld); scene.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector((0, 0, 1.3)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
light('key', (3.0, -4.5, 4.2), 850, (1, 0.92, 0.86))
light('fill', (-3.5, -3, 2.4), 300, (0.65, 0.82, 1))
light('rim', (0.6, 3.5, 3.8), 700, (1, 0.30, 0.45))
light('cyan_kick', (1.6, -2.2, 1.9), 140, (0.25, 0.85, 1))
bpy.ops.mesh.primitive_plane_add(size=14, location=(0, 0, 0))
g = bpy.context.object; g.name = 'ground'
g.data.materials.append(mat('floor', (0.035, 0.025, 0.07), .9))
cam = bpy.data.cameras.new('cam'); cam.lens = 42
co = bpy.data.objects.new('cam', cam); scene.collection.objects.link(co); scene.camera = co
def set_cam(loc, target=(0, 0, 1.25)):
    co.location = loc
    co.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
set_cam((1.25, -4.6, 2.05), (0, 0, 1.28))

CAGE_PARTS = [o for o, b in parts if b == 'cage']
SHADOW_PARTS = [o for o, b in parts if b == 'shadow']
def render(path, action=None, frame=1, res=(700, 900), hide_cage=False, hide_shadow=False):
    scene.render.resolution_x, scene.render.resolution_y = res
    for o in CAGE_PARTS: o.hide_render = hide_cage
    for o in SHADOW_PARTS: o.hide_render = hide_shadow
    if action: arm.animation_data.action = bpy.data.actions[action]
    else:
        arm.animation_data.action = None
        for pb in arm.pose.bones:
            pb.location = (0, 0, 0); pb.rotation_euler = (0, 0, 0); pb.scale = (1, 1, 1)
    scene.frame_set(frame)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('RENDER', path)

QUICK = os.environ.get('QUICK')
if os.environ.get('FACE'):
    set_cam((0.34, -1.12, 1.80), (0.0, -0.02, 1.655))
    render(os.path.join(OUT, 'closeup.png'), hide_cage=True)
elif not QUICK:
    render(os.path.join(OUT, 'after.png'))                                   # cage + shadow
    render(os.path.join(OUT, 'after_no_cage.png'), hide_cage=True)           # Alice + shadow
    set_cam((0.34, -1.12, 1.80), (0.0, -0.02, 1.655))
    render(os.path.join(OUT, 'closeup.png'), hide_cage=True)                 # somber face
    if not os.environ.get('FAST'):
        set_cam((-1.8, 5.0, 2.3), (0, 0, 1.25)); render(os.path.join(OUT, 'back.png'))
        set_cam((5.2, -0.6, 1.9), (0, 0, 1.25)); render(os.path.join(OUT, 'side.png'))
set_cam((1.2, -4.35, 1.95), (0, 0, 1.20))
CLIP_FRAMES = (('cage_idle_somber', [7, 19, 31, 43]), ('reach_bars', [1, 14, 22, 34]),
               ('eye_flare', [1, 12, 20, 27]), ('mirror_raise', [1, 16, 24, 33]),
               ('walk_somber', [1, 9, 17, 25]), ('rescue_drop', [1, 18, 27, 40]),
               ('hurt', [1, 8, 16, 24]), ('idle', [11]), ('run', [7]), ('jump', [9]), ('victory', [14]), ('mirror_step', [10]), ('shard_fan', [9]), ('key_turn', [11]), ('split_heart', [13]))
if QUICK: CLIP_FRAMES = tuple(c for c in CLIP_FRAMES if c[0] in QUICK.split(','))
if os.environ.get('HERO') or os.environ.get('FACE'): CLIP_FRAMES = ()
for action, frames in CLIP_FRAMES:
    for f in frames:
        # walk/eye/mirror read better cage-free; cage clips keep the cage
        render(os.path.join(OUT, f'{action}_{f:02d}.png'), action, f, res=(420, 540),
               hide_cage=action not in ('cage_idle_somber','reach_bars','rescue_drop'))

tris = sum(len(o.data.polygons) for o, _ in parts)
print('PARTS', len(parts), 'POLYS', tris)
bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True)
for o, _ in parts: o.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'alice-mirror.glb'), export_format='GLB',
    use_selection=True, export_animations=True, export_animation_mode='ACTIONS',
    export_apply=False, export_yup=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'alice-mirror.blend'))
print('GLB_SIZE', os.path.getsize(os.path.join(OUT, 'alice-mirror.glb')))
print('DONE')
