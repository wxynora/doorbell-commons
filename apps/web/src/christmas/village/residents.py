"""Blender -b --factory-startup -P residents.py -- output_directory [draft|side|crane|final]. Coordinates follow right, up, forward."""
import bpy, sys, math
from math import sin,cos,pi,exp,sqrt
from mathutils import Vector
from pathlib import Path
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
root=Path(args[0]) if args else Path(__file__).parent
mode=args[1] if len(args)>1 else 'final'

bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
final=mode=='final'
cast=bpy.data.collections.new('南枝')
sc.collection.children.link(cast)
def empty(name,parent=None):
 o=bpy.data.objects.new(name,None);cast.objects.link(o);o.parent=parent;o.empty_display_size=.1;return o
body=empty('南枝 · 小镇版')
head=empty('脸',body);head.location.z=1.73
part=body
def color(h):return tuple((int(h[i:i+2],16)/255)**2.2 for i in [0,2,4])
def mix(a,b,t):return tuple(x+(y-x)*max(0,min(1,t)) for x,y in zip(color(a) if isinstance(a,str) else a,color(b)))
def mat(name,r):
 m=bpy.data.materials.new(name);m.use_nodes=True
 bs=m.node_tree.nodes.get('Principled BSDF')
 bs.inputs['Roughness'].default_value=r
 bs.inputs['Specular IOR Level'].default_value=.28
 if r>.6:bs.inputs['Sheen Weight'].default_value=.073
 p=m.node_tree.nodes.new('ShaderNodeVertexColor');p.layer_name='色块';p.location=(-510,250)
 m.node_tree.links.new(p.outputs[0],bs.inputs[0]);return m
soft=mat('软陶',.76);glass=mat('眼睛',.23)
def surface(name,fn,c,n=48,h=32,m=soft):
 pts=[];cs=[];fs=[]
 for j in range(h+1):
  t=j/h
  for i in range(n):
   a=2*pi*i/n
   x,y,z=fn(a,t)
   pts.append((x,-z,y))
   col=c(a,t,x,y,z) if callable(c) else c
   cs.append((*(color(col) if isinstance(col,str) else col),1))
   u=j*n+i;v=j*n+(i+1)%n
   if j:fs.append((u-n,v-n,v,u))
 data=bpy.data.meshes.new(name);data.from_pydata(pts,[],fs)
 data.color_attributes.new(name='色块',type='FLOAT_COLOR',domain='POINT').data.foreach_set('color',[v for col in cs for v in col])
 data.materials.append(m)
 for p in data.polygons:p.use_smooth=True
 o=bpy.data.objects.new(name,data);cast.objects.link(o);o.parent=part
 return o
def sq(x,k):return math.copysign(abs(x)**k,x)
def bean(name,c,x,y,z,w,h,d,angle=0,k=1,m=soft):
 def fn(a,t):
  b=(t-.5)*pi
  u=sq(sin(a)*cos(b),k)*w;v=sq(sin(b),k)*h
  return x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle),z+sq(cos(a)*cos(b),k)*d
 return surface(name,fn,c,48,28,m)
def tube(name,c,fn,r,n=50):
 def ring(a,t):
  v=Vector(fn(t));u=(Vector(fn(t+.0001))-Vector(fn(t-.0001))).normalized()
  e=u.cross(Vector((0,0,1))).normalized();f=u.cross(e)
  return v+(cos(a)*e+sin(a)*f)*(r(t) if callable(r) else r)
 return surface(name,ring,c,28,n)
def silk(name,c,pts,r):
 cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.bevel_depth=r;cu.bevel_resolution=4;cu.resolution_u=16;cu.use_fill_caps=True
 sp=cu.splines.new('BEZIER');sp.bezier_points.add(len(pts)-1)
 for p,(x,y,z) in zip(sp.bezier_points,pts):
  p.co=(x,-z,y);p.handle_left_type=p.handle_right_type='AUTO'
 # Curves carry their own ink, including the fine gold anchor and stitches.
 m=bpy.data.materials.new(name)
 m.use_nodes=True
 line=m.node_tree.nodes.new('ShaderNodeEmission')
 line.inputs[0].default_value=(*color(c),1)
 m.node_tree.links.new(line.outputs[0],m.node_tree.nodes.get('Material Output').inputs[0])
 cu.materials.append(m)
 o=bpy.data.objects.new(name,cu);cast.objects.link(o);o.parent=part
def ellipse(name,c,x,y,z,w,h,d):return bean(name,c,x,y,z,w,h,d)
dark='55292a';caramel='a93d1b';red='de591f';white='fff1d1';butter='ffbd18'
def tail(t):
 a=t*2.28
 return -.08-.982*sin(a*.86),.55-.245*sin(a*1.93)+.35*t,.05-.47*cos(t*1.07)
def rings(a,t,*_):
 return mix('bd4018','ff9d3f',.5+16*cos(t*7.5*pi+.27*cos(a)))
tube('蓬松环尾',rings,tail,lambda t:.218*max(0,sin(t*pi))**.45*(.76+.47*t),175)
for s in (-1,1):
 bean('短靴爪',dark,s*.233,.142,.079,.188,.149,.226,-.06*s,.83)
def torso(a,t):
 b=pi*(t-.5);r=.505*cos(b)**.79*(1-.28*sin(b))
 return r*sin(a),.66+.499*sq(sin(b),.85),.86*r*cos(a)
surface('奶油肚皮',torso,lambda a,t,x,y,z:mix('c9471b','ffe4a8',(.99-(x/.314)**2-((y-.591)/.398)**2)*7) if z>0 else red,120,92)
silk('斜挎带','633026',[(.314,1.024,.18),(.216,.939,.29),(.047,.76,.428),(-.184,.602,.442),(-.444,.475,.281)],.042)
bean('焦糖书包','87411e',-.436,.443,.315,.201,.147,.102,-.208,.37)
bean('翻盖','bd622a',-.428,.481,.381,.205,.09,.063,-.208,.41)
bean('黄铜扣','ffca48',-.422,.435,.456,.038,.038,.018,m=glass)
def arm(a,t):
 q=pi*(t-.5)
 return .416+.144*sin(q)*.24+.079*cos(q)+.124*sin(a)*cos(q),.748+.275*sin(q),.188-.187*sin(q)+.151*cos(a)*cos(q)
surface('右爪',arm,lambda a,t,*_:mix(dark,'b74519',(t-.36)*3))
bean('举起的爪','8c321b',-.477,.873,.119,.164,.255,.161,-.37)
bean('挥手',dark,-.67,1.041,.346,.158,.185,.144,.27,.86)
bean('肉垫','e89979',-.67,1.014,.49,.069,.054,.015)
for j in [-1,0,1]:bean('小肉垫','f4ad84',-.695+j*.067,1.11-.018*abs(j)-j*.012,.488-.008*abs(j),.024,.028,.014)
bean('围巾尾',butter,.415,.867,.37,.095,.189,.071,.67,.56)
bean('围巾结','f7a91a',.369,.978,.335,.135,.123,.104,.31,.76)
def scarf(a,t):
 b=(t-.5)*pi;k=.466+.07*cos(b)
 return k*sin(a),1.075+.133*sq(sin(b),.81)-.057*max(0,cos(a+.24))**4,.91*k*cos(a)
surface('蜂蜜黄围巾',scarf,butter,100)
for i in range(15):
 a=(i-7)*.159
 silk('针脚','ffec9b',[tuple(v*(1.015 if k!=1 else 1) for k,v in enumerate(scarf(a+j*.024,.33))) for j in (0,1,2)],.007)
part=head
# A single continuous, wide-cheeked head. The nose bridge rises from the muzzle.
def face(a,t):
 b=(t-.5)*pi;v=sin(b);k=cos(b)**.83
 x=.805*sin(a)*k*(1-.137*v)
 y=.658*sq(v,.91)
 z=.647*cos(a)*k+.107*exp(-((x/.316)**2+((y+.216)/.188)**2))*max(0,cos(a))
 return x,y,z
def pattern(a,t,x,y,z):
 u=abs(x)
 base=mix('c94419','f77a26',.53+.72*y)
 if z<.02:return base
 # tapered eye stripe and cheek tufts
 deep=((u-.301+.41*(y+.088))/.187)**2+((y+.174)/.195)**2
 base=mix(base,'ac3517',(.99-deep)*2)
 cheek=((u-.548-.24*(y+.16))/.152)**2+((y+.205)/.214)**2
 w=1-(x/.33)**2-((y+.258)/.195)**2
 bib=(-.318-y-.18*u+.067*cos(12*u))*17
 return mix(base,white,max(bib,(1-cheek)*6,w*6))
surface('脸颊 · 赤茶白斑',face,pattern,408,260)
for s in [-1,1]:
 def ear(a,t):
  r=sin(t*pi)**.52*(1.39-.95*t)
  return s*(.414+.278*t)+.245*r*sin(a),.242+.482*t,.004+.155*r*cos(a)
 def earpaint(a,t,x,y,z):
  inner=(sin(a)/.676)**2+((t-.57)/.335)**2
  return mix(white,'7a3225',min((1-inner)*14,cos(a)*5)) if z>0 else 'cc4a1e'
 surface('绒边尖耳',ear,earpaint,68,54)
 x=s*.297
 bean('白眉',white,x,.124,.601,.077,.041,.028,-s*.255)
 bean('黑糖眼','321b22',x,-.076,.618,.071,.084,.046,m=glass)
 bean('星点','ffffff',x-.017,-.046,.66,.016,.016,.008)
 bean('胭脂','ff9b7d',s*.493,-.173,.49,.062,.029,.024,-s*.18)
bean('鼻尖','43242a',0,-.192,.748,.071,.049,.039,k=.82,m=glass)
silk('笑容',dark,[(0,-.206,.755),(0,-.25,.752)],.009)
for s in [-1,1]:
 silk('笑容',dark,[(0,-.25,.755),(s*.057,-.275,.74),(s*.109,-.245,.733)],.011)
head.rotation_euler.y=-.092;head.rotation_euler.z=.041

ink='312432'; milk='fff1d8'; gold='ffbb34'
sides=(-1,1)
def place(x,back,scale,yaw):
 body.location=(x,1.04 if back else -1.12,1.98 if back else 0)
 body.scale=(scale,)*3
 body.rotation_euler.z=yaw+(.84 if mode=='side' else 0)

place(-1.86,False,1,.05)
def begin(name,x,back,scale,yaw,tilt,coat,feet,belly=milk):
 global part,cast,body,head
 cast=bpy.data.collections.new(name);sc.collection.children.link(cast)
 body=empty(name+' · 小镇版');place(x,back,scale,yaw)
 head=empty('脸',body);head.location.z=1.73;head.rotation_euler.y=tilt
 part=body
 for s in sides:
  bean('短靴',feet,s*.219,.14,.08,.185,.147,.218,-.07*s,.8)
 surface('梨形身体',torso,lambda a,t,x,y,z:mix(coat,belly,(1-(x/.347)**2-((y-.57)/.43)**2)*9) if z>0 else coat,88,66)

def ears(x,y,r,c,inner):
 for s in sides:
  bean('圆耳',c,x*s,y,0,r,r,.117)
  bean('耳心',inner,x*s,y,.061,r*.66,r*.66,.076)
def eyes(x=.297,y=-.076,z=.618,blush='fb957e'):
 for s in sides:
  bean('黑糖眼',ink,x*s,y,z,.068,.083,.045,m=glass)
  bean('星点','ffffff',x*s-.017,y+.031,z+.042,.016,.016,.009)
  bean('胭脂',blush,s*.493,-.173,.491,.072,.032,.024,-s*.15)
def smile(nose=ink,w=.073):
 bean('鼻尖',nose,0,-.194,.748,w,.051,.041,k=.87,m=glass)
 silk('人中',dark,[(0,-.206,.755),(0,-.25,.752)],.009)
 for s in sides:
  silk('笑',dark,[(0,-.25,.755),(s*.054,-.28,.74),(s*.103,-.25,.733)],.011)
def pin(x,y,z):
 bean('铜扣',gold,x,y,z,.046,.046,.025,m=glass)
def cape(c,edge):
 def cut(a,t):
  r=.66-.24*t**1.8
  return r*sin(a),.39+.69*t+.048*cos(5*a)*(1-t),.84*r*cos(a)
 surface('雨披',cut,c,112)
 for t in [.01,.93]:
  silk('包边',edge,[cut(i*pi/24,t) for i in range(49)],.024)
 silk('前襟',edge,[cut(0,t/10) for t in range(11)],.014)
 surface('翻领',scarf,c)
 for s in sides:
  bean('小圆领',edge,s*.18,.908,.446,.19,.118,.065,.39*s)
 pin(0,.871,.491)

# 冬青 folds both paws around the cocoa cup.
slate='383441';navy='25446a'
begin('冬青',-.96,True,1.04,.09,.035,'69616a',slate)
bean('围裙',navy,0,.615,.235,.494,.409,.253,k=.74)
for s in sides:
 silk('背带','43618a',[(s*.34,1.05,-.19),(s*.36,1.024,.195),(s*.26,.826,.432)],.049)
 pin(s*.264,.825,.448)
 bean('手臂',slate,s*.412,.673,.259,.151,.218,.186,-s*.23)
 bean('捧杯',slate,s*.239,.636,.528,.148,.151,.143)
bean('可可杯','cf4734',0,.647,.583,.199,.159,.163,k=.54)
bean('奶泡',milk,0,.807,.583,.19,.038,.152)
for x,y in [(-.06,.84),(.047,.86)]:bean('棉花糖','fff8df',x,y,.61,.054,.046,.047,.23,k=.5)
bean('杯心',milk,0,.64,.745,.052,.053,.009)
part=head
ears(.555,.421,.176,milk,slate)
def mask(a,t,x,y,z):
 u=abs(x)
 if z<0:return '615967'
 stripe=abs(u-.317-.24*(y+.07))
 return mix(milk,slate,min((.174-.18*max(y,0)-stripe)*46,(y+.338-3.1*stripe**2)*35))
surface('獾纹',face,mask,236,142)
eyes(blush='d78276');smile(w=.09)
for s in sides:bean('眉','caab91',s*.344,.119,.572,.06,.023,.031,-s*.14)

# 泊泊
teal='138878';toast='ab562f'
begin('泊泊',1.82,False,.96,-.19,-.104,toast,'663330','ffd692')
bean('扁尾',toast,.65,.265,-.264,.561,.153,.175,.235)
surface('海绿围巾',scarf,teal,96)
bean('围巾尾',teal,-.325,.761,.39,.112,.255,.085,-.37,.56)
for s in sides:bean('爪',toast,s*.458,.65,.245,.157,.283,.161,-s*.18)
bean('珐琅章','0a5959',.12,.991,.488,.141,.141,.039)
silk('锚环',gold,[(.12+.027*cos(a*pi/8),1.058+.027*sin(a*pi/8),.535) for a in range(17)],.012)
silk('锚杆',gold,[(.12,1.038,.537),(.12,.912,.537)],.014)
silk('锚爪',gold,[(.04,.965,.537),(.12,.914,.537),(.2,.965,.537)],.017)
silk('锚梁',gold,[(.063,1.01,.537),(.177,1.01,.537)],.012)
part=head
ears(.727,.157,.151,toast,'673129')
surface('水獭',face,lambda a,t,x,y,z:mix(toast,'ffe4b0',(-y-.163+.052*cos(6*x)+.061*cos(3*x))*26) if z>0 else toast,216,138)
eyes();smile(w=.09)
for s in sides:
 for i in range(2):
  silk('胡须','6b3527',[(s*.298,-.26-i*.058,.521),(s*.52,-.271-i*.065,.493),(s*.698,-.24-i*.104,.429)],.009)

# 迟迟
sage='88bd89'
begin('迟迟',3.027,True,.98,-.22,-.079,milk,'edc79e')
bean('绒尾',milk,0,.444,-.459,.194,.183,.193)
cape(sage,'daebae')
silk('邮差带','8c492e',[(-.401,.991,.313),(-.232,.8,.514),(.057,.61,.571),(.42,.413,.471)],.044)
bean('邮包','a35126',.413,.446,.456,.24,.175,.112,.16,.36)
bean('信封',milk,.402,.522,.574,.185,.109,.023,.16,.27)
silk('折痕','d69358',[(.229,.588,.598),(.41,.514,.601),(.569,.648,.598)],.009)
bean('火漆','c83c34',.411,.507,.61,.037,.037,.013)
for s in sides:bean('小手',milk,s*.482,.433,.321,.114,.13,.127)
part=head
surface('奶油兔',face,milk,108,72)
for s in sides:
 def flop(a,t):
  r=sin(pi*t)**.49*(1.16-.42*t)
  return s*(.573+.334*(1-t)**.46+.035*sin(t*pi))+.224*r*sin(a),-.578+1.08*t,.024+.211*r*cos(a)+.144*(1-t)
 surface('垂耳',flop,lambda a,t,x,y,z:mix('ffe3b7','f5ae96',(cos(a)-.75)*6*sin(t*pi)),76,54)
eyes();smile('bf6c5c',.052)
for s in sides:bean('淡眉','c58461',s*.286,.116,.609,.059,.019,.017,-s*.2)

# 灰背
grey='918e9c'
begin('灰背',-2.94,True,.975,.23,.085,grey,slate)
cape('4a81bc','abd5e5')
for s in sides:bean('蹄',slate,s*.451,.404,.345,.121,.136,.131,k=.78)
part=head
surface('灰驴',face,grey,98,68)
for s in sides:
 bean('长耳',grey,s*.46,.691,0,.165,.457,.122,-s*.36)
 bean('粉耳心','e6a09a',s*.476,.724,.062,.103,.341,.083,-s*.36)
 bean('眉',slate,s*.338,.157,.581,.072,.028,.024,-s*.21)
for j in range(3):
 bean('鬃毛',slate,.132*(j-1),.546+.041*(j%2),.28,.111,.188,.103,-.42+j*.065)
eyes(.335,-.031,.599)
bean('奶咖鼻口','f6d4ad',0,-.287,.634,.392,.241,.212,k=.87)
for s in sides:bean('鼻孔','76504a',s*.155,-.226,.829,.034,.049,.016,-.37*s)
silk('弯嘴',dark,[(-.093,-.36,.838),(0,-.393,.832),(.093,-.36,.838)],.011)

# 砂砂
chestnut='8c4128';wheat='ffdb99'
begin('砂砂',0,False,.849,.035,.071,chestnut,'753426',wheat)
surface('松叶领巾',scarf,'507d39')
bean('领巾角','668e40',0,.872,.432,.161,.166,.056,.79,.36)
for s in sides:bean('抱爪',wheat,s*.142,.598,.399,.146,.187,.151,-s*.47)
part=head
bean('刺衣',chestnut,0,.046,-.084,.876,.712,.675)
for j in range(17):
 a=2*pi*j/17
 def quill(phi,t):
  radius=sin(t*pi)**.6*(1.36-.87*t)
  u=.166*radius*sin(phi)
  v=.508+.424*t
  return (v+.123)*sin(a)+u*cos(a),.044+v*cos(a)-u*sin(a),.025+.197*radius*cos(phi)
 surface('栗壳',quill,['9b4924','b35e2b','894027'][j%3],32,21)
# Shorter overlapping tiers continue down the back of the head.
for row,count in enumerate((13,9,5)):
 theta=.46+row*.42
 for j in range(count):
  angle=2*pi*(j+.5*row)/count
  def back_spine(phi,t):
   r=.185*sin(t*pi)**.64*(1.29-.75*t)
   length=.54+.382*t
   u=length*cos(theta)+r*sin(phi)*sin(theta)
   v=r*cos(phi)
   return 1.18*u*sin(angle)+v*cos(angle),.045+u*cos(angle)-v*sin(angle),-.05-length*sin(theta)+r*sin(phi)*cos(theta)
  surface('背刺',back_spine,['964726','a44c23','843723'][j%3],24,17)
def heart(a,t,x,y,z):
 return mix('ffdeb1',chestnut,(y-.416+.122*cos(7*x)+.43*x*x)*23)
surface('桃心脸',face,heart,175,118)
eyes();smile(w=.081)
for s in sides:
 silk('玳瑁镜圈','592f23',[(s*.293+.21*cos(i*pi/20),-.073+.21*sin(i*pi/20),.716-.045*s*cos(i*pi/20)) for i in range(41)],.021)
 silk('镜腿','592f23',[(s*.5,-.065,.672),(s*.74,-.024,.411),(s*.807,.014,.221)],.017)
 pin(s*.501,-.06,.67)
silk('鼻梁','592f23',[(-.086,-.067,.761),(0,-.041,.762),(.086,-.067,.761)],.018)

# 鹤姨
feather='fff9e9'
begin('鹤姨',1.012,True,1.06,-.123,-.055,'efe0bc','5c3b38','fff1da')
# The same feather has two curved profiles. In repose its plane follows
# the flank (rear, height), in flight it faces forward (span, height).
body['展翅']=0.0
body.id_properties_ui('展翅').update(min=0.0,max=1.0)
def vane(name,colour,folded,extended,depth):
 def point(a,t,opened):
  start,mid,end,width,thick=(extended if opened else folded)
  u=1-t
  x,y=[u*u*p+2*t*u*q+t*t*r for p,q,r in zip(start,mid,end)]
  dx,dy=[u*(q-p)+t*(r-q) for p,q,r in zip(start,mid,end)]
  radius=sin(pi*t)**.58*(1.27-.64*t)
  across=s*sin(a)*radius*width/math.hypot(dx,dy)
  x+=dy*across
  y-=dx*across
  bulge=cos(a)*radius*thick
  if opened:
   return s*x,y,depth-.565+bulge-.115*(x-1)**2
  # Tuck the shoulder into the narrowing torso and wrap the leading edge.
  flank=depth+bulge-.34*x*x-.21*(y-.66)**2
  flank-=.045+.483*max(0,y-.693)+.26*max(0,-x)
  return s*flank,y,-x
 n,h=24,28
 ob=surface(name,lambda a,t:point(a,t,False),colour,n,h)
 ob.shape_key_add(name='收翼')
 pose=ob.shape_key_add(name='展翅')
 for i,v in enumerate(pose.data):
  x,y,z=point(2*pi*(i%n)/n,(i//n)/h,True)
  v.co=(x,-z,y)
 driver=pose.driver_add('value').driver
 driver.type='AVERAGE'
 var=driver.variables.new()
 var.targets[0].id=body
 var.targets[0].data_path='["展翅"]'

for s in sides:
 # Umbrella-shaped mantle overlaps two graduated rows of feathers.
 for j in range(9):
  f=j/8
  vane('飞羽',('272839','37384a','424253')[j%3],
       ((-.17+.35*f,.82),(-.13+.68*f,.405+.26*f),(.02+.96*f,.316-.171*sin(f*2.58)+.17*f),.112,.041),
       ((.43+.64*f,.93+.3*f),(.51+1.28*f,.48+.62*f),(.617+1.51*f,.34+1.32*f**1.85),.184,.041),
       .565+.048*f)
 for j in range(7):
  f=j/6
  vane('大覆羽',('fff9ec','ede8dc')[j%2],
       ((-.19+.25*f,.904),(-.223+.62*f,.609+.205*f),(-.124+.884*f,.421-.112*sin(pi*f)+.129*f),.143,.05),
       ((.355+.37*f,.99+.151*f),(.47+.82*f,.76+.42*f),(.57+1.163*f,.534+.808*f**1.65),.168,.048),
       .621+.024*f)
 for j in range(5):
  f=j/4
  vane('小覆羽',feather,
       ((-.205+.24*f,.969),(-.219+.43*f,.81+.095*f),(-.177+.732*f,.611-.096*sin(pi*f)+.075*f),.158,.069),
       ((.347+.206*f,.93),(.41+.601*f,1.003+.208*f),(.524+.914*f,.763+.554*f**1.42),.179,.065),
       .655+.015*f)
 vane('肩羽',feather,
      ((-.276,.64),(-.229,1.152),(.441,.78),.218,.145),
      ((.201,.83),(.557,1.34),(1.388,1.353),.185,.138),.552)
 bean('衣领','e2bf84',s*.133,.833,.381,.176,.093,.053,.47*s)

head.scale=(.805,.865,.82)
head.location=(0,-.111,2.042)
def crane_neck(a,t):
 r=.168+.138*(2*t-1)**2
 return r*sin(a),.884+.859*t,.045-.102*sin(1.68*pi*t)+r*cos(a)
surface('弧颈',crane_neck,lambda a,t,*_:mix('282736','fff9e9',(-cos(a)-.66)*12),84,52)
for i in range(2):pin(0,.692-.158*i,.439)
part=head
def plume(a,t,x,y,z):
 return mix(feather,slate,min((abs(x)-.562-.38*y)*23,(.071-y)*22))
surface('白羽',face,plume,207,125)
bean('丹顶','e33130',0,.552,.094,.362,.156,.339)
for s in sides:
 silk('笑眼',ink,[(s*.223,-.081,.648),(s*.301,-.023,.622),(s*.375,-.064,.591)],.018)
 bean('胭脂','ff9479',s*.414,-.149,.55,.079,.03,.026)
def bill(a,t):
 r=sin(pi*t)**.54*(1.41-.98*t)
 return .157*r*sin(a),-.171-.066*t+.078*r*cos(a),.613+.413*t
surface('细喙',bill,lambda a,t,*_:mix('ed982f','ffcb56',cos(a)*8),72,45)

part=None
sc.name='铃野居民 · 三渲二'
camera=bpy.data.objects.new('摄影机',bpy.data.cameras.new('角色摄影'));sc.collection.objects.link(camera)
camera.location=(0,-16,5.12);camera.rotation_euler=(Vector((0,0,2.317))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type='ORTHO';camera.data.ortho_scale=8.94;sc.camera=camera
sc.render.engine='CYCLES';sc.cycles.samples=18 if final else 5;sc.cycles.max_bounces=0;sc.cycles.use_denoising=False
sc.view_settings.view_transform='Standard'
sc.render.resolution_x,sc.render.resolution_y=(2240,1456) if final else (1060,689)
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='WEBP' if final else 'PNG'
sc.render.image_settings.quality=94
sc.render.filepath=str(root/('residents.webp' if final else mode+'.png'))
bpy.context.preferences.filepaths.save_version=0
def foot_shadow(scene,resident):
 # A flat ink wash grounds the character without changing the cast set.
 shadow=bpy.data.meshes.new('落影')
 shadow.from_pydata([(.65*cos(i*pi/40),.39*sin(i*pi/40),0) for i in range(80)],[],[tuple(range(80))])
 shadow.color_attributes.new(name='色块',type='FLOAT_COLOR',domain='POINT').data.foreach_set('color',list((*color('b1cfc9'),1))*80)
 wash=bpy.data.objects.new('脚下淡影',shadow)
 scene.collection.objects.link(wash)
 wash.parent=resident
 wash.location.z=-.012
 return wash

# A linked scene keeps the cast materials intact and the wing keys editable.
def crane_illustration():
 scene=bpy.data.scenes.new('鹤姨 · 三渲二')
 scene.collection.children.link(cast)
 cam=bpy.data.objects.new('鹤姨镜头',bpy.data.cameras.new('绘本正交'))
 scene.collection.objects.link(cam)
 scene.camera=cam
 cam.data.type='ORTHO'
 scene.render.engine='CYCLES'
 scene.cycles.samples=16
 scene.cycles.max_bounces=0
 scene.cycles.use_denoising=False
 scene.view_settings.view_transform='Standard'
 scene.world=bpy.data.worlds.new('雪青')
 scene.world.use_nodes=True
 scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(*color('daeae6'),1)
 foot_shadow(scene,body)
 scene.render.resolution_percentage=100
 scene.render.resolution_y=808
 scene.render.image_settings.file_format='PNG'
 layer=scene.view_layers[0]
 paint=bpy.data.materials.new('铃野 · 分色')
 paint.use_nodes=True
 layer.material_override=paint
 tree=paint.node_tree
 tree.nodes.clear()
 def node(kind,x,y):
  nd=tree.nodes.new(kind)
  nd.location=x,y
  return nd
 def link(a,b):
  tree.links.new(a,b)
 normal=node('ShaderNodeNewGeometry',-910,200)
 dot=node('ShaderNodeVectorMath',-690,200)
 dot.operation='DOT_PRODUCT'
 dot.inputs[1].default_value=(-.33,-.814,.48)
 link(normal.outputs['Normal'],dot.inputs[0])
 bands=node('ShaderNodeValToRGB',-450,200)
 link(dot.outputs['Value'],bands.inputs[0])
 ramp=bands.color_ramp
 ramp.interpolation='CONSTANT'
 ramp.elements.remove(ramp.elements[1])
 ramp.elements[0].color=(*color('bcc4dc'),1)
 for threshold,tint in [(.04,'e1dfef'),(.184,'fffefa')]:
  ramp.elements.new(threshold).color=(*color(tint),1)
 pigment=node('ShaderNodeVertexColor',-440,-130)
 pigment.layer_name='色块'
 fill=node('ShaderNodeMixRGB',-105,170)
 fill.blend_type='MULTIPLY'
 fill.inputs[0].default_value=1
 link(pigment.outputs[0],fill.inputs[1])
 link(bands.outputs[0],fill.inputs[2])
 flat=node('ShaderNodeEmission',140,160)
 # Fine pigment variation in object space, stable as the camera moves.
 grain=node('ShaderNodeTexNoise',-410,-380)
 grain.inputs['Scale'].default_value=178
 grain.inputs['Detail'].default_value=1.5
 paper=node('ShaderNodeMixRGB',110,-120)
 paper.blend_type='OVERLAY'
 paper.inputs[0].default_value=.24
 link(fill.outputs[0],paper.inputs[1])
 link(grain.outputs[0],paper.inputs[2])
 flat.location.x=366
 link(paper.outputs[0],flat.inputs[0])
 link(flat.outputs[0],node('ShaderNodeOutputMaterial',562,160).inputs[0])
 ink_lines(scene,2.6,cast)
 return scene

def ink_lines(scene,width,only=None):
 layer=scene.view_layers[0]
 scene.render.use_freestyle=True
 lines=layer.freestyle_settings.linesets
 if not lines:lines.new('墨线')
 edge=lines[0]
 edge.linestyle=bpy.data.linestyles.new(scene.name)
 edge.select_border=False
 if only:
  edge.select_by_collection=True
  edge.collection=only
 edge.select_crease=False
 edge.select_silhouette=True
 edge.linestyle.color=color('544153')
 edge.linestyle.thickness=width
 edge.linestyle.alpha=.96
 edge.linestyle.caps='ROUND'


def portrait(scene,yaw,spread,name):
 cam=scene.camera
 aim=body.location+Vector((0,0,1.405))
 cam.location=aim+Vector((12*sin(yaw),-12*cos(yaw),1.36))
 cam.rotation_euler=(aim-cam.location).to_track_quat('-Z','Y').to_euler()
 cam.data.ortho_scale=5.02 if spread else 3.15
 scene.render.resolution_x=round(scene.render.resolution_y*cam.data.ortho_scale/3.15)
 body['展翅']=float(spread)
 body.update_tag()
 scene.render.filepath=str(root/(name+'.png'))

book=crane_illustration()
sc.world=book.world
paint=book.view_layers[0].material_override
ink_lines(sc,sc.render.resolution_x/875)
for group in sc.collection.children:
 resident,=[obj for obj in group.objects if obj.parent is None]
 wash=foot_shadow(sc,resident)
 wash.data.materials.append(paint)
 for ob in group.objects:
  if ob.type!='MESH':continue
  ob.data.materials[0]=paint
  # Merge coincident poles after the wing shape keys for clean ink edges.
  weld=ob.modifiers.new('合并极点','WELD')
  weld.merge_threshold=.00001

portrait(book,.43,0,'ink-fold')
if mode=='crane':
 for pose in [(.43,0,'ink-fold'),(-.13,1,'ink-open')]:
  portrait(book,*pose)
  bpy.ops.render.render(scene=book.name,write_still=True)
 portrait(book,.43,0,'ink-fold')

if final or mode=='crane':
 sc.render.filepath='//residents.webp'
 book.render.filepath='//ink-fold.png'
 bpy.ops.wm.save_as_mainfile(filepath=str(root/'residents.blend'),compress=True,relative_remap=False)
if mode!='crane':
 bpy.ops.render.render(scene=sc.name,write_still=True)
