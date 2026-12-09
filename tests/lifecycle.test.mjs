import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createMotion,appendMotion,advanceMotion,routeLength} from '../dist/motion.js';
const app=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
test('pause freezes virtual clock, resumes without hidden elapsed time and survives repeated events',()=>{
 const code=app.slice(app.indexOf('let clockReal='),app.indexOf('function speedLabel'));
 let now=100;const f=Function('performance','document','cancelAnimationFrame','startFrames','let speed=1,motion={};let anim=1,queueMoves=new Set(),ghosts=new Map();'+code+';return {motionNow,pauseMotion,resumeMotion,set:t=>motionTime=t};')({now:()=>now},{hidden:false},()=>{},()=>{});
 now=400;f.set(350);f.pauseMotion();now=50000;f.pauseMotion();assert.equal(f.motionNow(),350);f.resumeMotion();assert.equal(f.motionNow(),350);now+=200;assert.equal(f.motionNow(),550);
});
test('equal linear outbound speed across lengths, independent fixed headway',()=>{
 for(const len of [.1,.7,1.8]){
  const m=createMotion([],5,2),route=()=>[[0,0],[len,0]];
  appendMotion(m,{id:1,color:2,n:2},[{i:0,id:1,color:2},{i:1,id:1,color:2}],new Int16Array(2),0,1,0,route);
  for(const a of m.ants)assert(Math.abs((a.grasp-a.start)/routeLength(a.route)-4250)<1e-6);
  assert(m.events[1].start-m.events[0].start>=279.999);
  advanceMotion(m,Infinity);assert.equal(m.left,0);
 }
});
