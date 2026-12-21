// Local Y-up meshes. Front is +Z. Shared by the 3D furniture pack and offline shop thumbnails.
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
const red=0xb6223b,berry=0xe74840,green=0x367662,pine=0x184c47,leaf=0x71a178,
 gold=0xf3b555,snow=0xfff9f2,oak=0xb46b41,dark=0x502937,ice=0x97cdca,glow=0xffcf65;
const velvet=0x921837, blue=0x3b586e, ginger=0xd28a4c, walnut=0x804338;
const sides=[-1,1],pi=Math.PI;
export const ids=["wreath","stocking","lamp","cookie","friends","bench","mail","sleigh","arch","tree","clock","hearth","house","swing","train","bell_tomato","star_berry"];
export function holidayModel(id,{mobile=false}={}){
 const root=new T.Group(), mats=new Map();
 root.name=id;
 function mesh(g,c,x,y,z){
   const knit=id==="stocking" && [green,red,snow].includes(c) && ["RoundedBoxGeometry","BoxGeometry","SphereGeometry"].includes(g.type);
   const key=knit?"knit:"+c:c;
   if(!mats.has(key)) mats.set(key,new T.MeshStandardMaterial({color:c,roughness:c===gold?.26:c===berry?.33:.68,metalness:c===gold?.68:0,
     emissive:c===glow?0xff9214:0,emissiveIntensity:.6}));
   const o=new T.Mesh(g,mats.get(key));
   o.material.name=c===gold?'brass':c===snow?'snow':c===glow?'light':
     [oak,ginger,walnut].includes(c)?'wood':[pine,green,leaf,0x215f4c,0x49815a,0x669364,0x36735a].includes(c)?'spruce':
     c===berry?'enamel':'paint';
   if(knit || c===velvet || (c===red && ["friends","wreath","swing","tree"].includes(id)))o.material.name="wool";
   if(id==="lamp" && [green,pine].includes(c))o.material.name="bronze";
   if(id==="bench" && [green,pine].includes(c) && g.type!=="BufferGeometry"){
     o.material=o.material.clone();o.material.name="wood";
   }
   if(id==="house"){
     if([0xc57a40,0x663226,0x9c472c,0x9c3d30,0xaf4732,0x86342c].includes(c))o.material.name="biscuit";
     if(c===snow||c===0xffe8b6)o.material.name="icing";
   }
   o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;
   root.add(o);return o;
 }
 function ball(c,x,y,z,w,h=w,d=w){
   const radius=Math.max(w,h,d);
   const detail=mobile?(radius<.05?6:radius<.13?8:radius<.28?12:18):radius<.084?12:28;
   const o=mesh(new T.SphereGeometry(1,detail,mobile?Math.max(4,detail/2):detail===12?8:18),c,x,y,z);o.scale.set(w,h,d);return o;
 }
 function box(c,x,y,z,w,h,d,r=.013){
   return mesh(new RoundedBoxGeometry(w,h,d,mobile||r<.022?1:2,r),c,x,y,z);
 }
 function cyl(c,x,y,z,r,h,top=r){return mesh(new T.CylinderGeometry(top,r,h,mobile?(r<.18?12:24):48),c,x,y,z)}
 function ring(c,x,y,z,r,t){return mesh(new T.TorusGeometry(r,t,mobile?5:8,mobile?(r<.15?12:24):40),c,x,y,z)}
 function path(c,r,...pts){
   const line=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));
   return mesh(new T.TubeGeometry(line,mobile?Math.max(6,pts.length*2):Math.max(10,pts.length*3),r,mobile?5:8),c,0,0,0);
 }
 function star(x,y,z,r,c=gold){
   const shape=new T.Shape();
   for(let j=0;j<10;j++){
     const a=j*pi/5,k=j%2?.5*r:r;
     shape[j?'lineTo':'moveTo'](Math.sin(a)*k,Math.cos(a)*k);
   }
   shape.closePath();
   return mesh(new T.ExtrudeGeometry(shape,{depth:.14*r,bevelSize:.065*r,bevelThickness:.06*r,bevelSegments:2}),c,x,y,z);
 }
 function bow(x,y,z,r){
   for(const s of sides)for(const tail of [false,true]){
     function point(t,u){
       const a=pi*t,b=Math.sin(a),h=tail?t:b;
       const w=(tail?.19+.16*t:.15+.46*b)*u;
       return [x+s*r*(tail?.85*t+.11*Math.sin(6*t)+w:1.73*b+.08*w),
         y+r*(tail?-1.92*t+.32*w+.29*Math.abs(u)*t**9:.45*b+w-.15*Math.sin(2*a)),
         z+r*((tail?-.11+.29*Math.sin(7*t):.37*Math.sin(2*a)+.15)+h*.09*Math.cos(u*5))];
     }
     const g=new T.BufferGeometry(),v=[],f=[];
     for(let i=0;i<=32;i++)for(let j=0;j<=12;j++){
       const n=v.length/3;
       v.push(...point(i/32,j/6-1));
       if(i*j)f.push(n-14,n-13,n,n-14,n,n-1);
     }
     g.setAttribute("position",new T.Float32BufferAttribute(v,3));g.setIndex(f);g.computeVertexNormals();
     mesh(g,red,0,0,0).material.side=T.DoubleSide;
     for(const u of [-.91,.91])path(gold,.017*r,...Array.from({length:17},(_,i)=>point(i/16,u)));
   }
   box(velvet,x,y,z+.15*r,.61*r,.58*r,.64*r,.14*r);
   star(x,y,z+.48*r,.237*r);
 }
 // Folded evergreen needles, batched by shade for the offline bake.
 const foliage=new Map();
 function sprig(x,y,z,a,l,c,tilt=0){
   if(!foliage.has(c))foliage.set(c,[]);
   const verts=foliage.get(c);
   function p(u,v,h){
     return [x+l*(u*Math.cos(a)-v*Math.sin(a)),y+l*(u*Math.sin(a)+v*Math.cos(a)),z+l*(tilt*u+h)];
   }
   for(let j=0;j<11;j+=mobile?2:1)for(const s of sides){
     const u=j*.077,k=1-.064*j,b=s*k*(.22+.056*Math.sin(j*7+x*13));
     const base=p(u,0,0),tip=p(u+.41*k,b,.13*k),ridge=p(u+.19*k,.48*b,.126*k);
     if(mobile){
       const left=p(u+.19*k-.07*k,.48*b+s*.078*k,.08*k);
       const right=p(u+.19*k+.07*k,.48*b-s*.078*k,.08*k);
       verts.push(...base,...left,...tip,...base,...tip,...right);
       continue;
     }
     for(const d of sides){
       const m=p(u+.19*k-d*.045*k,.48*b+s*d*.052*k,.057*k);
       verts.push(...base,...m,...ridge,...ridge,...m,...tip);
     }
   }
 }
 function bough(x,y,z,a,l,i){
   for(let j=-2;j<=2;j++)sprig(x,y,z+.012*(2-Math.abs(j)),a+j*.42,l*(1-.09*Math.abs(j)),[pine,green,0x215f4c,0x49815a,0x669364][(i+j+5)%5]);
 }
 function bell(x,y,z,r){
   ball(gold,x,y,z,r*.76,r*.83,r*.76);
   cyl(gold,x,y-.51*r,z,r,.98*r,r*.73);
   ring(glow,x,y-.95*r,z,r,.094*r).rotation.x=pi/2;
   ball(dark,x,y-1.09*r,z,.22*r);
 }
 function garland(x,y,z,w){
   const n=Math.round(w*12);
   for(let i=0;i<=n;i++){
     const u=i/n;
     const h=y-.13*Math.sin(pi*u);
     bough(x+(u-.5)*w,h,z,u<.5?pi+.12:-.12,.202,i);
     if(i%2===0)ball([gold,berry,glow][i%3],x+(u-.5)*w,h-.029,z+.087,.043);
   }
   bow(x,y-.086,z+.13,.117);
 }
 function parcel(x,y,z,r,c=red){
   box(c,x,y+r*.42,z,r,.84*r,r*.85);
   box(c,x,y+r*.78,z,r*1.08,r*.22,r*.92);
   box(gold,x,y+r*.46,z,.19*r,.912*r,r*.96);
   box(gold,x,y+r*.894,z,r*1.081,.06*r,r*.15);
   bow(x,y+r*.96,z,.15*r);
 }
 function hat(x,y,z,r){
   cyl(red,x,y+.45*r,z,r,.97*r,.16*r);
   ball(snow,x,y,z,r*1.1,.24*r,r*1.08);
   ball(snow,x,y+.97*r,z,.28*r);
 }
 function friend(x,y,z,r){
   ball(snow,x,y+r,z,r);ball(snow,x,y+2.26*r,z,r*.79);
   cyl(red,x,y+1.69*r,z,r*.84,r*.34);
   box(red,x+r*.34,y+1.25*r,z+r*.82,.34*r,r,.17*r).rotation.z=.2;
   for(const s of sides)ball(dark,x+s*r*.3,y+r*2.36,z+r*.74,r*.077);
   ball(0xfd7925,x,y+r*2.16,z+r*.83,r*.126,.12*r,.27*r);
   for(const t of [.77,1.17])ball(dark,x,y+r*t,z+r,.085*r);
   for(const s of sides){
     ball(0xf59a86,x+s*.49*r,y+2.16*r,z+.6*r,.128*r,.06*r,.048*r);
     path(walnut,.045*r,[x+.8*s*r,y+1.29*r,z],[x+s*1.32*r,y+1.53*r,z],[x+s*1.49*r,y+1.87*r,z]);
     path(walnut,.033*r,[x+s*1.32*r,y+1.53*r,z],[x+s*1.63*r,y+1.61*r,z]);
   }
   for(const t of [1.58,1.79])cyl(gold,x,y+t*r,z,.849*r,.033*r);
   for(let i=-2;i<=2;i++)box(red,x+(.45+i*.069)*r,y+.686*r,z+.82*r,.046*r,.165*r,.045*r);
   hat(x,y+2.81*r,z,.702*r);
 }
 function candy(x,y,z,h){
   cyl(snow,x,y+h/2,z,.077,h);
   for(let i=.06;i<h;i+=.19)cyl(red,x,y+i,z,.079,.087).rotation.z=.23;
   ball(gold,x,y+h,z,.108);
 }
 function roof(x,y,z,w,d){
   for(const s of sides){
     box(velvet,x+s*w*.238,y,z,w*.645,.14,d).rotation.z=-s*.54;
     box(snow,x+s*w*.238,y+.085,z,w*.655,.095,d+.04).rotation.z=-s*.54;
   }
 }
 function wheel(x,y,z,r){
   cyl(dark,x,y,z,r,.116).rotation.x=pi/2;
   ring(gold,x,y,z+Math.sign(z)*.068,r*.76,.023);
   ball(red,x,y,z+Math.sign(z)*.075,r*.36,r*.36,.045);
 }
 switch(id){
 case "wreath":
   ring(pine,0,.78,0,.55,.083);
   ring(gold,0,1.375,-.068,.081,.011);
   for(let j=0;j<48;j++){
     const a=j*pi/24;
     sprig(.56*Math.cos(a),.78+.56*Math.sin(a),-.084,a+1.25,.261,j%2?green:pine,-.19);
   }
   for(let i=0;i<38;i++){
     const a=i*pi/19,x=Math.cos(a),y=Math.sin(a);
     bough(.55*x,.78+.55*y,.087+.022*Math.sin(5*a),a+1.32,.289,i);
     if(i%3===1)for(const s of sides)ball(berry,.62*x+s*.033,.78+.62*y,.172,.037);
     if(i%6===0)star(.449*x,.78+.449*y,.187,.065);
     if(i%2===0)ball(i%4?berry:gold,.545*x,.78+.545*y,.177,.065);
   }
   for(const s of sides)bell(.119*s,.48,.27,.117);
   bow(0,1.3,.233,.233);break;
 case "stocking":
   box(oak,0,1.26,0,1.67,.155,.157);
   for(const s of sides){
     const x=s*.39,c=s===1?red:green;
     box(c,x,.74,.04,.475,.834,.42,.135);
     ball(c,x+s*.115,.356,.052,.364,.233,.23);
     ball(snow,x+s*.362,.349,.05,.206,.219,.228);
     for(const h of [.57,.927]){
       box(snow,x,h,.251,.388,.017,.012);
       for(let j=-3;j<=3;j++)box(snow,x+j*.052,h+(h>.7?-.045:.045),.254,.029,.029,.009).rotation.z=pi/4;
     }
     star(x,.765,.26,.138);box(snow,x,1.085,.06,.57,.244,.496,.088);
     ring(gold,x,1.26,.134,.102,.023);
   }
   garland(0,1.49,.17,1.62);break;
 case "lamp":
   cyl(pine,0,.137,0,.462,.18,.39);cyl(gold,0,.257,0,.395,.058);
   cyl(glow,0,.724,0,.306,.89,.34);
   for(const s of sides)for(const t of sides)box(green,s*.23,.725,t*.23,.076,.945,.076);
   cyl(green,0,1.296,0,.519,.365,.155);
   cyl(snow,0,1.37,0,.448,.296,.154);
   ring(gold,0,1.656,0,.148,.035);bow(0,1.23,.376,.149);
   for(const h of [.31,.38,1.066,1.15])cyl(gold,0,h,0,.36,.021);
   for(let i=0;i<8;i++){
     const a=i*pi/4;
     box(pine,.343*Math.cos(a),.726,.343*Math.sin(a),.032,.89,.032);
     star(.368*Math.cos(a),.214,.368*Math.sin(a),.042).rotation.y=pi/2-a;
   }
   for(const s of sides)path(gold,.013,[s*.231,.74,.249],[s*.161,.934,.311],[0,1.061,.344]);
   star(0,.725,.316,.172,snow);break;
 case "cookie":
   box(oak,0,.448,0,.142,.896,.14);box(pine,0,.9,0,1.71,.67,.18,.083);
   box(snow,0,1.242,0,1.74,.107,.22);
   for(const x of [-.72,-.33,.33,.72])ball(gold,x,.69,.108,.038);
   for(const s of sides){
     ball(ginger,.24*s,.93,.16,.21,.102,.1).rotation.z=.29*s;
     ball(ginger,.134*s,.632,.16,.109,.198,.092).rotation.z=s*.42;
     star(.597*s,.938,.116,.133);
   }
   ball(ginger,0,.872,.17,.215,.282,.125);ball(ginger,0,1.24,.18,.29,.29,.131);
   for(const s of sides)ball(dark,s*.101,1.262,.312,.032);
   path(snow,.017,[-.09,1.17,.313],[0,1.131,.313],[.09,1.17,.313]);
   for(const y of [.601,1.173])box(gold,0,y,.095,1.59,.016,.014);
   for(const y of [.724,.847])ball(snow,0,y,.296,.038);
   for(const s of sides){
     ball(berry,.172*s,1.2,.29,.04,.022,.016);
     for(let j=0;j<4;j++)ball(snow,.33*s,.91+j*.04,.253,.018);
     sprig(.44*s,.72,.163,s>0?.25:2.89,.309,green);
   }
   bow(0,1.011,.311,.086);hat(0,1.438,.144,.242);break;
 case "friends":
   ball(snow,0,.1,0,.832,.109,.485);friend(-.223,.136,0,.373);friend(.406,.137,.193,.23);
   parcel(.47,.09,-.237,.44,green);break;
 case "bench":
   for(let i=0;i<4;i++)box(oak,0,.521,-.27+.18*i,2.24,.116,.152);
   for(let i=0;i<3;i++)box(green,0,.732+.218*i,-.363,2.17,.19,.094);
   for(const s of sides){
     box(pine,s*.97,.654,-.364,.125,1.3,.124);box(pine,s*.97,.38,.278,.116,.76,.12);
     for(let j=0;j<3;j++)ball(gold,.845*s,.732+j*.218,-.307,.025);
     path(gold,.021,[s*.97,.102,.274],[s*.97,.421,.139],[s*.97,.418,-.151],[s*.97,.164,-.357]);
     box(walnut,s*.97,.808,0,.192,.107,.867);ball(gold,s*.97,1.337,-.364,.11);
   }
   garland(0,1.35,-.265,1.78);parcel(-.608,.584,.04,.42);friend(.567,.575,.06,.214);break;
 case "mail":
   cyl(blue,0,.18,0,.429,.35,.298);cyl(red,0,.928,0,.32,1.29);
   for(const y of [.355,1.517])cyl(gold,0,y,0,.348,.064);
   ball(red,0,1.61,0,.416,.26,.416);ball(snow,0,1.729,0,.409,.19,.409);
   box(dark,0,1.32,.31,.491,.096,.066);
   box(snow,0,1.151,.392,.393,.222,.023).rotation.x=-.45;
   for(const s of sides)path(gold,.009,[.185*s,1.25,.365],[0,1.145,.422]);
   for(const y of [.419,.478,1.417])cyl(gold,0,y,0,.326,.017);
   for(let j=0;j<14;j++)star(.325*Math.cos(j*pi/7),.567,.325*Math.sin(j*pi/7),.039).rotation.y=pi/2-j*pi/7;
   ball(red,0,1.16,.419,.054);bow(0,.813,.337,.18);
   parcel(.482,0,.2,.416,green);parcel(-.406,0,.38,.267);break;
 case "sleigh":
   for(const s of sides){
     const z=s*.367;
     path(gold,.048,[-1,.212,z],[-.81,.093,z],[.923,.093,z],[1.16,.332,z],[1.03,.469,z],[.945,.37,z]);
     for(const x of [-.65,.65])box(gold,x,.211,z,.077,.35,.081);
     box(velvet,0,.503,z,1.84,.406,.118,.062);
     box(velvet,-.796,.819,z,.35,.563,.12).rotation.z=.38;
     for(const y of [.344,.657])box(gold,0,y,z+s*.063,1.73,.017,.017);
     for(let j=-3;j<=3;j++)ring(gold,.242*j,.502,z+s*.066,.106,.008);
     for(const x of [-.48,0,.48])star(x,.502,z+s*.066,.116).rotation.y=s<0?pi:0;
     path(gold,.045,[-1.067,1.113,z],[-.645,.727,z],[.75,.718,z],[.944,.894,z]);
   }
   box(red,0,.355,0,1.773,.159,.84);parcel(-.46,.603,0,.595,green);
   parcel(.147,.578,0,.48,ice);parcel(.597,.573,0,.344);break;
 case "arch":
   for(const s of sides){
     candy(s*.928,0,0,1.811);cyl(pine,s*.928,.121,0,.226,.24,.177);
     bow(s*.928,1.385,.074,.166);parcel(s*.974,.02,.234,.34);
   }
   for(let i=0;i<=32;i++){
     const a=i*pi/32,x=.926*Math.cos(a),y=1.816+.706*Math.sin(a);
     bough(x,y,.061,a+(i<16?-1.24:1.24),.32,i);
     if(i%2===0)ball(i%4?glow:berry,x,y,.175,.066);
   }
   bow(0,2.484,.212,.262);bell(0,2.056,.129,.19);break;
 case "tree":
   cyl(oak,0,.29,0,.17,.567);
   for(let i=0;i<4;i++){
     const r=1-.166*i,y=.426+i*.516;
     cyl(pine,0,y+.554,0,r*.85,1.11,.039);
     const cord=[];
     for(let j=0;j<=48;j++){
       const a=j*pi/24,dx=Math.cos(a),dz=Math.sin(a),h=.18+.098*Math.cos(6*a);
       cord.push([dx*r*.987,y+h,dz*r*.987]);
       if(j%2===0)ball(glow,dx*r*.987,y+h,dz*r*.987,.032);
       if(j===48)continue;
       if(mobile && j%2)continue;
       for(let k=0;k<3;k++){
         const v=.68-.14*k;
         sprig(dx*r*v,y+.25+.19*k+.05*Math.sin(7*a),dz*r*v,Math.atan2(-.63,dx),.38*r,[green,pine,0x36735a][(j+k)%3],dz);
       }
     }
     path(gold,.012,...cord);
     cyl(snow,0,y+.684,0,r*.58,.932,.044);
     for(let j=0;j<15;j++){
       const a=j*2*pi/15+i;
       ball([red,glow,gold,ice,berry][(j+i)%5],Math.cos(a)*r*1.03,y+.13+.052*Math.cos(3*a),Math.sin(a)*r*1.03,.087);
     }
   }
   for(let j=0;j<40;j++){
     const a=j*2*pi/20,k=j<20?.12:.065;
     sprig(k*Math.cos(a),j<20?2.845:2.97,k*Math.sin(a),Math.atan2(-1.3,Math.cos(a)),.255,j%2?pine:green,Math.sin(a)*.65);
   }
   star(0,3.201,0,.337);parcel(-.51,0,.526,.516);parcel(.21,0,.777,.374,green);parcel(.74,0,.32,.377,ice);break;
 case "clock":
   box(blue,0,1,0,1.29,1.58,.64);roof(0,1.88,0,1.676,.938);
   for(const s of sides)box(oak,.595*s,.915,.332,.098,1.434,.107);
   ball(snow,0,1.413,.35,.426,.426,.043);ring(gold,0,1.413,.394,.423,.043);
   for(let j=0;j<12;j++)ball(dark,.348*Math.cos(j*pi/6),1.413+.348*Math.sin(j*pi/6),.41,.028);
   for(let j=0;j<60;j++){
     const a=j*pi/30;
     box(gold,.389*Math.sin(a),1.413+.389*Math.cos(a),.427,.008,.031,.011).rotation.z=-a;
   }
   for(const y of [.223,.895])box(walnut,0,y,0,1.41,.078,.788);
   ring(gold,0,1.413,.422,.301,.009);
   path(dark,.027,[-.195,1.56,.444],[0,1.413,.448],[.193,1.644,.444]);
   ball(red,0,1.413,.47,.045);garland(0,.811,.393,1.36);bell(0,.337,.346,.168);
   box(walnut,0,1.361,-.337,.89,.792,.055);
   ring(gold,0,1.394,-.384,.213,.015);
   for(const x of [-.376,.376])for(const y of [1.05,1.689])ball(gold,x,y,-.375,.03);
   star(0,2.088,.489,.139);break;
 case "hearth":
   box(dark,0,.619,0,1.998,1.203,.54);
   for(const s of sides)for(let i=0;i<5;i++)box(i%2?0xb44f44:0x963633,.819*s,i*.234+.134,.165,.394,.219,.695);
   box(walnut,0,1.292,0,2.277,.192,.859);box(oak,0,.093,.154,2.27,.185,.966);
   for(const x of [-.281,0,.281]){
     ball(0xe95719,x,.477,.34,.214,x?.243:.416,.143).rotation.z=-x;
     ball(glow,x,.398,.447,.136,x?.158:.261,.075);
     cyl(dark,x,.228,.459,.096,.304).rotation.x=pi/2;
   }
   for(let j=-3;j<=3;j++)box(walnut,.16*j,.34,.568,.028,.308,.032);
   for(const y of [.272,.432])box(gold,0,y,.579,1.17,.029,.035);
   for(const y of [1.165,1.369])box(gold,0,y,.433,2.21,.021,.02);
   for(const s of sides)for(let j=0;j<5;j++)star(.819*s,.134+j*.234,.517,.057);
   garland(0,1.215,.455,1.969);for(const x of [-.827,-.58,.825]){
     cyl(snow,x,1.557,0,.094,.352);ball(glow,x,1.83,0,.059,.113,.059);
   }
   parcel(.357,1.39,0,.39,green);break;
 case "house":{
   const biscuit=0xc57a40,cacao=0x663226,caramel=0x9c472c,cream=0xffe8b6;
   // Rotate whole window assemblies about the cottage, retaining their depth.
   function facade(angle,build){
     const first=root.children.length;
     const start=new Map([...foliage].map(([c,v])=>[c,v.length]));
     build();
     const axis=new T.Vector3(0,1,0);
     for(const [c,v] of foliage){
       for(let i=start.get(c)??0;i<v.length;i+=3){
         new T.Vector3().fromArray(v,i).applyAxisAngle(axis,angle).toArray(v,i);
       }
     }
     for(const o of root.children.slice(first)){
       o.position.applyAxisAngle(axis,angle);
       o.rotateOnWorldAxis(axis,angle);
     }
   }
   function gable(w,eave,peak,z,depth,porch=false){
     const wall=new T.Shape();
     wall.moveTo(-w,.09);wall.lineTo(w,.09);wall.lineTo(w,eave);
     wall.lineTo(0,peak);wall.lineTo(-w,eave);wall.closePath();
     mesh(new T.ExtrudeGeometry(wall,{depth,bevelSize:.022,bevelThickness:.02,bevelSegments:3}),porch?caramel:biscuit,0,0,z-depth/2);
     const over=porch?.1:.18, run=w+over,slope=(peak-eave)/w,angle=Math.atan(slope);
     const d=depth+over*2, rows=porch?3:7,cols=porch?4:9;
     const edge=peak-slope*run;
     for(const s of sides){
       const board=box(cacao,s*run/2,(peak+edge)/2+.04,z,run/Math.cos(angle)+.045,.105,d,.021);
       board.rotation.z=-angle*s;
       for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
         const u=(i+.54)*run/rows;
         const color=i===0?snow:[0x9c3d30,0xaf4732,0x86342c][(i+j*2)%3];
         const tz=z+d*((j+.5)/cols-.5);
         box(color,s*u,peak-slope*u+.126,tz,run/rows/Math.cos(angle)*1.21,.083,d/cols-.004,.032).rotation.z=-s*angle;
         if(!porch && i>0 && i<rows-1){
           // Fine sugar lattice, following both slopes.
           const du=run/rows*.44;
           for(const t of sides)path(cream,.012,[s*(u-du),peak-slope*(u-du)+.194,tz],
             [s*u,peak-slope*u+.194,tz+t*d/cols*.43],[s*(u+du),peak-slope*(u+du)+.194,tz]);
         }
       }
       for(const t of sides){
         const f=z+t*(d/2+.01);
         path(snow,porch?.037:.065,[0,peak+.16,f],[s*run*.51,peak-slope*run*.51+.155,f],[s*run,edge+.145,f]);
         for(let i=0;i<rows;i++){
           const u=run*(i+.52)/rows;
           const h=peak-slope*u;
           const icing=porch?.04:.068;
           ball(snow,s*u,h+.092,f,icing,icing*(1.6+.63*Math.sin(i*4)),icing*.84);
           if(!porch)ball(i%2?berry:gold,s*u,h+.143,f+.063*t,.042);
         }
       }
       for(let j=0;j<cols;j++){
         const tz=z+d*((j+.5)/cols-.5);
         ball(snow,s*run,edge+.11,tz,.089,.075+.032*Math.cos(j*4),d/cols*.68);
         if(!porch && j%2===0)ball(glow,s*run,edge-.006,tz,.036);
       }
     }
     box(snow,0,peak+.154,z,porch?.185:.369,.143,d+.08,.07);
   }
   function archPanel(c,x,y,z,r,h){
     const a=new T.Shape();
     a.moveTo(-r,0);a.lineTo(r,0);a.lineTo(r,h);
     a.absarc(0,h,r,0,pi,false);a.closePath();
     mesh(new T.ExtrudeGeometry(a,{depth:.044,bevelSize:.01,bevelThickness:.008,bevelSegments:2}),c,x,y,z);
   }
   function windowAt(x,z){
     archPanel(cacao,x,.422,z,.246,.398);
     archPanel(cream,x,.446,z+.04,.218,.373);
     archPanel(glow,x,.468,z+.076,.184,.349);
     box(caramel,x,.729,z+.131,.029,.545,.033);
     box(caramel,x,.818,z+.131,.377,.031,.037);
     box(pine,x,.417,z+.116,.55,.103,.195,.022);
     for(let i=-2;i<=2;i++){
       ball(green,x+i*.1,.486,z+.198,.079,.038,.052).rotation.z=.38*i;
       if(i%2)ball(berry,x+i*.1,.506,z+.247,.039);
     }
     box(snow,x,.388,z+.22,.573,.045,.062,.021);
   }
   box(cacao,0,.04,.06,3.07,.145,2.6,.072);
   box(snow,0,.112,.06,3.16,.139,2.67,.069);
   gable(1.22,1.346,2.535,0,1.69);
   gable(.423,1.042,1.409,1.01,.51,true);
   for(const angle of [0,pi])facade(angle,()=>{
     for(const s of sides){
       windowAt(s*.839,.864);
       box(cacao,1.192*s,.761,.866,.097,1.16,.084);
       box(cream,1.191*s,.761,.914,.046,1.16,.052);
       path(cream,.026,[s*.049,2.326,.876],[s*.626,1.758,.876],[s*1.138,1.26,.876]);
       for(let i=0;i<5;i++)ball(snow,s*(.447+i*.143),1.234,.88,.038);
       box(caramel,s*.832,.247,.882,.761,.098,.07);
     }
     cyl(glow,0,1.85,.91,.213,.081).rotation.x=pi/2;
     ring(cacao,0,1.85,.91,.252,.052);
     ring(cream,0,1.85,.962,.231,.026);
     for(let i=0;i<4;i++)box(cacao,0,1.85,.963,.018,.432,.017).rotation.z=i*pi/4;
     if(angle===0){
       ball(biscuit,0,1.866,1.017,.163,.154,.074);
       for(const s of sides){
         ball(dark,s*.06,1.879,1.09,.018);
         ball(berry,s*.104,1.839,1.073,.024,.014,.012);
         ball(biscuit,s*.119,1.733,1.04,.063,.054,.062);
       }
       path(cream,.009,[-.044,1.829,1.091],[0,1.804,1.093],[.044,1.829,1.091]);
       bow(0,1.728,1.091,.042);
       path(snow,.016,[-.121,1.924,1.067],[0,1.962,1.074],[.117,1.924,1.066]);
     }else star(0,1.85,.979,.092);
     if(angle===pi){
       windowAt(0,.864);
       garland(0,1.351,.904,1.484);
     }
   });
   for(const s of sides)facade(s*pi/2,()=>{
     for(const x of [-.41,.41])windowAt(x,1.235);
     for(const x of [-.803,0,.803])box(cacao,x,.741,1.25,.075,1.21,.07);
     box(caramel,0,.227,1.247,1.716,.107,.103);
     box(cream,0,1.128,1.25,1.665,.053,.047);
   });
   for(const s of sides){
     bough(.52*s,1.255,.906,s>0?0:pi,.259,2);
     for(const x of [.466,.584,.702])ball(x===.584?gold:berry,x*s,1.241,.968,.037);
   }
   archPanel(cream,0,.179,1.298,.317,.56);
   archPanel(velvet,0,.198,1.345,.276,.542);
   for(const s of sides){
     box(cacao,s*.35,.569,1.3,.075,.81,.085);
     cyl(gold,s*.35,.319,1.33,.063,.125);
     ball(glow,s*.35,.806,1.372,.062,.098,.059);
     cyl(gold,s*.35,.909,1.373,.078,.061,.025);
   }
   ring(pine,0,.745,1.42,.127,.045);
   for(let j=0;j<9;j++)ball(j%2?berry:gold,.125*Math.cos(2*pi*j/9),.745+.125*Math.sin(2*pi*j/9),1.467,.021);
   bow(0,.862,1.486,.058);
   ball(gold,.181,.494,1.422,.039);
   box(caramel,0,.15,1.375,.829,.125,.319,.039);
   star(0,1.24,1.385,.117);
   // Observatory projecting through the west eave; every side has a lantern pane.
   const tx=-1.19,tz=-.142,slate=0x235369,verdigris=0x328787;
   function band(y,r,t,c=gold){ring(c,tx,y,tz,r,t).rotation.x=pi/2}
   cyl(caramel,tx,1.035,tz,.444,1.824,.383);
   for(const y of [.221,1.783,1.937])band(y,y<1?.445:.406,.034,cream);
   cyl(cacao,tx,1.945,tz,.435,.188,.531);
   cyl(glow,tx,2.279,tz,.411,.573);
   for(let i=0;i<10;i++){
     const a=i*pi/5,dx=Math.cos(a),dz=Math.sin(a);
     const x=tx+.426*dx,z=tz+.426*dz;
     cyl(slate,x,2.29,z,.028,.579);
     cyl(gold,x,2.078,z,.044,.078);
     cyl(gold,x,2.511,z,.044,.078);
     star(tx+.417*Math.cos(a+pi/10),2.274,tz+.417*Math.sin(a+pi/10),.067,caramel).rotation.y=pi/2-a-pi/10;
     if(i%2===0){
       const first=root.children.length;
       archPanel(cacao,0,.662,.423,.119,.349);
       archPanel(glow,0,.694,.461,.082,.315);
       box(cream,0,.864,.512,.207,.022,.02);
       for(const o of root.children.slice(first)){
         const axis=new T.Vector3(0,1,0);
         o.position.applyAxisAngle(axis,pi/2-a).add(new T.Vector3(tx,0,tz));
         o.rotateOnWorldAxis(axis,pi/2-a);
       }
     }
   }
   for(const h of [2.016,2.571])band(h,.459,.04);
   band(2.089,.418,.016);band(2.472,.418,.016);
   const profile=[[.595,2.543],[.593,2.605],[.452,2.691],[.314,2.826],[.197,3.021],[.106,3.209],[.046,3.317]];
   mesh(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),48),slate,tx,0,tz);
   for(let i=0;i<12;i++){
     const a=i*pi/6;
     path(i%3?verdigris:gold,.014,...profile.map(([r,y])=>[tx+r*Math.cos(a),y,tz+r*Math.sin(a)]));
     ball(i%2?gold:glow,tx+.575*Math.cos(a),2.546,tz+.575*Math.sin(a),.045);
   }
   band(2.591,.596,.041,snow);
   band(2.879,.286,.016);
   const orbit=ring(gold,tx,2.931,tz,.539,.017);
   orbit.rotation.set(1.29,0,-.3);
   orbit.rotateY(.34);
   for(let j=0;j<9;j++){
     const a=j*2*pi/9;
     const p=new T.Vector3(.539*Math.cos(a),.539*Math.sin(a),0).applyQuaternion(orbit.quaternion).add(orbit.position);
     if(j%3===0)star(p.x,p.y,p.z,.104,glow);
     else ball(j%2?berry:gold,p.x,p.y,p.z,.039);
   }
   ball(gold,tx,3.306,tz,.089);
   const moon=new T.Shape();
   moon.moveTo(.114,.254);
   moon.bezierCurveTo(-.368,.293,-.311,-.344,.105,-.249);
   moon.bezierCurveTo(.192,-.229,.248,-.153,.251,-.079);
   moon.bezierCurveTo(-.054,-.249,-.174,.151,.114,.254);
   mesh(new T.ExtrudeGeometry(moon,{depth:.059,bevelSize:.012,bevelThickness:.01,bevelSegments:3}),glow,tx,3.624,tz);
   star(tx+.148,3.696,tz+.029,.087);
   // A line of stars runs from the tower to the chimney.
   const comet=[];
   for(let i=0;i<=24;i++){
     const u=i/24;
     const x=tx+u*(.748-tx),y=3.244-.526*u-.239*Math.sin(u*pi),z=tz-.186*u;
     comet.push([x,y,z]);
     if(i%4===2){
       path(gold,.006,[x,y,z],[x,y-.115,z]);
       star(x,y-.156,z,i%8===2?.085:.053,glow);
     }
   }
   path(gold,.009,...comet);
   // Masonry flue with separate courses and a snow cap.
   for(let i=0;i<6;i++){
     box(i%2?caramel:cacao,.748,1.978+i*.109,-.347,.33,.102,.371);
     box(cream,.748,2.03+i*.109,-.347,.326,.011,.362);
   }
   box(cacao,.748,2.626,-.347,.423,.113,.458);
   box(snow,.748,2.702,-.347,.457,.113,.489,.046);
   box(dark,.748,2.761,-.347,.245,.012,.269);
   for(const s of sides){
     const x=s*1.233,z=1.074;
     for(let j=0;j<3;j++){
       const r=.206-.034*j,y=.348+.167*j;
       cyl(j%2?green:pine,x,y,z,r,.343,.021);
       cyl(snow,x,y+.061,z,r*.79,.254,.024);
     }
     star(x,.909,z,.071);
   }
   parcel(-.814,.179,1.224,.24,green);
   parcel(.807,.179,1.222,.256,red);
   break;
 }
 case "swing":
   for(const s of sides){
     for(const t of sides)box(oak,s*1.146,1.091,t*.263,.163,2.293,.143).rotation.x=-.231*t;
     path(gold,.032,[s*.779,.542,.263],[s*.779,2.237,0],[s*.779,.542,-.268]);
     for(const y of [.125,1.952])for(const t of sides)box(gold,s*1.146,y,t*(.52-.23*y),.177,.063,.175);
     for(let j=0;j<7;j++)ball(gold,s*.779,.728+j*.193,.233-j*.03,.049);
     bell(s*.984,1.867,.172,.101);
     box(red,s*.818,.749,0,.107,.44,.651);
   }
   box(dark,0,2.215,0,2.85,.167,.23);box(snow,0,2.342,0,2.906,.107,.292);
   box(green,0,.592,0,1.732,.144,.728);box(green,0,.875,-.29,1.659,.55,.122);
   for(const x of [-.5,0,.5])star(x,.901,-.205,.151);
   garland(0,2.176,.161,2.691);friend(.395,.672,.06,.251);break;
 case "train":
   box(blue,.45,.45,0,1.816,.237,.749);box(pine,.036,.921,0,.745,.891,.77);
   box(red,0,1.39,0,.995,.16,.976);
   box(snow,0,1.498,0,1.038,.112,1.012);cyl(velvet,.852,.842,0,.328,1.023).rotation.z=pi/2;
   cyl(gold,1.36,.843,0,.34,.088).rotation.z=pi/2;
   cyl(dark,1,1.3,0,.118,.39,.205);ring(gold,1,1.491,0,.202,.035).rotation.x=pi/2;
   box(green,-1.076,.489,0,1.077,.399,.746);parcel(-1.229,.697,0,.554);parcel(-.767,.7,0,.341,ice);
   for(const x of [-1.358,-.791,.004,.573,1.098])for(const s of sides)wheel(x,.267,s*.382,.242);
   for(const x of [.476,1.223])cyl(gold,x,.842,0,.339,.038).rotation.z=pi/2;
   cyl(pine,1.414,.842,0,.292,.038).rotation.z=pi/2;
   cyl(glow,1.447,.842,0,.148,.062).rotation.z=pi/2;
   bell(.58,1.263,0,.11);
   box(walnut,-.444,.471,0,.347,.091,.142);
   for(const side of sides){
     box(glow,.032,1,side*.39,.522,.432,.043);
     for(const x of [-.22,.03,.28])box(gold,x,1,side*.42,.023,.445,.025);
     for(const y of [.78,1.22])box(gold,.03,y,side*.42,.54,.033,.027);
     for(const x of [-1.515,-.622])box(gold,x,.495,side*.376,.052,.384,.037);
     for(const x of [-1.358,-.791,.004,.573,1.098]){
       for(let j=0;j<4;j++)box(gold,x,.267,side*.456,.025,.34,.016).rotation.z=j*pi/4;
       ball(gold,x,.267,side*.52,.041);
     }
     box(walnut,.55,.267,side*.498,1.17,.056,.027);
     for(const y of [.65,1.325])box(gold,.02,y,side*.389,.751,.019,.021);
     for(let j=0;j<6;j++)ball(gold,-1.424+j*.141,.502,side*.382,.026);
     for(const s of sides)box(gold,s*.32,1,side*.372,.034,.74,.056);
     star(.799,.851,side*.343,.162).rotation.y=side<0?pi:0;
   }
   break;
 case "bell_tomato":
 case "star_berry":{
   const tomato=id==="bell_tomato";
   cyl(0xb56756,0,.218,0,.279,.432,.412);cyl(0xdd9076,0,.44,0,.444,.121);
   cyl(dark,0,.506,0,.369,.037);bow(0,.361,.405,.154);
   path(green,.04,[0,.491,0],[-.116,.963,0],[.055,1.44,0]);
   for(let j=0;j<3;j++)for(const s of sides){
     const y=.605+j*.282;
     ball(j%2?green:leaf,s*.306,y+.158,0,.394,.115,.157).rotation.z=s*.417;
     const x=s*(.462-.158*j),h=y+.079+(s===1?.079:0);
     path(green,.023,[0,y+.091,0],[x,h+.275,.083],[x,h+.122,.208]);
     if(tomato){
       ball(berry,x,h,.21,.179,.186,.173);bell(x,h+.173,.21,.087);
       ball(snow,x-.058,h+.036,.36,.033);
     }else{
       ball(glow,x,h,.216,.166);star(x,h,.371,.104,snow);
     }
   }
   break;
 }
 default:throw Error(id);
 }
 for(const [c,v] of foliage){
   const g=new T.BufferGeometry();
   g.setAttribute("position",new T.Float32BufferAttribute(v,3));g.computeVertexNormals();
   mesh(g,c,0,0,0).material.side=T.DoubleSide;
 }
 return root;
}
