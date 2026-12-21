import bpy, math, os, random
from mathutils import Vector, Euler
random.seed(7)
OUT=os.environ.get('WL_OUT','/tmp/queen2')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'; scene.cycles.samples=12; scene.cycles.device='CPU'
scene.cycles.use_denoising=True
scene.view_settings.view_transform='Standard'; scene.view_settings.look='None'
world=bpy.data.worlds.new('W'); scene.world=world; world.use_nodes=True
world.node_tree.nodes['Background'].inputs[0].default_value=(0.012,0.006,0.035,1)
world.node_tree.nodes['Background'].inputs[1].default_value=0.7

def mat(name,rgb,rough=.5,metal=0.0,emit=None,es=1.0):
    m=bpy.data.materials.new(name); m.use_nodes=True
    b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*rgb,1); b.inputs['Roughness'].default_value=rough
    b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=(*emit,1); b.inputs['Emission Strength'].default_value=es
    return m
# linear-space saturated palette (mock-up: glossy crimson, gold, porcelain, black)
PORC =mat('porcelain',(0.92,0.80,0.74),.28)
PORC2=mat('porcelain_sh',(0.72,0.55,0.54),.4)
CRIM =mat('crimson',(0.26,0.007,0.022),.36)
CRIM2=mat('crimson_bright',(0.44,0.014,0.036),.32)
CRIMD=mat('crimson_dark',(0.07,0.002,0.010),.44)
BLACK=mat('black_gloss',(0.008,0.006,0.014),.32)
HAIR =mat('hair',(0.004,0.006,0.02),.30)
GOLD =mat('gold',(0.85,0.42,0.05),.26,1.0)
SILV =mat('silver',(0.75,0.78,0.85),.20,1.0)
STEEL=mat('dark_steel',(0.05,0.05,0.07),.35,.85)
ROSE =mat('rose_red',(0.38,0.010,0.03),.36)
ROSED=mat('rose_dark',(0.22,0.006,0.03),.40)
NEON =mat('neon_pink',(0.6,0.02,0.25),.25,emit=(1.0,0.08,0.5),es=1.8)
HEART=mat('heart_glow',(0.55,0.01,0.03),.2,emit=(0.9,0.03,0.06),es=0.9)
LIP  =mat('lip',(0.45,0.01,0.03),.25)
EYE  =mat('eye_red',(0.6,0.02,0.02),.2,emit=(0.95,0.04,0.04),es=1.2)
WHITE=mat('white',(0.95,0.93,0.92),.3)
TEAL =mat('teal_sheen',(0.004,0.05,0.07),.3)
CYAN =mat('cyan_glow',(0.02,0.4,0.5),.25,emit=(0.1,0.8,1.0),es=1.2)

parts=[]
def fin(o,bone,material,smooth=True):
    if material: o.data.materials.append(material)
    if smooth:
        for p in o.data.polygons: p.use_smooth=True
    parts.append((o,bone)); return o
def ell(name,loc,scale,material,bone,rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=16,location=loc,rotation=rot)
    o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return fin(o,bone,material)
def tube(name,p1,p2,r1,r2,material,bone):
    p1,p2=Vector(p1),Vector(p2); d=p2-p1
    bpy.ops.mesh.primitive_cone_add(vertices=14,radius1=r1,radius2=r2,depth=d.length,location=(p1+p2)/2)
    o=bpy.context.object; o.name=name; o.rotation_mode='QUATERNION'
    o.rotation_quaternion=Vector((0,0,1)).rotation_difference(d.normalized())
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=False)
    return fin(o,bone,material)
def chain(name,pts,r0,r1,material,bone):
    n=len(pts)-1
    for i in range(n):
        tube(f'{name}_{i}',pts[i],pts[i+1],r0+(r1-r0)*i/n,r0+(r1-r0)*(i+1)/n,material,bone)
def torus(name,loc,maj,minor,material,bone,rot=(0,0,0),scale=(1,1,1)):
    bpy.ops.mesh.primitive_torus_add(major_segments=36,minor_segments=10,major_radius=maj,minor_radius=minor,location=loc,rotation=rot)
    o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return fin(o,bone,material)
def cone(name,loc,r,h,material,bone,rot=(0,0,0),scale=(1,1,1)):
    bpy.ops.mesh.primitive_cone_add(vertices=14,radius1=r,radius2=0.003,depth=h,location=loc,rotation=rot)
    o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return fin(o,bone,material)
def prism(name,outline,thick,material,bone,loc=(0,0,0),rot=(0,0,0)):
    n=len(outline); verts=[(x,-thick/2,z) for x,z in outline]+[(x,thick/2,z) for x,z in outline]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
    for i in range(n):
        j=(i+1)%n; faces.append((i,j,j+n,i+n))
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); me.update()
    o=bpy.data.objects.new(name,me); scene.collection.objects.link(o); o.location=loc; o.rotation_euler=rot
    return fin(o,bone,material,smooth=False)
def lathe(name,profile,material,bone,loc=(0,0,0),sxy=(1,1),fold=0.0,ff=10,seg=40):
    verts=[];faces=[]
    for j,(r,z) in enumerate(profile):
        for i in range(seg):
            a=2*math.pi*i/seg; rr=r+fold*math.sin(a*ff+j*0.6)
            verts.append((math.cos(a)*rr*sxy[0],math.sin(a)*rr*sxy[1],z))
    for j in range(len(profile)-1):
        for i in range(seg):
            a=j*seg+i;b=j*seg+(i+1)%seg;faces.append((a,b,b+seg,a+seg))
    bc=len(verts);verts.append((0,0,profile[0][1]));tc=len(verts);verts.append((0,0,profile[-1][1]))
    top=(len(profile)-1)*seg
    for i in range(seg): faces.append((bc,(i+1)%seg,i));faces.append((tc,top+i,top+(i+1)%seg))
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
    o=bpy.data.objects.new(name,me);scene.collection.objects.link(o);o.location=loc
    return fin(o,bone,material)
def heart_pts(size,n=40):
    pts=[]
    for i in range(n):
        t=2*math.pi*i/n
        x=16*math.sin(t)**3; y=13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t)
        pts.append((x/32*size,(y+3)/32*size))
    return pts
def heart(name,loc,size,material,bone,thick=0.035,rot=(0,0,0)):
    return prism(name,heart_pts(size),thick,material,bone,loc=loc,rot=rot)
def heart_puff(name,loc,size,material,bone):
    x,y,z=loc
    heart(name+'_rim',(x,y+0.018,z),size*1.18,GOLD,bone,thick=0.022)
    heart(name,(x,y,z),size,material,bone,thick=0.05)
    heart(name+'_puff',(x,y-0.03,z+size*0.02),size*0.68,material,bone,thick=0.04)
    ell(name+'_gloss',(x-size*0.16,y-0.055,z+size*0.22),(size*0.05,size*0.025,size*0.09),WHITE,bone)
def petal_flat(name,loc,w,l,material,bone,rot=(0,0,0),thick=0.016):
    # flat pointed petal panel in XZ plane, tip at -Z
    outline=[(0,l*0.5),(w*0.5,l*0.18),(w*0.42,-l*0.22),(0,-l*0.5),(-w*0.42,-l*0.22),(-w*0.5,l*0.18)]
    return prism(name,outline,thick,material,bone,loc=loc,rot=rot)
def rose_disc(name,loc,s,material,bone,tilt=0.0):
    """Flat sculpted rose facing -Y: outer flat petals + spiral rings + bud. NO spheres."""
    x,y,z=loc
    for i in range(7):
        a=i/7*2*math.pi
        petal_flat(f'{name}_op{i}',(x+math.cos(a)*0.075*s,y+0.012*s,z+math.sin(a)*0.075*s),
                   0.11*s,0.16*s,material,bone,rot=(tilt,0,a-math.pi/2))
    for i in range(5):
        a=i/5*2*math.pi+0.5
        petal_flat(f'{name}_ip{i}',(x+math.cos(a)*0.045*s,y-0.012*s,z+math.sin(a)*0.045*s),
                   0.085*s,0.115*s,CRIM2 if material==ROSE else ROSE,bone,rot=(tilt,0,a-math.pi/2))
    torus(name+'_ring1',(x,y-0.028*s,z),0.038*s,0.013*s,material,bone,rot=(math.pi/2+tilt,0,0))
    torus(name+'_ring2',(x,y-0.042*s,z),0.020*s,0.010*s,ROSED,bone,rot=(math.pi/2+tilt,0,0))
    cone(name+'_bud',(x,y-0.05*s,z),0.016*s,0.045*s,CRIM2,bone,rot=(-math.pi/2+tilt,0,0))

# ================= SKIRT: bell lathe + flat petal panels =================
lathe('skirt_base',[(0.99,0.03),(0.93,0.22),(0.76,0.58),(0.57,0.96),(0.39,1.28),(0.26,1.52),(0.225,1.62)],
      CRIMD,'skirt',sxy=(1,0.82),fold=0.03,ff=12)
ell('train',(0,0.62,0.09),(0.56,0.68,0.12),CRIMD,'skirt')
# 3 tiers of world-space tapered petal panels hugging the bell, tip DOWN, gold edge
def panel_world(name,a,z_top,z_bot,r_top,r_bot,w,material):
    def P(ang,r,z): return (math.sin(ang)*r,-math.cos(ang)*r*0.82,z)
    da=w/2/max(r_top,0.01)
    outline=[P(a-da,r_top,z_top),P(a,r_top+0.045,z_top-0.03),P(a+da,r_top,z_top),P(a+da*0.8,(r_top+r_bot)/2+0.05,(z_top+z_bot)/2),
             P(a,r_bot,z_bot),P(a-da*0.8,(r_top+r_bot)/2+0.05,(z_top+z_bot)/2)]
    # extrude outward normal-ish (radial)
    n=(math.sin(a)*0.02,-math.cos(a)*0.016,0)
    verts=outline+[(x+n[0],y+n[1],z) for x,y,z in outline]
    faces=[tuple(range(5,-1,-1)),tuple(range(6,12))]
    for i in range(6):
        j=(i+1)%6; faces.append((i,j,j+6,i+6))
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); me.update()
    o=bpy.data.objects.new(name,me); scene.collection.objects.link(o)
    fin(o,'skirt',material,smooth=True)
    # gold edge along lower V
    chain(name+'_edge',[outline[3],outline[4],outline[5]],0.008,0.006,GOLD,'skirt')
for tier,(zt,zb,rt,rb,tn,w) in enumerate([(0.82,0.05,0.78,1.03,16,0.36),(1.22,0.44,0.58,0.88,14,0.33),(1.58,0.88,0.38,0.68,12,0.30)]):
    for i in range(tn):
        a=i/tn*2*math.pi+tier*0.26
        panel_world(f'panel_{tier}_{i}',a,zt,zb,rt,rb,w,[CRIM,CRIMD,CRIM2][(i+tier)%3])
torus('neon_hem',(0,0,0.09),0.99,0.013,NEON,'skirt',scale=(1,0.82,1))
# spiralling thorn vines (tube chain hugging bell) + thorns
for vine,phase in enumerate((0.6,0.6+math.pi)):
    pts=[]
    for i in range(25):
        t=i/24; a=phase+t*math.pi*3.4; r=0.97-0.66*t; z=0.14+1.42*t
        pts.append((math.sin(a)*r,-math.cos(a)*r*0.82,z))
    chain(f'vine{vine}',pts,0.026,0.016,BLACK,'skirt')
    for i in range(2,24,3):
        p=pts[i]; a=phase+(i/24)*math.pi*3.4
        cone(f'vine{vine}_thorn{i}',(p[0]+math.sin(a)*0.06,p[1]-math.cos(a)*0.05,p[2]),
             0.012,0.09,BLACK,'skirt',rot=(-math.cos(a)*1.2,math.sin(a)*1.2,0))
# roses on skirt front/sides (flat discs)
for i,(a,z,s) in enumerate([(-0.5,0.55,1.15),(0.45,0.42,1.0),(-0.15,1.02,0.95),(0.85,0.95,0.8),
                            (-1.05,0.9,0.8),(0.1,0.22,0.9),(-0.75,0.25,0.85)]):
    r=1.06-0.45*z
    rose_disc(f'skirt_rose{i}',(math.sin(a)*r,-math.cos(a)*r*0.82-0.03,z),s,ROSE if i%2==0 else ROSED,'skirt',tilt=-0.35)

# ================= BODICE =================
lathe('corset',[(0.225,1.52),(0.165,1.68),(0.175,1.86),(0.24,2.00),(0.215,2.14),(0.14,2.27),(0.10,2.34)],
      CRIM,'torso',sxy=(1,0.74),fold=0.008,ff=16)
for s in (-1,1):
    ell(f'bust_{s}',(s*0.10,-0.115,2.03),(0.10,0.08,0.105),CRIM2,'torso')
    chain(f'bust_trim_{s}',[(s*0.02,-0.175,2.13),(s*0.11,-0.19,2.08),(s*0.19,-0.13,2.02)],0.009,0.007,GOLD,'torso')
    chain(f'corset_seam_{s}',[(s*0.13,-0.13,1.60),(s*0.16,-0.145,1.86),(s*0.17,-0.12,2.12)],0.008,0.006,GOLD,'torso')
torus('waist_trim',(0,0,1.60),0.215,0.016,GOLD,'torso',scale=(1,0.76,1))
torus('neon_waist',(0,0,1.66),0.20,0.009,NEON,'torso',scale=(1,0.76,1))
heart_puff('belt_heart',(0,-0.185,1.58),0.15,HEART,'torso')
heart_puff('chest_heart',(0,-0.20,2.06),0.20,HEART,'torso')
rose_disc('hip_rose_R',(-0.24,-0.14,1.52),1.0,ROSE,'torso',tilt=-0.2)
rose_disc('hip_rose_L',(0.25,-0.12,1.46),0.85,ROSED,'torso',tilt=-0.2)
# necklace + throat heart
torus('necklace',(0,-0.02,2.33),0.10,0.008,GOLD,'torso',rot=(0.4,0,0),scale=(1,0.8,1))
heart('throat_heart',(0,-0.13,2.28),0.10,HEART,'torso',thick=0.03)

# ================= ARMS: bent, weapons RAISED =================
# R (x<0): elbow out, forearm UP holding scissors high. L (x>0): forearm up, scepter vertical.
ARM={'R':(-1,(-0.27,0,2.26),(-0.54,-0.06,1.98),(-0.66,-0.20,2.38)),
     'L':( 1,( 0.27,0,2.26),( 0.50,-0.04,1.92),( 0.56,-0.20,2.22))}
for side,(sx,sh,el,wr) in ARM.items():
    ell(f'shoulder_{side}',sh,(0.095,0.085,0.09),BLACK,f'upper_arm.{side}')
    tube(f'upper_arm_{side}',sh,el,0.058,0.042,BLACK,f'upper_arm.{side}')
    tube(f'forearm_{side}',el,wr,0.040,0.028,BLACK,f'forearm.{side}')
    for i,t in enumerate((0.35,0.65,0.9)):  # gold thorn rings on sleeves
        p=tuple(sh[k]+(el[k]-sh[k])*t for k in range(3))
        torus(f'sleeve_ring_{side}{i}',p,0.055-0.01*i,0.009,GOLD,f'upper_arm.{side}',rot=(0,sx*0.55,0))
        p2=tuple(el[k]+(wr[k]-el[k])*t for k in range(3))
        torus(f'fore_ring_{side}{i}',p2,0.040-0.008*i,0.008,GOLD,f'forearm.{side}',rot=(0.9,sx*0.2,0))
    rose_disc(f'shoulder_rose_{side}',(sx*0.33,-0.09,2.34),1.2 if side=='R' else 0.95,ROSE,'torso')
    # porcelain hand gripping: palm + curled fingers around grip axis (vertical)
    ell(f'hand_{side}',wr,(0.042,0.040,0.075),PORC,f'hand.{side}')
    for i in range(4):
        fz=wr[2]-0.045+i*0.032
        chain(f'finger_{side}{i}',[(wr[0]+sx*0.035,wr[1]-0.01,fz),(wr[0]+sx*0.01,wr[1]-0.05,fz),
              (wr[0]-sx*0.03,wr[1]-0.035,fz)],0.011,0.008,PORC,f'hand.{side}')
    chain(f'thumb_{side}',[(wr[0]-sx*0.03,wr[1]+0.02,wr[2]-0.05),(wr[0]-sx*0.045,wr[1]-0.03,wr[2]+0.02)],
          0.012,0.008,PORC,f'hand.{side}')

# --- SCEPTER in left hand: vertical, big heart at head height, thorn ring, roses
SX,SY=0.56,-0.20
tube('scepter_shaft',(SX,SY,1.78),(SX,SY,2.78),0.022,0.018,STEEL,'hand.L')
for i,z in enumerate((1.92,2.22,2.52)):
    torus(f'scepter_collar{i}',(SX,SY,z),0.034,0.010,GOLD,'hand.L')
heart_puff('scepter_heart',(SX,SY-0.01,2.92),0.34,HEART,'hand.L')
# thorn ring around heart
for i in range(14):
    a=i/14*2*math.pi
    x,z=SX+math.cos(a)*0.24,2.92+math.sin(a)*0.26
    cone(f'scepter_thorn{i}',(x,SY+0.01,z),0.011,0.09,BLACK,'hand.L',rot=(0,-a+math.pi/2,0))
chain('scepter_ring',[(SX+math.cos(i/20*2*math.pi)*0.24,SY+0.01,2.92+math.sin(i/20*2*math.pi)*0.26) for i in range(21)],
      0.012,0.012,BLACK,'hand.L')
rose_disc('scepter_rose_a',(SX-0.13,SY-0.03,2.62),0.75,ROSE,'hand.L')
rose_disc('scepter_rose_b',(SX+0.14,SY-0.03,2.66),0.65,ROSED,'hand.L')
heart('scepter_charm',(SX,SY-0.02,2.38),0.08,HEART,'hand.L',thick=0.02)

# --- SCISSORS in right hand, raised high, blades up-forward, neon edges (bone 'axe')
AX,AY=-0.66,-0.22
torus('sc_loop_a',(AX-0.09,AY,2.30),0.085,0.018,BLACK,'axe',rot=(0,0.3,0.3),scale=(1,1,1.3))
torus('sc_loop_b',(AX+0.09,AY,2.30),0.085,0.018,BLACK,'axe',rot=(0,-0.3,-0.3),scale=(1,1,1.3))
tube('sc_shank_a',(AX-0.06,AY,2.38),(AX+0.015,AY,2.58),0.020,0.017,STEEL,'axe')
tube('sc_shank_b',(AX+0.06,AY,2.38),(AX-0.015,AY,2.58),0.020,0.017,STEEL,'axe')
heart_puff('sc_pivot',(AX,AY-0.03,2.60),0.12,HEART,'axe')
for sgn,nm in ((-1,'a'),(1,'b')):
    prism(f'sc_blade_{nm}',[(sgn*0.012,2.58),(sgn*0.085,2.64),(sgn*0.20,3.28),(sgn*0.13,3.42),(sgn*0.03,2.86)],
          0.024,SILV,'axe',loc=(AX,AY,0))
    chain(f'sc_edge_{nm}',[(AX+sgn*0.085,AY-0.016,2.66),(AX+sgn*0.195,AY-0.016,3.26),(AX+sgn*0.13,AY-0.016,3.40)],
          0.007,0.004,NEON,'axe')
rose_disc('sc_rose',(AX-0.12,AY-0.04,2.48),0.6,ROSE,'axe')

# ================= NECK / HEAD =================
tube('neck',(0,0,2.28),(0,-0.01,2.56),0.055,0.046,PORC,'head')
torus('choker',(0,-0.008,2.47),0.054,0.014,BLACK,'head',rot=(0.15,0,0),scale=(1,0.88,1))
heart('choker_heart',(0,-0.065,2.44),0.06,HEART,'head',thick=0.018)
# elegant oval head, pointed chin (lathe profile, flattened)
lathe('head',[(0.02,2.50),(0.065,2.54),(0.095,2.60),(0.115,2.68),(0.122,2.76),(0.112,2.84),(0.088,2.90),(0.045,2.94),(0.012,2.96)],
      PORC,'head',sxy=(1,0.88),seg=36)
# visible eye (her left, x>0): heavy red lid, almond white, red iris, lashes, stern brow
ex,ez=0.058,2.76
ell('eye_white',(ex,-0.100,ez),(0.036,0.018,0.024),WHITE,'head',rot=(0,0,0.10))
ell('iris',(ex,-0.114,ez-0.004),(0.013,0.008,0.015),EYE,'head')
ell('pupil',(ex,-0.121,ez-0.004),(0.006,0.005,0.009),BLACK,'head')
ell('lid',(ex,-0.102,ez+0.018),(0.042,0.020,0.020),ROSED,'head',rot=(0.35,0,0.14))
chain('lashline',[(ex+t*0.040,-0.118,ez+0.012+(1-t*t)*0.007+t*0.008) for t in (-1,-0.5,0,0.5,1)],0.005,0.0035,BLACK,'head')
for i,t in enumerate((-0.7,-0.2,0.35,0.85)):
    cone(f'lash{i}',(ex+t*0.040,-0.118,ez+0.016+(1-t*t)*0.006+t*0.008),0.0035,0.026,BLACK,'head',rot=(-1.0,0,0.3+0.3*t))
chain('brow',[(0.014+u*0.088,-0.104+u*0.012,2.822+math.sin(u*math.pi)*0.026-u*0.016) for u in (0,0.33,0.66,1)],0.008,0.0035,BLACK,'head')
# nose + small heart lips + beauty mark
chain('nose',[(0,-0.104,2.78),(0,-0.124,2.71),(0,-0.128,2.68)],0.013,0.011,PORC,'head')
ell('nose_tip',(0,-0.130,2.67),(0.019,0.018,0.018),PORC2,'head')
for s in (-1,1):
    ell(f'lip_{s}',(s*0.022,-0.092,2.595),(0.029,0.011,0.010),LIP,'head',rot=(0,0,-s*0.15))
ell('lip_lower',(0,-0.094,2.580),(0.030,0.011,0.011),LIP,'head')
ell('beauty_mark',(0.052,-0.092,2.615),(0.005,0.004,0.005),BLACK,'head')
ell('ear_L',(0.122,0.01,2.72),(0.018,0.028,0.046),PORC,'head',rot=(0,0.35,0))
heart('earring',(0.13,-0.01,2.63),0.05,HEART,'head',thick=0.015)

# --- ROSE PETAL HALF-MASK (her right, x<0): FLAT overlapping petals, vertical cascade
for i in range(9):
    t=i/8; z=2.92-t*0.42; x=-0.045-0.055*math.sin(t*math.pi)
    petal_flat(f'mask_petal{i}',(x,-0.105-0.012*math.sin(t*math.pi),z),0.13-0.03*t,0.20,
               ROSE if i%2==0 else ROSED,'head',rot=(0.12,0.25,0.35-0.5*t),thick=0.014)
for i in range(6):
    t=i/5; z=2.86-t*0.34
    petal_flat(f'mask_petal2_{i}',(-0.105,-0.085,z),0.10,0.16,ROSED if i%2 else CRIM,'head',
               rot=(0.1,0.65,0.5-0.6*t),thick=0.014)
rose_disc('mask_rose_top',(-0.075,-0.115,2.90),0.72,ROSE,'head')
rose_disc('mask_rose_mid',(-0.115,-0.095,2.68),0.60,ROSED,'head')
rose_disc('mask_rose_low',(-0.085,-0.10,2.50),0.52,ROSE,'head')

# --- HAIR: black waves (thick chains) behind + sides, teal sheen strands
ell('hair_mass',(0,0.10,2.88),(0.20,0.16,0.24),HAIR,'hair',rot=(0.3,0,0))
for s in (-1,1):
    for i in range(4):
        x0=s*(0.05+i*0.045)
        chain(f'hair_wave_{s}{i}',[(x0,-0.02+i*0.03,2.94),(s*(0.20+i*0.035),0.03+i*0.03,2.62-i*0.04),
              (s*(0.23+i*0.03),0.07+i*0.03,2.30-i*0.07),(s*(0.20+i*0.035),0.10+i*0.03,2.05-i*0.06)],
              0.058,0.018,TEAL if i==3 else HAIR,'hair')
for i in range(6):
    x=-0.15+i*0.06
    chain(f'hair_back{i}',[(x,0.18,2.92),(x*1.25,0.27,2.55),(x*1.4,0.32,2.15-abs(x)*0.3)],0.055,0.016,HAIR,'hair')
# front sweep over forehead (visible side)
chain('hair_sweep',[(0.14,-0.03,2.90),(0.08,-0.085,2.93),(0.0,-0.10,2.95)],0.038,0.030,HAIR,'hair')

# --- CROWN: gold thorn arc + heart gems + dangling charms
for k,(cr,cz,tilt) in enumerate([(0.32,3.02,0.12),(0.27,3.12,-0.10)]):
    torus(f'crown_arc{k}',(0,0.02,cz),cr,0.014,GOLD,'crown',rot=(tilt,0.1*k,0),scale=(1,0.82,1))
for i in range(16):
    a=i/16*2*math.pi; x,y=math.sin(a)*0.26,-math.cos(a)*0.215+0.02
    cone(f'crown_thorn{i}',(x,y,3.10+0.04*math.sin(a*3)),0.011,0.12,GOLD,'crown',rot=(math.cos(a)*0.5,math.sin(a)*0.5,0))
heart_puff('crown_heart_c',(0,-0.12,3.20),0.18,HEART,'crown')
for s in (-1,1):
    heart_puff(f'crown_heart_{s}',(s*0.21,-0.07,3.13),0.105,HEART,'crown')
    for i in range(4):
        torus(f'charm_link_{s}{i}',(s*0.28,-0.03,2.98-i*0.05),0.016,0.0045,GOLD,'crown',rot=(0,math.pi/2 if i%2 else 0,0))
    heart(f'charm_heart_{s}',(s*0.28,-0.03,2.74),0.075,HEART,'crown',thick=0.02)
    ell(f'cyan_dew_{s}',(s*0.16,-0.12,3.0),(0.015,0.015,0.022),CYAN,'crown')
cone('crown_spike',(0,0.02,3.38),0.016,0.16,GOLD,'crown')
rose_disc('crown_rose',(-0.24,-0.08,3.0),0.55,ROSE,'crown')

# ================= CAGE + FX props =================
CX,CY=0.88,-0.18
for i in range(5):
    torus(f'chain_link{i}',(CX,CY,3.20-i*0.07),0.032,0.009,STEEL,'cage',rot=(0,math.pi/2 if i%2 else 0,0))
torus('cage_top',(CX,CY,2.88),0.07,0.014,GOLD,'cage')
for i in range(8):
    a=i/8*2*math.pi
    tube(f'cage_rib{i}',(CX+math.cos(a)*0.34,CY+math.sin(a)*0.34,2.48),(CX+math.cos(a)*0.10,CY+math.sin(a)*0.10,2.84),0.011,0.009,STEEL,'cage')
torus('cage_rim',(CX,CY,2.48),0.345,0.018,STEEL,'cage')
torus('cage_mid',(CX,CY,2.05),0.345,0.012,STEEL,'cage')
for i in range(12):
    a=i/12*2*math.pi
    tube(f'cage_bar{i}',(CX+math.cos(a)*0.34,CY+math.sin(a)*0.34,2.48),(CX+math.cos(a)*0.34,CY+math.sin(a)*0.34,1.62),0.011,0.011,STEEL,'cage')
lathe('cage_base',[(0.30,0),(0.36,0.05),(0.36,0.11),(0.32,0.15)],STEEL,'cage',loc=(CX,CY,1.50))
torus('cage_trim',(CX,CY,1.58),0.355,0.014,GOLD,'cage')
heart_puff('cage_lock',(CX,CY-0.36,1.74),0.13,HEART,'cage')
rose_disc('cage_rose',(CX-0.30,CY-0.20,1.58),0.7,ROSED,'cage')
for i in range(5):
    t=(i-2)*0.30
    heart(f'volley{i}',(t*0.7,-0.55,2.2+0.12*math.cos(t*2)),0.16,HEART,'heart_volley',thick=0.04)
torus('summon_ring',(0,0,0.06),0.98,0.025,HEART,'summon_fx',scale=(1,0.85,1))
torus('summon_ring2',(0,0,0.10),0.72,0.016,GOLD,'summon_fx',scale=(1,0.85,1))
for i in range(10):
    a=i/10*2*math.pi
    petal_flat(f'summon_petal{i}',(math.cos(a)*0.88,math.sin(a)*0.75,0.38+0.22*math.sin(a*2)),0.12,0.18,ROSE,'summon_fx',rot=(a,0.4,0))
    cone(f'summon_thorn{i}',(math.cos(a)*0.98,math.sin(a)*0.82,0.22),0.024,0.42,BLACK,'summon_fx',rot=(math.sin(a)*0.5,-math.cos(a)*0.5,0))

# ================= ARMATURE =================
arm_data=bpy.data.armatures.new('RedQueenRig')
arm=bpy.data.objects.new('RedQueen',arm_data); scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active=arm; bpy.ops.object.mode_set(mode='EDIT')
bones={'root':((0,0,0),(0,0,0.4),None),'skirt':((0,0,0.1),(0,0,1.5),'root'),
 'torso':((0,0,1.45),(0,0,2.28),'skirt'),'collar':((0,0.05,2.28),(0,0.25,2.8),'torso'),
 'head':((0,0,2.4),(0,0,2.8),'torso'),'hair':((0,0.08,2.85),(0,0.3,3.3),'head'),
 'crown':((0,0.02,3.05),(0,0.05,3.5),'head'),
 'upper_arm.R':((-0.27,0,2.26),(-0.54,-0.06,1.98),'torso'),
 'forearm.R':((-0.54,-0.06,1.98),(-0.66,-0.20,2.38),'upper_arm.R'),
 'hand.R':((-0.66,-0.20,2.38),(-0.66,-0.22,2.56),'forearm.R'),
 'axe':((-0.66,-0.22,2.45),(-0.66,-0.22,3.3),'hand.R'),
 'upper_arm.L':((0.27,0,2.26),(0.50,-0.04,1.92),'torso'),
 'forearm.L':((0.50,-0.04,1.92),(0.56,-0.20,2.22),'upper_arm.L'),
 'hand.L':((0.56,-0.20,2.22),(0.56,-0.20,2.45),'forearm.L'),
 'cage':((0.88,-0.18,3.22),(0.88,-0.18,2.6),'root'),
 'heart_volley':((0,-0.4,2.2),(0,-0.9,2.2),'root'),'summon_fx':((0,0,0.05),(0,0,0.6),'root')}
for name,(h,t,p) in bones.items():
    b=arm_data.edit_bones.new(name); b.head=h; b.tail=t
    if p: b.parent=arm_data.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
for o,bone in parts:
    vg=o.vertex_groups.new(name=bone); vg.add(list(range(len(o.data.vertices))),1.0,'REPLACE')
    mod=o.modifiers.new('Armature','ARMATURE'); mod.object=arm; o.parent=arm

# ================= ANIMATION (same clip names/contract) =================
for pb in arm.pose.bones: pb.rotation_mode='XYZ'
FX=('cage','heart_volley','summon_fx')
def key(an,frame,poses):
    act=bpy.data.actions.get(an) or bpy.data.actions.new(an)
    arm.animation_data_create(); arm.animation_data.action=act
    for bone,(loc,rot) in poses.items():
        pb=arm.pose.bones[bone]
        if loc is not None: pb.location=loc; pb.keyframe_insert('location',frame=frame)
        if rot is not None: pb.rotation_euler=Euler([math.radians(a) for a in rot]); pb.keyframe_insert('rotation_euler',frame=frame)
def fxs(an,frame,bone,s,loc=None):
    act=bpy.data.actions.get(an) or bpy.data.actions.new(an); arm.animation_data.action=act
    pb=arm.pose.bones[bone]; pb.scale=(s,s,s); pb.keyframe_insert('scale',frame=frame)
    if loc is not None: pb.location=loc; pb.keyframe_insert('location',frame=frame)
def rest(an,frame):
    key(an,frame,{b:((0,0,0),(0,0,0)) for b in bones})
    for b in FX: fxs(an,frame,b,0.001)
rest('idle_sway',1); rest('idle_sway',49)
key('idle_sway',13,{'root':((0,0.02,0),None),'skirt':(None,(1,0,3)),'torso':(None,(0,4,-2)),'head':(None,(2,-8,5)),
 'upper_arm.R':(None,(-4,0,-5)),'forearm.R':(None,(-6,0,0)),'upper_arm.L':(None,(-5,0,6)),'forearm.L':(None,(-8,0,0))})
key('idle_sway',25,{'root':((0,-0.01,0),None),'torso':(None,(2,0,0)),'head':(None,(5,0,-2))})
key('idle_sway',37,{'root':((0,0.02,0),None),'skirt':(None,(1,0,-3)),'torso':(None,(0,-4,2)),'head':(None,(2,9,-5)),
 'upper_arm.R':(None,(-7,0,-8)),'forearm.R':(None,(-10,0,0)),'upper_arm.L':(None,(-3,0,4))})
rest('glide',1); rest('glide',49)
key('glide',12,{'root':((0,0.07,0.10),None),'skirt':(None,(-4,0,2)),'torso':(None,(6,0,-1)),'head':(None,(-4,0,3)),
 'hair':(None,(9,0,-3)),'upper_arm.R':(None,(10,0,-10)),'upper_arm.L':(None,(12,0,12))})
key('glide',24,{'root':((0,0.02,0.16),None),'skirt':(None,(-6,0,0)),'torso':(None,(8,3,0)),'head':(None,(-5,-6,0)),'hair':(None,(12,0,0))})
key('glide',36,{'root':((0,0.07,0.10),None),'skirt':(None,(-4,0,-2)),'torso':(None,(6,0,1)),'head':(None,(-4,0,-3)),'hair':(None,(9,0,3))})
rest('axe_chop',1); rest('axe_chop',61)   # scissors snip/chop
key('axe_chop',16,{'root':((0,0.05,-0.10),None),'torso':(None,(-9,-16,0)),'head':(None,(6,-12,0)),
 'upper_arm.R':(None,(-70,0,-24)),'forearm.R':(None,(-40,0,0)),'axe':(None,(30,0,0)),'upper_arm.L':(None,(10,0,26))})
key('axe_chop',24,{'root':((0,0.08,-0.14),None),'torso':(None,(-12,-20,0)),
 'upper_arm.R':(None,(-84,0,-28)),'forearm.R':(None,(-46,0,0)),'axe':(None,(40,0,0))})
key('axe_chop',32,{'root':((0,-0.06,0.30),None),'torso':(None,(20,14,0)),'head':(None,(-8,8,0)),'hair':(None,(-16,0,0)),
 'upper_arm.R':(None,(38,0,-8)),'forearm.R':(None,(30,0,0)),'axe':(None,(-95,0,0)),'upper_arm.L':(None,(-30,0,38))})
key('axe_chop',40,{'root':((0,-0.07,0.33),None),'torso':(None,(22,16,0)),
 'upper_arm.R':(None,(42,0,-6)),'axe':(None,(-100,0,0))})
key('axe_chop',50,{'root':((0,-0.02,0.10),None),'torso':(None,(6,4,0)),
 'upper_arm.R':(None,(-10,0,-14)),'forearm.R':(None,(-16,0,0)),'axe':(None,(-35,0,0))})
rest('scepter_volley',1); rest('scepter_volley',61)
key('scepter_volley',14,{'root':((0,0.03,-0.06),None),'torso':(None,(-5,10,0)),'head':(None,(4,8,0)),
 'upper_arm.L':(None,(-46,0,18)),'forearm.L':(None,(-24,0,0)),'upper_arm.R':(None,(-16,0,-30))})
fxs('scepter_volley',18,'heart_volley',0.001,(0,0,0))
key('scepter_volley',24,{'root':((0,0,0.12),None),'torso':(None,(7,-12,0)),'head':(None,(-6,-10,0)),
 'upper_arm.L':(None,(-18,0,10)),'forearm.L':(None,(8,0,0)),'upper_arm.R':(None,(-36,0,-40))})
fxs('scepter_volley',24,'heart_volley',1.0,(0,0.35,0.10))
fxs('scepter_volley',34,'heart_volley',1.35,(0,1.15,-0.05))
key('scepter_volley',34,{'root':((0,-0.03,0.06),None),'torso':(None,(4,-8,0)),'upper_arm.L':(None,(-10,0,8))})
fxs('scepter_volley',44,'heart_volley',0.001,(0,1.7,-0.3))
key('scepter_volley',48,{'root':((0,0,0.02),None),'torso':(None,(1,-2,0)),'upper_arm.L':(None,(-14,0,10))})
rest('summon_off_with_heads',1); rest('summon_off_with_heads',73)
key('summon_off_with_heads',18,{'root':((0,0.06,-0.05),None),'torso':(None,(-10,0,0)),'head':(None,(16,0,0)),
 'hair':(None,(14,0,0)),'upper_arm.R':(None,(-80,0,-38)),'upper_arm.L':(None,(-80,0,38))})
fxs('summon_off_with_heads',20,'summon_fx',0.001,(0,0,0))
key('summon_off_with_heads',30,{'root':((0,0.10,0.02),None),'torso':(None,(-13,0,0)),'head':(None,(20,0,0)),
 'upper_arm.R':(None,(-92,0,-46)),'upper_arm.L':(None,(-92,0,46))})
fxs('summon_off_with_heads',30,'summon_fx',1.0,(0,0,0))
fxs('summon_off_with_heads',44,'summon_fx',1.3,(0,0.06,0))
key('summon_off_with_heads',44,{'root':((0,0.04,0.16),None),'torso':(None,(10,-8,0)),'head':(None,(-8,-10,0)),
 'upper_arm.R':(None,(6,0,-16)),'axe':(None,(-60,0,0)),'upper_arm.L':(None,(-30,0,20))})
fxs('summon_off_with_heads',58,'summon_fx',0.001,(0,0,0))
key('summon_off_with_heads',58,{'root':((0,0,0.06),None),'torso':(None,(3,-3,0)),'upper_arm.L':(None,(-16,0,14))})
rest('cage_tap',1); rest('cage_tap',73); fxs('cage_tap',1,'cage',1.0,(0,0,0)); fxs('cage_tap',73,'cage',1.0,(0,0,0))
key('cage_tap',16,{'torso':(None,(0,6,2)),'head':(None,(0,18,-4)),'upper_arm.L':(None,(-40,0,34)),'forearm.L':(None,(-20,0,0))})
key('cage_tap',28,{'torso':(None,(2,8,3)),'head':(None,(4,26,-7)),'upper_arm.L':(None,(-58,0,44)),'forearm.L':(None,(-8,0,0))})
key('cage_tap',36,{'head':(None,(6,28,-8)),'upper_arm.L':(None,(-64,0,48))})
key('cage_tap',56,{'head':(None,(2,20,-5)),'upper_arm.L':(None,(-44,0,36))})
rest('hurt',1); rest('hurt',37)
key('hurt',8,{'root':((0,0.03,-0.22),None),'torso':(None,(-16,10,0)),'head':(None,(-14,12,-6)),
 'upper_arm.R':(None,(-30,0,-30)),'upper_arm.L':(None,(-30,0,30))})
key('hurt',16,{'root':((0,-0.02,-0.14),None),'torso':(None,(-8,6,0)),'head':(None,(-6,8,-4))})
key('hurt',24,{'root':((0,0,-0.05),None),'torso':(None,(4,-4,0)),'head':(None,(8,-8,4))})
rest('death_collapse',1)
key('death_collapse',12,{'root':((0,0.04,-0.18),None),'torso':(None,(-14,-12,0)),'head':(None,(-18,-14,8))})
key('death_collapse',26,{'root':((0,-0.35,-0.06),None),'skirt':(None,(4,0,-4)),'torso':(None,(18,8,0)),'head':(None,(24,12,12))})
COL={'root':((0,-0.85,0.05),None),'skirt':(None,(10,0,-8)),'torso':(None,(38,14,10)),'head':(None,(34,18,16)),
 'hair':(None,(20,0,10)),'crown':(None,(16,0,20)),'upper_arm.R':(None,(30,0,-50)),'upper_arm.L':(None,(30,0,50))}
key('death_collapse',44,COL); key('death_collapse',73,COL)
for b in FX: fxs('death_collapse',1,b,0.001); fxs('death_collapse',73,b,0.001)
for src,dst in [('idle_sway','Idle'),('glide','Walk'),('axe_chop','Attack'),('hurt','Hit'),
                ('death_collapse','Death'),('scepter_volley','Attack_Volley'),('summon_off_with_heads','Attack_Summon')]:
    if dst not in bpy.data.actions:
        a=bpy.data.actions[src].copy(); a.name=dst

# join by bone+material
arm.animation_data.action=None
for pb in arm.pose.bones: pb.location=(0,0,0); pb.rotation_euler=(0,0,0); pb.scale=(1,1,1)
bpy.context.view_layer.update()
from collections import defaultdict
groups=defaultdict(list)
for o,bone in parts: groups[(bone,o.data.materials[0].name)].append(o)
joined=[]
for (bone,mn),objs in sorted(groups.items()):
    if len(objs)>1:
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active=objs[0]; bpy.ops.object.join()
    objs[0].name=f'{bone}__{mn}'; joined.append((objs[0],bone))
parts=joined
tris=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o,_ in parts)
print('MESHES',len(parts),'TRIS',tris,flush=True)

# ================= RENDER SET =================
def light(name,loc,energy,color,size=3):
    ld=bpy.data.lights.new(name,'AREA'); ld.energy=energy; ld.color=color; ld.shape='DISK'; ld.size=size
    o=bpy.data.objects.new(name,ld); scene.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector((0,0,1.8))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
light('key',(3.2,-4.6,5.2),1000,(1,0.88,0.82))
light('fill',(-3.6,-3.4,2.8),260,(0.75,0.85,1))
light('rim',(0.6,3.8,4.6),900,(1,0.25,0.45))
light('rim_cyan',(-3.4,3.0,2.4),420,(0.3,0.8,1))
light('face',(0.8,-3.2,3.8),200,(1,0.94,0.92),size=1.6)
fd=mat('floor_dark',(0.02,0.015,0.05),.4); fr=mat('floor_red',(0.10,0.008,0.03),.4)
for ix in range(-7,7):
    for iy in range(-5,6):
        bpy.ops.mesh.primitive_cube_add(location=(ix*0.62+0.31,iy*0.62+0.31,-0.025))
        o=bpy.context.object; o.scale=(0.31,0.31,0.025)
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        o.data.materials.append(fd if (ix+iy)%2==0 else fr)
cam=bpy.data.cameras.new('cam'); cam.lens=44
co=bpy.data.objects.new('cam',cam); scene.collection.objects.link(co); scene.camera=co
def set_cam(loc,target=(0,0,1.75)):
    co.location=loc; co.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
def render(path,action=None,frame=1,res=(760,980)):
    scene.render.resolution_x,scene.render.resolution_y=res
    if action: arm.animation_data.action=bpy.data.actions[action]
    else:
        arm.animation_data.action=None
        for pb in arm.pose.bones: pb.location=(0,0,0); pb.rotation_euler=(0,0,0); pb.scale=(1,1,1)
        for b in FX: arm.pose.bones[b].scale=(0.001,0.001,0.001)
    scene.frame_set(frame); scene.render.filepath=path
    bpy.ops.render.render(write_still=True); print('RENDER',path,flush=True)
set_cam((1.7,-6.6,2.6),(0,0,1.8)); render(os.path.join(OUT,'full.png'))
set_cam((0.75,-2.5,3.1),(0,0,2.78)); render(os.path.join(OUT,'closeup.png'))
set_cam((1.7,-6.6,2.6),(0,0,1.8)); render(os.path.join(OUT,'scissors.png'),'axe_chop',32,res=(560,720))
render(os.path.join(OUT,'arena.png'),'idle_sway',13,res=(900,620))
bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True)
for o,_ in parts: o.select_set(True)
bpy.context.view_layer.objects.active=arm
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'red-queen.glb'),export_format='GLB',
    use_selection=True,export_animations=True,export_animation_mode='ACTIONS',export_apply=False,export_yup=True)
print('GLB_SIZE',os.path.getsize(os.path.join(OUT,'red-queen.glb')),'DONE')
