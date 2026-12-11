import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {state,move} from '../dist/core.js';
import {createMotion,appendMotion,advanceMotion,routeLength} from '../dist/motion.js';
import {drawIllustratedArt,illustratedNames} from '../dist/illustrated48.js';
let response;globalThis.self={postMessage:r=>response=r};await import('../dist/worker.js');
const app=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8'),section=name=>{const i=app.indexOf(name),j=app.indexOf('\nfunction ',i+name.length);return app.slice(i,j);};
const geometry=Function(section('function boardGeometry(')+'return boardGeometry')();
test('same-color stalls on actual toucan, snail and clownfish: early second departure, exact quota and immutable started events',()=>{
 for(const i of [0,3,5]){
  let data;const c={dataset:{},getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:x=>data=x.data})};drawIllustratedArt(c,i);
  self.onmessage({data:{id:i,kind:'generate',args:{w:48,h:48,data,seed:42,pictureSeed:42,groups:10,slots:5,columns:4,batch:52,difficulty:'normal',sourceArt:true,builtIn:true,nativePrepared:true,curated:'illustrated48',strategic:i%2===0,style:{mode:'game',contour:'medium',steps:'standard',clarity:'high',palette:'simple'}}}});
  assert(!response.error,response.error);const l=response.result,s=state(l),w=l.w,h=l.h,slots=l.slots,canvas={width:780,clientWidth:390},PORTAL={x:.5,y:.93},level={w,h,slots},g=geometry(780,w,h);
  const routeTo=Function('level','geometry','canvas','spawnPoint','PORTAL',section('function routeTo(')+'return routeTo')(level,()=>g,canvas,slot=>[(slot+.5)/slots,1.3],PORTAL),mm=createMotion([],slots,s.left);
  let now=0,checked=false,planned=0,returned=0;const scheduled=new Map(),deliveries=new Set();
  const advance=t=>{for(const e of advanceMotion(mm,t).returned){assert(!deliveries.has(e.i));deliveries.add(e.i);returned++;}};
  for(const col of l.solution.slice(0,5)){
   const selected={...s.queues[col][0]},before=s.board.slice(),old=mm.boxes.filter(b=>b&&b.color===selected.color).map(b=>b.id),out=move(s,col);planned+=out.length;
   const started=new Map(mm.events.filter(e=>e.started).map(e=>[e.i,JSON.stringify(e)]));
   appendMotion(mm,selected,out,before,now,1,0,routeTo,w,h);
   for(const e of mm.events){if(started.has(e.i))assert.equal(JSON.stringify(e),started.get(e.i));scheduled.set(e.i,e);}
   if(old.length&&!checked){
    const curr=mm.events.filter(e=>e.id===selected.id),prev=mm.events.filter(e=>old.includes(e.id)&&e.start>now);
    assert(curr.length);assert(Math.min(...curr.map(e=>e.start))-now<7000);assert(curr.some(e=>e.start<Math.max(...prev.map(e=>e.start))));checked=true;
   }
   now+=120;advance(now);
  }
  assert(checked);advance(Infinity);assert.equal(returned,planned);assert.equal(mm.left,s.left);
  const counts=new Map();for(const e of scheduled.values())counts.set(e.id,(counts.get(e.id)||0)+1);
  for(const b of l.queues.flat()){const remain=s.queues.flat().find(x=>x.id===b.id)?.n??s.active.find(x=>x.id===b.id)?.n??0;assert.equal(counts.get(b.id)||0,b.n-remain);}
 }
});

test('busy portal regression on every current illustrated 48-grid artwork: exact return speed and all assigned deliveries',()=>{
 for(let i=0;i<illustratedNames.length;i++){
  let data;drawIllustratedArt({dataset:{},getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:x=>data=x.data})},i);
  self.onmessage({data:{id:i,kind:'generate',args:{w:48,h:48,data,seed:42,pictureSeed:42,groups:10,slots:5,columns:4,batch:52,difficulty:'normal',sourceArt:true,builtIn:true,nativePrepared:true,curated:'illustrated48',strategic:i%2===0,style:{mode:'game',contour:'medium',steps:'standard',clarity:'high',palette:'simple'}}}});
  assert(!response.error,response.error);const l=response.result,s=state(l),w=l.w,h=l.h,slots=l.slots,canvas={width:780,clientWidth:390},PORTAL={x:.5,y:.93},g=geometry(780,w,h);
  const routeTo=Function('level','geometry','canvas','spawnPoint','PORTAL',section('function routeTo(')+'return routeTo')(l,()=>g,canvas,slot=>[(slot+.5)/slots,1.3],PORTAL),m=createMotion([],slots,s.left);
  let now=0,planned=0;const targets=new Map();
  for(const col of l.solution.slice(0,3)){const selected={...s.queues[col][0]},before=s.board.slice(),out=move(s,col);planned+=out.length;for(const p of out)targets.set(p.i,p.color);appendMotion(m,selected,out,before,now,1,0,routeTo,w,h);now+=120;advanceMotion(m,now);}
  assert.equal(m.ants.length,planned);
  for(const a of m.ants){assert.equal(targets.get(a.i),a.color);assert(Math.abs((a.grasp-a.start)/routeLength(a.route)-4000)<1e-6,illustratedNames[i]);assert(Math.abs((a.land-a.depart)/routeLength(a.returnRoute)-4480)<1e-6,illustratedNames[i]);}
  const landings=m.ants.map(a=>a.land).sort((a,b)=>a-b);assert(landings.slice(1).every((x,j)=>x-landings[j]>=519.999));
  const result=advanceMotion(m,Infinity);assert.equal(result.returned.length,planned);assert.equal(new Set(result.returned.map(a=>a.i)).size,planned);assert.equal(m.left,s.left);
 }
});
