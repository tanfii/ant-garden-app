import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {separateFootprints,antPose,routeAt,spreadAnts,stabilizeOffsets} from '../dist/motion.js';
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

test('contact near an obstacle is reduced by a legal sideways move without moving an anchor or deepening a third contact',()=>{
 const anchor=agent(0,0,0),moving=agent(6,0),third=agent(6,20,0),single=v=>[{x:v.x,y:v.y,r:7}];
 const old=Math.hypot(moving.x-anchor.x,moving.y-anchor.y),thirdOld=Math.hypot(moving.x-third.x,moving.y-third.y);
 separateFootprints([anchor,moving,third],(v,x,y)=>x<=6+1e-8,single,()=>0,0);
 assert(Math.hypot(moving.x-anchor.x,moving.y-anchor.y)>old);
 assert(Math.hypot(moving.x-third.x,moving.y-third.y)>=Math.min(14,thirdOld)-1e-8);
 assert.equal(anchor.x,0);assert.equal(anchor.y,0);assert.equal(third.y,20);
 assert(moving.x<=6+1e-8);assert(Math.hypot(moving.x-moving.baseX,moving.y-moving.baseY)<=moving.limit+1e-8);
});

const app=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8'),section=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)+a.length));
const visual=Function('antPose','routeAt','PORTAL',section('const unit=','function drawAnt(')+'return {antVisual,antFootprint,occupiedPenetration,cargoPlacement}')(antPose,routeAt,{x:.5,y:.93});
const draw=Function('antVisual','spreadAnts','separateFootprints','stabilizeOffsets','antFootprint','occupiedPenetration','level','view','motion','t','k','n','r','x','y','const items=[];'+section(' const clear=(xx,yy)=>','items.sort((a,b)=>a.y')+'return items;');
test('positive board clearance margin detects near misses without changing ordinary penetration or the target exception',()=>{
 const rgba=new Uint8ClampedArray(16);rgba[3]=255;const a={p:{i:3}},shape=[{x:14,y:5,r:3}];
 assert.equal(visual.occupiedPenetration(a,shape,rgba,2,2,0,0,10),0);
 assert.equal(visual.occupiedPenetration(a,shape,rgba,2,2,0,0,10,2),1);
 a.p.i=0;assert.equal(visual.occupiedPenetration(a,shape,rgba,2,2,0,0,10,2),0);
});
test('production renderer gives walking ants clearance on both sides of a wall, but keeps pickup and portal anchors',()=>{
 const w=48,h=48,k=16,n=780,r=17,x=6,y=6,view={data:new Uint8ClampedArray(w*h*4)};
 for(let row=8;row<28;row++)for(let col=20;col<24;col++)view.data[(row*w+col)*4+3]=255;
 const level={w,h},run=(p,t)=>draw(visual.antVisual,spreadAnts,separateFootprints,stabilizeOffsets,visual.antFootprint,visual.occupiedPenetration,level,view,{ants:[p]},t,k,n,r,x,y)[0];
 for(const xx of [x+20*k-7,x+24*k+7]){
  const p={i:0,start:0,grasp:2400,pick:2580,depart:2900,land:5600,end:5960,route:[[xx/n,.7],[xx/n,.1]],returnRoute:[[.5,.93],[xx/n,.1]]};
  const v=run(p,1000),base=visual.antVisual(p,1000,k,n,r,p.i);
  const cost=a=>visual.occupiedPenetration(a,visual.antFootprint(a,1000,k,n,r),view.data,w,h,x,y,k,r*.24);
  assert(cost(v)<cost(base),JSON.stringify({xx,old:cost(base),now:cost(v)}));assert(cost(v)<1e-6);
  assert(Math.hypot(v.x-v.baseX,v.y-v.baseY)<=v.limit+1e-6);
  for(const time of [p.grasp,p.pick,p.depart,p.land]){const a=run(p,time),b=visual.antVisual(p,time,k,n,r,p.i);assert.equal(a.x,b.x);assert.equal(a.y,b.y);const cargo=visual.cargoPlacement(p,time,a.pose,k,n,r,a.x,a.y);if(cargo)assert.equal(cargo.size,k);}
 }
});
