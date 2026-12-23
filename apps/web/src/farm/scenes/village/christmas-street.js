// One static batch per shape/finish, shared with the overview. No extra lights or render loop.
export function dressStreet(ids,{glows,add,box,leaf,cone,gable,lots,ground,bridgeHeight,bridgeX,riverSamples}){
 const red='#bd4942',pine='#29604b',wood='#8d5a42',gold='#e6d8ab',snow='#f6f2db';
 const has=id=>ids.includes(id);
 const bead=(x,y,z,r,c=gold)=>{add(leaf,c,x,y,z,r,r,r);if(c===gold)glows.push([x,y,z,Math.max(2.5,r*10)]);};
 const post=(x,z,h)=>{const y=ground(x,z);add(box,wood,x,y+h/2,z,.28,h,.28);return y+h};
 const gift=(x,y,z,c)=>{
  add(box,c,x,y+.54,z,1.45,1.05,1.28);
  add(box,gold,x,y+.54,z,.21,1.1,1.31);
  add(box,gold,x,y+.54,z,1.49,.19,1.32);
  for(const side of [-1,1])bead(x+side*.19,y+1.13,z,.22,red);
 };
 if(has('wreath')){
  for(const side of [-1,1])post(1+side*3,31,7);
  const y=ground(1,31)+7;
  add(box,wood,1,y,31,7,.57,.55);
  for(let j=0;j<24;j++){
   const a=j*Math.PI/12,x=1+Math.cos(a)*1.76,h=y+Math.sin(a)*1.76;
   bead(x,h,31,.71,pine);
   if(j%2===0)bead(x,h,31.59,.34,j%4?red:gold);
  }
 }
 if(has('lane'))for(let i=0;i<4;i++){
  const x=4.6+i*4.4,z=42-i*.34;
  const ends=[post(x,z-2.8,5.8),post(x,z+2.8,5.8)];
  for(let j=0;j<=10;j++){
   const t=j/10;
   bead(x,ends[0]*(1-t)+ends[1]*t-Math.sin(t*Math.PI),z-2.8+5.6*t,j%10===0?.56:.28,j%3?gold:red);
  }
 }
 if(has('post')){
  const x=-18,z=37,y=ground(x,z);
  add(box,red,x,y+2,z,6,4,4);
  add(gable,pine,x,y+4,z,7.1,2.6,5);
  add(box,wood,x,y+1.5,z+2,1.55,3,.27);
  for(const side of [-1,1])add(box,gold,x+side*1.9,y+2.4,z+2,1.25,1.42,.16);
  for(let j=-5;j<=5;j++)bead(x+j*.62,y+3.9+.024*j*j,z+2.55,.23);
  add(box,red,x+3,y+1.3,z+3.5,1.24,2.6,1);
  add(box,snow,x+3,y+2.66,z+3.5,1.35,.24,1.1);
  add(box,wood,x+3,y+2,z+4.02,.9,.2,.09);
 }
 if(has('tree')){
  const x=-6.5,z=36.8,y=ground(x,z);
  add(box,wood,x,y+1,z,1,2,1);
  for(let j=0;j<4;j++){
   const r=4.5-.78*j,h=y+4+j*2.32;
   add(cone,pine,x,h,z,r,6,r,.38*j);
   for(let k=0;k<16;k++){
    const a=k*Math.PI/8+.38*j,b=(r-.25)/(Math.abs(Math.cos(a-.38*j))+Math.abs(Math.sin(a-.38*j)));
    bead(x+b*Math.cos(a),h-2.42+.31*Math.sin(4*a),z+b*Math.sin(a),.36,k%3?gold:red);
   }
  }
  for(let i=0;i<5;i++){const a=i*Math.PI*2/5;for(let j=0;j<4;j++)bead(x+j*.4*Math.sin(a),y+14.28+j*.4*Math.cos(a),z,.68-j*.135)}
  gift(-6,y+.16,40.4,red);
 }
 if(has('bridgebells'))for(const side of [-1,1])for(let z=13;z<=30;z+=2){
  const x=bridgeX(z)+side*1.83,y=bridgeHeight(z)+1.44;
  bead(x,y,z,.33,z%4===1?red:gold);
  add(cone,gold,x,y-.41,z,.38,.56,.38);
 }
 if(has('riverstars'))riverSamples.forEach(({x,y,z},i)=>{
  if(i%2===0){bead(x,y+.43,z,.37);bead(x+.6,y+.33,z+.38,.19,snow)}
 });
 for(const lot of lots){
  const {x,z,yaw:a}=lot;
  const at=(u,v)=>[x+u*Math.cos(a)+v*Math.sin(a),z-u*Math.sin(a)+v*Math.cos(a)];
  if(has('lanterns')){
   for(let j=-6;j<=6;j++){
    const [X,Z]=at(j*.88,6.5);
    const y=ground(x,z)+5.15+.042*j*j;
    bead(X,y,Z,.31,j%3?gold:red);
    if(Math.abs(j)===6)add(box,wood,X,y-3.32,Z,.18,6.64,.18);
   }
  }
  if(has('lanterns'))for(const u of [-2.15,2.15]){
   const [X,Z]=at(u,8.4),y=post(X,Z,3.55);
   bead(X,y,Z,.67);add(cone,red,X,y+.72,Z,.8,.58,.8,a);
  }
  if(has('doorsteps')){const [X,Z]=at(-4.65,5.76);gift(X,ground(X,Z)+.33,Z,red)}
 }
 if(has('snowparty'))for(const [x,z] of [[-3,44],[0,45],[3,45]]){
  const y=ground(x,z);
  bead(x,y+1.2,z,1.42,snow);bead(x,y+3,z,1.04,snow);
  for(const side of [-1,1])bead(x+side*.29,y+3.17,z+.72,.16,wood);
  bead(x,y+2.91,z+.9,.22,red);add(cone,red,x,y+4.24,z,1.22,1.48,1.22);
  bead(x,y+5,z,.28,snow);add(box,pine,x,y+2.16,z,1.8,.41,1.62);
  add(box,wood,x,y+1,z+1.37,1.74,1.42,.9);
  add(box,gold,x,y+1.68,z+1.37,1.82,.21,.98);
 }
}
