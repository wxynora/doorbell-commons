"""Blender -b winter.blend -P festival.py -- <scratch directory>.
Build the seven cast members in the original scene. Export indexed triangle
batches for the offline film pass; the player receives only the MP4.
"""
import bpy,sys,json,math,random
import numpy as np
from mathutils import Vector, Matrix
from math import sin,cos,pi
from pathlib import Path
out=Path(sys.argv[-1])
root=Path(__file__).parent
rng=random.Random(39)
scene=bpy.context.scene
village=list(scene.objects)
actors=bpy.data.collections.new('铃野 · 平安夜')
scene.collection.children.link(actors)
soft='fff0cb';ink='291c2b';white='fffaf1';gold='ffc249';red='cb3343'
batches={}
pivots={}
def part(name,x=0,y=0,z=0):
    global key
    key=who+'/'+name
    pivots[key]=[x,y,z]
def add(c,pts,faces):
    v,f=batches.setdefault((key,c),([],[]))
    k=len(v)
    v.extend((x,-z,y) for x,y,z in pts)
    f.extend(tuple(i+k for i in row) for row in faces)
def oval(c,x,y,z,w,h=None,d=None,r=0,n=16):
    h=h or w; d=d or w
    pts=[]; faces=[]
    for j in range(n//2+1):
        a=pi*(j/n*2-.5)
        for i in range(n):
            b=2*pi*i/n
            u=w*cos(a)*cos(b);v=h*sin(a)
            pts.append((x+u*cos(r)-v*sin(r),y+v*cos(r)+u*sin(r),z+d*cos(a)*sin(b)))
            k=j*n+i;l=j*n+(i+1)%n
            if j:faces.append((k-n,k,l,l-n))
    add(c,pts,faces)
def cube(c,x,y,z,w,h,d):
    pts=[(x+i*w/2,y+j*h/2,z+k*d/2) for k in (-1,1) for j in (-1,1) for i in (-1,1)]
    add(c,pts,[(0,2,3,1),(4,5,7,6),(2,6,7,3),(0,1,5,4),(0,4,6,2),(1,3,7,5)])
def rod(c,a,b,w,t=None,n=10):
    t=w if t is None else t
    ax=Vector(b)-Vector(a);u=ax.orthogonal().normalized();v=ax.normalized().cross(u)
    pts=[Vector(p)+radius*(u*cos(i*2*pi/n)+v*sin(i*2*pi/n)) for p,radius in [(a,w),(b,t)] for i in range(n)]
    add(c,pts,[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]+[list(reversed(range(n))),list(range(n,2*n))])
def line(c,pts,r):
    for a,b in zip(pts,pts[1:]):rod(c,a,b,r)
def ring(c,x,y,z,rx,ry,w):
    line(c,[(x+rx*cos(i*pi/16),y+ry*sin(i*pi/16),z) for i in range(33)],w)
def letter(x,y,z):
    cube('fff1cb',x,y,z,.46,.31,.04)
    line('c68153',[(x-.23,y+.15,z+.023),(x,y-.03,z+.023),(x+.23,y+.15,z+.023)],.012)
    oval(red,x,y-.018,z+.03,.05,.05,.02)
def mug(x,y,z):
    rod('ab2734',(x,y,z),(x,y+.32,z),.176,.2,18)
    rod(soft,(x,y+.31,z),(x,y+.35,z),.21,.21,18)
    oval('51261c',x,y+.35,z,.18,.012,.18)
    for i in range(3):oval(white,x+.086*cos(i*2),y+.37,z+.09*sin(i*2),.046)
    ring(red,x+.19,y+.16,z,.105,.106,.032)
    oval(soft,x,y+.17,z+.188,.068,.068,.014)
cast=['南枝','冬青','泊泊','迟迟','砂砂','灰背','鹤姨']
coats=['bd5325','47424b','966339','e8bd88','d7ad70','958e8d','fff9ed']
outfits=['f8b928','223956','319d93','add0ba','577264','7494b5','f1dcb5']
for k,who in enumerate(cast):
    fur=coats[k];cloth=outfits[k]
    panda,badger,otter,bunny,hedge,donkey,crane=[k==i for i in range(7)]
    part('body')
    oval(fur,0,.94,0,.63,.81,.52)
    if hedge:
        oval('623926',0,1.11,-.31,.77,.92,.56)
        for i in range(75):
            a=i*2.4;u=cos(a);v=sin(a);z=rng.uniform(-.55,.08)
            rod(rng.choice(['754833','513025','93613b']),(.65*u,1.16+.75*v,z),(.89*u,1.17+v,z-.07),.12,.014)
    if panda:
        for j in range(9):
            oval('863827' if j%2 else 'e58941',-.35-j*.108,.44+.008*j*j,-.41,.245,.23,.24)
    if otter:oval('dcaf74',0,.88,.25,.5,.63,.33)
    if crane:rod('282536',(0,1.48,0),(0,2.37,0),.18,.15)
    if badger:
        oval(cloth,0,.94,.24,.625,.7,.35)
        cube(cloth,0,.97,.557,.75,.33,.085)
        for s in [-1,1]:
            rod(cloth,(s*.35,1.53,.21),(s*.29,1.21,.49),.085)
            oval(gold,s*.29,1.26,.515,.05)
    else:
        if donkey or bunny:
            rod(cloth,(0,.8,-.04),(0,1.54,-.04),.746,.44,28)
            for i in range(13):
                a=i*.22-1.32
                oval(soft,.685*sin(a),.964,.688*cos(a)-.04,.025,.055,.025)
        oval(cloth,0,1.46,0,.64,.18,.57)
        oval(cloth,.26,1.265,.49,.133,.33,.084,.31)
        oval(cloth,.12,1.385,.555,.14)
    if otter:
        oval(gold,0,1.065,.59,.18,.18,.04)
        ring('554129',0,1.14,.631,.034,.034,.014)
        line('554129',[(-.106,1.054,.63),(0,.97,.64),(.106,1.054,.63)],.017)
        rod('554129',(0,.97,.64),(0,1.11,.64),.017)
    if panda or bunny:
        rod('704029',(.43,1.48,.414),(-.55,.63,.532),.058)
        cube('754126',-.55,.685,.49,.52,.47,.235)
        cube('a26232',-.55,.803,.62,.54,.202,.055)
        cube(gold,-.55,.733,.662,.11,.11,.035)
        if bunny:letter(-.55,.967,.535)
    for s in (-1,1):
        part('foot'+str(s),s*.267,.53,0)
        if crane:rod('403442',(s*.24,.1,0),(s*.24,.6,0),.061)
        oval('433037' if donkey or crane else fur,s*.26,.173,.1,.212,.176,.308)
        part('arm'+str(s),s*.49,1.31,0)
        oval(cloth if donkey or bunny else fur,s*.596,1.098,.24,.19,.358,.23,s*.29)
        oval('352b35' if badger or crane or donkey or panda else fur,s*.589,.89,.468,.173,.204,.194)
        if s==1 and badger:mug(.575,.89,.79)
        if s==1 and bunny:letter(.66,1.113,.68)
    Y=2.55 if crane else 2.042
    part('head',0,Y-.48,0)
    oval(fur,0,Y,0,.735 if not crane else .49,.671 if not crane else .483,.605,n=28)
    if crane:oval('cb2435',0,Y+.382,0,.329,.165,.38)
    if hedge:
        for i in range(92):
            a=i*2.4;u=cos(a);v=sin(a)
            if v<-.44:continue
            z=rng.uniform(-.43,.1)
            rod(['593022','81462e','9f6545'][i%3],(.586*u,Y+.55*v,z),(.86*u,Y+.83*v,z-.14),.15,.012)
    if donkey:
        for j in range(5):oval('39313a',.07*(j-2),Y+.61,-.08,.076,.222,.15,-(j-2)*.169)
    if badger:oval(soft,0,Y+.15,.476,.139,.511,.151)
    for s in (-1,1):
        if not crane and not bunny:
            if panda:
                rod(soft,(s*.48,Y+.401,0),(s*.78,Y+.868,0),.277,.052)
                rod('783726',(s*.518,Y+.453,.144),(s*.72,Y+.76,.095),.165,.034)
            elif donkey:
                oval(fur,s*.503,Y+.756,0,.161,.46,.141,-s*.498)
                oval('694741',s*.503,Y+.756,.082,.09,.37,.083,-s*.498)
            else:
                oval(fur,s*.483,Y+.421,0,.196,.184,.121)
                oval('663c31',s*.499,Y+.424,.081,.118,.11,.056)
        if panda or badger:
            oval(soft,s*.436,Y-.148,.418,.206,.267,.111,-s*.43)
            oval(fur,s*.302,Y+.063,.527,.173,.205,.09,-s*.15)
            if panda:oval(soft,s*.261,Y+.251,.526,.112,.056,.05,-s*.3)
        if crane:oval('272332',s*.213,Y-.091,.457,.164,.127,.121)
        X=.218 if crane else .276
        oval(ink,s*X,Y+.018,.591,.082,.099,.064)
        oval(white,s*X-.019,Y+.059,.647,.025)
        if hedge:ring('5a372a',s*X,Y+.011,.66,.217,.222,.021)
        if bunny:oval('ef937a',s*.424,Y-.103,.504,.098,.044,.023)
    if hedge:rod('48322a',(-.061,Y,.66),(.061,Y,.66),.02)
    if crane:rod('e9a12b',(0,Y-.068,.485),(0,Y-.214,1.21),.153,.011)
    else:
        oval(soft,0,Y-.205,.537,.388 if donkey else .318,.262 if donkey else .201,.268 if donkey else .18)
        if donkey:
            for s in (-1,1):oval('493430',s*.129,Y-.205,.79,.05,.066,.021)
        else:
            oval('d57b71' if bunny else ink,0,Y-.112,.709,.103,.067,.051)
            line('582e29',[(-.136,Y-.196,.712),(-.073,Y-.235,.724),(0,Y-.244,.726),(.073,Y-.235,.724),(.136,Y-.196,.712)],.013)
    if bunny:
        for s in (-1,1):
            part('ear'+str(s),s*.51,Y+.37,0)
            oval(fur,s*.747,Y-.053,.019,.217,.666,.207,s*.345)
            oval('edab88',s*.77,Y-.097,.125,.131,.499,.136,s*.345)
who='props'
part('truck')
cube('29585a',0,1.01,0,4,1.19,1.84)
cube('c14a39',1.21,1.98,0,1.38,1.36,1.91)
cube('16324b',1.25,2.18,0,1.24,.71,1.959)
cube(white,1.21,2.745,0,1.67,.211,2.13)
for s in (-1,1):
    for x in (-1.27,1.3):
        rod(ink,(x,.55,s*.75),(x,.55,s*1.11),.55,.55,24)
        rod('bd8b63',(x,.55,s*1.11),(x,.55,s*1.15),.28,.28)
    oval('ffe994',2.02,1.11,.625*s,.131,.186,.19)
    for x in (-1.5,-.64,.21):
        cube(red if x< -1 else '269077',x,1.883,s*.414,.77,.774,.71)
        cube(gold,x,1.883,s*.414,.102,.795,.739)
        rod('c03146',(x,2.25,s*.414),(x,2.89,s*.414),.14)
        rod(gold,(x,2.89,s*.414),(x,3.16,s*.414),.214,.01)
part('bench')
for i in range(5):cube('995431',0,.63,i*.226,3.4,.154,.205)
for s in (-1,1):
    for z in (.04,.92):cube('522f23',s*1.35,.33,z,.212,.66,.205)
for i in range(3):cube('995431',0,1+i*.263,0,3.43,.218,.144)
part('blanket')
for i in range(13):cube('c54336' if i%4 else 'ffe8a2',i*.163-1,.77,.506,.164,.14,1.21)
part('kiosk')
cube('7a3623',0,.586,0,3.136,1.172,.92)
for s in (-1,1):cube('6c3023',s*1.46,1.694,0,.139,3.38,.14)
for i in range(15):
    x=(i-7)*.24
    cube(red if i%2 else soft,x,3.42,0,.242,.32,1.41)
    oval(red if i%2 else soft,x,3.23,.59,.126,.174,.12)
    oval('ffdd76',x,3,.61,.068)
cube('d29452',0,1.205,0,3.39,.157,1.114)
for x in (-1.21,-.64,.66,1.22):mug(x,1.28,.03)
part('gift')
cube(red,0,0,0,.82,.744,.714)
cube(gold,0,0,0,.126,.751,.727)
cube(gold,0,.109,0,.83,.157,.727)
for s in (-1,1):ring(gold,s*.13,.432,0,.129,.074,.028)
for digit in (3,2,1):
    part(str(digit))
    cube('5d3025',0,0,0,1.42,1.29,.15)
    cube('175255',0,0,.081,1.32,1.18,.025)
    for i in ([0,1,2,4,6] if digit==3 else [0,1,2,4,5] if digit==2 else [4,6]):
        if i<3:cube(soft,0,(1-i)*.425,.107,.588,.106,.048)
        else:cube(soft,.242*(1 if i%2==0 else -1)-(.24 if digit==1 else 0),.213 if i<=4 else -.213,.107,.107,.425,.048)
    cube('804527',.633,-1,0,.102,1.002,.107)
mats={}
def mat(c):
    if c not in mats:
        m=bpy.data.materials.new('cast-'+c)
        m.diffuse_color=[(int(c[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
        mats[c]=m
    return mats[c]
objects={}
for (key,c),(pts,faces) in batches.items():
    mesh=bpy.data.meshes.new(key)
    mesh.from_pydata(pts,[],faces)
    mesh.materials.append(mat(c))
    obj=bpy.data.objects.new(key+'-'+c,mesh)
    actors.objects.link(obj)
    objects.setdefault(key,[]).append(obj)
layout=[(-10,45),(-15,46),(1,20),(-12,45),(-8,45),(-6,45),(-4,45)]
for key,obs in objects.items():
    who,name=key.split('/')
    x,z=layout[cast.index(who)] if who in cast else {'truck':(-21,47),'bench':(-3,47),'blanket':(-3,47),'kiosk':(-15,47),'gift':(-13,45)}.get(name,(-8,45))
    for ob in obs:
        ob.location=(x,-z,4.9 if who=='泊泊' else 3.5 if name.isdigit() else .6)
        if name in ['1','2']:ob.hide_render=True;ob.hide_set(True)
scene.camera=bpy.data.objects.get('Christmas')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'festival.blend'),compress=True)
# Indexed triangle batches split shared vertices along material boundaries.
records=[]
buffer=open(out/'town.bin','wb')
def export(name,obs,world):
    vert=[];inds=[];total=0
    for ob in obs:
        m=ob.data
        if not len(m.polygons):continue
        p=np.empty(len(m.vertices)*3,'f')
        m.vertices.foreach_get('co',p)
        p=p.reshape(-1,3)
        if world:
            transform=np.array(ob.matrix_world)
            p=p@transform[:3,:3].T+transform[:3,3]
        m.calc_loop_triangles()
        tri=np.empty(len(m.loop_triangles)*3,'i')
        m.loop_triangles.foreach_get('vertices',tri)
        slots=np.empty(len(tri)//3,'i')
        m.loop_triangles.foreach_get('material_index',slots)
        if len(m.materials)>1:
            lookup,tri=np.unique(tri+np.repeat(slots,3)*len(p),return_inverse=True)
            slots=lookup//len(p);p=p[lookup%len(p)]
        else:slots=np.zeros(len(p),'i')
        colors=np.array([[*ma.diffuse_color[:3],float(ma.name.split('.')[0] in ('window','lamp'))] for ma in m.materials])
        vert.append(np.column_stack([p[:,0],p[:,2],-p[:,1],colors[slots]]).astype('f'))
        inds.append((tri.ravel()+total).astype('I'));total+=len(p)
    if not vert:return
    records.append([name,total,sum(len(idx) for idx in inds),pivots.get(name)])
    np.concatenate(vert).tofile(buffer);np.concatenate(inds).tofile(buffer)
for ob in village:
    if ob.type=='MESH':export(ob.name,[ob],True)
for key,obs in objects.items():export(key,obs,False)
buffer.close()
(out/'town.json').write_text(json.dumps(records))
