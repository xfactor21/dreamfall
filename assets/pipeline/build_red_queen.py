import bpy, math, random, os
from mathutils import Vector, Euler
random.seed(13)
OUT=os.environ.get('WL_OUT',os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=8; scene.cycles.device='CPU'; scene.cycles.use_denoising=True
scene.render.resolution_x=760; scene.render.resolution_y=980
scene.render.film_transparent=False
world=bpy.data.worlds.new('W'); scene.world=world; world.use_nodes=True
world.node_tree.nodes['Background'].inputs[0].default_value=(0.035,0.02,0.07,1)
world.node_tree.nodes['Background'].inputs[1].default_value=0.55

# ---------- MATERIALS (phase 3 palette: black / crimson / porcelain / gold) ----------
MAT_TEX={}
def mat(name,rgb,rough=.62,metal=0.0,emit=None,emit_str=0.7,sheen=None,
        tex=None,tex_scale=8.0,bump=0.15,var=0.35,coat=0.0,sheen_w=0.45):
    # v2: procedural texture (object coords) drives colour variation, bump, roughness.
    # NOTE: glTF ignores procedural nodes and exports linked Base Color as white,
    # so variation is baked to embedded image+normal textures after join (below).
    m=bpy.data.materials.new(name); m.use_nodes=True
    nt=m.node_tree; b=nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*rgb,1); b.inputs['Roughness'].default_value=rough
    b.inputs['Metallic'].default_value=metal
    if coat:
        try: b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=0.22
        except Exception: pass
    if emit: b.inputs['Emission Color'].default_value=(*emit,1); b.inputs['Emission Strength'].default_value=emit_str
    if sheen:
        try:
            b.inputs['Sheen Weight'].default_value=sheen_w
            b.inputs['Sheen Color'].default_value=(*sheen,1)
            b.inputs['Sheen Roughness'].default_value=0.42
        except Exception: pass
    if tex:
        MAT_TEX[name]=(rgb,tex,tex_scale,bump,var)
        tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value=(tex_scale,tex_scale,tex_scale)
        nt.links.new(tc.outputs['Object'],mp.inputs['Vector'])
        if tex=='wave':
            tx=nt.nodes.new('ShaderNodeTexWave'); tx.wave_type='BANDS'
            try: tx.bands_direction='DIAGONAL'
            except Exception: pass
            tx.inputs['Scale'].default_value=2.2; tx.inputs['Distortion'].default_value=3.0
            tx.inputs['Detail'].default_value=3.0; fac=tx.outputs['Fac']
        elif tex=='voronoi':
            tx=nt.nodes.new('ShaderNodeTexVoronoi')
            try: tx.feature='DISTANCE_TO_EDGE'
            except Exception: pass
            tx.inputs['Scale'].default_value=1.0; fac=tx.outputs['Distance']
        else:
            tx=nt.nodes.new('ShaderNodeTexNoise')
            tx.inputs['Scale'].default_value=1.6; tx.inputs['Detail'].default_value=4.0
            tx.inputs['Roughness'].default_value=0.72; fac=tx.outputs['Fac']
        nt.links.new(mp.outputs['Vector'],tx.inputs['Vector'])
        bmp=nt.nodes.new('ShaderNodeBump'); bmp.inputs['Strength'].default_value=bump
        bmp.inputs['Distance'].default_value=0.018
        nt.links.new(fac,bmp.inputs['Height']); nt.links.new(bmp.outputs['Normal'],b.inputs['Normal'])
        mr=nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['To Min'].default_value=max(0.05,rough*0.86); mr.inputs['To Max'].default_value=min(1.0,rough*1.16)
        nt.links.new(fac,mr.inputs['Value']); nt.links.new(mr.outputs['Result'],b.inputs['Roughness'])
    return m
PORCELAIN=mat('porcelain',(0.86,0.78,0.74),.30,sheen=(1,0.9,0.85),tex='voronoi',tex_scale=5.0,bump=0.10,var=0.13,coat=0.45)
PORC_SH  =mat('porcelain_shadow',(0.70,0.57,0.57),.42,tex='voronoi',tex_scale=5.0,bump=0.08,var=0.14,coat=0.3)
HOLLOW   =mat('hollow_cheek',(0.42,0.33,0.38),.55)
VIOLET_SH=mat('violet_shadow',(0.16,0.08,0.20),.6)
BLACK_V  =mat('black_velvet',(0.005,0.004,0.009),.62,sheen=(0.07,0.015,0.12),sheen_w=0.30,tex='noise',tex_scale=16.0,bump=0.10,var=0.12)
BLACK    =mat('black',(0.012,0.012,0.018),.5)
HAIR     =mat('hair_black',(0.004,0.004,0.010),.42,sheen=(0.05,0.10,0.26),sheen_w=0.30,tex='wave',tex_scale=2.4,bump=0.08,var=0.10)
CRIMSON  =mat('crimson_velvet',(0.075,0.0018,0.007),.54,sheen=(0.40,0.035,0.055),sheen_w=0.35,tex='noise',tex_scale=15.0,bump=0.10,var=0.14)
CRIM_D   =mat('crimson_dark',(0.065,0.0018,0.007),.52,sheen=(0.50,0.045,0.07),sheen_w=0.42,tex='noise',tex_scale=15.0,bump=0.10,var=0.14)
HEART_R  =mat('heart_red_gloss',(0.20,0.004,0.012),.22,tex='noise',tex_scale=7.0,bump=0.02,var=0.06,coat=0.65)
ROSE_R   =mat('rose_red',(0.16,0.003,0.010),.38,sheen=(0.60,0.08,0.11),sheen_w=0.42,tex='noise',tex_scale=12.0,bump=0.09,var=0.26)
HEART_GLOW=mat('heart_glow',(0.30,0.006,0.014),.25,emit=(0.85,0.03,0.05),emit_str=0.55)
IVORY    =mat('ivory_panel',(0.55,0.47,0.42),.46,sheen=(1,0.92,0.8),tex='noise',tex_scale=12.0,bump=0.10,var=0.16)
WHITE    =mat('collar_white',(0.78,0.74,0.72),.38,sheen=(0.9,0.9,1),tex='noise',tex_scale=14.0,bump=0.08,var=0.10)
GOLD     =mat('gold',(0.80,0.46,0.09),.28,1.0,tex='wave',tex_scale=3.0,bump=0.07,var=0.18)
SILVER   =mat('silver',(0.72,0.75,0.82),.24,1.0,tex='wave',tex_scale=4.0,bump=0.10,var=0.2)
STEEL_D  =mat('dark_steel',(0.065,0.065,0.085),.36,.85,tex='noise',tex_scale=10.0,bump=0.08,var=0.22)
LIP      =mat('lip_red',(0.20,0.003,0.010),.26,coat=0.55)
EYE_GLOW =mat('eye_glow',(0.55,0.03,0.03),.2,emit=(0.9,0.04,0.04),emit_str=1.1)
FLAME    =mat('candle_flame',(1,0.45,0.08),.3,emit=(1,0.35,0.05),emit_str=2.2)
WAX      =mat('candle_wax',(0.88,0.82,0.70),.55)
THORN    =mat('thorn_vine',(0.03,0.065,0.032),.68)
LEAF     =mat('leaf_dark',(0.016,0.17,0.055),.58)
ROSE_B   =mat('rose_black',(0.060,0.010,0.036),.42,sheen=(0.46,0.045,0.18),sheen_w=0.45,tex='noise',tex_scale=12.0,bump=0.09,var=0.3)
CRACK    =mat('crack_dark',(0.05,0.03,0.04),.8)
TEETH    =mat('teeth_white',(0.96,0.92,0.82),.22,coat=0.5)
MOUTH_D  =mat('mouth_dark',(0.16,0.008,0.018),.45)
BLUSH    =mat('blush_pink',(0.72,0.20,0.26),.5,sheen=(1,0.45,0.5))
# 0.15.3 Queen B x enemy-family: neon pink glow (teapot/trickster/knight),
# cyan accent (cheshire), glossy black, brighter crimson petals.
NEON     =mat('neon_pink',(0.55,0.02,0.22),.25,emit=(1.0,0.10,0.55),emit_str=1.6)
CYAN_G   =mat('cyan_glow',(0.02,0.35,0.45),.25,emit=(0.10,0.80,1.0),emit_str=1.2)
PETAL    =mat('petal_crimson',(0.14,0.002,0.010),.42,sheen=(0.75,0.06,0.10),sheen_w=0.5,tex='noise',tex_scale=11.0,bump=0.10,var=0.30)
PETAL_D  =mat('petal_black',(0.020,0.004,0.016),.48,sheen=(0.45,0.03,0.14),sheen_w=0.45,tex='noise',tex_scale=11.0,bump=0.10,var=0.28)
THORN_D  =mat('thorn_black',(0.008,0.010,0.008),.55,tex='noise',tex_scale=14.0,bump=0.12,var=0.2)

# ---------- HELPERS (same pattern as build_card_knight.py) ----------
parts=[]
def finish(o,bone,material,smooth=True):
    if material: o.data.materials.append(material)
    if smooth:
        for p in o.data.polygons: p.use_smooth=True
    parts.append((o,bone)); return o

def sculpt(o,amp=0.008,freq=6.0):
    me=o.data
    for v in me.vertices:
        p=v.co
        n=math.sin(p.x*freq*3.1+1.7)*math.sin(p.y*freq*2.3)*math.sin(p.z*freq*2.7+0.6)
        d=Vector((p.x,p.y,0))
        if d.length>1e-5:
            d.normalize(); v.co=p+d*(n*amp)
    me.update()

def ellipsoid(name,loc,scale,material,bone,rot=(0,0,0),amp=0.004):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=14,location=loc,rotation=rot)
    o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    sculpt(o,amp)
    return finish(o,bone,material)

def tube(name,p1,p2,r1,r2,material,bone,amp=0.003):
    p1,p2=Vector(p1),Vector(p2); d=p2-p1; L=d.length
    bpy.ops.mesh.primitive_cone_add(vertices=12,radius1=r1,radius2=r2,depth=L,location=(p1+p2)/2)
    o=bpy.context.object; o.name=name
    o.rotation_mode='QUATERNION'; o.rotation_quaternion=Vector((0,0,1)).rotation_difference(d.normalized())
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=False)
    sculpt(o,amp)
    return finish(o,bone,material)

def lathe(name,profile,material,bone,loc=(0,0,0),scale_xy=(1,1),fold=0.02,fold_freq=9,lean_y=0.0,seg=26):
    verts=[]; faces=[]
    for j,(r,z) in enumerate(profile):
        for i in range(seg):
            a=2*math.pi*i/seg
            rr=r+fold*math.sin(a*fold_freq+j*0.7)*(0.35+0.65*(1-j/max(1,len(profile)-1)))
            verts.append((math.cos(a)*rr*scale_xy[0], math.sin(a)*rr*scale_xy[1]+lean_y*(1.6-z), z))
    for j in range(len(profile)-1):
        for i in range(seg):
            a=j*seg+i; b=j*seg+(i+1)%seg; c=(j+1)*seg+(i+1)%seg; d2=(j+1)*seg+i
            faces.append((a,b,c,d2))
    bc=len(verts); verts.append((0,lean_y*(1.6-profile[0][1]),profile[0][1]))
    tc=len(verts); verts.append((0,lean_y*(1.6-profile[-1][1]),profile[-1][1]))
    top=(len(profile)-1)*seg
    for i in range(seg):
        faces.append((bc,(i+1)%seg,i)); faces.append((tc,top+i,top+(i+1)%seg))
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); me.update()
    o=bpy.data.objects.new(name,me); scene.collection.objects.link(o); o.location=loc
    sculpt(o,0.004)
    return finish(o,bone,material)

def box(name,loc,scale,material,bone,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(location=loc,rotation=rot)
    o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    bev=o.modifiers.new('bev','BEVEL'); bev.width=min(scale)*0.45; bev.segments=2
    bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier=bev.name)
    sculpt(o,0.002)
    return finish(o,bone,material)

def raw_box(name,loc,scale,material,bone,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(location=loc,rotation=rot)
    o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,bone,material,smooth=False)

def torus(name,loc,major,minor,material,bone,rot=(0,0,0),scale=(1,1,1)):
    bpy.ops.mesh.primitive_torus_add(major_segments=24,minor_segments=8,major_radius=major,minor_radius=minor,location=loc,rotation=rot)
    o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,bone,material)

def cone(name,loc,r,h,material,bone,rot=(0,0,0),scale=(1,1,1)):
    bpy.ops.mesh.primitive_cone_add(vertices=14,radius1=r,radius2=0.004,depth=h,location=loc,rotation=rot)
    o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    sculpt(o,0.003)
    return finish(o,bone,material)

def prism_xz(name,outline,thick,material,bone,loc=(0,0,0),rot=(0,0,0)):
    n=len(outline); verts=[]
    for (x,z) in outline: verts.append((x,-thick/2,z))
    for (x,z) in outline: verts.append((x, thick/2,z))
    faces=[tuple(range(n-1,-1,-1)), tuple(range(n,2*n))]
    for i in range(n):
        j=(i+1)%n; faces.append((i,j,j+n,i+n))
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); me.update()
    o=bpy.data.objects.new(name,me); scene.collection.objects.link(o); o.location=loc; o.rotation_euler=rot
    return finish(o,bone,material,smooth=False)

def heart_pts(size,n=36):
    pts=[]
    for i in range(n):
        t=2*math.pi*i/n
        x=16*math.sin(t)**3
        y=13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t)
        pts.append((x/32*size,(y+3)/32*size))
    return pts

def heart(name,loc,size,material,bone,flip=False,thick=0.03,rot=(0,0,0)):
    pts=heart_pts(size)
    if flip: pts=[(-x,-z) for x,z in pts]
    return prism_xz(name,pts,thick,material,bone,loc=loc,rot=rot)

def heart_outline(name,center,size,r,material,bone,tilt=0.0):
    # tube loop following the heart curve — the crown's red heart frame
    pts=heart_pts(size,40)
    cx,cy,cz=center
    world=[]
    for (x,z) in pts:
        world.append((cx+x, cy+math.sin(tilt)*z, cz+math.cos(tilt)*z))
    for i in range(len(world)):
        tube(f'{name}_{i}',world[i],world[(i+1)%len(world)],r,r,material,bone,amp=0.0)

def chain(name,pts,r0,r1,material,bone):
    # curved tapered strand through pts (hair clumps, brows, lash lines, trim, cracks)
    n=len(pts)-1
    for i in range(n):
        tube(f'{name}_{i}',pts[i],pts[i+1],r0+(r1-r0)*i/n,r0+(r1-r0)*(i+1)/n,material,bone,amp=0.0015)

def heart_puff(name,loc,size,material,bone,rot=(0,0,0),rim=True):
    # stepped puffy heart: gold rim behind, main heart, smaller raised heart in front
    x,y,z=loc
    if rim: heart(name+'_rim',(x,y+0.016,z),size*1.16,GOLD,bone,thick=0.020,rot=rot)
    heart(name,(x,y,z),size,material,bone,thick=0.042,rot=rot)
    heart(name+'_puff',(x,y-0.026,z+size*0.02),size*0.70,material,bone,thick=0.034,rot=rot)
    ellipsoid(name+'_gloss',(x-size*0.15,y-0.046,z+size*0.20),(size*0.055,size*0.028,size*0.10),IVORY,bone)

def petal(name,loc,scale,material,bone,rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8,ring_count=6,location=loc,rotation=rot)
    o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    sculpt(o,0.003)
    return finish(o,bone,material)

def rose(name,loc,s,material,bone,rot=(0,0,0)):
    # v2 rose: tight bud + 3 cupped petal rings (inner upright -> outer open), faces -Y
    x,y,z=loc
    cone(name+'_bud',(x,y-0.030*s,z),0.034*s,0.075*s,material,bone,rot=(1.35,0,0))
    torus(name+'_spiral',(x,y-0.058*s,z),0.020*s,0.008*s,material,bone,rot=(1.35,0,0))
    rings=[(4,0.038,0.042,0.030,-0.030,0.85),(6,0.066,0.056,0.042,-0.014,0.45),(7,0.094,0.068,0.052,0.004,0.12)]
    for ri,(cnt,rad,plen,pwid,yoff,cup) in enumerate(rings):
        for i in range(cnt):
            a=(i+ri*0.5)/cnt*2*math.pi
            petal(f'{name}_r{ri}p{i}',(x+math.cos(a)*rad*s,y+yoff*s,z+math.sin(a)*rad*s),
                  (plen*s,0.016*s,pwid*s),material,bone,
                  rot=(math.sin(a)*cup,-a,-math.cos(a)*cup))
    for i,la in enumerate((0.6,2.6)):
        cone(f'{name}_leaf{i}',(x+math.cos(la)*0.13*s,y+0.01*s,z+math.sin(la)*0.11*s-0.02*s),
             0.034*s,0.15*s,LEAF,bone,rot=(0,1.35,la),scale=(1,0.32,1))

# =+
# PHASE 1 — BLOCKOUT SILHOUETTE (tall gaunt queen, faces -Y)
# gown hem z0 -> waist 1.55 -> shoulders 2.25 -> head 2.62 -> crown 3.65
# ============================================================
# --- Gown skirt: black velvet lathe, deep folds, train lean to +Y (back)
lathe('gown_skirt',[(0.98,0.02),(0.94,0.14),(0.78,0.45),(0.60,0.85),(0.42,1.22),(0.27,1.50),(0.23,1.60)],
      BLACK_V,'skirt',scale_xy=(1.0,0.80),fold=0.078,fold_freq=12,lean_y=0.10,seg=38)
# train: flattened sweep behind
ellipsoid('gown_train',(0,0.62,0.10),(0.58,0.72,0.13),BLACK_V,'skirt',amp=0.01)
ellipsoid('train_lining',(0,0.78,0.045),(0.46,0.55,0.05),CRIM_D,'skirt',amp=0.008)
# Queen B layered petal skirt: 4 tiers of overlapping pointed petals,
# alternating crimson/black, neon-pink hem ring (enemy-family glow).
for tier,(tz,tr,tn,pl) in enumerate([(0.18,0.94,16,0.62),(0.55,0.76,14,0.55),(0.92,0.58,12,0.48),(1.26,0.40,10,0.40)]):
    for i in range(tn):
        a=i/tn*2*math.pi+tier*0.22
        x,y=math.sin(a)*tr,-math.cos(a)*tr*0.80+0.06
        petal(f'gown_petal_{tier}_{i}',(x,y,tz+pl*0.42),(0.185,0.075,pl*0.52),
              PETAL if (i+tier)%2==0 else PETAL_D,'skirt',rot=(0.30*math.cos(a),-0.30*math.sin(a),a))
torus('neon_hem_ring',(0,0.08,0.10),0.99,0.014,NEON,'skirt',scale=(1,0.80,1))
torus('neon_waist_ring',(0,0,1.60),0.245,0.010,NEON,'torso',scale=(1,0.76,1))
# crimson side drapes: 3 layered pointed falls per side, gold-edged (v2)
for s in (-1,1):
    for k in range(3):
        prism_xz(f'drape_{s}_{k}',[(0,0.16),(s*0.10,-0.04),(s*0.24,0.10),(s*0.15,1.42),(s*0.03,1.50)],
                 0.030,CRIMSON if k<2 else CRIM_D,'skirt',
                 loc=(s*(0.14+k*0.15),-0.60+k*0.045,0.07),rot=(-0.27,0,s*(0.05+k*0.05)))
        if k==2:
            chain(f'drape_edge_{s}_{k}',[(s*(0.24+k*0.15),-0.62+k*0.045,0.16),(s*(0.30+k*0.13),-0.45,0.85),
                  (s*(0.28+k*0.10),-0.28,1.48)],0.0075,0.006,GOLD,'skirt')
# front panel (black, gold-edged, pointed hem) carrying the descending hearts
prism_xz('front_panel',[(-0.34,0.20),(0,-0.02),(0.34,0.20),(0.145,1.60),(-0.145,1.60)],0.04,BLACK,'skirt',
         loc=(0,-0.665,0.06),rot=(-0.27,0,0))
# ivory inner strip, pointed (Queen A card-panel read)
prism_xz('front_ivory',[(-0.13,0.24),(0,0.06),(0.13,0.24),(0.062,1.52),(-0.062,1.52)],0.045,PETAL_D,'skirt',
         loc=(0,-0.685,0.06),rot=(-0.27,0,0))

# --- Corset torso: crimson lathe, wasp waist, bust
lathe('corset',[(0.23,1.50),(0.175,1.66),(0.19,1.84),(0.26,1.99),(0.23,2.13),(0.15,2.26),(0.105,2.33)],
      CRIM_D,'torso',scale_xy=(1.0,0.74),fold=0.013,fold_freq=16,seg=32)
for s in (-1,1):  # bust cups + slashed shoulder puffs
    ellipsoid(f'bust_{s}',(s*0.105,-0.125,2.02),(0.105,0.085,0.11),CRIMSON,'torso')
torus('corset_top_trim',(0,0,2.245),0.165,0.014,GOLD,'torso',scale=(1,0.74,1))
torus('corset_bot_trim',(0,0,1.545),0.228,0.014,GOLD,'torso',scale=(1,0.76,1))
for i,xoff in enumerate((-0.165,-0.085,0.085,0.165)):  # boning seams
    chain(f'boning{i}',[(xoff*0.82,-0.150,1.58),(xoff,-0.198,1.86),(xoff*0.88,-0.172,2.14)],0.0085,0.0075,GOLD,'torso')
# black shoulder yoke / puff sleeves base
for s in (-1,1):
    ellipsoid(f'shoulder_puff_{s}',(s*0.255,0,2.24),(0.095,0.085,0.09),BLACK_V,'torso')

# --- Neck + GAUNT PORCELAIN heart-face (v4, 0.15 redesign): long oval
# skull tapering to a small pointed chin, hollow cheeks, heavy-lidded
# symmetric eyes under stern arched brows, straight nose, SMALL dark
# heart lips. No grin, no teeth, no blush — sinister, not clownish.
# Madness Returns lesson: the Queen is Alice's dark mirror, so she keeps
# Alice's bone structure stretched gaunt; Burton lesson: heart lips.
tube('neck',(0,0,2.26),(0,-0.01,2.56),0.060,0.050,PORCELAIN,'head')
torus('choker',(0,-0.008,2.475),0.058,0.016,BLACK_V,'head',rot=(0.18,0,0),scale=(1,0.88,1))
def queen_head_mesh():
    # One sculpted surface (profile lathe, Catmull-Rom sampled, gaussian
    # cheekbone/hollow/socket/brow shaping) — gaunt heart-face, no
    # ellipsoid-cluster lumps. Front = -Y.
    prof=[(2.495,0.018,-0.055,-0.015),(2.520,0.052,-0.075,0.005),
          (2.550,0.074,-0.085,0.030),(2.590,0.093,-0.095,0.055),
          (2.640,0.110,-0.105,0.075),(2.690,0.121,-0.115,0.090),
          (2.735,0.125,-0.120,0.095),(2.790,0.121,-0.120,0.098),
          (2.840,0.110,-0.112,0.095),(2.885,0.090,-0.095,0.085),
          (2.920,0.052,-0.065,0.065),(2.940,0.020,-0.030,0.040)]
    rings=[]; ext=[prof[0]]+prof+[prof[-1]]
    for i in range(len(prof)-1):
        p0,p1,p2,p3=ext[i],ext[i+1],ext[i+2],ext[i+3]
        for k in range(4):
            t=k/4
            rings.append(tuple(0.5*((2*p1[j])+(-p0[j]+p2[j])*t+
                (2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t*t+
                (-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t*t*t) for j in range(4)))
    rings.append(prof[-1])
    SEG=44; verts=[]; faces=[]
    def gauss(x,z,cx,cz,sx,sz):
        return math.exp(-(((x-cx)/sx)**2+((z-cz)/sz)**2))
    for (z,rx,fy,by) in rings:
        cy,ry=(fy+by)/2,(by-fy)/2
        for i in range(SEG):
            a=2*math.pi*i/SEG; ca,sa=math.cos(a),math.sin(a)
            x=rx*math.copysign(abs(ca)**0.85,ca)
            y=cy+ry*math.copysign(abs(sa)**0.90,sa)
            if sa<-0.15:
                for sx in (-1,1):
                    y-=0.006*gauss(x,z,sx*0.078,2.675,0.030,0.028)  # cheekbone
                    y+=0.006*gauss(x,z,sx*0.062,2.600,0.032,0.030)  # hollow
                    y+=0.007*gauss(x,z,sx*0.062,2.735,0.030,0.024)  # socket
                y-=0.004*gauss(x,z,0,2.795,0.075,0.018)             # brow ridge
                y-=0.003*gauss(x,z,0,2.515,0.024,0.016)             # chin pad
            verts.append((x,y,z))
    for j in range(len(rings)-1):
        for i in range(SEG):
            a=j*SEG+i; b=j*SEG+(i+1)%SEG
            faces.append((a,b,b+SEG,a+SEG))
    verts.append((0,-0.035,2.490)); bi=len(verts)-1
    for i in range(SEG): faces.append(((i+1)%SEG,i,bi))
    top=(len(rings)-1)*SEG
    verts.append((0,0.005,2.945)); ti=len(verts)-1
    for i in range(SEG): faces.append((top+i,top+(i+1)%SEG,ti))
    me=bpy.data.meshes.new('head'); me.from_pydata(verts,[],faces); me.update()
    o=bpy.data.objects.new('head',me); scene.collection.objects.link(o)
    return finish(o,'head',PORCELAIN)
queen_head_mesh()
for s in (-1,1):
    ex=s*0.062; ez=2.735
    # high sharp cheekbone + hollow beneath (gaunt, sculpted)
    ellipsoid(f'ear_{s}',(s*0.130,0.010,2.70),(0.022,0.034,0.054),PORCELAIN,'head',rot=(0,s*0.35,0))
    # heavy-lidded almond eye: violet socket, narrow white, small red iris
    ellipsoid(f'socket_{s}',(ex,-0.110,ez),(0.050,0.024,0.037),PORC_SH,'head',rot=(0,0,s*0.12))
    ellipsoid(f'eye_{s}',(ex,-0.126,ez-0.004),(0.040,0.020,0.026),WHITE,'head',rot=(0,0,s*0.12))
    ellipsoid(f'iris_{s}',(ex,-0.140,ez-0.007),(0.0125,0.009,0.015),EYE_GLOW,'head')
    ellipsoid(f'pupil_{s}',(ex,-0.150,ez-0.006),(0.0075,0.006,0.011),BLACK,'head')
    ellipsoid(f'eye_glint_{s}',(ex-0.006,-0.156,ez+0.004),(0.004,0.003,0.004),WHITE,'head')
    # drooping upper lid shell = contemptuous half-mast stare
    ellipsoid(f'lid_{s}',(ex,-0.126,ez+0.016),(0.047,0.023,0.022),PORC_SH,'head',rot=(0.3,0,s*0.16))
    lash_pts=[(ex+t*0.042,-0.144,ez+0.014+(1-t*t)*0.008+t*s*0.010) for t in (-1,-0.5,0,0.5,1)]
    chain(f'lashline_{s}',lash_pts,0.006,0.004,BLACK,'head')
    for i,t in enumerate((-0.8,-0.3,0.25,0.8)):
        cone(f'lash_{s}{i}',(ex+t*0.042,-0.144,ez+0.018+(1-t*t)*0.007+t*s*0.010),
             0.004,0.028,BLACK,'head',rot=(-1.1,0,s*(0.25+0.3*t)),scale=(1,0.45,1))
    chain(f'lowerlid_{s}',[(ex+t*0.036,-0.138,ez-0.030-(1-t*t)*0.006) for t in (-1,0,1)],
          0.0035,0.003,CRACK,'head')
    # stern brow: inner end low + angled, high arch, long tail
    brow_pts=[(s*(0.016+u*0.092),-0.124+u*0.014,2.798+math.sin(u*math.pi)*0.034-u*0.020)
              for u in (0,0.33,0.66,1.0)]
    chain(f'brow_{s}',brow_pts,0.0095,0.004,BLACK,'head')
# long straight nose, narrow tip
chain('nose_bridge',[(0,-0.120,2.775),(0,-0.140,2.705),(0,-0.148,2.665)],0.016,0.013,PORCELAIN,'head')
ellipsoid('nose_tip',(0,-0.152,2.652),(0.023,0.022,0.022),PORC_SH,'head')
for s in (-1,1):
    ellipsoid(f'nose_wing_{s}',(s*0.026,-0.138,2.642),(0.016,0.015,0.013),PORC_SH,'head')
    ellipsoid(f'nostril_{s}',(s*0.012,-0.154,2.636),(0.0065,0.005,0.0045),CRACK,'head')
    # faint nasolabial shadow from nose wing toward mouth corner
    chain(f'nasolabial_{s}',[(s*0.034,-0.130,2.630),(s*0.048,-0.120,2.595),(s*0.050,-0.110,2.568)],
          0.003,0.0024,HOLLOW,'head')
# SMALL heart lips: two lobes + pointed lower lip, corners level/down.
# The mouth is a sealed heart — she does not need to grin to threaten.
for s in (-1,1):
    ellipsoid(f'lip_lobe_{s}',(s*0.026,-0.102,2.560),(0.034,0.012,0.011),LIP,'head',rot=(0,0,-s*0.18))
ellipsoid('lip_lower',(0,-0.104,2.542),(0.036,0.012,0.012),LIP,'head')
chain('mouth_line',[(x,-0.112,2.552-abs(x)*0.10) for x in (-0.044,-0.022,0,0.022,0.044)],
      0.0035,0.0035,MOUTH_D,'head')
ellipsoid('beauty_mark',(0.058,-0.104,2.578),(0.006,0.004,0.006),CRACK,'head')
# one fine porcelain crack on her left cheek (kept, subtler)
chain('crack_main',[(0.082,-0.112,2.705),(0.104,-0.096,2.660),(0.098,-0.100,2.622)],
      0.003,0.0022,CRACK,'head')
chain('crack_br1',[(0.104,-0.096,2.660),(0.122,-0.082,2.642)],0.0024,0.0016,CRACK,'head')

# Queen B signature: half her face buried in red roses (her right, x<0),
# one porcelain half + red eye left visible.
for i,(rx,ry,rz,rs) in enumerate([(-0.085,-0.105,2.80,1.15),(-0.115,-0.085,2.68,1.0),
        (-0.070,-0.115,2.58,0.9),(-0.125,-0.060,2.90,0.85),(-0.045,-0.120,2.70,0.8),
        (-0.100,-0.095,2.48,0.75)]):
    rose(f'face_rose{i}',(rx,ry,rz),rs,ROSE_R if i%2==0 else ROSE_B,'head')
chain('face_vine',[(-0.13,-0.07,2.94),(-0.15,-0.09,2.70),(-0.12,-0.08,2.46)],0.014,0.010,THORN_D,'head')
for i in range(5):
    cone(f'face_thorn{i}',(-0.15,-0.10,2.88-i*0.10),0.010,0.06,THORN_D,'head',rot=(-0.9,0,0.7))
heart('face_heart_charm',(0.155,-0.06,2.62),0.07,HEART_GLOW,'head',thick=0.02)

# --- Huge black swept hair (v2: tapered strand clumps over a dark under-mass,
#     flame peaks + side wings swept back, front sweep framing the face)
ellipsoid('hair_mass',(0,0.13,2.96),(0.250,0.200,0.280),HAIR,'hair',rot=(0.35,0,0),amp=0.010)
ellipsoid('hair_under',(0,0.22,2.62),(0.230,0.140,0.340),HAIR,'hair',amp=0.008)
for s in (-1,1):
    for i in range(3):  # Queen B: long black waves falling past shoulders
        chain(f'hair_peak_{s}{i}',[(s*(0.035+i*0.046),-0.02+i*0.032,2.94+i*0.02),
              (s*(0.20+i*0.05),0.02+i*0.03,2.62-i*0.05),
              (s*(0.24+i*0.045),0.06+i*0.03,2.28-i*0.09)],0.075,0.022,HAIR,'hair')
    for i in range(2):  # side falls framing the rose mask / pale cheek
        chain(f'hair_wing_{s}{i}',[(s*0.155,0.02+i*0.042,2.86-i*0.03),
              (s*0.27,0.0+i*0.04,2.55-i*0.06),
              (s*0.30,0.05+i*0.03,2.22-i*0.10)],0.068,0.020,HAIR,'hair')
    for i in range(3):  # face-framing locks
        chain(f'hair_lock_{s}{i}',[(s*(0.168+i*0.026),-0.030+i*0.032,2.84),
              (s*(0.208+i*0.030),-0.048+i*0.032,2.60),
              (s*(0.190+i*0.036),-0.030+i*0.042,2.34-i*0.055)],0.042,0.014,HAIR,'hair')
for i in range(7):  # back fall clumps
    x=-0.18+i*0.06
    chain(f'hair_fall{i}',[(x,0.24,2.90),(x*1.16,0.325,2.55),(x*1.28,0.365,2.17-abs(x)*0.35)],
          0.068,0.019,HAIR,'hair')

# --- High white collar points (cutscene) with crimson inner points
for s in (-1,1):
    prism_xz(f'collar_point_{s}',[(s*0.02,-0.12),(s*0.42,0.30),(s*0.24,-0.04)],0.035,PETAL_D,'collar',
             loc=(0,0.10,2.28),rot=(0.22,0,0))
    prism_xz(f'collar_inner_{s}',[(s*0.03,-0.02),(s*0.28,0.26),(s*0.13,0.02)],0.04,CRIMSON,'collar',
             loc=(0,0.07,2.28),rot=(0.22,0,0))
prism_xz('collar_back',[(-0.30,0),(0.30,0),(0.20,0.55),(-0.20,0.55)],0.035,PETAL_D,'collar',
         loc=(0,0.17,2.26),rot=(0.30,0,0))
for s in (-1,1):  # gold trim along collar point edges
    chain(f'collar_trim_{s}',[(s*0.04,0.03,2.18),(s*0.24,0.02,2.38),(s*0.42,0.02,2.56)],0.010,0.007,GOLD,'collar')
    chain(f'collar_trim2_{s}',[(s*0.24,0.06,2.24),(s*0.34,0.04,2.42),(s*0.42,0.02,2.56)],0.008,0.006,GOLD,'collar')
torus('collar_necklace',(0,-0.02,2.33),0.105,0.009,GOLD,'collar',rot=(0.35,0,0),scale=(1,0.8,1))
heart('throat_heart',(0,-0.135,2.30),0.11,HEART_GLOW,'collar',thick=0.03)
for s in (-1,1):  # Queen B giant rose epaulettes
    rose(f'shoulder_rose_{s}',(s*0.30,-0.06,2.30),1.25,ROSE_R,'collar')
    rose(f'shoulder_rose2_{s}',(s*0.20,-0.13,2.14),0.85,ROSE_B,'collar')

# --- Crown (Queen B): black thorn-vine crown, glowing hearts, dangling charms,
# gold heart finial (family gold), cyan dew drops (cheshire accent)
for k,(cr,cz,tilt) in enumerate([(0.30,3.06,0.10),(0.26,3.14,-0.14),(0.20,3.22,0.22)]):
    torus(f'thorn_crown{k}',(0,0.02,cz),cr,0.016,THORN_D,'crown',rot=(tilt,0.12*k,0),scale=(1,0.82,1))
for i in range(18):
    a=i/18*2*math.pi
    x,y=math.sin(a)*0.29,-math.cos(a)*0.24+0.02
    cone(f'crown_thorn{i}',(x,y,3.16+0.05*math.sin(a*3)),0.013,0.13,THORN_D,'crown',
         rot=(math.cos(a)*0.55,math.sin(a)*0.55,0))
for i,(hx,hz,hs) in enumerate([(0,3.28,0.15),(-0.24,3.16,0.10),(0.24,3.16,0.10)]):
    heart(f'crown_heart{i}',(hx,-0.10,hz),hs,HEART_GLOW,'crown',thick=0.035)
    pass # no rings: thorn crown reads cleaner
for s in (-1,1):
    for i in range(4):
        torus(f'charm_link_{s}_{i}',(s*0.31,-0.04,3.02-i*0.055),0.018,0.005,GOLD,'crown',
              rot=(0,math.radians(90) if i%2 else 0,0))
    heart(f'charm_heart_{s}',(s*0.31,-0.04,2.76),0.09,HEART_GLOW,'crown',thick=0.022)
    ellipsoid(f'cyan_dew_{s}',(s*0.20,-0.14,3.02),(0.018,0.018,0.026),CYAN_G,'crown')
rose('crown_rose',(-0.26,-0.10,3.02),0.7,ROSE_R,'crown')
rose('crown_rose2',(0.27,-0.08,3.06),0.55,ROSE_B,'crown')

# --- Long thin arms, striped sleeves, white cuff points, claw hands
# R = her right (x<0) holds axe; L = her left (x>0) raises to cage chain
ARM={'R':(-1,(-0.30,0,2.22),(-0.52,-0.05,1.84),(-0.60,-0.17,1.40)),
     'L':( 1,( 0.30,0,2.22),( 0.52,-0.05,1.84),( 0.60,-0.17,1.40))}
for side,(sx,sh,el,wr) in ARM.items():
    tube(f'upper_arm_{side}',sh,el,0.062,0.046,BLACK_V,f'upper_arm.{side}')
    for i,t in enumerate((0.3,0.55,0.8)):
        p=tuple(sh[k]+(el[k]-sh[k])*t for k in range(3))
        torus(f'sleeve_ring_{side}{i}',p,0.056-0.008*i,0.013,CRIMSON,f'upper_arm.{side}',rot=(0,sx*0.5,0))
    tube(f'forearm_{side}',el,wr,0.044,0.030,BLACK_V,f'forearm.{side}')
    for i,t in enumerate((0.35,0.7)):
        p=tuple(el[k]+(wr[k]-el[k])*t for k in range(3))
        torus(f'fore_ring_{side}{i}',p,0.040-0.006*i,0.011,CRIMSON,f'forearm.{side}',rot=(0.3,sx*0.2,0))
    for i in range(4):  # white cuff points
        a=i/4*2*math.pi
        cone(f'cuff_{side}{i}',(wr[0]+math.cos(a)*0.05,wr[1]+math.sin(a)*0.05,wr[2]+0.02),
             0.018,0.09,WHITE,f'forearm.{side}',rot=(math.pi+math.sin(a)*0.5,math.cos(a)*0.5,0))
    ellipsoid(f'hand_{side}',(wr[0],wr[1]-0.02,wr[2]-0.09),(0.045,0.040,0.085),PORCELAIN,f'hand.{side}')
    for i in range(4):  # long claw fingers + red nails
        fx=wr[0]-0.045+i*0.03
        tube(f'claw_{side}{i}',(fx,wr[1]-0.05,wr[2]-0.15),(fx+(i-1.5)*0.012,wr[1]-0.09,wr[2]-0.34),
             0.013,0.007,PORCELAIN,f'hand.{side}')
        cone(f'nail_{side}{i}',(fx+(i-1.5)*0.013,wr[1]-0.095,wr[2]-0.385),0.008,0.07,LIP,f'hand.{side}',
             rot=(math.pi-0.2,0,0))
    tube(f'thumb_{side}',(wr[0]-sx*0.04,wr[1]-0.05,wr[2]-0.10),(wr[0]-sx*0.09,wr[1]-0.09,wr[2]-0.24),
         0.013,0.008,PORCELAIN,f'hand.{side}')

# --- Giant tailor scissors (Queen B) in elongated thorn right arm.
# Bone stays 'axe' so boss clips/brain keep working; blades silver (family
# metal), black thorn handles, gold pivot heart, neon edge glow.
AX=-0.84; AY=-0.26
for i in range(7):  # thorn vine wrapping the whole right arm
    t=i/6; px=-0.30-0.30*t; pz=2.22-0.82*t
    torus(f'arm_vine{i}',(px,-0.02-0.13*t,pz),0.062-0.026*t,0.013,THORN_D,'forearm.R' if t>0.5 else 'upper_arm.R',rot=(0.5,-0.5,0))
    cone(f'arm_thorn{i}',(px-0.07,-0.08-0.10*t,pz),0.012,0.09,THORN_D,'forearm.R' if t>0.5 else 'upper_arm.R',rot=(0,1.15,0))
for i in range(5):  # left petal sleeve falls
    prism_xz(f'sleeve_petal{i}',[(-0.07,0),(0,-0.34),(0.07,0)],0.024,PETAL if i%2 else PETAL_D,
             'forearm.L',loc=(0.55+0.03*i,-0.10,1.78-0.05*i),rot=(0.15,0,0.25))
# scissor handles (two black loops) at hand height, blades down-forward
torus('scissor_loop_a',(AX-0.085,AY,1.52),0.105,0.020,THORN_D,'axe',rot=(0,0.35,0.25),scale=(1,1,1.35))
torus('scissor_loop_b',(AX+0.085,AY,1.52),0.105,0.020,THORN_D,'axe',rot=(0,-0.35,-0.25),scale=(1,1,1.35))
tube('scissor_shank_a',(AX-0.07,AY,1.44),(AX+0.02,AY,1.16),0.024,0.020,STEEL_D,'axe')
tube('scissor_shank_b',(AX+0.07,AY,1.44),(AX-0.02,AY,1.16),0.024,0.020,STEEL_D,'axe')
heart('scissor_pivot',(AX,AY-0.035,1.14),0.13,HEART_GLOW,'axe',thick=0.04)
torus('scissor_pivot_ring',(AX,AY-0.03,1.14),0.075,0.012,GOLD,'axe',rot=(math.radians(90),0,0))
for sgn,nm in ((-1,'a'),(1,'b')):  # long crossed silver blades, neon edge
    prism_xz(f'scissor_blade_{nm}',[(sgn*0.015,1.16),(sgn*0.10,1.10),(sgn*0.16,0.30),(sgn*0.10,0.06),(sgn*0.02,0.42)],
             0.026,SILVER,'axe',loc=(AX,AY,0))
    chain(f'scissor_edge_{nm}',[(AX+sgn*0.10,AY-0.018,1.08),(AX+sgn*0.155,AY-0.018,0.32),(AX+sgn*0.10,AY-0.018,0.08)],
          0.008,0.005,NEON,'axe')
rose('scissor_rose',(AX-0.10,AY-0.05,1.34),0.6,ROSE_R,'axe')

# ============================================================
# PHASE 2 — SCULPT DETAIL: hearts down panel, corset lacing,
# cracks, thorn roses at hem, gold trim, cage + FX props
# ============================================================
# descending puffy red hearts on ivory panel (cutscene signature), gold-rimmed
for i,(z,size,xoff) in enumerate([(1.34,0.85,0),(1.06,1.05,0.03),(0.79,0.9,-0.06),(0.46,1.25,0)]):
    y=-0.735+z*0.27
    rose(f'panel_rose{i}',(xoff,y,z),size,ROSE_R if i%2==0 else ROSE_B,'skirt')
heart('panel_heart_glow',(0,-0.62,0.98),0.12,HEART_GLOW,'skirt',thick=0.03)
# Queen B thorn vines spiralling the gown + corset, thorns out
for i in range(26):
    t=i/25; a=t*math.pi*4.2+0.6; r=0.92-0.62*t; z=0.16+1.38*t
    x,y=math.sin(a)*r,-math.cos(a)*r*0.80+0.05
    ellipsoid(f'gown_vine{i}',(x,y,z),(0.030,0.030,0.055),THORN_D,'skirt')
    if i%2==0:
        cone(f'gown_thorn{i}',(x+math.sin(a)*0.07,y-math.cos(a)*0.06,z),0.013,0.10,THORN_D,'skirt',
             rot=(-math.cos(a)*1.1,math.sin(a)*1.1,0))
for i in range(10):
    t=i/9; a=t*math.pi*3.0; x=math.sin(a)*0.21; y=-math.cos(a)*0.16
    ellipsoid(f'corset_vine{i}',(x,y,1.56+0.62*t),(0.020,0.020,0.038),THORN_D,'torso')
# gold trim tubes along panel edges + hem + waist
for s in (-1,1):
    tube(f'panel_trim_{s}',(s*0.35,-0.68,0.08),(s*0.145,-0.27,1.62),0.016,0.013,GOLD,'skirt')
    tube(f'drape_trim_{s}',(s*0.40,-0.62,0.14),(s*0.26,-0.26,1.50),0.012,0.010,GOLD,'skirt')
torus('hem_trim',(0,0.10,0.07),0.96,0.016,GOLD,'skirt',scale=(1,0.80,1))
for i in range(28):  # scalloped gold bead hem
    a=i/28*2*math.pi
    ellipsoid(f'hem_bead{i}',(math.cos(a)*0.965,0.10+math.sin(a)*0.772,0.055),(0.021,0.021,0.021),GOLD,'skirt')
torus('waist_belt',(0,0,1.58),0.235,0.030,BLACK,'torso',scale=(1,0.76,1))
heart('belt_heart',(0,-0.20,1.56),0.16,HEART_GLOW,'torso',thick=0.04)
torus('belt_ring',(0,-0.20,1.56),0.095,0.013,GOLD,'torso',rot=(math.radians(90),0,0))
# glowing chest heart = weak point, gold ring (DESIGN.md)
heart('chest_heart',(0,-0.205,2.06),0.23,HEART_GLOW,'torso',thick=0.05)
torus('chest_ring',(0,-0.205,2.06),0.135,0.015,GOLD,'torso',rot=(math.radians(90),0,0))
# corset gold lacing crosses down the front + ivory inset
prism_xz('corset_ivory',[(-0.085,1.60),(0.085,1.60),(0.11,1.98),(-0.11,1.98)],0.03,BLACK_V,'torso',loc=(0,-0.165,0))
for i in range(5):
    z=1.66+i*0.075; y=-0.185-(0.02 if z>1.85 else 0)
    tube(f'lace_a{i}',(-0.055,y,z),(0.055,y,z+0.055),0.007,0.007,GOLD,'torso',amp=0)
    tube(f'lace_b{i}',(0.055,y,z),(-0.055,y,z+0.055),0.007,0.007,GOLD,'torso',amp=0)
for s in (-1,1):  # gold piping up corset sides
    tube(f'corset_pipe_{s}',(s*0.20,-0.10,1.58),(s*0.23,-0.09,2.12),0.011,0.009,GOLD,'torso')
# porcelain forehead crack (cheek crack is in the face build above)
crack2=[(-0.055,-0.150,2.875),(-0.035,-0.163,2.815),(-0.060,-0.155,2.765)]
for i in range(len(crack2)-1):
    tube(f'crack_fore{i}',crack2[i],crack2[i+1],0.004,0.003,CRACK,'head',amp=0)
# thorn vine + roses around hem (hybrid B) and climbing front panel
torus('thorn_vine',(0,0.10,0.16),0.90,0.022,THORN,'skirt',scale=(1,0.80,1),rot=(0.03,0,0))
torus('thorn_vine2',(0,0.09,0.30),0.82,0.016,THORN,'skirt',scale=(1,0.80,1),rot=(-0.04,0,0.2))
for i in range(22):
    a=i/22*2*math.pi
    x,y=math.cos(a)*0.90,0.10+math.sin(a)*0.72
    cone(f'hem_thorn{i}',(x,y,0.20+0.05*math.sin(a*3)),0.016,0.11,THORN,'skirt',
         rot=(math.sin(a)*1.1,-math.cos(a)*1.1,0))
for i,(a,s,mm) in enumerate([(-2.2,0.9,ROSE_B),(-1.35,1.0,ROSE_R),
                              (-0.45,0.85,ROSE_B),(2.7,0.85,ROSE_B)]):
    rose(f'hem_rose{i}',(math.cos(a)*0.88,0.10+math.sin(a)*0.70,0.20),s,mm,'skirt')
for i in range(6):  # vine climbing beside front panel
    z=0.25+i*0.22; x=0.30-i*0.028; y=-0.70+z*0.27
    ellipsoid(f'climb_vine{i}',(x,y,z),(0.022,0.022,0.07),THORN,'skirt')
    cone(f'climb_thorn{i}',(x+0.04,y-0.02,z),0.012,0.08,THORN,'skirt',rot=(0,-1.2,0))
rose('panel_rose',(0.27,-0.52,0.72),0.6,ROSE_B,'skirt')
rose('waist_rose',(-0.22,-0.15,1.62),0.8,ROSE_B,'torso')
# pointed shoe tips peeking under gown (glide hides feet)
for s in (-1,1):
    cone(f'shoe_tip_{s}',(s*0.18,-0.78,0.05),0.055,0.30,BLACK,'skirt',rot=(math.radians(100),0,0),scale=(1,1,0.55))
    heart(f'shoe_heart_{s}',(s*0.18,-0.80,0.10),0.07,HEART_R,'skirt',thick=0.02)
# skirt fold ridges following the bell (front, sides, back) + valley shadow cords
for i,a in enumerate((-1.2,-0.8,-0.42,0.42,0.8,1.2,2.6,3.14,-2.6)):
    chain(f'fold_ridge{i}',[(math.sin(a)*0.96,-math.cos(a)*0.77+0.10,0.08),
          (math.sin(a)*0.63,-math.cos(a)*0.50+0.06,0.80),
          (math.sin(a)*0.30,-math.cos(a)*0.24+0.02,1.47)],0.017,0.010,
          CRIM_D if abs(a)<1.4 else BLACK,'skirt')
    a2=a+0.21
    chain(f'fold_valley{i}',[(math.sin(a2)*0.93,-math.cos(a2)*0.74+0.10,0.09),
          (math.sin(a2)*0.60,-math.cos(a2)*0.48+0.06,0.80),
          (math.sin(a2)*0.29,-math.cos(a2)*0.23+0.02,1.46)],0.012,0.008,BLACK,'skirt')

# --- Cage prop (scale 0 except cage_tap): chain, dome bars, heart lock
CX,CY=0.82,-0.18
for i in range(5):
    torus(f'chain_link{i}',(CX,CY,3.20-i*0.07),0.032,0.009,STEEL_D,'cage',
          rot=(0,math.radians(90) if i%2 else 0,0))
torus('cage_top_ring',(CX,CY,2.88),0.07,0.014,GOLD,'cage')
for i in range(8):  # open dome ribs
    a=i/8*2*math.pi
    tube(f'cage_rib{i}',(CX+math.cos(a)*0.34,CY+math.sin(a)*0.34,2.48),
         (CX+math.cos(a)*0.10,CY+math.sin(a)*0.10,2.84),0.011,0.009,STEEL_D,'cage',amp=0)
torus('cage_dome_ring',(CX,CY,2.70),0.24,0.010,STEEL_D,'cage')
torus('cage_rim_top',(CX,CY,2.48),0.345,0.018,STEEL_D,'cage')
torus('cage_rim_mid',(CX,CY,2.05),0.345,0.012,STEEL_D,'cage')
for i in range(12):
    a=i/12*2*math.pi
    tube(f'cage_bar{i}',(CX+math.cos(a)*0.34,CY+math.sin(a)*0.34,2.48),
         (CX+math.cos(a)*0.34,CY+math.sin(a)*0.34,1.62),0.011,0.011,STEEL_D,'cage',amp=0)
lathe('cage_base',[(0.30,0.0),(0.36,0.05),(0.36,0.11),(0.32,0.15)],STEEL_D,'cage',loc=(CX,CY,1.50),fold=0.003)
torus('cage_base_trim',(CX,CY,1.58),0.355,0.014,GOLD,'cage')
heart('cage_lock',(CX,CY-0.36,1.72),0.15,GOLD,'cage',thick=0.03)
heart('cage_lock_red',(CX,CY-0.385,1.72),0.10,HEART_R,'cage',thick=0.03)
rose('cage_rose',(CX-0.30,CY-0.18,1.56),0.8,ROSE_B,'cage')

# --- FX props (scale 0 except their clips): heart volley, summon ring/petals
for i in range(5):
    t=(i-2)*0.30
    heart(f'volley_heart{i}',(t*0.7,-0.55,2.15+0.12*math.cos(t*2)),0.16,HEART_GLOW,'heart_volley',thick=0.04)
torus('summon_ring',(0,0,0.06),0.95,0.025,HEART_GLOW,'summon_fx',scale=(1,0.85,1))
torus('summon_ring2',(0,0,0.10),0.70,0.016,GOLD,'summon_fx',scale=(1,0.85,1))
for i in range(10):
    a=i/10*2*math.pi
    ellipsoid(f'summon_petal{i}',(math.cos(a)*0.85,math.sin(a)*0.72,0.35+0.25*math.sin(a*2)),
              (0.06,0.02,0.09),HEART_R,'summon_fx',rot=(a,0.4,0))
    cone(f'summon_thorn{i}',(math.cos(a)*0.95,math.sin(a)*0.80,0.22),0.025,0.42,THORN,'summon_fx',
         rot=(math.sin(a)*0.5,-math.cos(a)*0.5,0))

# --- v3 baked head-cock: tilt head+hair+crown geometry 5 deg about the neck
# pivot so she is cock-headed even in rest pose / every clip (bones unchanged)
from mathutils import Matrix as _M
_piv=Vector((0,0,2.52))
_tilt=_M.Translation(_piv) @ _M.Rotation(math.radians(5.0),4,'Y') @ _M.Translation(-_piv)
for _o,_b in parts:
    if _b in ('head','hair','crown'):
        _o.matrix_world=_tilt @ _o.matrix_world
bpy.context.view_layer.update()

# ---------- ARMATURE ----------
arm_data=bpy.data.armatures.new('RedQueenRig')
arm=bpy.data.objects.new('RedQueen',arm_data); scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active=arm; bpy.ops.object.mode_set(mode='EDIT')
bones={
 'root':((0,0,0.0),(0,0,0.40),None),
 'skirt':((0,0,0.10),(0,0,1.50),'root'),
 'torso':((0,0,1.45),(0,0,2.28),'skirt'),
 'collar':((0,0.05,2.28),(0,0.25,2.80),'torso'),
 'head':((0,0,2.40),(0,0,2.78),'torso'),
 'hair':((0,0.08,2.85),(0,0.30,3.30),'head'),
 'crown':((0,0.02,3.05),(0,0.05,3.55),'head'),
 'upper_arm.R':((-0.30,0,2.22),(-0.52,-0.05,1.84),'torso'),
 'forearm.R':((-0.52,-0.05,1.84),(-0.60,-0.17,1.40),'upper_arm.R'),
 'hand.R':((-0.60,-0.17,1.40),(-0.60,-0.20,1.22),'forearm.R'),
 'axe':((-0.60,-0.20,1.35),(-0.60,-0.20,2.30),'hand.R'),
 'upper_arm.L':((0.30,0,2.22),(0.52,-0.05,1.84),'torso'),
 'forearm.L':((0.52,-0.05,1.84),(0.60,-0.17,1.40),'upper_arm.L'),
 'hand.L':((0.60,-0.17,1.40),(0.60,-0.20,1.22),'forearm.L'),
 'cage':((0.82,-0.18,3.22),(0.82,-0.18,2.60),'root'),
 'heart_volley':((0,-0.40,2.15),(0,-0.90,2.15),'root'),
 'summon_fx':((0,0,0.05),(0,0,0.60),'root'),
}
for name,(h,t,parent) in bones.items():
    b=arm_data.edit_bones.new(name); b.head=h; b.tail=t
    if parent: b.parent=arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for o,bone in parts:
    vg=o.vertex_groups.new(name=bone); vg.add(list(range(len(o.data.vertices))),1.0,'REPLACE')
    mod=o.modifiers.new('Armature','ARMATURE'); mod.object=arm
    o.parent=arm

# ---------- ANIMATION ----------
# Root location local axes: (x=side, y=up, z=forward) as in card-knight clips.
# Limb rot X negative swings forward/up; rot Z raises sideways (sign per side).
for pb in arm.pose.bones: pb.rotation_mode='XYZ'
FX=('cage','heart_volley','summon_fx')
def key(action_name,frame,poses):
    act=bpy.data.actions.get(action_name) or bpy.data.actions.new(action_name)
    arm.animation_data_create(); arm.animation_data.action=act
    for bone,(loc,rot) in poses.items():
        pb=arm.pose.bones[bone]
        if loc is not None: pb.location=loc; pb.keyframe_insert('location',frame=frame)
        if rot is not None: pb.rotation_euler=Euler([math.radians(a) for a in rot]); pb.keyframe_insert('rotation_euler',frame=frame)
    return act
def fx_scale(action,frame,bone,s,loc=None):
    act=bpy.data.actions.get(action) or bpy.data.actions.new(action)
    arm.animation_data.action=act
    pb=arm.pose.bones[bone]; pb.scale=(s,s,s); pb.keyframe_insert('scale',frame=frame)
    if loc is not None: pb.location=loc; pb.keyframe_insert('location',frame=frame)
ALL=list(bones.keys())
def rest(action,frame):
    key(action,frame,{b:((0,0,0),(0,0,0)) for b in ALL})
    for b in FX: fx_scale(action,frame,b,0.001)

# IDLE SWAY (48f loop): gown sway, counter torso, slow head tilt, claw breathe
rest('idle_sway',1); rest('idle_sway',49)
key('idle_sway',13,{'root':((0,0.02,0),None),'skirt':(None,(1,0,3)),'torso':(None,(0,4,-2)),
 'head':(None,(2,-8,6)),'hair':(None,(0,0,-4)),'crown':(None,(0,0,-3)),'collar':(None,(0,0,-2)),
 'upper_arm.R':(None,(-4,0,-5)),'forearm.R':(None,(-6,0,0)),'axe':(None,(2,0,2)),
 'upper_arm.L':(None,(-6,0,7)),'forearm.L':(None,(-10,0,0)),'hand.L':(None,(-8,0,0))})
key('idle_sway',25,{'root':((0,-0.01,0),None),'skirt':(None,(-1,0,0)),'torso':(None,(2,0,0)),
 'head':(None,(5,0,-2)),'upper_arm.R':(None,(2,0,-2)),'upper_arm.L':(None,(2,0,3)),
 'forearm.L':(None,(-4,0,0))})
key('idle_sway',37,{'root':((0,0.02,0),None),'skirt':(None,(1,0,-3)),'torso':(None,(0,-4,2)),
 'head':(None,(2,9,-6)),'hair':(None,(0,0,4)),'crown':(None,(0,0,3)),'collar':(None,(0,0,2)),
 'upper_arm.R':(None,(-7,0,-8)),'forearm.R':(None,(-12,0,0)),'axe':(None,(-2,0,-3)),
 'upper_arm.L':(None,(-3,0,4)),'forearm.L':(None,(-5,0,0))})

# v3 idle acting: maniacal head twitches + grin-bob laugh between the sway keys
key('idle_sway',7,{'head':(None,(-3,-14,14)),'crown':(None,(0,0,6)),'hair':(None,(0,0,6))})
key('idle_sway',10,{'head':(None,(4,-6,9))})
key('idle_sway',19,{'root':((0,-0.02,0),None),'torso':(None,(5,0,-3)),'head':(None,(10,3,12))})
key('idle_sway',22,{'root':((0,0.03,0),None),'torso':(None,(-2,0,2)),'head':(None,(-4,6,7))})
key('idle_sway',31,{'head':(None,(-2,15,-13)),'crown':(None,(0,0,-6)),'hair':(None,(0,0,-6))})
key('idle_sway',34,{'head':(None,(5,7,-8))})
key('idle_sway',43,{'root':((0,-0.015,0),None),'head':(None,(9,-3,11))})
key('idle_sway',46,{'root':((0,0.02,0),None),'head':(None,(-3,2,8))})

# GLIDE (48f loop): gown hides feet — hover bob, forward lean, trailing arms/hair
rest('glide',1); rest('glide',49)
key('glide',12,{'root':((0,0.07,0.10),None),'skirt':(None,(-4,0,2)),'torso':(None,(6,0,-1)),
 'head':(None,(-4,0,3)),'hair':(None,(9,0,-3)),'crown':(None,(4,0,-2)),'collar':(None,(5,0,0)),
 'upper_arm.R':(None,(14,0,-10)),'forearm.R':(None,(6,0,0)),'axe':(None,(-8,0,0)),
 'upper_arm.L':(None,(16,0,12)),'forearm.L':(None,(8,0,0)),'hand.L':(None,(10,0,0))})
key('glide',24,{'root':((0,0.02,0.16),None),'skirt':(None,(-6,0,0)),'torso':(None,(8,3,0)),
 'head':(None,(-5,-6,0)),'hair':(None,(12,0,0)),
 'upper_arm.R':(None,(18,0,-13)),'upper_arm.L':(None,(12,0,9)),'axe':(None,(-11,0,0))})
key('glide',36,{'root':((0,0.07,0.10),None),'skirt':(None,(-4,0,-2)),'torso':(None,(6,0,1)),
 'head':(None,(-4,0,-3)),'hair':(None,(9,0,3)),'crown':(None,(4,0,2)),'collar':(None,(5,0,0)),
 'upper_arm.R':(None,(12,0,-8)),'forearm.R':(None,(4,0,0)),'axe':(None,(-6,0,0)),
 'upper_arm.L':(None,(18,0,14)),'forearm.L':(None,(10,0,0)),'hand.L':(None,(12,0,0))})

# v3 glide acting: cocked head snapping side to side, grin-bob mid-glide
key('glide',6,{'head':(None,(-6,-16,13)),'crown':(None,(2,0,6))})
key('glide',9,{'head':(None,(-2,-4,8))})
key('glide',18,{'root':((0,0.09,0.13),None),'head':(None,(-8,14,-12)),'crown':(None,(3,0,-6))})
key('glide',21,{'head':(None,(-3,5,-7))})
key('glide',30,{'root':((0,0.05,0.13),None),'torso':(None,(10,0,0)),'head':(None,(2,-12,15))})
key('glide',33,{'root':((0,0.09,0.12),None),'torso':(None,(5,0,0)),'head':(None,(-6,-3,9))})
key('glide',42,{'head':(None,(-4,12,-11))})
key('glide',45,{'head':(None,(-2,4,-6))})

# AXE CHOP (60f): telegraphed overhead raise, chop down, blade sticks, wrench free
rest('axe_chop',1); rest('axe_chop',61)
key('axe_chop',16,{'root':((0,0.05,-0.10),None),'skirt':(None,(-3,-6,0)),'torso':(None,(-9,-16,0)),
 'head':(None,(6,-12,0)),'hair':(None,(12,0,0)),'crown':(None,(6,0,0)),
 'upper_arm.R':(None,(-150,0,-24)),'forearm.R':(None,(-34,0,0)),'axe':(None,(38,0,0)),
 'upper_arm.L':(None,(10,0,26)),'forearm.L':(None,(-16,0,0))})
key('axe_chop',24,{'root':((0,0.08,-0.14),None),'torso':(None,(-12,-20,0)),'head':(None,(8,-14,0)),
 'upper_arm.R':(None,(-162,0,-28)),'forearm.R':(None,(-40,0,0)),'axe':(None,(46,0,0)),
 'upper_arm.L':(None,(14,0,32))})
key('axe_chop',32,{'root':((0,-0.06,0.30),None),'skirt':(None,(5,5,0)),'torso':(None,(20,14,0)),
 'head':(None,(-8,8,0)),'hair':(None,(-16,0,0)),'crown':(None,(-8,0,0)),'collar':(None,(-6,0,0)),
 'upper_arm.R':(None,(-38,0,-8)),'forearm.R':(None,(6,0,0)),'axe':(None,(-72,0,0)),
 'upper_arm.L':(None,(-30,0,38)),'forearm.L':(None,(-24,0,0))})
key('axe_chop',40,{'root':((0,-0.07,0.33),None),'torso':(None,(22,16,0)),'head':(None,(-10,10,0)),
 'upper_arm.R':(None,(-34,0,-6)),'axe':(None,(-76,0,0)),'upper_arm.L':(None,(-36,0,42))})
key('axe_chop',50,{'root':((0,-0.02,0.10),None),'torso':(None,(6,4,0)),'head':(None,(-2,2,0)),
 'upper_arm.R':(None,(-52,0,-14)),'forearm.R':(None,(-18,0,0)),'axe':(None,(-30,0,0)),
 'upper_arm.L':(None,(-12,0,18))})

# v3 axe acting: laughing shake on the windup, head snap on the chop,
# grin-bobbing giggle while the blade is stuck, twitch on the wrench free
key('axe_chop',18,{'torso':(None,(-11,-18,0)),'head':(None,(12,-16,10))})
key('axe_chop',20,{'head':(None,(4,-10,4))})
key('axe_chop',22,{'head':(None,(13,-17,12))})
key('axe_chop',24,{'head':(None,(9,-14,9))})
key('axe_chop',28,{'root':((0,0,0.12),None),'torso':(None,(8,2,0)),'head':(None,(-14,2,-10))})
key('axe_chop',34,{'root':((0,-0.03,0.31),None),'head':(None,(-2,12,11))})
key('axe_chop',36,{'root':((0,-0.07,0.32),None),'head':(None,(-12,8,5))})
key('axe_chop',38,{'root':((0,-0.03,0.32),None),'head':(None,(-1,13,12))})
key('axe_chop',40,{'head':(None,(-6,10,9))})
key('axe_chop',44,{'head':(None,(6,4,13)),'crown':(None,(4,0,6))})
key('axe_chop',47,{'head':(None,(-4,0,6))})

# SCEPTER VOLLEY (60f): raise heart scepter, hearts burst forward, recoil, lower
rest('scepter_volley',1); rest('scepter_volley',61)
key('scepter_volley',14,{'root':((0,0.03,-0.06),None),'torso':(None,(-5,-10,0)),'head':(None,(4,-8,0)),
 'upper_arm.R':(None,(-128,0,-18)),'forearm.R':(None,(-18,0,0)),'axe':(None,(16,0,0)),
 'upper_arm.L':(None,(-20,0,34)),'forearm.L':(None,(-30,0,0)),'hand.L':(None,(-16,0,0)),
 'crown':(None,(3,0,0))})
fx_scale('scepter_volley',18,'heart_volley',0.001,(0,0,0))
key('scepter_volley',24,{'root':((0,0.0,0.12),None),'torso':(None,(7,12,0)),'head':(None,(-6,10,0)),
 'hair':(None,(-10,0,0)),'upper_arm.R':(None,(-96,0,-10)),'forearm.R':(None,(4,0,0)),
 'axe':(None,(-38,0,0)),'upper_arm.L':(None,(-44,0,44)),'forearm.L':(None,(-10,0,0))})
fx_scale('scepter_volley',24,'heart_volley',1.0,(0,0.35,0.10))
fx_scale('scepter_volley',34,'heart_volley',1.35,(0,1.15,-0.05))
key('scepter_volley',34,{'root':((0,-0.03,0.06),None),'torso':(None,(4,8,0)),
 'upper_arm.R':(None,(-82,0,-8)),'axe':(None,(-28,0,0)),'upper_arm.L':(None,(-38,0,40))})
fx_scale('scepter_volley',44,'heart_volley',0.001,(0,1.70,-0.30))
key('scepter_volley',48,{'root':((0,0,0.02),None),'torso':(None,(1,2,0)),
 'upper_arm.R':(None,(-36,0,-8)),'axe':(None,(-10,0,0)),'upper_arm.L':(None,(-14,0,16))})

# v3 volley acting: head-cock twitches on the raise, recoil snap, laugh-bob after
key('scepter_volley',8,{'head':(None,(8,-14,12))})
key('scepter_volley',11,{'head':(None,(2,-6,7))})
key('scepter_volley',17,{'root':((0,0.05,-0.04),None),'head':(None,(11,-10,14))})
key('scepter_volley',20,{'head':(None,(3,-4,8))})
key('scepter_volley',27,{'head':(None,(-11,14,-11)),'crown':(None,(-4,0,-6))})
key('scepter_volley',30,{'head':(None,(-4,8,-5))})
key('scepter_volley',38,{'root':((0,-0.01,0.04),None),'head':(None,(7,2,12))})
key('scepter_volley',41,{'root':((0,0.02,0.03),None),'head':(None,(-3,0,7))})
key('scepter_volley',52,{'head':(None,(6,-8,11))})
key('scepter_volley',55,{'head':(None,(0,-2,6))})

# SUMMON "OFF WITH THEIR HEADS!" (72f): arms up, head back, ring+thorns burst, point
rest('summon_off_with_heads',1); rest('summon_off_with_heads',73)
key('summon_off_with_heads',18,{'root':((0,0.06,-0.05),None),'skirt':(None,(-2,0,0)),
 'torso':(None,(-10,0,0)),'head':(None,(16,0,0)),'hair':(None,(14,0,0)),'crown':(None,(7,0,0)),
 'collar':(None,(8,0,0)),
 'upper_arm.R':(None,(-152,0,-38)),'forearm.R':(None,(-12,0,0)),'axe':(None,(24,0,0)),
 'upper_arm.L':(None,(-152,0,38)),'forearm.L':(None,(-12,0,0)),'hand.L':(None,(-20,0,0))})
fx_scale('summon_off_with_heads',20,'summon_fx',0.001,(0,0,0))
key('summon_off_with_heads',30,{'root':((0,0.10,0.02),None),'torso':(None,(-13,0,0)),
 'head':(None,(20,0,0)),'upper_arm.R':(None,(-164,0,-46)),'upper_arm.L':(None,(-164,0,46)),
 'crown':(None,(9,0,0))})
fx_scale('summon_off_with_heads',30,'summon_fx',1.0,(0,0,0))
fx_scale('summon_off_with_heads',44,'summon_fx',1.30,(0,0.06,0))
key('summon_off_with_heads',44,{'root':((0,0.04,0.16),None),'torso':(None,(10,-8,0)),
 'head':(None,(-8,-10,0)),'hair':(None,(-12,0,0)),
 'upper_arm.R':(None,(-58,0,-16)),'forearm.R':(None,(2,0,0)),'axe':(None,(-46,0,0)),
 'upper_arm.L':(None,(-92,0,20)),'forearm.L':(None,(0,0,0)),'hand.L':(None,(-24,0,0))})
fx_scale('summon_off_with_heads',58,'summon_fx',0.001,(0,0,0))
key('summon_off_with_heads',58,{'root':((0,0,0.06),None),'torso':(None,(3,-3,0)),
 'upper_arm.R':(None,(-30,0,-10)),'axe':(None,(-18,0,0)),'upper_arm.L':(None,(-40,0,14))})

# v3 summon acting: full laughing shake head-back, snap to the point, giggle after
key('summon_off_with_heads',21,{'root':((0,0.08,-0.02),None),'torso':(None,(-12,0,-2)),'head':(None,(24,-7,9))})
key('summon_off_with_heads',24,{'root':((0,0.04,0),None),'head':(None,(14,6,-6))})
key('summon_off_with_heads',27,{'root':((0,0.09,0.01),None),'head':(None,(25,5,8))})
key('summon_off_with_heads',30,{'head':(None,(21,0,7))})
key('summon_off_with_heads',33,{'torso':(None,(-6,-4,0)),'head':(None,(12,-9,-8))})
key('summon_off_with_heads',36,{'head':(None,(20,7,10))})
key('summon_off_with_heads',39,{'head':(None,(6,-4,-6))})
key('summon_off_with_heads',44,{'head':(None,(-10,-13,11))})
key('summon_off_with_heads',47,{'head':(None,(-3,-7,6))})
key('summon_off_with_heads',52,{'root':((0,0.01,0.10),None),'head':(None,(8,-5,13))})
key('summon_off_with_heads',55,{'root':((0,0.05,0.08),None),'head':(None,(0,-2,7))})
key('summon_off_with_heads',63,{'head':(None,(7,6,-10))})
key('summon_off_with_heads',66,{'head':(None,(1,2,-5))})

# CAGE TAP (72f, cutscene): left arm raises to chain, head turns, right claw taps, cage swings
rest('cage_tap',1); rest('cage_tap',73)
fx_scale('cage_tap',1,'cage',1.0,(0,0,0))
key('cage_tap',16,{'root':((0,0.02,0),None),'torso':(None,(0,-5,-2)),'head':(None,(0,-18,4)),
 'upper_arm.L':(None,(-80,0,88)),'forearm.L':(None,(-16,0,0)),'hand.L':(None,(-30,0,0)),
 'upper_arm.R':(None,(-8,0,-10)),'axe':(None,(4,0,0)),'cage':(None,(0,0,2))})
key('cage_tap',28,{'torso':(None,(2,-7,-3)),'head':(None,(4,-26,7)),'hair':(None,(0,-6,-4)),
 'crown':(None,(0,0,-4)),'upper_arm.L':(None,(-86,0,96)),'forearm.L':(None,(-8,0,0)),
 'hand.L':(None,(-38,0,0)),'upper_arm.R':(None,(-44,0,-30)),'forearm.R':(None,(-28,0,0)),
 'axe':(None,(-14,0,0)),'cage':(None,(0,0,3))})
key('cage_tap',36,{'torso':(None,(4,-8,-3)),'head':(None,(6,-28,8)),
 'upper_arm.R':(None,(-72,0,-44)),'forearm.R':(None,(-8,0,0)),'hand.R':(None,(-20,0,0)),
 'axe':(None,(-26,0,0)),'cage':((0.05,0,0),(6,0,9))})
key('cage_tap',46,{'torso':(None,(2,-7,-2)),'head':(None,(4,-24,6)),
 'upper_arm.R':(None,(-40,0,-24)),'forearm.R':(None,(-20,0,0)),'cage':((-0.04,0,0),(-5,0,-7))})
key('cage_tap',56,{'torso':(None,(0,-6,-2)),'head':(None,(2,-20,5)),
 'upper_arm.L':(None,(-83,0,92)),'upper_arm.R':(None,(-16,0,-12)),'cage':((0.02,0,0),(3,0,4))})
key('cage_tap',66,{'upper_arm.L':(None,(-60,0,44)),'forearm.L':(None,(-14,0,0)),
 'head':(None,(0,-8,2)),'torso':(None,(0,-5,0)),'cage':((0,0,0),(0,0,1))})
fx_scale('cage_tap',73,'cage',1.0,(0,0,0))

# v3 cage acting: cocked head locked on the cage, twitching, laughing bob at
# every claw tap, giggle as she lets the cage swing
key('cage_tap',10,{'head':(None,(-4,-22,13))})
key('cage_tap',13,{'head':(None,(2,-14,8))})
key('cage_tap',22,{'torso':(None,(4,-7,-3)),'head':(None,(9,-30,15))})
key('cage_tap',25,{'head':(None,(1,-23,9))})
key('cage_tap',32,{'torso':(None,(5,-8,-4)),'head':(None,(11,-29,16))})
key('cage_tap',34,{'head':(None,(2,-25,9))})
key('cage_tap',38,{'head':(None,(10,-30,15))})
key('cage_tap',41,{'head':(None,(3,-24,10))})
key('cage_tap',43,{'head':(None,(9,-28,14))})
key('cage_tap',50,{'head':(None,(8,-26,13))})
key('cage_tap',53,{'head':(None,(2,-21,8))})
key('cage_tap',60,{'head':(None,(-3,-14,12))})
key('cage_tap',63,{'head':(None,(2,-9,7))})

# HURT (36f): recoil, head snap, crown wobble, claw flail, recover
rest('hurt',1); rest('hurt',37)
key('hurt',8,{'root':((0,0.03,-0.22),None),'skirt':(None,(-6,0,4)),'torso':(None,(-16,10,0)),
 'head':(None,(-20,18,-8)),'hair':(None,(16,0,8)),'crown':(None,(10,0,12)),'collar':(None,(10,0,5)),
 'upper_arm.R':(None,(-96,0,-52)),'forearm.R':(None,(-30,0,0)),'axe':(None,(20,0,0)),
 'upper_arm.L':(None,(-84,0,58)),'forearm.L':(None,(-36,0,0)),'hand.L':(None,(-30,0,0))})
key('hurt',16,{'root':((0,-0.02,-0.14),None),'torso':(None,(-8,6,0)),'head':(None,(-10,10,-4)),
 'crown':(None,(-6,0,-9)),'hair':(None,(-6,0,-5)),
 'upper_arm.R':(None,(-60,0,-36)),'upper_arm.L':(None,(-52,0,40))})
key('hurt',24,{'root':((0,0,-0.05),None),'torso':(None,(4,-4,0)),'head':(None,(8,-8,4)),
 'crown':(None,(4,0,5)),'upper_arm.R':(None,(-24,0,-16)),'upper_arm.L':(None,(-20,0,18)),
 'axe':(None,(-8,0,0))})

# v3 hurt acting: she LAUGHS at being hit — snap, shake, grin-bob, twitch recover
key('hurt',5,{'head':(None,(-26,24,-14)),'crown':(None,(14,0,16))})
key('hurt',11,{'torso':(None,(-10,6,0)),'head':(None,(-6,8,10))})
key('hurt',13,{'head':(None,(-18,16,-9))})
key('hurt',19,{'root':((0,-0.04,-0.09),None),'head':(None,(12,-13,12))})
key('hurt',21,{'root':((0,0,-0.06),None),'head':(None,(2,-5,6))})
key('hurt',28,{'head':(None,(9,7,-11))})
key('hurt',31,{'head':(None,(1,2,-5))})
key('hurt',34,{'head':(None,(6,-6,9))})

# DEATH COLLAPSE (72f): stagger, crown topples, gown melts/spreads, fold down, hold
rest('death_collapse',1)
key('death_collapse',12,{'root':((0,0.04,-0.18),None),'skirt':(None,(-5,0,5)),'torso':(None,(-14,-12,0)),
 'head':(None,(-22,-16,0)),'hair':(None,(18,0,0)),'crown':(None,(12,0,16)),
 'upper_arm.R':(None,(-140,0,-48)),'upper_arm.L':(None,(-126,0,56)),'axe':(None,(26,0,0))})
key('death_collapse',26,{'root':((0,-0.22,-0.06),None),'skirt':(None,(4,0,-4)),'torso':(None,(18,8,0)),
 'head':(None,(24,12,10)),'hair':(None,(-10,0,-6)),'crown':(None,(24,0,34)),
 'upper_arm.R':(None,(-52,0,-62)),'forearm.R':(None,(-18,0,0)),'axe':(None,(-30,0,0)),
 'upper_arm.L':(None,(-44,0,66)),'forearm.L':(None,(-22,0,0))})
# gown spread as she sinks (skirt scale keyed separately)
def skirt_scale(frame,sxz,sy):
    act=bpy.data.actions['death_collapse']; arm.animation_data.action=act
    pb=arm.pose.bones['skirt']; pb.scale=(sxz,sy,sxz); pb.keyframe_insert('scale',frame=frame)
skirt_scale(1,1.0,1.0); skirt_scale(26,1.08,0.92)
COLLAPSE={'root':((0,-0.40,0.06),(4,0,6)),'skirt':(None,(5,0,-5)),'torso':(None,(34,10,0)),
 'head':(None,(40,16,14)),'hair':(None,(22,0,-8)),'crown':((0.08,-0.22,0.06),(34,0,48)),
 'collar':(None,(26,0,-8)),
 'upper_arm.R':(None,(28,0,-78)),'forearm.R':(None,(14,0,0)),'axe':(None,(-58,0,0)),
 'upper_arm.L':(None,(24,0,82)),'forearm.L':(None,(18,0,0)),'hand.L':(None,(24,0,0))}
key('death_collapse',44,COLLAPSE); key('death_collapse',73,COLLAPSE)
skirt_scale(44,1.28,0.72); skirt_scale(73,1.28,0.72)
for b in FX:
    fx_scale('death_collapse',1,b,0.001); fx_scale('death_collapse',73,b,0.001)

# v3 death acting: deranged twitches through the collapse before the final hold
key('death_collapse',16,{'head':(None,(-28,-20,10)),'crown':(None,(16,0,20))})
key('death_collapse',20,{'torso':(None,(-4,-6,0)),'head':(None,(-8,-6,-8))})
key('death_collapse',23,{'head':(None,(-18,-13,7))})
key('death_collapse',30,{'head':(None,(30,16,16))})
key('death_collapse',34,{'torso':(None,(24,9,0)),'head':(None,(18,8,6))})
key('death_collapse',38,{'head':(None,(34,14,15))})
key('death_collapse',41,{'head':(None,(28,12,11))})
# jerky deranged timing: head/crown/hair/torso keys interpolate LINEAR (snappy
# twitches, no smooth ease) while limbs keep their bezier arcs
for _act in bpy.data.actions:
    for _fc in _act.fcurves:
        if any(f'"{_b}"' in _fc.data_path for _b in ('head','crown','hair','torso')):
            for _kp in _fc.keyframe_points:
                _kp.interpolation='LINEAR'

# Standard clip aliases (enemy-family contract) alongside boss clips.
for _src,_dst in [('idle_sway','Idle'),('glide','Walk'),('axe_chop','Attack'),
                  ('hurt','Hit'),('death_collapse','Death'),
                  ('scepter_volley','Attack_Volley'),('summon_off_with_heads','Attack_Summon')]:
    if _src in bpy.data.actions and _dst not in bpy.data.actions:
        _a=bpy.data.actions[_src].copy(); _a.name=_dst

# ============================================================
# JOIN BY (bone, material) + DECIMATE (v2: 466 meshes -> ~1 per bone/material)
# Rigid skinning preserved: every part in a group shares bone + vertex group.
# ============================================================
arm.animation_data.action=None
for pb in arm.pose.bones:
    pb.location=(0,0,0); pb.rotation_euler=(0,0,0); pb.scale=(1,1,1)
bpy.context.view_layer.update()
def tri_count(objs):
    return sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in objs)
print('PRE_JOIN meshes',len(parts),'tris',tri_count([o for o,_ in parts]),flush=True)
from collections import defaultdict
groups=defaultdict(list)
for o,bone in parts:
    groups[(bone,o.data.materials[0].name if o.data.materials else 'none')].append(o)
joined=[]
for (bone,matname),objs in sorted(groups.items()):
    if len(objs)>1:
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active=objs[0]
        bpy.ops.object.join()
    o=objs[0]; o.name=f'{bone}__{matname}'
    joined.append((o,bone))
parts=joined
print('POST_JOIN meshes',len(parts),'tris',tri_count([o for o,_ in parts]),flush=True)
# Decimate blobby/large groups hard, protect thin detail (lashes, cracks, lace, lips)
PROTECT={('head','black'),('head','crack_dark'),('head','lip_red'),('head','eye_glow'),
         ('head','collar_white'),('head','teeth_white'),('head','mouth_dark'),
         ('head','blush_pink'),('torso','gold'),('skirt','crack_dark')}
for o,bone in parts:
    matname=o.name.split('__',1)[1]
    tris=tri_count([o])
    if tris<700 or (bone,matname) in PROTECT: continue
    if bone=='hair' or matname in ('rose_red','rose_black'):
        ratio=0.78
    elif bone in ('skirt','cage','summon_fx'):
        ratio=0.66
    elif bone in ('torso','collar','crown','axe','heart_volley'):
        ratio=0.76
    elif bone=='head':
        ratio=0.88
    else:
        ratio=0.82
    if tris>7000: ratio=min(ratio,0.58)
    mod=o.modifiers.new('dec','DECIMATE'); mod.ratio=ratio; mod.use_collapse_triangulate=True
    bpy.context.view_layer.objects.active=o
    try: bpy.ops.object.modifier_move_to_index(modifier=mod.name,index=0)
    except Exception as e: print('decimate move fail',o.name,e)
    bpy.ops.object.modifier_apply(modifier=mod.name)
print('POST_DECIMATE meshes',len(parts),'tris',tri_count([o for o,_ in parts]),flush=True)

# Bake procedural variation into embedded textures so the GLB carries it:
# 128px colour (base x variation) + tangent-space normal from the same height field.
def _height_field(tex,scale,seed,S=96):
    rng=random.Random(seed)
    if tex=='voronoi':  # crackle: height dips at cell edges
        pts=[(rng.random(),rng.random()) for _ in range(46)]
        H=[]
        for y in range(S):
            for x in range(S):
                u,v=x/S,y/S; d1=d2=9.0
                for px,py in pts:
                    du=min(abs(u-px),1-abs(u-px)); dv=min(abs(v-py),1-abs(v-py))
                    d=du*du+dv*dv
                    if d<d1: d1,d2=d,d1
                    elif d<d2: d2=d
                H.append(min(1.0,(math.sqrt(d2)-math.sqrt(d1))*9.0))
        return H
    if tex=='wave':  # brushed / strand bands, warped by value noise
        g=12; grid=[rng.random() for _ in range(g*g)]
        def vn(u,v):
            x,y=u*g,v*g; xi,yi=int(x)%g,int(y)%g; xf,yf=x-int(x),y-int(y)
            xf=xf*xf*(3-2*xf); yf=yf*yf*(3-2*yf)
            a=grid[yi*g+xi]; b=grid[yi*g+(xi+1)%g]; c=grid[((yi+1)%g)*g+xi]; d=grid[((yi+1)%g)*g+(xi+1)%g]
            return a+(b-a)*xf+(c-a)*yf+(a-b-c+d)*xf*yf
        freq=max(3.0,scale*2.2)
        return [0.5+0.5*math.sin(((x+y)/S)*freq*6.283+vn(x/S,y/S)*5.0) for y in range(S) for x in range(S)]
    # value-noise grain, 2 octaves, tileable
    H=[0.0]*(S*S)
    for g,amp in ((max(4,int(scale)),0.65),(max(8,int(scale*2.3)),0.35)):
        grid=[rng.random() for _ in range(g*g)]
        for y in range(S):
            for x in range(S):
                xx,yy=x/S*g,y/S*g; xi,yi=int(xx)%g,int(yy)%g; xf,yf=xx-int(xx),yy-int(yy)
                xf=xf*xf*(3-2*xf); yf=yf*yf*(3-2*yf)
                a=grid[yi*g+xi]; b=grid[yi*g+(xi+1)%g]; c=grid[((yi+1)%g)*g+xi]; d=grid[((yi+1)%g)*g+(xi+1)%g]
                H[y*S+x]+=amp*(a+(b-a)*xf+(c-a)*yf+(a-b-c+d)*xf*yf)
    return H

for matname,(rgb,tex,scale,bump,var) in MAT_TEX.items():
    m=bpy.data.materials.get(matname)
    if not m: continue
    S=96; H=_height_field(tex,scale,hash(matname)&0xffff,S)
    cimg=bpy.data.images.new(matname+'_col',S,S,alpha=False)
    def srgb(c):
        c=min(1.0,max(0.0,c))
        return c*12.92 if c<=0.0031308 else 1.055*c**(1/2.4)-0.055
    px=[]
    for h in H:
        f=(1-var*0.65)+1.3*var*h
        px+= [srgb(rgb[0]*f),srgb(rgb[1]*f),srgb(rgb[2]*f),1.0]
    cimg.pixels=px; cimg.pack()
    nimg=bpy.data.images.new(matname+'_nrm',S,S,alpha=False)
    nimg.colorspace_settings.name='Non-Color'
    strength=0.8+bump*6.0; px=[]
    for y in range(S):
        for x in range(S):
            dx=(H[y*S+(x+1)%S]-H[y*S+(x-1)%S])*strength
            dy=(H[((y+1)%S)*S+x]-H[((y-1)%S)*S+x])*strength
            inv=1.0/math.sqrt(dx*dx+dy*dy+1.0)
            px+=[-dx*inv*0.5+0.5,-dy*inv*0.5+0.5,inv*0.5+0.5,1.0]
    nimg.pixels=px; nimg.pack()
    nt=m.node_tree; b=nt.nodes['Principled BSDF']
    uv=nt.nodes.new('ShaderNodeTexCoord'); mp2=nt.nodes.new('ShaderNodeMapping')
    mp2.inputs['Scale'].default_value=(3,3,3); nt.links.new(uv.outputs['UV'],mp2.inputs['Vector'])
    ctex=nt.nodes.new('ShaderNodeTexImage'); ctex.image=cimg; ctex.extension='REPEAT'
    nt.links.new(mp2.outputs['Vector'],ctex.inputs['Vector'])
    nt.links.new(ctex.outputs['Color'],b.inputs['Base Color'])
    ntex=nt.nodes.new('ShaderNodeTexImage'); ntex.image=nimg; ntex.extension='REPEAT'
    nt.links.new(mp2.outputs['Vector'],ntex.inputs['Vector'])
    nmap=nt.nodes.new('ShaderNodeNormalMap')
    nmap.inputs['Strength'].default_value=0.22 if matname in ('hair_black','black_velvet','crimson_velvet','crimson_dark') else 0.40
    nt.links.new(ntex.outputs['Color'],nmap.inputs['Color'])
    nt.links.new(nmap.outputs['Normal'],b.inputs['Normal'])  # replaces procedural bump link
print('TEXTURES baked',len(MAT_TEX),flush=True)
# smart-UV every textured joined mesh (custom lathe/prism parts have no UVs)
for o,bone in parts:
    if not o.data.materials or o.data.materials[0].name not in MAT_TEX: continue
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.context.view_layer.objects.active=o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')
print('UV done',flush=True)

# ============================================================
# PHASE 3 — LIGHTING / CAMERA / RENDER SET (not exported)
# ============================================================
def light(name,loc,energy,color,size=3):
    ld=bpy.data.lights.new(name,'AREA'); ld.energy=energy; ld.color=color; ld.shape='DISK'; ld.size=size
    o=bpy.data.objects.new(name,ld); scene.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector((0,0,1.8))-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
light('key',(3.4,-4.8,5.0),880,(1,0.84,0.76))
light('fill',(-3.8,-3.2,2.6),85,(0.65,0.82,1))
light('rim_red',(0.6,3.8,4.4),800,(1,0.22,0.32))
light('rim_cyan',(-3.2,3.0,2.2),380,(0.25,0.75,1))
light('face',(0.7,-3.4,3.6),130,(1,0.93,0.90),size=1.6)
# checkered castle floor (render only)
floor_dark=mat('floor_dark',(0.012,0.010,0.026),.38)
floor_red =mat('floor_red',(0.042,0.005,0.015),.38)
for ix in range(-7,7):
    for iy in range(-5,6):
        bpy.ops.mesh.primitive_cube_add(location=(ix*0.62+0.31,iy*0.62+0.31,-0.025))
        o=bpy.context.object; o.name=f'tile_{ix}_{iy}'; o.scale=(0.31,0.31,0.025)
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        o.data.materials.append(floor_dark if (ix+iy)%2==0 else floor_red)
# glowing heart window backdrop (render only, hidden for back/side)
backdrop_pts=heart_pts(3.1,30)
me=bpy.data.meshes.new('heart_window'); me.from_pydata([(x,0,z) for x,z in backdrop_pts],[],[tuple(range(30))]); me.update()
backdrop=bpy.data.objects.new('heart_window',me); scene.collection.objects.link(backdrop)
backdrop.location=(-1.25,4.6,2.40)
backdrop.data.materials.append(mat('window_glow',(0.05,0.002,0.007),.4,emit=(0.42,0.010,0.020),emit_str=0.32))
cam=bpy.data.cameras.new('cam'); cam.lens=42
co=bpy.data.objects.new('cam',cam); scene.collection.objects.link(co); scene.camera=co
def set_cam(loc,target=(0,0,1.75)):
    co.location=loc; co.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
set_cam((1.95,-6.7,2.55),(0,0,1.82))

def render(path,action=None,frame=1,res=(760,980),hide_backdrop=False):
    scene.render.resolution_x,scene.render.resolution_y=res
    backdrop.hide_render=hide_backdrop
    if action: arm.animation_data.action=bpy.data.actions[action]
    else:
        arm.animation_data.action=None
        for pb in arm.pose.bones:
            pb.location=(0,0,0); pb.rotation_euler=(0,0,0); pb.scale=(1,1,1)
        for b in FX: arm.pose.bones[b].scale=(0.001,0.001,0.001)
    scene.frame_set(frame)
    scene.render.filepath=path
    bpy.ops.render.render(write_still=True)
    print('RENDER',path,flush=True)

QUICK=os.environ.get('QUICK')
if QUICK:
    render(os.path.join(OUT,'after.png'))
    render(os.path.join(OUT,'hero_cage.png'),'cage_tap',28)
    set_cam((0.85,-2.35,3.05),(0,0,2.80)); render(os.path.join(OUT,'closeup.png'))
    set_cam((1.95,-6.7,2.55),(0,0,1.82)); render(os.path.join(OUT,'axe_chop_32.png'),'axe_chop',32,res=(420,540))
    print('PARTS',len(parts),'TRIS',tri_count([o for o,_ in parts]))
    bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True)
    for o,_ in parts: o.select_set(True)
    bpy.context.view_layer.objects.active=arm
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'red-queen.glb'),export_format='GLB',
        use_selection=True,export_animations=True,export_animation_mode='ACTIONS',
        export_apply=False,export_yup=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'red-queen.blend'))
    print('GLB_SIZE',os.path.getsize(os.path.join(OUT,'red-queen.glb')))
    print('DONE-QUICK'); raise SystemExit

FAST=os.environ.get('FAST')
if FAST:
    render(os.path.join(OUT,'hero_cage.png'),'cage_tap',28)
    for act,fr in (('cage_tap',[16,28,36,46]),('scepter_volley',[24,34]),('death_collapse',[26,44,60])):
        for f in fr: render(os.path.join(OUT,f'{act}_{f:02d}.png'),act,f,res=(380,490))
    bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True)
    for o,_ in parts: o.select_set(True)
    bpy.context.view_layer.objects.active=arm
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'red-queen.glb'),export_format='GLB',
        use_selection=True,export_animations=True,export_animation_mode='ACTIONS',
        export_apply=False,export_yup=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'red-queen.blend'))
    print('GLB_SIZE',os.path.getsize(os.path.join(OUT,'red-queen.glb'))); print('DONE-FAST'); raise SystemExit
render(os.path.join(OUT,'after.png'))
render(os.path.join(OUT,'hero_cage.png'),'cage_tap',28)
set_cam((0.85,-2.35,3.05),(0,0,2.80)); render(os.path.join(OUT,'closeup.png'))
set_cam((-2.6,7.4,2.8),(0,0,1.75)); render(os.path.join(OUT,'back.png'),hide_backdrop=True)
set_cam((7.9,-0.7,2.4),(0,0,1.75)); render(os.path.join(OUT,'side.png'),hide_backdrop=True)
set_cam((1.95,-6.7,2.55),(0,0,1.82))
CLIP_FRAMES=(('idle_sway',[1,13,25,37]),('glide',[12,24,36,48]),
 ('axe_chop',[16,24,32,40]),('scepter_volley',[14,24,34,48]),
 ('summon_off_with_heads',[18,30,44,58]),('cage_tap',[16,28,36,46]),
 ('hurt',[8,16,24,32]),('death_collapse',[12,26,44,60]))
for action,frames in CLIP_FRAMES:
    for f in frames:
        render(os.path.join(OUT,f'{action}_{f:02d}.png'),action,f,res=(380,490))

tris=sum(len(o.data.polygons) for o,_ in parts)
print('PARTS',len(parts),'POLYS',tris)
bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True)
for o,_ in parts: o.select_set(True)
bpy.context.view_layer.objects.active=arm
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'red-queen.glb'),export_format='GLB',
    use_selection=True,export_animations=True,export_animation_mode='ACTIONS',
    export_apply=False,export_yup=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'red-queen.blend'))
print('GLB_SIZE',os.path.getsize(os.path.join(OUT,'red-queen.glb')))
print('DONE')
