import * as T from 'three';

// World-space sprites share one draw call. A fixed set of trajectories repeats
// without spawning lights, timers or per-frame geometry.
export function festiveSky(glows,showFireworks,geometry,materials){
 const positions=[],motions=[],colors=[],phases=[];
 function point(x,y,z,vx,vy,vz,color,start,tail,size){
  positions.push(x,y,z);motions.push(vx,vy,vz);colors.push(...color);phases.push(start,tail,size);
 }
 for(const [x,y,z,r] of glows)point(x,y,z,0,0,0,[1,.46,.09],-1,0,r);
 if(showFireworks){
  const shells=[[-26,29,-30,0,[1,.52,.16]],[-4,25,-37,0.64,[1,.21,.27]],[11,31,-29,2.62,[.23,.8,1]],[-15,31,-26,4.63,[1,.62,.22]],[-29,25,-16,6.33,[1,.26,.43]]];
  for(const [x,y,z,start,tint] of shells){
   for(let i=0;i<88;i++){
    const h=(i+.5)/44-1,a=i*2.39996,rad=Math.sqrt(1-h*h),v=14+3*Math.sin(i*41);
    const c=i%5?tint:[1,.88,.56];
    for(let k=0;k<10;k++)point(x,y+12,z,v*rad*Math.cos(a),v*h,v*rad*Math.sin(a),c,start,k/10,.63);
   }
   for(let k=0;k<28;k++)point(x,y+12,z,0,0,0,[1,.64,.25],start,k/28,1.15);
  }
 }
 const g=geometry(new T.BufferGeometry());
 for(const [name,values] of Object.entries({position:positions,motion:motions,tint:colors,phase:phases}))
  g.setAttribute(name,new T.Float32BufferAttribute(values,3));
 const m=new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
  uniforms:{clock:{value:0},night:{value:0},height:{value:1}},
  vertexShader:`
   attribute vec3 motion,tint,phase;
   uniform float clock,night,height;
   varying vec3 light;
   varying float halo;
   void main(){
    vec3 p=position;
    float tail=phase.y;
    float intensity=night;
    halo=phase.x<0.?1.:0.;
    if(halo<.5){
     float age=mod(clock-phase.x+8.,8.)-tail*.21;
     if(length(motion)<.1){
      intensity*=smoothstep(7.,7.3,age)*(1.-tail);
      float t=8.-age;
      p.y-=t*(23.+8.*t);
     }else{
      intensity*=(1.-smoothstep(.85,2.15,age))*(1.-tail*.94);
      p+=motion*(1.-exp(-1.32*age))*.83;
      p.y-=3.65*age*age;
     }
    }
    vec4 eye=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*eye;
    float scale=height*projectionMatrix[1][1]*.5/max(1.,-eye.z);
    gl_PointSize=max(1.,phase.z*scale);
    light=tint*intensity*(halo>.5?.22:1.15);
    if(intensity<=0.)gl_Position=vec4(2.,2.,2.,1.);
   }`,
  fragmentShader:`
   varying vec3 light;
   varying float halo;
   void main(){
    vec2 uv=gl_PointCoord-.5;
    float d=dot(uv,uv);
    float alpha=exp(-d*21.)*(1.-smoothstep(.16,.25,d));
    if(halo<.5)alpha+=exp(-d*85.);
    gl_FragColor=vec4(light,alpha);
   }`
 });
 materials.push(m);
 const points=new T.Points(g,m);
 points.frustumCulled=false;
 points.renderOrder=3;
 return {points,uniforms:m.uniforms};
}
