import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {artNames,artSizes,archiveCount,curatedStart,newStart,designedStart,illustratedStart,paint} from '../dist/art.js';
import {verify,state,move,legal,won} from '../dist/core.js';
let response;globalThis.self={postMessage:r=>response=r};await import('../dist/worker.js');const current=self.onmessage;
// Read the exact last accepted worker from Git, rather than approximating
// its color processing. The private repo and public acceptance branch each
// retain their respective previous commits.
let source;for(const spec of ['23a6602c208977963781e48342e243e39317df1e:public/worker.js','71d2299db3af840295cf73940220f44e93e44f17:worker.js']){try{source=execFileSync('git',['show',spec],{encoding:'utf8',stdio:['ignore','pipe','ignore']});break;}catch{}}
if(!source)throw Error('0.1.36 baseline missing');
source=source.replace("'./core.js'",JSON.stringify(new URL('../dist/core.js',import.meta.url).href));
await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));const previous=self.onmessage;self.onmessage=current;
function call(handler,kind,args){handler({data:{id:1,kind,args}});return response.error?{error:response.error}:response.result;}
function lab(c){const f=x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;},r=f(c>>16),g=f(c>>8&255),b=f(c&255),l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];}
const app=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8'),ink=Function(app.slice(app.indexOf('function boxInk('),app.indexOf('\nfunction box(',app.indexOf('function boxInk(')))+';return boxInk')();
const linear=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4,lum=c=>.2126*linear(c>>16)+.7152*linear(c>>8&255)+.0722*linear(c&255);
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),chroma=v=>Math.hypot(v[1],v[2]);
function params(i,n=artSizes[i],palette='simple',mode='game'){
 let data;const c={dataset:{},getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:x=>data=x.data})};paint(c,i);
 if(c.width!==n){const out=new Uint8ClampedArray(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const j=4*(Math.floor((y+.5)*c.height/n)*c.width+Math.floor((x+.5)*c.width/n));out.set(data.subarray(j,j+4),(y*n+x)*4);}data=out;}
 return {w:n,h:n,data,seed:42,pictureSeed:42,groups:10,slots:5,columns:4,batch:n*n<1024?Math.max(4,Math.round(n*n/28)):52,sourceArt:true,builtIn:true,nativePrepared:i>=archiveCount,curated:i>=illustratedStart?'illustrated48':i>=designedStart?'designed48':i>=newStart?'new':i>=curatedStart,difficulty:'normal',strategic:c.dataset.strategic==='1',style:{mode,contour:'medium',steps:'standard',clarity:'high',palette}};
}
function compare(a,label){
 const old=call(previous,'preview',a),q=call(current,'preview',a);
 if(old.error){assert.equal(q.error,old.error,label);return null;}
 assert(!q.error,label+': '+q.error);assert.deepEqual(q.board,old.board,label);assert.equal(q.palette.length,old.palette.length,label);assert.equal(new Set(q.palette).size,q.palette.length,label);assert.deepEqual(q.styleSettings,old.styleSettings);
 const o=old.palette.map(lab),v=q.palette.map(lab),floor=a.style.palette==='few'||a.style.palette==='simple'?.12:.105;
 const counts=new Uint32Array(o.length);let n=0,oldC=0,newC=0,oldWarm=0,newWarm=0,oldEdge=0,newEdge=0,edges=0;
 const warm=([L,x,y])=>L>.42&&L<.90&&Math.hypot(x,y)<.12&&Math.atan2(y,x)>.28&&Math.atan2(y,x)<1.78;
 for(let i=0;i<q.board.length;i++){const c=q.board[i];if(c<0)continue;assert.equal(q.pixels[i],q.palette[c],label);counts[c]++;n++;
  for(const j of [i%a.w<a.w-1?i+1:-1,i+a.w]){const k=q.board[j];if(j<0||j>=q.board.length||k<0||k===c)continue;edges++;oldEdge+=distance(o[c],o[k]);newEdge+=distance(v[c],v[k]);}}
 for(let i=0;i<o.length;i++){
  assert(chroma(v[i])+1e-4>=chroma(o[i]),label);assert(Math.abs(v[i][0]-o[i][0])<=.050001,label);
  for(const k of [16,8,0]){const x=q.palette[i]>>k&255,b=old.palette[i]>>k&255;assert(x>=Math.min(16,b)&&x<=Math.max(250,b),label);}
  const L=lum(q.palette[i]),I=ink(q.palette[i])==='#fff'?1:linear(5);assert((Math.max(L,I)+.05)/(Math.min(L,I)+.05)>=4.5,label+' count contrast');
  for(let j=0;j<i;j++){const d=distance(o[i],o[j]);assert(distance(v[i],v[j])+1e-7>=Math.max(Math.min(d,floor),d*.9),label+' color separation');}
  oldC+=chroma(o[i])*counts[i];newC+=chroma(v[i])*counts[i];if(warm(o[i]))oldWarm+=counts[i];if(warm(v[i]))newWarm+=counts[i];
 }
 return {gain:newC/oldC-1,oldC:oldC/n,newC:newC/n,oldWarm:oldWarm/n,newWarm:newWarm/n,oldEdge:oldEdge/Math.max(1,edges),newEdge:newEdge/Math.max(1,edges),changed:q.palette.some((c,i)=>c!==old.palette[i])};
}
function summary(rows){const sum=k=>rows.reduce((s,r)=>s+r[k],0);return {checked:rows.length,changed:rows.filter(r=>r.changed).length,meanChromaGain:sum('gain')/rows.length,meanOldWarm:sum('oldWarm')/rows.length,meanNewWarm:sum('newWarm')/rows.length,meanOldEdge:sum('oldEdge')/rows.length,meanNewEdge:sum('newEdge')/rows.length};}
test('all gallery pictures at default palette: exact prior topology and color count, guarded separation and RGB headroom',()=>{
 const rows=[],priorErrors=[];for(let i=0;i<artNames.length;i++){const a=params(i,i<archiveCount?48:artSizes[i]),r=compare(a,i+' '+artNames[i]);if(r)rows.push(r);else priorErrors.push([i,artNames[i]]);}
 const result=summary(rows);console.log('VIVID_GALLERY',JSON.stringify({...result,priorErrors,total:artNames.length}));assert(rows.length>=artNames.length*.95);assert(result.changed>=rows.length*.9);assert(result.meanChromaGain>=.10);assert(result.meanNewWarm<=result.meanOldWarm);assert(result.meanNewEdge>=result.meanOldEdge*.99);
});
test('all four palette ranges across old, native, curated, new, designed and all 12 illustrated maps; intentional styles remain unchanged',()=>{
 const rows=[];const indices=[0,1,4,13,archiveCount,archiveCount+20,archiveCount+45,archiveCount+150,curatedStart+32,curatedStart+33,curatedStart+40,curatedStart+41,newStart+32,newStart+33,newStart+40,newStart+41,designedStart,designedStart+3,designedStart+7,designedStart+10,...Array.from({length:12},(_,i)=>illustratedStart+i)];
 for(const i of indices)for(const p of ['few','simple','balanced','rich']){const a=params(i,artSizes[i],p),r=compare(a,artNames[i]+' '+p);assert(r);rows.push(r);}
 const stats=summary(rows);console.log('VIVID_RANGES',JSON.stringify(stats));assert(stats.checked===128&&stats.meanChromaGain>=.14&&stats.changed===128);
 for(const i of [0,archiveCount,curatedStart+32,designedStart,illustratedStart])for(const mode of ['soft','natural','contrast','poster']){const a=params(i,artSizes[i],'simple',mode);assert.deepEqual(call(current,'preview',a),call(previous,'preview',a),mode);}
});
test('newly generated level keeps exact previous queues, seeds, certificate, board and restore; only RGB changes',()=>{
 for(const i of [0,13,archiveCount+45,curatedStart+32,newStart+32,designedStart,illustratedStart,illustratedStart+7,illustratedStart+10]){
 const a=params(i,artSizes[i]),old=call(previous,'generate',a),l=call(current,'generate',a);assert(!old.error,old.error);assert(!l.error,l.error);assert(verify(l));const {palette,pixels,...model}=l,{palette:op,pixels:ox,...prior}=old;assert.deepEqual(model,prior,artNames[i]);const s=state(l);for(const col of l.solution){assert(legal(s).includes(col));move(s,col);}assert(won(s));assert.deepEqual(call(current,'restore',{l:old,history:old.solution.slice(0,3)}),call(previous,'restore',{l:old,history:old.solution.slice(0,3)}));}
});
