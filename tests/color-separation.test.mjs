import {test} from 'node:test';
import assert from 'node:assert/strict';
import {drawCuratedArt} from '../dist/curated-art.js';
let response;globalThis.self={postMessage:r=>response=r};await import('../dist/worker.js');
function lab(c){const f=x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;},r=f(c>>16),g=f(c>>8&255),b=f(c&255),l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];}
test('actual final RGB values are distinct by ordinary-vision floor, no color-number mode',()=>{
 for(let i=32;i<48;i++){let data;const canvas={dataset:{},getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:x=>data=x.data})};assert(drawCuratedArt(canvas,i));
 for(const palette of ['few','simple','balanced','rich'])for(const mode of ['game','soft','contrast','natural','poster']){
 self.onmessage({data:{id:i,kind:'preview',args:{w:32,h:32,data,groups:10,seed:42,style:{mode,contour:'medium',steps:'standard',clarity:'high',palette},sourceArt:true,builtIn:true,nativePrepared:true,curated:true}}});
 assert(!response.error,response.error);const q=response.result,labValues=q.palette.map(lab),min=palette==='few'?.12:palette==='simple'?.12:.105,used=new Set();
 for(let j=0;j<labValues.length;j++)for(let k=0;k<j;k++)assert(Math.hypot(...labValues[j].map((x,z)=>x-labValues[k][z]))>=min-1e-8);
 for(let j=0;j<q.board.length;j++){const v=q.board[j];assert.equal(v<0,data[j*4+3]<90);if(v>=0){used.add(v);assert.equal(q.pixels[j],q.palette[v]);}}assert.equal(used.size,q.palette.length);
 }}});
