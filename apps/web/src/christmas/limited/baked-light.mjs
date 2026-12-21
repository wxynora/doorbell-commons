// Bake diffuse light and sky exposure from orthographic depth maps, offline only.
export function exposure(p,n,indices){
  const count=p.length/3,light=new Float32Array(count),sky=new Uint8Array(count);
  const N=384,depth=new Float32Array(N*N),sx=new Float32Array(count),sy=sx.slice(),sz=sx.slice();
  for(const [a,b,c,weight] of [[0,1,0,.17],[-.57,.74,.61,.44],[.8,.44,.36,.16],[-.45,.45,-.83,.13],[.58,.38,-.78,.1]]){
    const d=Math.hypot(a,b,c),lx=a/d,ly=b/d,lz=c/d,h=Math.hypot(a,c);
    const ux=h?c/h:1,uz=h?-a/h:0;
    depth.fill(-Infinity);
    for(let i=0,j=0;i<count;i++,j+=3){
      const x=p[j],y=p[j+1],z=p[j+2];
      sx[i]=N*(.5+(ux*x+uz*z)/6);
      sy[i]=N*(.5+(ly*uz*x+(lz*ux-lx*uz)*y-ly*ux*z)/6);
      sz[i]=lx*x+ly*y+lz*z;
    }
    for(let i=0;i<indices.length;i+=3){
      const u=indices[i],v=indices[i+1],w=indices[i+2];
      const x=sx[u],y=sy[u],dx=sx[v]-x,dy=sy[v]-y,ex=sx[w]-x,ey=sy[w]-y;
      const det=dx*ey-dy*ex;
      if(Math.abs(det)<.001)continue;
      const x0=Math.ceil(Math.min(x,sx[v],sx[w])),x1=Math.max(x,sx[v],sx[w]);
      const y0=Math.ceil(Math.min(y,sy[v],sy[w])),y1=Math.max(y,sy[v],sy[w]);
      for(let j=y0;j<=y1;j++)for(let k=x0;k<=x1;k++){
        const r=((k-x)*ey-(j-y)*ex)/det,t=((j-y)*dx-(k-x)*dy)/det;
        if(r<0||t<0||r+t>1)continue;
        const at=j*N+k;
        depth[at]=Math.max(depth[at],sz[u]+r*(sz[v]-sz[u])+t*(sz[w]-sz[u]));
      }
    }
    for(let i=0,j=0;i<count;i++,j+=3){
      const visible=sz[i]+.031>=depth[Math.round(sy[i])*N+Math.round(sx[i])];
      const facing=lx*n[j]+ly*n[j+1]+lz*n[j+2];
      if(h===0 && visible && facing>.22)sky[i]=facing>.66?2:1;
      light[i]+=weight*(visible?1:.21)*(.32+.68*Math.max(0,facing));
    }
  }
  return {light,sky};
}

const clamp=x=>Math.min(1,Math.max(0,x));
export function bakedColor({rgb,kind,level,top,warm},season,weather,night){
  const t=level/31;
  const light=kind==="light",metal=kind==="brass";
  const foliage=kind==="spruce";
  const finish=kind==="wood"?1.18:kind==="wool"||kind==="biscuit"?1.12:1;
  const tint=[[1.02,1.06,1],[1.08,1.04,.94],[1.15,.95,.84],[.98,1,1.08]][season];
  const leaves=[[1.25,1.28,.94],[.86,1.12,.82],[2.15,.88,.51],[.94,1,1.12]][season];
  return rgb.map((base,k)=>{
    const wet=weather===1;
    const diffuse=(.31+1.18*t)*finish*(wet?.68:1);
    let v=base*diffuse*tint[k]*(foliage?leaves[k]:1);
    if(metal || kind==="bronze"){
      const reflection=Math.exp(-((t-.68)**2)/.004);
      v=v*(.54+.96*t)+reflection*(metal?.42:.24)*[1,.82,.58][k];
    }
    if(night)v=v*[.4,.52,.75][k]+warm*[.69,.34,.098][k];
    if(wet && top)v+=top*[.069,.092,.145][k]*(night?.52:1);
    if(weather===2 && top){
      const cover=top===2?.93:.41;
      v=v*(1-cover)+cover*(night?[.32,.45,.74]:[.96,.98,1])[k]*(.69+.4*t);
    }
    if(light)v=(night?[1,.81,.35]:[1,.84,.49])[k]*(.87+.24*t);
    return Math.round(255*clamp(v));
  });
}
