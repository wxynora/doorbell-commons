// Offline only: node layout.mjs <tmp>/plan.json, Blender -b winter.blend -P festival.py -- <tmp>,
// then node render.mjs <tmp> [sample times]. Requires playwright-core, Chrome and FFmpeg.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const require=createRequire(import.meta.url),{chromium}=require('playwright-core');
const dir=process.argv[2],samples=process.argv.slice(3).map(Number),base=dirname(fileURLToPath(import.meta.url));
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
try{
 const p=await browser.newPage();
 p.on('console',msg=>{if(msg.type()==='error')console.error(msg.text().slice(0,900))});
 p.on('pageerror',console.error);
 const sources={'/':'<!doctype html><script type=module src="/festival.mjs"></script>',
 '/festival.mjs':readFileSync(join(base,'festival.mjs')),
 '/three.module.js':readFileSync(join(dirname(require.resolve('three')),'three.module.js')),
 '/three.core.js':readFileSync(join(dirname(require.resolve('three')),'three.core.js'))};
 for(const name of ['town.json','plan.json','town.bin'])sources['/'+name]=readFileSync(join(dir,name));
 await p.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname;
   return sources[path]?route.fulfill({body:sources[path],contentType:path==='/'?'text/html':path.endsWith('js')?'text/javascript':'application/octet-stream'}):route.abort();
 });
 await p.goto('http://localhost/');
 await p.waitForFunction(()=>!!window.draw);
 const render=async t=>Buffer.from((await p.evaluate(t=>window.draw(t),t)).split(',')[1],'base64');
 for(const t of samples)writeFileSync(join(dir,t+'.jpg'),await render(t));
 if(!samples.length){
   const fps=24;
   score();
   const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','-','-i',join(dir,'bells.wav'),'-c:v','libx264','-preset','medium','-crf','24','-maxrate','3400k','-bufsize','5600k','-pix_fmt','yuv420p','-movflags','+faststart','-c:a','aac','-b:a','128k',join(dir,'winter.mp4')],{stdio:['pipe','ignore','inherit']});
   const ended=once(ff,'close');
   for(let f=0;f<35*fps;f++){
     const image=await render(f/fps);
     if(!ff.stdin.write(image))await once(ff.stdin,'drain');
     if(!(f%48))console.log(f/fps,Date.now());
   }
   ff.stdin.end();
   if((await ended)[0]!==0)throw Error('Encoding failed');
   renameSync(join(dir,'winter.mp4'),join(base,'winter.mp4'));
 }
}finally{await browser.close()}

// Original celesta and strings, with bell cues and soft rocket tails.
function score(){
 const rate=44100, total=rate*35,L=new Float32Array(total),R=new Float32Array(total);
 const tau=2*Math.PI,{sin,exp,min}=Math;
 let seed=213;
 function noise(){seed=seed*16807%2147483647;return 2*seed/2147483647-1}
 function note(beat,pitch,duration,level,kind='bell',pan=0){
   const freq=440*2**((pitch-69)/12),start=Math.round(beat*rate);
   let low=0,mid=0;
   for(let j=0;j<duration*rate&&j+start<total;j++){
     const t=j/rate,a=t*tau*freq;
     let v=0;
     if(kind==='bell') v=(sin(a)+.38*sin(a*2.006)*exp(-3*t)+.19*sin(a*4.028)*exp(-6*t))*exp(-4.1*t/duration)*min(1,t*310);
     if(kind==='bow'){
       const u=a+.028*sin(31*t);
       v=(sin(u)+.29*sin(2*u)+.17*sin(u*3)+.62*sin(u*1.004))*min(1,t*4,(duration-t)*2);
     }
     if(kind==='burst'){
       const r=noise();low+=.015*(r-low);mid+=.32*(r-mid);
       v=(6*low+.21*mid)*exp(-4*t)+.051*r*(sin(85*t)**8)*exp(-1.6*t)+.62*sin(244*t+39*(1-exp(-9*t)))*exp(-5*t);
     }
     if(kind==='rise')v=.38*sin(a*(.64+.6*t))*sin(Math.PI*t/duration)**3;
     const s=v*level*min(1,(duration-t)*100);
     L[j+start]+=s*(1-pan);R[j+start]+=s*(1+pan);
   }
 }
 const chords=[[50,57,62,66],[47,54,62,66],[43,55,59,62],[45,52,57,64]];
 const tones=[74,78,81,86,85,81,78,76,79,83,81,76,78,74,71,73];
 for(let bar=0;bar<10;bar++){
   const time=.1+bar*1.4, c=chords[bar%4];
   c.forEach((k,i)=>note(time,k,2.28,.026+bar*.002,'bow',.15*i-.29));
   for(let j=0;j<4;j++)note(time+j*.35,tones[(4*bar+j)%16],1.42,j%2?.064:.138,'bell',.23*sin(j*8));
 }
 note(0,50,4,.19);note(1.12,57,3,.094);
 [71,74,78,81].forEach((n,i)=>note(14.19+i*.42,n,2,.15));
 for(let i=0;i<3;i++){note(16.7+i,62+i*2,1.06,.28);note(16.7+i,50+i*2,1.18,.14)}
 for(let bar=0;bar<9;bar++){
   const time=19.7+bar*1.4,c=chords[[0,1,2,3,2,3,0,2,0][bar]];
   c.forEach((k,i)=>{
     note(time,k,2.32,.059,'bow',.11*i-.18);
     note(time+i*.175,k+12,1.2,.12,'bell',.16*i-.21);
     note(time+.7+i*.175,k+24,1.2,.073,'bell',.22-i*.1);
   });
 }
 for(const t of [19.82,23.89,26.48,27.42,27.91,28.7,29.02,29.61,29.88,30.47]){
   if(t>26)note(t-.88,75,.85,.072,'rise');
   note(t+.066,40,1.64,t===30.47?.26:.158,'burst',noise()*.39);
 }
 [50,57,62,66,74,81,86].forEach((k,i)=>note(32.6+i*.123,k,2.54,.117));
 const out=Buffer.alloc(44+total*4);
 out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8);out.writeUInt32LE(16,16);
 out.writeUInt16LE(1,20);out.writeUInt16LE(2,22);out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*4,28);
 out.writeUInt16LE(4,32);out.writeUInt16LE(16,34);out.write('data',36);out.writeUInt32LE(total*4,40);
 for(let i=0;i<total;i++){
   if(i>11333){L[i]+=R[i-11333]*.21;R[i]+=L[i-9002]*.2}
   const volume=30000*min(1,(total-i)/rate);
   out.writeInt16LE(Math.tanh(L[i])*volume,44+4*i);out.writeInt16LE(Math.tanh(R[i])*volume,46+4*i);
 }
 writeFileSync(join(dir,'bells.wav'),out);
}
