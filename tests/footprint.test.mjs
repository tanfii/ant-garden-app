import {test} from 'node:test';
import assert from 'node:assert/strict';
import {separateFootprints} from '../dist/motion.js';
const agent=(x,y,mobility=1)=>({x,y,baseX:x,baseY:y,rr:17,mobility,limit:25});
const footprint=a=>[{x:a.x,y:a.y,r:7},{x:a.x+16,y:a.y,s:12}];
test('body centers clear but carried cube intersects another body: physical correction separates them',()=>{
 const a=agent(0,0),b=agent(24,0),items=[a,b],pen=()=>Math.max(0,7-Math.hypot(Math.max(0,Math.abs(b.x-a.x-16)-6),Math.max(0,Math.abs(b.y-a.y)-6)));
 const before=pen();assert(before>1);separateFootprints(items,()=>true,footprint,()=>0);assert(pen()<before);assert(items.every(v=>Math.hypot(v.x-v.baseX,v.y-v.baseY)<=v.limit+1e-8));
});
test('fixed anchors, forbidden displacements, occupied blocks and exact coincident body cores',()=>{
 let a=agent(0,0,0),b=agent(0,0);const single=v=>[{x:v.x,y:v.y,r:7}];
 separateFootprints([a,b],()=>true,single,()=>0);assert.equal(a.x,0);assert.equal(a.y,0);assert(Math.hypot(b.x,b.y)>0);
 a=agent(0,0);b=agent(2,0);separateFootprints([a,b],()=>false,single,()=>0);assert.equal(a.x,0);assert.equal(b.x,2);
 separateFootprints([a,b],()=>true,single,v=>Math.hypot(v.x-v.baseX,v.y-v.baseY));assert.equal(a.x,0);assert.equal(b.x,2);
});
