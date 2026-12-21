# Run in a fresh Blender background process with layout.mjs output after --.
import bpy, json, sys, math, random
from mathutils import Vector, Euler
from pathlib import Path
from math import sin, cos, pi, hypot
root=Path(__file__).parent
file=Path(sys.argv[sys.argv.index('--')+1])
plan=json.loads(file.read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(24)
groups={}
group='village'
origin=(0,0,0,0)
snow='edf6ff'
wood='633832'
gold='efac4a'
red='b92836'
pine='13605b'
def height(x,z):
    x=max(0,min(199.99,x+100)); z=max(0,min(155.99,z+78))
    i,j=int(x),int(z)
    def row(r): return r[i]*(1-x+i)+r[i+1]*(x-i)
    return row(plan['grid'][j])*(1-z+j)+row(plan['grid'][j+1])*(z-j)
def place(x=0,z=0,y=0,yaw=0):
    global origin
    origin=x,z,y,yaw
def shape(color,points,faces):
    v,f=groups.setdefault((group,color),([],[]))
    n=len(v)
    x,z,y,a=origin
    v.extend((x+u*cos(a)+w*sin(a),-z+u*sin(a)-w*cos(a),y+h) for u,w,h in points)
    f.extend(tuple(n+k for k in face) for face in faces)
def box(c,x,z,y,w,d,h,roll=0):
    points=[]
    for b in (-1,1):
        for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]:
            points.append((x+i*w*cos(roll)/2-b*h*sin(roll)/2,z+j*d/2,y+i*w*sin(roll)/2+b*h*cos(roll)/2))
    shape(c,points,[(0,1,2,3),(7,6,5,4)]+[(i,i+4,(i+1)%4+4,(i+1)%4) for i in range(4)])
def cone(c,x,z,y,r,h,top=0,n=9):
    pts=[(x+q*cos(i*2*pi/n),z+q*sin(i*2*pi/n),y+j*h) for j,q in enumerate([r,max(.006,top)]) for i in range(n)]
    shape(c,pts,[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)])
def gem(c,x,z,y,r):
    shape(c,[(x+r,z,y),(x,z+r,y),(x-r,z,y),(x,z-r,y),(x,z,y+r),(x,z,y-r)],[(4,(i+1)%4,i) for i in range(4)]+[(5,i,(i+1)%4) for i in range(4)])
def ball(c,x,z,y,r,sy=1,n=10):
    pts=[]
    for j in range(7):
        a=(j/6-.5)*pi
        for i in range(n):
            t=i*2*pi/n
            pts.append((x+r*cos(a)*cos(t),z+r*cos(a)*sin(t),y+r*sy*sin(a)))
    shape(c,pts,[(j*n+i,(j+1)*n+i,(j+1)*n+(i+1)%n,j*n+(i+1)%n) for j in range(6) for i in range(n)])
def fir(x,z,y,h):
    cone(wood,x,z,y,h*.055,h*.38,h*.04,8)
    main=h==16
    tiers=10 if main else 5
    for j in range(tiers):
        k=j/tiers
        r=h*(.325-.275*k)
        base=y+h*(.15+.775*k)
        leaf=['0c493c','176050','1e7158'][j%3]
        n=24 if main else 10
        for cap in [False,True]:
            pts=[]
            for layer,(scale,rise) in enumerate([(0,.03),(1,0),(.62,.095),(.01,.245)]):
                for i in range(n*2):
                    a=i*pi/n+j*2.33
                    f=(.82 if i%2 else 1)+.04*sin(i*15+j)
                    dist=scale*f*r*(.88 if cap else 1)
                    dy=rise*h+(.033*h if cap else 0)+(.035*h if i%2 and layer==1 else 0)
                    pts.append((x+dist*cos(a),z+dist*sin(a),base+dy))
            m=n*2
            shape(snow if cap else leaf,pts,[(l*m+i,(l+1)*m+i,(l+1)*m+(i+1)%m,l*m+(i+1)%m) for l in range(3) for i in range(m)])
        if main:
            for i in range(n):
                a=i*2*pi/n+j*2.33
                ball(leaf,x+.86*r*cos(a),z+.86*r*sin(a),base+.18,.35*(1-k)+.13,.82)
def cottage(wall,roof,level):
    h=5+level*1.7
    box('635267',0,0,.38,10,8.5,1.2)
    box(wall,0,0,h/2+.5,9.5,8,h)
    for i in [-1,1]:
        box(wood,i*4.55,0,h/2+.5,.45,8.3,h)
        for j in [-1,1]:
            box('window',i*4.78,j*1.9,3.2,.15,1.55,1.96)
            box(wood,i*4.9,j*1.9,3.2,.16,.14,2)
        box(wood,i*2.9,4.05,3,2.15,.35,2.55)
        box('window',i*2.9,4.26,3,1.85,.12,2.2)
        box(wood,i*2.9,4.36,3,.15,.13,2.2)
        box(wood,i*2.9,4.36,3,2,.12,.16)
        box(snow,i*2.9,4.4,1.85,2.4,.6,.22)
    box(roof,0,4.1,2,2,.4,3.8)
    gem(gold,.65,4.38,2,.2)
    box(snow,0,4.7,.45,3,1.6,.45)
    for j in [-1,1]:
        box(wood,j*2.3,4.27,h+2,6.5,.4,.38,-j*.71)
        for k in range(8):
            ball(snow,j*(k+.45)*.724,5.02,h+5.36-k*.63,.46,.86)
        for k in [-1,1]:
            box(roof,2.9*j+1.25*k,4.27,3,.38,.24,2.3)
    box(wood,0,4.57,4.06,3,1.65,.27)
    box(snow,0,4.57,4.28,3.15,1.86,.27)
    for k in [-1,1]:
        box(wood,k*1.28,5.17,2.1,.18,.18,3.9)
        ball('lamp',k*1.28,5.25,3.4,.26,1.32)
    for j in range(11):
        box(wall,0,0,h+.45+j*.4,9.5-j*.86,8,.48)
    for i in [-1,1]:
        for c,offset,t in [(roof,0,.82),(snow,.6,.55)]:
            box(c,i*2.77,0,h+2.25+offset,7.75,10.1,t,-i*.72)
    box('93443b',2.85,-2,h+3,1.45,1.45,5)
    box(snow,2.85,-2,h+5.5,1.8,1.8,.5)
    box(wood,0,4.15,h+1.65,1.8,.4,1.9)
    box('window',0,4.4,h+1.65,1.35,.12,1.45)
    if level:
        box(wood,0,4.15,h-.72,9.6,.25,.35)
    for i in [-1,1]:
        box(wood,i*5,7.7,.95,6,.3,.38)
        for j in range(5):
            box(wood,i*(2.2+j*1.4),7.7,.8,.34,.4,1.7)
            box(snow,i*(2.2+j*1.4),7.7,1.7,.45,.52,.25)
# One terrain mesh with elevations sampled from the village planner.
points=[(x,z,height(x,z)) for z in range(-78,79,2) for x in range(-100,101,2)]
shape('afcce6',points,[(i,i+101,i+102,i+1) for i in range(78*101) if i%101<100])
water=plan['water']
def ribbon(points,width,c,wet=False):
    vs=[]
    for i,(x,z,y) in enumerate(points):
        a=points[max(0,i-1)]; b=points[min(len(points)-1,i+1)]
        dx=b[0]-a[0]; dz=b[1]-a[1]; k=width/2/max(.001,hypot(dx,dz))
        for s in [-k,k]:
            u,v=x-dz*s,z+dx*s
            vs.append((u,v,y if wet else height(u,v)+.24))
    shape(c,vs,[(i,i+1,i+3,i+2) for i in range(0,len(vs)-2,2)])
ribbon([(x,z,y+.12) for x,y,z in water],8.6,'398ba6',True)
roads=[]
for path,width in zip(plan['paths'],plan['widths']):
    samples=[]
    for (x,z),(u,v) in zip(path,path[1:]):
        count=math.ceil(hypot(u-x,v-z))
        samples.extend((x+(u-x)*i/count,z+(v-z)*i/count,0) for i in range(count))
    samples.append((*path[-1],0))
    roads.extend(samples)
    ribbon(samples,width,'bb9482')
for i,(x,z,a,style) in enumerate(plan['homes']):
    group='home%02d'%i
    place(x,z,height(x,z),a)
    # Snowy garden fences and a low garland, clear of the original facade.
    for side in (-1,1):
        box(wood,side*4.4,7.7,.95,4.8,.26,.35)
        for j in range(5):
            u=side*(2+j*1.2)
            box(wood,u,7.7,.85,.31,.38,1.75)
            ball(snow,u,7.7,1.76,.31,.6)
        for j in range(17):
            u=side*(2+j*.3)
            y=1.55-.53*sin(j*pi/16)
            ball(pine,u,7.94,y,.25)
            if j%2==0:ball('lamp' if j%4 else 'ruby',u,8.18,y,.135)
    cone(snow,0,0,-.95,8.3,1.13,7.15,48)
    for j in [-1,1]: fir(j*7.35,-2*j,0,6+i%4)
    box('bb9482',0,6.5,.15,2,4,.2)
place()
group='forest'
for _ in range(300):
    x=random.uniform(-97,97);z=random.uniform(-75,75)
    if any(hypot(x-u,z-v)<13 for u,v,a,_ in plan['homes']) or hypot(x,z-28)<23:continue
    if any(hypot(x-u,z-v)<4.2 for u,v,_ in roads) or any(hypot(x-u,z-v)<7 for u,_,v in water):continue
    fir(x,z,height(x,z)-.6,random.uniform(4,11))
group='bridge'
for i in range(25):
    t=i/24
    x=3-2*t; z=12+19*t
    y=height(3,12)*(1-t)+height(1,31)*t+1.45*sin(t*pi)+.25
    box(wood,x,z,y,4.3,.82,.5)
    for side in [-1,1]:
        if not i%4: box(wood,x+side*2,z,y+.7,.38,.38,1.9)
        box(red,x+side*2,z,y+1.45,.25,.89,.23)
        box(snow,x+side*2,z,y+1.61,.28,.89,.12)
group='plaza'
place(-7,38,height(-7,38))
cone('977360',0,0,-.8,6,1,5.9,24)
fir(0,0,.2,16)
group='tree'
for j in range(9):
    r=16*(.325-.0275*j)
    n=48-3*j
    for i in range(n):
        a=i*2*pi/n
        y=2.98+1.24*j+.33*cos(6*a+j)
        x,z=r*.98*cos(a),r*.98*sin(a)
        if i%3==0:
            ball('ruby' if (i+j)%2 else 'metal',x,z,y,.32)
            cone(gold,x,z,y+.25,.11,.12,.09)
        else:ball('lamp',x,z,y,.123)
star=[(0,.42,17.5),(0,-.42,17.5)]
for i in range(10):
    a=i*pi/5
    r=.76 if i%2 else 1.7
    star.append((sin(a)*r,0,17.5+cos(a)*r))
shape('lamp',star,[(j,2+i,2+(i+1)%10) for i in range(10) for j in (0,1)])
for i in range(9):
    x=4*cos(i*.7);z=4*sin(i*.7)
    box([red,pine][i%2],x,z,1,1.65,1.5,1.6)
    box(gold,x,z,1,.3,1.53,1.65)
    box(gold,x,z,1,1.68,1.54,.25)
    for side in [-1,1]:ball(gold,x+.24*side,z,1.97,.29,.76)
group='post'
place(-20,37,height(-20,37),.15)
cottage('b63435',pine,0)
box(red,1,6,1.8,1.6,1.6,3.5)
box(snow,1,6,3.6,1.8,1.8,.3)
box(wood,1,6.85,2.8,1.25,.2,.25)
for i in range(15):ball('lamp',-4+i*.57,4.6,5+.048*(i-7)**2,.22)
group='wreath'
place(1,31,height(1,31))
for i in [-1,1]:box(wood,i*2.9,0,3.5,.65,.65,7.6)
box(wood,0,0,7,7.6,.85,.8)
box(snow,0,0,7.52,7.8,1,.32)
for i in range(24):
    a=pi*i/12
    ball(pine,1.65*cos(a),0,6.8+1.65*sin(a),.8)
    if not i%2:ball('ruby' if i%4 else 'lamp',1.65*cos(a),.65,6.8+1.65*sin(a),.32)
group='lane'
place()
for j in range(4):
    x=7+j*4;z=41-j
    for s in [-1,1]:
        y=height(x,z+s*2.7)
        box(wood,x,z+s*2.7,y+2.8,.26,.26,6)
        cone('lamp',x,z+s*2.7,y+5.8,.54,1,.4)
    for i in range(11):
        ball('lamp' if i%3 else 'ruby',x,z+(i-5)*.54,height(x,z)+4.8+.045*(i-5)**2,.2)
# Frosted river stones, banks and drifts.
group='banks'
for i,(x,y,z) in enumerate(water[:-1]):
    u,_,v=water[i+1]
    a=math.atan2(v-z,u-x)
    for side in [-1,1]:
        d=side*random.uniform(3.65,4.5)
        xx=x-d*sin(a);zz=z+d*cos(a)
        r=random.uniform(.34,1.05)
        ball('74899b',xx,zz,y+.12,r,.67,7)
        ball(snow,xx,zz,y+.42,r*.95,.56,7)
for x,z in [(-25,44),(-13,33),(5,32),(3,41),(17,35),(-15,48),(-24,31),(-8,46)]:
    for _ in range(9):
        u=x+random.uniform(-2,2);v=z+random.uniform(-1,1)
        ball(snow,u,v,height(u,v),random.uniform(.4,1.25),.7,8)
# Carved lamp caps, garlands, postal stripes and a pair of snow people.
group='lane'
for j in range(4):
    x=7+j*4;z=41-j
    for s in [-1,1]:
        y=height(x,z+s*2.7)
        cone('18394b',x,z+s*2.7,y+6.78,.78,.8,.08,6)
        cone(snow,x,z+s*2.7,y+6.98,.67,.73,.05,6)
        cone('18394b',x,z+s*2.7,y,.6,1.2,.32)
        for k in [-1,1]:box(red,x+k*.32,z+s*2.7+.2,y+5.4,.8,.34,.42,k*.4)
group='tree'
for x,z,r in [(-.8,40,1.12),(1.3,41,.71)]:
    y=height(x,z)
    ball(snow,x,z,y+r,r)
    ball('b22436',x,z,y+1.8*r,r*.76,.27)
    ball(snow,x,z,y+2.34*r,.76*r)
    for s in [-1,1]:
        ball('291a23',x+s*.24*r,z+.71*r,y+2.45*r,.085*r)
    ball('ed701f',x,z+.81*r,y+2.24*r,.15*r)
    cone('16304c',x,z,y+2.92*r,.92*r,.13*r,.92*r)
    cone('16304c',x,z,y+3*r,.54*r,.63*r,.49*r)
materials={}
def material(color):
    if color not in materials:
        m=bpy.data.materials.new(color)
        code={'window':'ffab42','lamp':'ffbe48','ruby':'e20a21','metal':'f6b43a'}.get(color,color)
        m.diffuse_color=[(int(code[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
        m.use_nodes=True
        shader=m.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value=m.diffuse_color
        shader.inputs['Roughness'].default_value=.21 if color in ('metal','ruby') else .78
        if color in ('window','lamp','ruby','metal'):
            shader.inputs['Emission Color'].default_value=m.diffuse_color
            shader.inputs['Emission Strength'].default_value={'window':4,'lamp':9,'ruby':.8,'metal':.5}[color]
        materials[color]=m
    return materials[color]
for (label,color),(vertices,faces) in groups.items():
    mesh=bpy.data.meshes.new(label)
    mesh.from_pydata(vertices,[],faces)
    if label in ('village','banks') and color in ('afcce6',snow):
        for poly in mesh.polygons: poly.use_smooth=True
    mesh.materials.append(material(color))
    obj=bpy.data.objects.new(label+'_'+color,mesh)
    bpy.context.collection.objects.link(obj)
    if label.startswith('home') or label in ['post','bridge']:
        bevel=obj.modifiers.new('Rounded wood and snow','BEVEL')
        bevel.width=.085
        bevel.segments=3
# Reuse one linked mesh per original shop variant, including its winter layers.
import numpy as np
houses={}
for style,meta in plan['models'].items():
    with (file.parent/(style+'.bin')).open('rb') as f:
        v=np.fromfile(f,'<f4',meta['vertices']*3)
        faces=np.fromfile(f,'<i4',meta['triangles']*3)
        slots=np.fromfile(f,'<i4',meta['triangles'])
    mesh=bpy.data.meshes.new(style)
    for color in meta['colors']:mesh.materials.append(material(color))
    mesh.vertices.add(meta['vertices'])
    mesh.vertices.foreach_set('co',v)
    mesh.loops.add(len(faces))
    mesh.loops.foreach_set('vertex_index',faces)
    mesh.polygons.add(len(slots))
    mesh.polygons.foreach_set('loop_start',np.arange(0,len(faces),3,dtype='i4'))
    mesh.polygons.foreach_set('material_index',slots)
    mesh.update(calc_edges=True)
    houses[style]=mesh
for i,(x,z,a,style) in enumerate(plan['homes']):
    ob=bpy.data.objects.new(style+'_%02d'%i,houses[style])
    bpy.context.collection.objects.link(ob)
    ob.location=(x,-z,height(x,z)+.05)
    ob.rotation_euler.z=a
    ob.scale=(1.85,)*3
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=5
sc.cycles.use_denoising=True
sc.cycles.max_bounces=3
sc.render.resolution_percentage=100
sc.render.resolution_x=1280
sc.render.resolution_y=900
sc.render.image_settings.file_format='PNG'
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.world=bpy.data.worlds.new('Blue hour')
sc.world.color=(.09,.145,.36)
def light(name,pos,power,size,kind='POINT'):
    data=bpy.data.lights.new(name,kind)
    data.energy=power
    data.color=(1,.43,.11) if kind=='POINT' else (.38,.56,1)
    ob=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(ob)
    ob.location=pos[0],-pos[1],pos[2]
    if kind=='POINT':data.shadow_soft_size=size
    else:ob.rotation_euler=(.6,-.42,.15);data.angle=.35
light('moon',(0,0,65),1.8,0,'SUN')
for x,z,a,style in plan['homes']:
    light('porch',(x+sin(a)*6,z+cos(a)*6,height(x,z)+3),320,1.4)
for name,x,z,power in [('tree',-7,43,820),('post',-19,43,830),('lane',9,41,760),('wreath',2,32,680),('tree',-10,40,540)]:
    light(name+'_glow',(x,z,height(x,z)+5),power,1.6)
cam=bpy.data.objects.new('Christmas',bpy.data.cameras.new('Christmas'))
bpy.context.collection.objects.link(cam)
sc.camera=cam
def camera(eye,focus):
    cam.location=eye
    cam.rotation_euler=(Vector(focus)-cam.location).to_track_quat('-Z','Y').to_euler()
street=((-19,-92,37),(-7,-31,6))
camera(*street)
cam.data.lens=39
bpy.context.preferences.filepaths.save_version=0
if 'base' in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=str(root/'winter.blend'),compress=True)
projects=['tree','wreath','post','lane']
for name in sys.argv[sys.argv.index('--')+2:]:
    cam.data.type='PERSP'
    sc.render.resolution_percentage=100
    camera(*street)
    sc.render.film_transparent=name in houses
    sc.render.image_settings.color_mode='RGBA' if name in houses else 'RGB'
    if name in houses:
        x,z,a,_=next(lot for lot in plan['homes'] if lot[3]==name)
        y=height(x,z)
        distance=25 if name=='witch_pumpkin' else 22
        camera((x+distance*sin(a+.21),-z-distance*cos(a+.21),y+11),(x,-z,y+4.8))
        sc.render.resolution_percentage=80
    if name=='map':
        cam.data.type='ORTHO'
        cam.data.ortho_scale=197
        camera((0,-115,210),(0,0,6))
    if name=='test':
        sc.render.resolution_percentage=65
    for ob in sc.objects:
        key=ob.name.split('_')[0]
        if key in projects:ob.hide_render=name not in ('test','all','map') and key not in name.split('-')
    sc.render.filepath=str(file.parent/(name+'.png'))
    bpy.ops.render.render(write_still=True)
