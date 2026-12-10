import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generate,state,move,won} from '../dist/core.js';
import {createMotion,appendMotion,advanceMotion,freeSlot,routeLength,routeAt,antPose} from '../dist/motion.js';
const app=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8'),routeSrc=app.slice(app.indexOf('function routeTo('),app.indexOf('\nfunction ',app.indexOf('function routeTo(')+10));
function createRoutes(w,h,slots){const canvas={width:100},PORTAL={x:.5,y:.93},level={w,h,slots},spawnPoint=slot=>[(slot+.5)/slots,1.3];const geometrySrc=app.slice(app.indexOf('function boardGeometry('),app.indexOf('\nfunction ',app.indexOf('function boardGeometry(')+10)),boardGeometry=Function(geometrySrc+'return boardGeometry')(),geometry=()=>boardGeometry(canvas.width,w,h);return {routeTo:Function('level','geometry','canvas','spawnPoint','PORTAL',routeSrc+'return routeTo')(level,geometry,canvas,spawnPoint,PORTAL),geometry};}
function same(a,b){assert.deepEqual(a,b);}
test('actual production route is anchored to the common hole independently of source box',()=>{const {routeTo}=createRoutes(16,16,5);for(let i=0;i<256;i++){const b=new Int16Array(256).fill(-1);b[i]=1;const a=routeTo(b,{i},0,new Map(),0),d=routeTo(b,{i},4,new Map(),0);same(a.returnRoute,d.returnRoute);same(a.returnRoute[0],[.5,.93]);same(a.returnRoute.at(-1),a.at(-1));assert(a.returnRoute.every(p=>p[1]<=.93));}});
test('actual production route uses future-ready cells only after their removal, no cargo returns to box',()=>{let pickups=0;for(let seed=1;seed<=12;seed++){const w=10,h=12,b=Int16Array.from({length:w*h},(_,i)=>(i*31+seed*13+Math.floor(i/7)*seed)%5),p=Uint32Array.from(b),l=generate(w,h,b,p,[0,1,2,3,4],seed,4,5,12),s=state(l),m=createMotion([],5,s.left),scheduled=new Map(),{routeTo,geometry}=createRoutes(w,h,5);let now=0;for(const col of l.solution){if(freeSlot(m)<0){now=Math.max(now,...m.events.map(e=>e.end),...m.transfers.map(e=>e.arrive));advanceMotion(m,now);}const selected={...s.queues[col][0]},before=s.board.slice(),out=move(s,col),n=m.ants.length;appendMotion(m,selected,out,before,now,1,0,routeTo,w,h);for(const a of m.ants)scheduled.set(a.i,a);now+=120;advanceMotion(m,now);}
const all=[...scheduled.values()],times=new Map(all.map(a=>[a.i,a.pick]));assert.equal(times.size,b.length);const g=geometry();for(const a of all){const target=a.route.at(-1);same(a.returnRoute.at(-1),target);same(a.returnRoute[0],[.5,.93]);assert(a.returnRoute.every(p=>p[1]<=.93));same([antPose(a,a.land).x,antPose(a,a.land).y],[.5,.93]);for(const [r,from,to] of [[a.route,a.start,a.grasp],[a.returnRoute,a.land,a.depart]]){const len=routeLength(r);let d=0;for(let j=1;j<r.length;j++){const v=r[j-1],z=r[j],step=Math.hypot(z[0]-v[0],z[1]-v[1]);for(let k=0;k<=8;k++){const f=k/8,xx=(v[0]+(z[0]-v[0])*f)*100,yy=(v[1]+(z[1]-v[1])*f)*100,x=Math.floor((xx-g.x)/g.k),y=Math.floor((yy-g.y)/g.k),t=from+(to-from)*(d+step*f)/len;if(x>=0&&x<w&&y>=0&&y<h&&y*w+x!==a.i)assert(times.get(y*w+x)<=t+1e-5,'occupied route '+seed+'/'+a.i+'/'+(y*w+x)+' '+t+' '+times.get(y*w+x));}d+=step;}}pickups++;}advanceMotion(m,Infinity);assert(won(s)&&m.left===0);}assert.equal(pickups,1440);});

test('actual production route heading is continuous at junctions, including duplicate vertices',()=>{
 const eps=.001,angleDiff=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
 let corners=0;
 const visualSrc=app.slice(app.indexOf('const unit='),app.indexOf('function drawAnt('));
 const {antVisual,cargoPlacement}=Function('antPose','routeAt','PORTAL',visualSrc+'return {antVisual,cargoPlacement}')(antPose,routeAt,{x:.5,y:.93});
 for(const w of [16,32,128]){
  const {routeTo,geometry}=createRoutes(w,w,5),n=780,k=geometry().k*n/100,radius=Math.max(17,Math.min(24,k*1.1));
  for(const slot of [0,2,4])for(const i of [0,w-1,w*(w-1),w*w-1,Math.floor(w/2)*w+Math.floor(w/2)]){
   const b=new Int16Array(w*w).fill(-1);b[i]=0;
   const m=createMotion([],5,1);for(let z=0;z<slot;z++)m.boxes[z]={id:100+z,n:1,color:0};
   appendMotion(m,{id:1,n:1,color:0},[{id:1,i,color:0}],b,0,1,0,routeTo,w,w);
   const p=m.ants[0];
   for(const [r,from,to] of [[p.route,p.start,p.grasp],[p.returnRoute,p.land,p.depart]]){
    const len=routeLength(r);let d=0;
    for(let j=1;j<r.length-1;j++){
     d+=Math.hypot(r[j][0]-r[j-1][0],r[j][1]-r[j-1][1]);const t=from+(to-from)*d/len;
     if(t<=Math.min(from,to)+eps||t>=Math.max(from,to)-eps)continue;
     const a=antPose(p,t-eps),b=antPose(p,t+eps);
     assert(angleDiff(a.angle,b.angle)<.01,`turn discontinuity ${w}/${slot}/${i}/${j}`);
     if(a.phase==='return'&&b.phase==='return'){
      const cargo=time=>{const v=antVisual(p,time,k,n,radius,i);return cargoPlacement(p,time,v.pose,k,n,radius,v.x,v.y);};
      const x=cargo(t-eps),y=cargo(t+eps);
      assert(Math.hypot(x.cx-y.cx,x.cy-y.cy)<.2,`cargo jump ${w}/${slot}/${i}/${j}`);
     }
     corners++;
    }
   }
  }
 }
 assert(corners>100);
});

test('cached route interpolation preserves endpoints and distance across duplicate vertices',()=>{
 const r=[[.1,.2],[.1,.2],[.4,.2],[.4,.6],[.4,.6]];
 assert(Math.abs(routeLength(r)-.7)<1e-12);
 for(let j=0;j<=700;j++){
  const d=j/1000,[x,y]=routeAt(r,j/700),a=Math.min(.4,.1+d),b=.2+Math.max(0,d-.3);
  assert(Math.hypot(x-a,y-b)<1e-12);
 }
 const last=routeAt(r,1);assert(Math.abs(last[0]-.4)<1e-12&&Math.abs(last[1]-.6)<1e-12);
 assert.deepEqual(routeAt([[.1,.2],[.1,.2]],.5),[.1,.2,0]);
});

test('three independent colors share early departures, with no replanning of started ants',()=>{
 const w=32,h=32,slots=5,{routeTo}=createRoutes(w,h,slots),m=createMotion([],slots,24),board=new Int16Array(w*h).fill(-1),positions=[];
 for(let c=0;c<3;c++){const cells=[];for(let j=0;j<8;j++){const i=4*w+3+c*10+j;board[i]=c;cells.push(i);}positions.push(cells);}
 for(let c=0;c<3;c++){const now=c*100;advanceMotion(m,now);const before=board.slice(),out=positions[c].map(i=>({i,id:c,color:c}));for(const p of out)board[p.i]=-1;
  const retained=m.ants.filter(a=>a.start<=now);appendMotion(m,{id:c,color:c,n:8},out,before,now,1,0,routeTo,w,h);for(const a of retained)assert(m.ants.includes(a),'started trajectory was replaced');
 }
 const first=Math.min(...m.ants.filter(a=>a.id===0).map(a=>a.pick));
 const counts=[0,1,2].map(c=>m.ants.filter(a=>a.id===c&&a.start<first).length);
 assert(counts.every(n=>n>=2),JSON.stringify(counts));assert.equal(new Set(m.events.map(a=>a.i)).size,24);
 const d=advanceMotion(m,Infinity);assert.equal(d.picked.length,24);assert.equal(d.returned.length,24);assert.equal(m.left,0);
});

test('one 48-grid container skips blocked interior goals, launches exterior ants concurrently, and conserves exact deliveries',()=>{
 const w=48,h=48,slots=5,{routeTo}=createRoutes(w,h,slots),m=createMotion([],slots,12),board=new Int16Array(w*h).fill(-1);
 // A 3x3 patch with an interior target, plus three independent cells.
 const cells=[];for(let y=16;y<19;y++)for(let x=16;x<19;x++){const i=y*w+x;board[i]=0;cells.push(i);}
 const independent=[5*w+5,7*w+30,30*w+40];for(const i of independent)board[i]=0;
 const order=[17*w+17,...cells.filter(i=>i!==17*w+17),...independent],out=order.map(i=>({i,id:7,color:0}));
 appendMotion(m,{id:7,color:0,n:12},out,board,0,1,0,routeTo,w,h);
 assert.equal(m.events.length,12);assert.equal(new Set(m.events.map(a=>a.i)).size,12);
 const first=Math.min(...m.events.map(a=>a.pick)),early=m.events.filter(a=>a.start<first);assert(early.length>=3,JSON.stringify(early.map(a=>a.i)));
 assert(m.events.find(a=>a.i===17*w+17).pick>first);
 for(const t of m.ants.flatMap(a=>[a.start,a.depart])){const active=m.ants.filter(a=>a.start<=t&&t<a.end);assert(active.filter(a=>a.depart>t).length<=8);assert(active.filter(a=>a.depart>t&&a.id===7).length<=6);assert(active.filter(a=>a.depart<=t).length<=8);}
 const d=advanceMotion(m,Infinity);assert.equal(d.picked.length,12);assert.equal(d.returned.length,12);assert.equal(m.left,0);assert(d.done);
});
test('one physical exit, independent same-color boxes, and a reused slot keep exact counts',()=>{
 const w=48,h=48,slots=2,{routeTo}=createRoutes(w,h,slots),m=createMotion([],slots,8),board=new Int16Array(w*h).fill(-1);
 const first=[3*w+3,4*w+3,5*w+3,6*w+3],second=[4*w+38,5*w+38,6*w+38,7*w+38];for(const i of [...first,...second])board[i]=1;
 appendMotion(m,{id:1,color:1,n:4},first.map(i=>({i,id:1,color:1})),board,0,1,0,routeTo,w,h);
 const retained=m.ants[0];advanceMotion(m,retained.start);
 appendMotion(m,{id:2,color:1,n:4},second.map(i=>({i,id:2,color:1})),board,retained.start+20,1,0,routeTo,w,h);
 assert(m.ants.includes(retained));assert(m.ants.some(p=>m.ants.filter(a=>a.start<=p.start&&a.grasp>p.start&&a.color===1).length>=3));
 const d=advanceMotion(m,Infinity);assert.equal(d.returned.length,8);assert.equal(m.left,0);assert(m.boxes.every(b=>b===null));
});

test('actual 48-grid continuous same-color and multi-color stream, exact per-color departures and delivery',()=>{
 for(const parts of [1,3])for(const speed of [.35,1,4]){
  const w=48,h=48,slots=5,{routeTo}=createRoutes(w,h,slots),m=createMotion([],slots,40*parts),board=new Int16Array(w*h).fill(-1),cells=[];
  for(let c=0;c<parts;c++){const a=[];for(let j=0;j<40;j++){const i=(3+Math.floor(j/10)*3)*w+2+c*14+j%10;board[i]=c;a.push(i);}cells.push(a);}
  for(let c=0;c<parts;c++){const now=100*c/speed;advanceMotion(m,now);const b=board.slice(),out=cells[c].map(i=>({i,id:c,color:c}));for(const p of out)board[p.i]=-1;appendMotion(m,{id:c,color:c,n:40},out,b,now,speed,0,routeTo,w,h);}
  const starts=m.ants.map(a=>a.start).sort((a,b)=>a-b),first=Math.min(...m.ants.map(a=>a.pick));
  assert(starts.slice(1).every((x,i)=>(x-starts[i])*speed<=2000),'artificial wave gap');
  for(let c=0;c<parts;c++)assert(m.ants.filter(a=>a.id===c&&a.start<first).length>=2);
  const started=new Int32Array(parts),picked=new Int32Array(parts),returned=new Int32Array(parts),ids=new Set();
  for(const t of [...new Set(m.events.flatMap(e=>[e.start,e.pick,e.end]))].sort((a,b)=>a-b)){
   const d=advanceMotion(m,t);for(const p of d.started)started[p.color]++;for(const p of d.picked){assert.equal(Math.floor((p.i%w-2)/14),p.color);assert(!ids.has(p.i));ids.add(p.i);picked[p.color]++;}for(const p of d.returned)returned[p.color]++;
   for(let c=0;c<parts;c++){const inside=m.boxes.filter(b=>b?.color===c).reduce((s,b)=>s+b.n,0);assert.equal(inside+started[c],40);assert(picked[c]<=started[c]&&returned[c]<=picked[c]);}
  }
  assert.equal(ids.size,40*parts);assert.equal(m.left,0);assert([...returned].every(n=>n===40));assert(!m.events.length);
 }
});

test('lateral entry and lower loaded approach use distinct exterior tracks without changing common hole',()=>{
 for(const [w,h] of [[16,16],[32,32],[48,48],[128,128],[10,12],[48,24]]){
  const {routeTo,geometry}=createRoutes(w,h,5),g=geometry();
  assert(g.y+g.k*h<81.5);
  for(const slot of [0,2,4])for(const i of [0,Math.floor(w*h/2),w*h-1]){
   const b=new Int16Array(w*h).fill(-1);b[i]=0;const route=routeTo(b,{i},slot,new Map(),0);
   const gate=slot<2?.23:.77;assert.deepEqual(route[2],[gate,.98]);assert.deepEqual(route[3],[gate,.815]);
   assert.deepEqual(route.returnRoute[0],[.5,.93]);assert.equal(route.returnRoute[2][1],.87);
   assert.deepEqual(route.at(-1),route.returnRoute.at(-1));
  }
 }
});

test('open field actually contains diagonal steps; both side cells must be free and ready',()=>{
 const w=16,h=16,{routeTo,geometry}=createRoutes(w,h,5),g=geometry();
 const center=5*w+13,b=new Int16Array(w*h).fill(-1);b[center]=1;
 const r=routeTo(b,{i:center},0,new Map(),0);
 const index=([x,y])=>[Math.floor((x*100-g.x)/g.k),Math.floor((y*100-g.y)/g.k)];
 function check(route,board,ready,cutoff){
  let count=0;
  for(let j=1;j<route.length;j++){
   const [x,y]=index(route[j-1]),[xx,yy]=index(route[j]);
   if(x<0||x>=w||y<0||y>=h||xx<0||xx>=w||yy<0||yy>=h||Math.abs(x-xx)!==1||Math.abs(y-yy)!==1)continue;
   count++;for(const k of [y*w+xx,yy*w+x]){assert.equal(board[k],-1);assert((ready.get(k)||0)<=cutoff);}
  }return count;
 }
 assert(check(r,b,new Map(),0)>0,'outbound lacks diagonal');assert(check(r.returnRoute,b,new Map(),0)>0,'return lacks diagonal');
 for(let i=0;i<30;i++){const board=b.slice(),ready=new Map();for(let j=0;j<w*h;j++)if(j!==center&&((j*37+i*19)%23)<5)board[j]=1;else if(j!==center&&(j+i)%7===0)ready.set(j,100);
  try{const r=routeTo(board,{i:center},0,ready,100);check(r,board,ready,100);check(r.returnRoute,board,ready,100);}catch(e){if(!String(e).includes('No exterior route'))throw e;}
 }
});

test('cargo stays full size until landing, then sinks into the hole with continuous position',()=>{
 const visualSrc=app.slice(app.indexOf('const unit='),app.indexOf('function drawAnt('));
 const {antVisual,cargoPlacement}=Function('antPose','routeAt','PORTAL',visualSrc+'return {antVisual,cargoPlacement}')(antPose,routeAt,{x:.5,y:.93});
 for(const w of [32,48,128]){
  const {routeTo,geometry}=createRoutes(w,w,5),n=780,k=geometry().k*n/100,r=Math.max(17,Math.min(24,k*1.1)),b=new Int16Array(w*w).fill(-1),i=Math.floor(w/2)*w+Math.floor(w/2);
  b[i]=0;const m=createMotion([],5,1);appendMotion(m,{id:1,color:0,n:1},[{id:1,color:0,i}],b,0,1,0,routeTo,w,w);
  const p=m.ants[0],cargo=t=>{const v=antVisual(p,t,k,n,r,i);return cargoPlacement(p,t,v.pose,k,n,r,v.x,v.y);};
  for(const t of [p.pick,p.depart,(p.depart+p.land)/2,p.land-.001,p.land]){const c=cargo(t);assert.equal(c.size,k);assert.equal(c.alpha,1);}
  const x=cargo(p.land-.001),y=cargo(p.land);
  assert(Math.hypot(x.cx-y.cx,x.cy-y.cy)<.01);assert.equal(y.cx,n*.5);assert.equal(y.cy,n*.93);
  const half=cargo((p.land+p.end)/2),last=cargo(p.end-.001);
  assert(Math.abs(half.size-k/2)<1e-6);assert(Math.abs(half.alpha-.5)<1e-6);assert(last.size<k*.001);assert(last.alpha<.001);
  advanceMotion(m,Infinity);assert.equal(m.left,0);
 }
});
