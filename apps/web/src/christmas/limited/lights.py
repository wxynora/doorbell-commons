"""Blender -b ../village/winter.blend -P lights.py -- /tmp/.../plan.json
Use the original scene as an occlusion mask for transparent street and map passes.
"""
import bpy,sys,json,math
from pathlib import Path
from mathutils import Vector
from math import sin,cos,pi,hypot
file=Path(sys.argv[sys.argv.index('--')+1])
plan=json.loads(file.read_text())
sc=bpy.context.scene
cam=sc.camera
source=(Path(__file__).parent.parent/'village'/'model.py').read_text()
groups={}
exec(source[source.index("snow='edf6ff'"):source.index('def fir(')])
for o in list(sc.objects):
 if o.type=='MESH':
  o.is_holdout=True
  if o.name.split('_')[0] in ['post','lane','tree','wreath']:o.hide_render=True

def star(x,z,y,r,flat=False):
 pts=[(x,z,y)]
 for i in range(10):
  a=i*pi/5;k=r*(.43 if i%2 else 1)
  pts.append((x+sin(a)*k,z+cos(a)*k if flat else z,y+(.01 if flat else cos(a)*k)))
 shape('lamp',pts,[(0,i+1,(i+1)%10+1) for i in range(10)])
def gift(x,z,y,r,c):
 box(c,x,z,y+r*.5,r,r,r)
 box('metal',x,z,y+r*.5,r*.21,r*1.01,r*1.02)
 box('metal',x,z,y+r*.5,r*1.01,r*.21,r*1.02)
 for s in (-1,1):ball('metal',x+s*r*.158,z,y+r*1.06,r*.18,.68)
def bow(x,z,y,r):
 for s in (-1,1):
  ball('ruby',x+s*.7*r,z,y,.75*r,.68)
  box('ruby',x+s*.49*r,z,y-r*.69,.46*r,.24*r,r*1.68,s*.34)
 ball('lamp',x,z+r*.51,y,r*.29)
def arch(x,z,y,w):
 for s in (-1,1):
  for j in range(9):cone('ruby' if j%2 else snow,x+s*w,z,y+j*.58,.235,.59,.235)
 for j in range(27):
  a=pi*j/26
  xx=x+w*cos(a);yy=y+5.26+2.14*sin(a)
  ball(pine,xx,z,yy,.469)
  if j%2==0:ball('lamp' if j%4 else 'ruby',xx,z+.371,yy,.224)
 bow(x,z+.442,y+7.38,.78)
 star(x,z+.41,y+5.61,.803)

group='bridgebells'
place()
for i in range(25):
 t=i/24;x=3-2*t;z=12+19*t
 y=height(3,12)*(1-t)+height(1,31)*t+1.45*sin(t*pi)+.25
 for s in [-1,1]:
  ball(pine,x+2*s,z,y+1.826,.49)
  if i%2==0:ball('lamp',x+2*s,z,y+2.168,.237)
  if i%6==0:bow(x+2*s,z+.32,y+1.51,.492)
 if i in (3,12):arch(x,z,y,2.18)

group='riverstars'
for i,(x,y,z) in enumerate(plan['water']):
 if i%2 or abs(x-2)<4:continue
 z+=1.52*sin(i*1.63)
 cone('metal',x,z,y+.15,.544,.277,.69)
 ball('lamp',x,z,y+.65,.383,1.28)
 if i%4==0:
  star(x,z,y+1.704,.898)
  for j in [-1,1]:ball('lamp',x+j*.762,z+.27,y+.583,.146)
group='doorsteps'
for x,z,a,_ in plan['homes']:
 place(x,z,height(x,z),a)
 for s in (-1,1):
  gift(s*4.1,8.741,.171,1.775,'ruby' if s==1 else pine)
  gift(s*5.735,8.928,.222,1.26,pine if s==1 else 'ruby')
  box(wood,s*2.315,7.714,2.19,.216,.216,4.56)
  star(s*2.315,7.73,4.64,1.16)
  bow(s*2.315,7.893,3.44,.519)
group='lanterns'
place()
used=[]
for path,width in zip(plan['paths'],plan['widths']):
 for (x,z),(u,v) in zip(path,path[1:]):
  length=hypot(u-x,v-z)
  if length<.2:continue
  for i in range(math.ceil(length/3.6)):
   for side in (-1,1):
    q=i/math.ceil(length/3.6);offset=side*(width/2+.35)/length
    a=x+(u-x)*q-offset*(v-z);b=z+(v-z)*q+offset*(u-x)
    if any(hypot(a-f,b-g)<2.74 for f,g in used) or hypot(a-2,b-21)<10:continue
    used.append((a,b))
    h=height(a,b)+.25
    cone('ruby',a,b,h,.386,.532,.36)
    ball('lamp',a,b,h+.819,.37,1.24)
    cone('metal',a,b,h+1.108,.472,.27,.092)
group='snowparty'
for x,z,angle in [(-11,48,.17),(7,51,-.25),(-27,-21,.13),(47,21,.35),(-56,-42,.3)]:
 place(x,z,height(x,z),angle)
 for j in range(3):
  r=[1.18,1.6,.992][j];u=(j-1)*2.684
  ball(snow,u,0,r,r)
  ball(snow,u,0,r*2.29,.776*r)
  cone('ruby',u,0,1.57*r,r*.799,.34*r,r*.76)
  cone('ruby' if j!=1 else pine,u,0,2.85*r,r*.722,1.15*r)
  ball('lamp',u,0,4*r,r*.158)
  for s in [-1,1]:ball(wood,u+s*.261*r,r*.724,2.421*r,.086*r)
  ball('metal',u,.826*r,r*2.197,.14*r)
 for i in range(21):
  ball('lamp' if i%3 else 'ruby',i*.398-3.98,1.44,1.28+.033*(10-i)**2,.159)
 gift(3.62,1,.15,1.467,'ruby')
 gift(-3.45,1,.15,1.146,pine)
layers={}
for (key,c),(vs,fs) in groups.items():
 m=bpy.data.meshes.new(key);m.from_pydata(vs,[],fs)
 mat=bpy.data.materials[c].copy()
 bs=mat.node_tree.nodes.get('Principled BSDF')
 if c=='lamp':
  bs.inputs['Emission Strength'].default_value=6
  bs.inputs['Emission Color'].default_value=(1,.418,.067,1)
 m.materials.append(mat)
 ob=bpy.data.objects.new(key+'_'+c,m);sc.collection.objects.link(ob)
 layers.setdefault(key,[]).append(ob)
sc.render.film_transparent=True
sc.render.image_settings.color_mode='RGBA'
sc.cycles.samples=3
for mode in ([] if 'foreground' in sys.argv else ['street','map']):
 if mode=='map':
  cam.data.type='ORTHO';cam.data.ortho_scale=197
  cam.location=(0,-115,210)
  cam.rotation_euler=(Vector((0,0,6))-cam.location).to_track_quat('-Z','Y').to_euler()
 for key in layers:
  for k,obs in layers.items():
   for ob in obs:ob.hide_render=k!=key
  sc.render.filepath=str(file.parent/(mode+'-'+key+'.png'))
  bpy.ops.render.render(write_still=True)

# Foreground buildings occlude different parts of the street as the town unlocks.
cam.data.type='PERSP'
cam.location=(-19,-92,37)
cam.rotation_euler=(Vector((-7,-31,6))-cam.location).to_track_quat('-Z','Y').to_euler()
for key,foreground in [('bridgebells','wreath'),('lanterns','post'),('riverstars','post')]:
 for k,obs in layers.items():
  for ob in obs:ob.hide_render=k!=key
 for ob in sc.objects:
  if ob.type=='MESH' and ob.name.split('_')[0] in ['wreath','post']:
   ob.hide_render=ob.name.split('_')[0]!=foreground
 sc.render.filepath=str(file.parent/('street-'+key+'-'+foreground+'.png'))
 bpy.ops.render.render(write_still=True)
