import {test} from 'node:test';
import assert from 'node:assert/strict';
import {artNames,illustratedStart,paint} from '../dist/art.js';
import {illustratedNames,illustratedSizes} from '../dist/illustrated48.js';
import {verify,state,move,legal,won} from '../dist/core.js';
let response;globalThis.self={postMessage:r=>response=r};await import('../dist/worker.js');
function call(kind,args){self.onmessage({data:{id:1,kind,args}});assert(!response.error,response.error);return response.result;}
test('six illustrated 48-cell maps retain palette identity, requested capacity, wins and witnessed strategic losses',()=>{
 assert.equal(illustratedNames.length,12);assert(illustratedSizes.every(n=>n===48));assert.equal(artNames.length,illustratedStart+12);
 for(let i=0;i<6;i++){
  let data;const c={dataset:{},getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:x=>data=x.data})};paint(c,illustratedStart+i);assert.equal(c.width,48);assert.equal(c.dataset.curated,'illustrated48');assert.equal(c.dataset.strategic,i%2===0?'1':'0');
  for(const palette of ['few','simple','balanced','rich']){
   const base={w:48,h:48,data,seed:42,pictureSeed:42,groups:10,sourceArt:true,builtIn:true,nativePrepared:true,curated:'illustrated48',style:{mode:'game',contour:'medium',steps:'standard',clarity:'high',palette}};
   const q=call('preview',base);for(let j=0;j<q.board.length;j++){assert.equal(q.board[j]<0,data[4*j+3]<90);if(q.board[j]>=0)assert.equal(q.pixels[j],q.palette[q.board[j]]);}
   if(palette==='simple')assert(q.palette.length>=7&&q.palette.length<=10);
   for(const [difficulty,groups,columns,slots,batch] of [['easy',6,3,7,72],['normal',10,4,5,52],['hard',14,5,3,40]]){
    const strategic=i%2===0&&difficulty!=='easy',l=call('generate',{...base,groups,columns,slots,batch,difficulty,strategic});assert.equal(l.slots,slots);assert(verify(l));assert.deepEqual(l.board,q.board);assert.deepEqual(l.palette,q.palette);assert.deepEqual(l.pixels,q.pixels);
    const s=state(l);for(const col of l.solution){assert(legal(s).includes(col));move(s,col);}assert(won(s));
    if(strategic){assert(l.strategic&&l.losingSequence);const s=state(l);for(const col of l.losingSequence){assert(legal(s).includes(col));move(s,col);}assert(!won(s)&&!legal(s).length&&s.left>0);}
   }
  }
 }
});

test('fewer steps remains within selected range instead of rejecting an otherwise playable illustration',()=>{
 for(let i=0;i<6;i++){let data;const c={dataset:{},getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:x=>data=x.data})};paint(c,illustratedStart+i);const q=call('preview',{w:48,h:48,data,seed:42,groups:10,style:{palette:'few',mode:'game',steps:'less',clarity:'high',contour:'medium'},sourceArt:true,builtIn:true,nativePrepared:true,curated:'illustrated48'});assert(q.palette.length>=3&&q.palette.length<=6);const counts=new Uint32Array(q.palette.length);let n=0;for(const v of q.board)if(v>=0){counts[v]++;n++;}assert(Math.max(...counts)/n<=.5);}
});

test('second packet: three new native 48-cell maps, all palettes, exact preview and actual solution/loss witnesses',()=>{
 const names=['Ягодная тарталетка','Шоколадный эклер','Пышные пионы'],counts=[1434,1319,1525];
 assert.deepEqual(artNames.slice(illustratedStart+9,illustratedStart+12),names);
 for(let i=0;i<3;i++){
  let data;const c={dataset:{},getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:x=>data=x.data})};
  paint(c,illustratedStart+9+i);assert.equal(c.width,48);assert.equal(c.height,48);assert.equal(c.dataset.strategic,i===1?'1':'0');
  assert.equal(Array.from({length:2304},(_,j)=>data[j*4+3]>0).filter(Boolean).length,counts[i]);
  for(const [palette,min,max] of [['few',3,6],['simple',7,10],['balanced',10,12],['rich',13,15]]){
   const base={w:48,h:48,data,seed:42,pictureSeed:42,groups:10,sourceArt:true,builtIn:true,nativePrepared:true,curated:'illustrated48',style:{mode:'game',contour:'medium',steps:'standard',clarity:'high',palette}};
   const q=call('preview',base),frequency=new Uint32Array(q.palette.length);
   for(let j=0;j<q.board.length;j++){assert.equal(q.board[j]<0,data[4*j+3]<90);if(q.board[j]>=0){assert.equal(q.pixels[j],q.palette[q.board[j]]);frequency[q.board[j]]++;}}
   assert(q.palette.length>=min&&q.palette.length<=max,names[i]+' '+palette+': '+q.palette.length);assert(Math.max(...frequency)/counts[i]<=.5);
   for(const [difficulty,groups,columns,slots,batch] of [['easy',6,3,7,72],['normal',10,4,5,52],['hard',14,5,3,40]]){
    const strategic=i===1&&difficulty!=='easy',l=call('generate',{...base,groups,columns,slots,batch,difficulty,strategic});assert.equal(l.slots,slots);assert(verify(l));assert.deepEqual(l.board,q.board);assert.deepEqual(l.palette,q.palette);assert.deepEqual(l.pixels,q.pixels);
    const s=state(l);for(const col of l.solution){assert(legal(s).includes(col));move(s,col);}assert(won(s));
    if(strategic)assert(l.strategic&&l.losingSequence,names[i]+' '+palette+' '+difficulty+' missing strategic witness');
    if(l.strategic){assert(l.losingSequence);const loser=state(l);for(const col of l.losingSequence){assert(legal(loser).includes(col));move(loser,col);}assert(!won(loser)&&!legal(loser).length&&loser.left>0);}
   }
   console.log('SECOND_PACKET_PALETTE',names[i],palette,q.palette.length,Math.max(...frequency)/counts[i]);
  }
 }
});
