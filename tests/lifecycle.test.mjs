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
test('pending deliveries retain counts, flags and route after JSON round trip of timeline',()=>{
 const m=createMotion([],5,8),r=()=>[[.5,1.3],[.5,.1]],out=Array.from({length:8},(_,i)=>({id:9,color:2,i}));
 appendMotion(m,{id:9,color:2,n:8},out,new Int16Array(8),0,1,0,r);
 const t=m.events[0].pick+1;advanceMotion(m,t);
 const copy=JSON.parse(JSON.stringify({...m,ready:[...m.ready]}));copy.ready=new Map(copy.ready);
 assert.equal(copy.left,m.left);assert.equal(copy.boxes[0]?.n,m.boxes[0]?.n);
 const a=advanceMotion(m,Infinity),b=advanceMotion(copy,Infinity);
 assert.deepEqual(b.picked,a.picked);assert.deepEqual(b.returned,a.returned);assert.equal(copy.left,0);assert.equal(copy.ready.size,0);
});
