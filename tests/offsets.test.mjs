import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stabilizeOffsets} from '../dist/motion.js';
const agent=(i,x,y=0,mobility=1)=>({p:{i},x,y,baseX:0,baseY:0,limit:40,mobility});
const circle=a=>[{x:a.x,y:a.y,r:4}],free=()=>true,zero=()=>0;
test('temporal correction prefers previous feasible offset with bounded travel',()=>{
 const memory={},a=agent(1,0);stabilizeOffsets(memory,[a],10,free,circle,zero,90,'a');
 a.x=20;stabilizeOffsets(memory,[a],10+1000/30,free,circle,zero,90,'a');assert(Math.abs(a.x-3)<1e-8);
 a.x=20;stabilizeOffsets(memory,[a],10+2000/30,free,circle,zero,90,'a');assert(Math.abs(a.x-6)<1e-8);
});
test('never deepen existing contacts, enter an occupied block, exceed mobility or move a fixed anchor',()=>{
 const memory={},a=agent(1,0),b=agent(2,30,0,0);
 stabilizeOffsets(memory,[a,b],0,free,circle,zero,90,'a');
 a.x=30;b.x=0;stabilizeOffsets(memory,[a,b],1000/30,free,circle,zero,90,'a');
 assert(a.x>=8-1e-6);assert.equal(b.x,0);
 const m={};a.x=0;stabilizeOffsets(m,[a],0,free,circle,zero,90,'a');
 a.x=30;stabilizeOffsets(m,[a],1000/30,free,circle,v=>Math.max(0,30-v.x),90,'a');assert.equal(a.x,30);
 const m2={};a.x=20;stabilizeOffsets(m2,[a],0,free,circle,zero,90,'a');a.x=0;a.limit=1;stabilizeOffsets(m2,[a],1000/30,free,circle,zero,90,'a');assert.equal(a.x,0);
 const m3={};a.x=0;a.limit=40;stabilizeOffsets(m3,[a],0,free,circle,zero,90,'a');a.x=30;stabilizeOffsets(m3,[a],1000/30,()=>false,circle,zero,90,'a');assert.equal(a.x,30);
});
test('no stale correction on changed board geometry, long suspension, reverse clock or reused level',()=>{
 for(const [t,revision] of [[200,'a'],[20,'b'],[-1,'a'],[0,'a']]){
  const memory={},a=agent(1,0);stabilizeOffsets(memory,[a],0,free,circle,zero,90,'a');a.x=30;stabilizeOffsets(memory,[a],t,free,circle,zero,90,revision);assert.equal(a.x,30);
 }
 const memory={},a=agent(1,0);stabilizeOffsets(memory,[a],0,free,circle,zero,90,'a');stabilizeOffsets(memory,[],20,free,circle,zero,90,'a');assert.equal(memory.offsets.size,0);
});
