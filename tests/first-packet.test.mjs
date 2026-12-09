import {test} from 'node:test';
import assert from 'node:assert/strict';
import {artNames,latest48Start,paint} from '../dist/art.js';
import {verify,state,move,legal,won} from '../dist/core.js';
let response;globalThis.self={postMessage:r=>response=r};await import('../dist/worker.js');
function call(kind,args){self.onmessage({data:{id:1,kind,args}});assert(!response.error,response.error);return response.result;}
const names=['Клубничный шорткейк','Синнабон','Рыжий кот с зелёными глазами'];
const expectedCounts=[1353,1648,1314];
test('first packet: actual native maps, four palette ranges, exact previews, wins and witnessed strategic losses',()=>{
 assert.deepEqual(artNames.slice(latest48Start,latest48Start+3),names);
 const diagnostics=[]; // Non-default palettes may legitimately lack a witnessed loss; never label them strategic without a witness.
 for(let i=0;i<3;i++){
  let data;const c={dataset:{},getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:x=>data=x.data})};
  paint(c,latest48Start+i);assert.equal(c.width,48);assert.equal(c.height,48);assert.equal(c.dataset.strategic,i===1?'0':'1');
  assert.equal(Array.from({length:2304},(_,j)=>data[j*4+3]>0).filter(Boolean).length,expectedCounts[i]);
  for(const [palette,min,max] of [['few',3,6],['simple',7,10],['balanced',10,12],['rich',13,15]]){
   const base={w:48,h:48,data,seed:42,pictureSeed:42,groups:10,sourceArt:true,builtIn:true,nativePrepared:true,curated:'illustrated48',style:{mode:'game',contour:'medium',steps:'standard',clarity:'high',palette}};
   const q=call('preview',base);diagnostics.push([names[i],palette,q.palette.length]);console.log('PACKET_PALETTE',names[i],palette,q.palette.length);
   for(let j=0;j<q.board.length;j++){assert.equal(q.board[j]<0,data[4*j+3]<90);if(q.board[j]>=0)assert.equal(q.pixels[j],q.palette[q.board[j]]);}
   assert(q.palette.length>=min&&q.palette.length<=max,names[i]+' '+palette+': '+q.palette.length);
   for(const [difficulty,groups,columns,slots,batch] of [['easy',6,3,7,72],['normal',10,4,5,52],['hard',14,5,3,40]]){
    const strategic=i!==1&&difficulty!=='easy',l=call('generate',{...base,groups,columns,slots,batch,difficulty,strategic});assert.equal(l.slots,slots);assert(verify(l));assert.deepEqual(l.board,q.board);assert.deepEqual(l.palette,q.palette);assert.deepEqual(l.pixels,q.pixels);
    const s=state(l);for(const col of l.solution){assert(legal(s).includes(col));move(s,col);}assert(won(s));
    if(strategic&&palette==='simple')assert(l.strategic&&l.losingSequence,'default palette strategy missing');
    if(l.strategic){assert(l.losingSequence);const loser=state(l);for(const col of l.losingSequence){assert(legal(loser).includes(col));move(loser,col);}assert(!won(loser)&&!legal(loser).length&&loser.left>0);}
   }
  }
 }
 console.log('PACKET_DIAGNOSTICS',JSON.stringify(diagnostics));
});
