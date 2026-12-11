// Presentation timeline, independent of the deterministic puzzle engine.
export function createMotion(active,slots,left){const boxes=Array(slots).fill(null);active.forEach((b,i)=>boxes[i]={...b});return {boxes,events:[],ants:[],transfers:[],left,ready:new Map()};}
export function freeSlot(m){return m.boxes.findIndex(b=>b===null);}
// Routes are immutable after construction. Share cumulative lengths and headings
// between planning and rendering; WeakMap releases data with the route.
const routeMetrics=new WeakMap();
function metricsFor(route){
 let cached=routeMetrics.get(route);if(cached)return cached;
 const segments=[];let total=0;
 for(let i=1;i<route.length;i++){
  const a=route[i-1],b=route[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!len)continue;
  segments.push({a,b,len,from:total,to:total+len,heading:Math.atan2(b[1]-a[1],b[0]-a[0])});total+=len;
 }
 cached={segments,total};routeMetrics.set(route,cached);return cached;
}
export function routeLength(route){return metricsFor(route).total;}
function angleBlend(a,b,u){u=u*u*(3-2*u);return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*u;}
export function routeAt(route,f){
 const {segments,total}=metricsFor(route);if(!segments.length)return [route[0][0],route[0][1],0];
 const d=Math.max(0,Math.min(1,f))*total;let lo=0,hi=segments.length-1;
 while(lo<hi){const mid=(lo+hi)>>1;if(d<=segments[mid].to+1e-12)hi=mid;else lo=mid+1;}
 const {a,b,len,from,heading}=segments[lo],u=Math.max(0,Math.min(1,(d-from)/len)),along=u*len;
 let angle=heading;
 if(along<Math.min(.03,len*.45)&&lo){
  const prev=segments[lo-1],radius=Math.min(.03,len*.45,prev.len*.45);
  if(along<radius)angle=angleBlend(prev.heading,heading,.5+.5*along/radius);
 }else if(len-along<Math.min(.03,len*.45)&&lo+1<segments.length){
  const after=segments[lo+1],radius=Math.min(.03,len*.45,after.len*.45);
  if(len-along<radius)angle=angleBlend(heading,after.heading,.5-.5*(len-along)/radius);
 }
 return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,angle];
}
// Earliest exterior access time for each cell, including future removals. A min-heap
// propagates only improving labels; a newly removed cell extends the same flood.
// Occupied cells receive a label but cannot propagate until their own pickup.
export function exposureMap(board,w,h,ready,now){const n=w*h,times=new Float64Array(n).fill(Infinity),heap=[];
 function push(i,t){let j=heap.length;const entry=[i,t];heap.push(entry);while(j){const p=(j-1)>>1;if(heap[p][1]<=t)break;heap[j]=heap[p];j=p;}heap[j]=entry;}
 function pop(){const a=heap[0],last=heap.pop();if(heap.length){let j=0;while(j*2+1<heap.length){let k=j*2+1;if(k+1<heap.length&&heap[k+1][1]<heap[k][1])k++;if(heap[k][1]>=last[1])break;heap[j]=heap[k];j=k;}heap[j]=last;}return a;}
 function relax(i,t){if(t>=times[i])return;times[i]=t;if(board[i]<0)push(i,Math.max(t,ready.get(i)||now));}
 function drain(){while(heap.length){const [i,t]=pop();if(t!==Math.max(times[i],ready.get(i)||now))continue;if(i%w)relax(i-1,t);if(i%w<w-1)relax(i+1,t);if(i>=w)relax(i-w,t);if(i<n-w)relax(i+w,t);}}
 for(let x=0;x<w;x++){relax(x,now);relax((h-1)*w+x,now);}for(let y=0;y<h;y++){relax(y*w,now);relax(y*w+w-1,now);}drain();
 return {times,removed(i,pick){if(!Number.isFinite(times[i])||pick<times[i])throw Error('Pickup before access');board[i]=-1;ready.set(i,pick);push(i,Math.max(times[i],pick));drain();}};
}
// Rolling phase budgets and reserved entry capacity, not waves by color.
// Regular deliveries leave a merge window at the shared hole for new boxes.
export const OUT_LIMIT=8,RETURN_LIMIT=8,OUT_SOURCE_LIMIT=6,TRAFFIC_LIMIT=OUT_LIMIT+RETURN_LIMIT;
// Pace physical departures against route duration and existing phase capacity.
function trafficPlan(events,p,start,offset,w,speed){
 const gap=140/speed,landingGap=520/speed,grabGap=850/speed,eps=.000001;
 function blocked(from,to,intervals,limit){const overlaps=intervals.filter(a=>a[1]>from+eps&&a[0]<to-eps);if(overlaps.length<limit)return -Infinity;const cuts=[from,...overlaps.filter(a=>a[0]>from).map(a=>a[0])].sort((a,b)=>a-b);for(const t of cuts){const active=overlaps.filter(a=>a[0]<=t+eps&&a[1]>t+eps);if(active.length>=limit)return Math.min(...active.map(a=>a[1]));}return -Infinity;}
 const source=events.filter(a=>a.id===p.id).map(a=>[a.start,a.depart]),outgoing=events.map(a=>[a.start,a.depart]),returning=events.map(a=>[a.depart,a.end]),landings=events.slice().sort((a,b)=>a.land-b.land);
 const windows=landings.map(x=>{const d=landingGap;return [x.land-d,x.land+d];}).sort((a,b)=>a[0]-b[0]);
 function reserveLand(t){for(const [lo,hi] of windows){if(t<=lo+eps)break;if(t<hi-eps)t=hi;}return t;}
 for(;;){
  let next=start;
  for(const a of events){if(a.end<=start)continue;const headway=w?Math.max(gap,Math.min(1000/speed,offset.depart/OUT_LIMIT),a.id===p.id?offset.depart/OUT_SOURCE_LIMIT:0):gap;if(Math.abs(a.start-start)<headway-eps)next=Math.max(next,a.start+headway);
   if(w&&Math.abs(a.i%w-p.i%w)<=2&&Math.abs(Math.floor(a.i/w)-Math.floor(p.i/w))<=2&&Math.abs(a.pick-(start+offset.pick))<grabGap-eps)next=Math.max(next,a.pick+grabGap-offset.pick);
  }
  if(next>start+eps){start=next;continue;}
  const depart=start+offset.depart,land=reserveLand(start+offset.land),end=land+360/speed;
  if(land>start+offset.land+eps){start=land-offset.land;continue;}
  next=Math.max(next,blocked(start,depart,outgoing,OUT_LIMIT),blocked(start,depart,source,OUT_SOURCE_LIMIT),blocked(depart,end,returning,RETURN_LIMIT)-offset.depart);
  if(next<=start+eps)return {start,depart,land,end};
  start=next;
 }
}
// Share near-term departures among independent active boxes. Never change
// an already-started trajectory or a pickup on which it can depend.
function fairPending(m,selected,out,before,now,w,h){
 if(!out.length)return out;
 const latestProtected=Math.max(now,...m.events.filter(e=>e.started||e.start<=now).map(e=>e.pick));
 const pending=m.events.filter(e=>!e.started&&e.start>now&&e.pick>latestProtected);
 if(!pending.length||(!w||!h)&&pending.length<2)return out;
 const ids=new Set(pending.map(e=>e.i)),restored=before.slice(),ready=new Map(m.ready);
 for(const e of pending){restored[e.i]=e.color;ready.delete(e.i);}
 const queue=new Map(),add=p=>{let q=queue.get(p.id);if(!q)queue.set(p.id,q=[]);q.push(p);};
 for(const e of pending)add({i:e.i,id:e.id,color:e.color});for(const p of out)add(p);
 const virtual=restored.slice(),exposure=w&&h?exposureMap(virtual,w,h,new Map(ready),now):null,order=[];
 const parties=[...queue.keys()].sort((a,b)=>a===selected.id?-1:b===selected.id?1:0),index=new Map(parties.map(id=>[id,0]));
 while(order.length<pending.length+out.length){
  let progress=false;
  for(const id of parties){const q=queue.get(id),j=index.get(id);if(j>=q.length)continue;
   const p=q[j],t=exposure?exposure.times[p.i]:now;if(!Number.isFinite(t))continue;
   order.push(p);index.set(id,j+1);if(exposure)exposure.removed(p.i,Math.max(now,t));progress=true;
  }
  if(!progress)return out;
 }
 before.set(restored);m.ready=ready;
 m.events=m.events.filter(e=>!ids.has(e.i));m.ants=m.ants.filter(e=>!ids.has(e.i));
 return order;
}

// Each block has a visible ant. The traffic budget is rolling, not a wave barrier.
// A normalized board distance takes 4000 ms at 1x. Do not clamp travel time:
// clamps make long and short routes move at different linear speeds.
// The return has a constant 12% cargo penalty; reserve the portal before launch.
export function appendMotion(m,selected,out,before,now,speed,cap,routeTo,w,h){const slot=freeSlot(m);if(slot<0)throw Error('No visual slot');m.boxes[slot]={...selected};const arrive=now+560/speed;m.transfers.push({id:selected.id,slot,arrive});out=fairPending(m,selected,out,before,now,w,h);const counts=new Map(),starts=new Map(),picks=new Map();for(const p of out)counts.set(p.id,(counts.get(p.id)||0)+1);for(const a of m.ants)starts.set(a.id,Math.max(starts.get(a.id)??-Infinity,a.start));for(const e of m.events)picks.set(e.id,Math.max(picks.get(e.id)??-Infinity,e.pick));const positions=new Map(m.boxes.flatMap((b,i)=>b?[[b.id,i]]:[])),arrival=new Map(m.transfers.map(t=>[t.id,t.arrive]));const exposure=w&&h?exposureMap(before,w,h,m.ready,now):null;
 // The puzzle engine assigns cell identities, not the physical dispatch order.
 // Prioritize an already exposed target instead of blocking every remaining
 // worker in that party behind a future interior pickup.
 const pending=out.slice();
 // Plan a fixed-speed round trip. A busy portal shifts the launch, never
 // the velocity of an ant already walking. Try a bounded set of accessible
 // targets for the same selected source so other colors retain fair turns.
 function plan(p){
 const at=positions.get(p.id);if(at===undefined)throw Error('Missing delivery slot');
 let earliest=Math.max(now,arrival.get(p.id)||now);
 const route=routeTo(before,p,at,m.ready,earliest),total=routeLength(route),travel=total*4000/speed;
 earliest=Math.max(earliest,route.readyAt||0);
 if(route.readyTimes){let distance=0;for(let j=1;j<route.length;j++){earliest=Math.max(earliest,(route.readyTimes[j]||0)-(total?travel*distance/total:0));distance+=Math.hypot(route[j][0]-route[j-1][0],route[j][1]-route[j-1][1]);}}
 if(!exposure)earliest=Math.max(earliest,(starts.get(p.id)??-Infinity)+Math.max(280/speed,Math.min(650/speed,.078*travel/Math.max(.05,total))));
 const grab=180/speed,gap=Math.min(165,Math.max(65,4000/Math.max(1,counts.get(p.id))))/speed,firstPick=Math.max(earliest+travel+grab,exposure?0:(picks.get(p.id)??-Infinity)+gap,exposure?exposure.times[p.i]+grab+1:0),returnTravel=route.returnRoute?routeLength(route.returnRoute)*4000/speed:travel,offset={pick:travel+grab,depart:travel+grab+320/speed,land:travel+grab+320/speed+returnTravel*1.12};
 if(!Number.isFinite(firstPick))throw Error('Unreachable pickup');
 const {start,depart,land,end}=trafficPlan(m.events,p,firstPick-offset.pick,offset,w,speed);
 return {...p,slot:at,start,grasp:start+travel,pick:start+offset.pick,depart,land,end,visible:true,route,returnRoute:route.returnRoute||route};
 }
 while(pending.length){
 let j=0,owner=0,e;
 if(exposure){
 const byColor=new Map();
 for(let i=0;i<pending.length;i++){const p=pending[i],s=Math.max(now,arrival.get(p.id)||now,(starts.get(p.id)??-Infinity)+280/speed),old=byColor.get(p.color);if(!old||s<old.s||s===old.s&&p.id===selected.id)byColor.set(p.color,{i,s,targets:[]});}
 let best=Infinity,bestStart=Infinity,chosen=null;
 for(let i=0;i<pending.length;i++){const p=pending[i],q=byColor.get(p.color),t=exposure.times[p.i];if(!Number.isFinite(t))continue;const score=Math.max(t,q.s);q.targets.push({i,t,score});
  // Prefer sources whose previous scheduled departure is earlier. A distant
  // accessible cell must not give one box a monopoly on the portal.
  const priority=score+Math.max(0,q.s-now);if(priority<best||priority===best&&q.s<bestStart){best=priority;bestStart=q.s;chosen=q;}}
 if(!chosen)throw Error('Unreachable pickup');owner=chosen.i;
 for(const target of chosen.targets.sort((a,b)=>a.score-b.score||a.t-b.t).slice(0,4)){const p={...pending[target.i],id:pending[owner].id},x=plan(p);
 if(!e||x.start<e.start-1e-6||Math.abs(x.start-e.start)<1e-6&&x.land<e.land){e=x;j=target.i;}}
 if(owner!==j&&pending[owner].id!==pending[j].id){const a=pending[j],b=pending[owner];pending[j]={...a,id:b.id};pending[owner]={...b,id:a.id};}
 }else e=plan(pending[0]);
 const p=pending.splice(j,1)[0];const {route,returnRoute,...event}=e;
 m.events.push(event);m.ants.push(e);starts.set(p.id,Math.max(starts.get(p.id)??-Infinity,e.start));picks.set(p.id,Math.max(picks.get(p.id)??-Infinity,e.pick));
 if(exposure)exposure.removed(p.i,e.pick);else{m.ready.set(p.i,e.pick);before[p.i]=-1;}
 }
 return {slot,arrive};}
// A box counts ants still inside. Once an ant starts, its reservation is
// transferred to the in-flight event; delivery no longer owns a box or slot.
export function advanceMotion(m,t){const picked=[],returned=[],arrived=[],started=[];m.transfers=m.transfers.filter(a=>{if(a.arrive>t)return true;arrived.push(a);return false;});for(const e of m.events){if(!e.started&&e.start<=t){e.started=true;const b=m.boxes[e.slot];if(!b||b.id!==e.id||b.n<1)throw Error('Departure count mismatch');b.n--;started.push(e);if(!b.n)m.boxes[e.slot]=null;}if(!e.picked&&e.pick<=t){e.picked=true;m.left--;m.ready.delete(e.i);picked.push(e);}if(!e.returned&&e.end<=t){e.returned=true;returned.push(e);}}m.events=m.events.filter(e=>!e.returned);m.ants=m.ants.filter(a=>a.end>t);return {started,picked,returned,arrived,done:!m.events.length&&!m.transfers.length};}

// Outbound and return have different origins: box and central hole.
export function antPose(p,t){if(t<p.start||t>=p.end)return null;const phase=t<p.grasp?'outbound':t<p.depart?'pickup':t<p.land?'return':'deposit';const f=phase==='outbound'?(t-p.start)/(p.grasp-p.start):phase==='pickup'?1:phase==='return'?1-(t-p.depart)/(p.land-p.depart):0;const [x,y,a]=routeAt(phase==='return'||phase==='deposit'?(p.returnRoute||p.route):p.route,f),turn=phase==='pickup'?Math.max(0,Math.min(1,(t-p.pick)/(p.depart-p.pick))):phase==='outbound'?0:1;return {phase,x,y,angle:phase==='pickup'?a+Math.atan2(Math.sin(routeAt(p.returnRoute||p.route,1)[2]+Math.PI-a),Math.cos(routeAt(p.returnRoute||p.route,1)[2]+Math.PI-a))*turn:a+turn*Math.PI,cargo:t>=p.pick};}

// Local traffic separation, in screen coordinates. A spatial hash restricts
// work to nearby agents, and the caller bounds offsets to available space.
// Anchored pickup/deposit positions remain exact. No global waiting barrier.
export function spreadAnts(items,allow=()=>true){
 if(items.length<2)return items;
 const cell=Math.max(1,...items.map(a=>a.radius*2.7)),key=(x,y)=>Math.floor(x/cell)+','+Math.floor(y/cell);
 for(let pass=0;pass<4;pass++){
  const buckets=new Map();
  for(const a of items){
   const gx=Math.floor(a.x/cell),gy=Math.floor(a.y/cell);
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const near=buckets.get((gx+dx)+','+(gy+dy));if(!near)continue;
    for(const b of near){
     let vx=a.x-b.x,vy=a.y-b.y,d=Math.hypot(vx,vy),gap=(a.radius+b.radius)*1.12;
     if(d>=gap)continue;
     if(d<1e-5){const phi=(a.serial*2.399963+b.serial*.37);vx=Math.cos(phi);vy=Math.sin(phi);d=1;}else{vx/=d;vy/=d;}
     const step=Math.min((gap-d)*.55,Math.max(a.radius,b.radius)*.65);
     function shift(q,dx,dy){if(!q.mobility)return;let x=q.x+dx*q.mobility,y=q.y+dy*q.mobility;const ox=x-q.baseX,oy=y-q.baseY,length=Math.hypot(ox,oy),limit=q.limit;if(length>limit){x=q.baseX+ox*limit/length;y=q.baseY+oy*limit/length;}if(allow(q,x,y)){q.x=x;q.y=y;}}
     shift(a,vx*step,vy*step);shift(b,-vx*step,-vy*step);
    }
   }
   const k=key(a.x,a.y);let list=buckets.get(k);if(!list)buckets.set(k,list=[]);list.push(a);
  }
 }
 return items;
}

// A second local pass for actual body segments and carried squares. Unlike the
// center-radius pass it can distinguish a loaded ant from its trailing body.
// Every proposed displacement is bounded by the existing mobility envelope
// and must not increase penetration of still-present blocks.
export function separateFootprints(items,allow,geometry,boardCost,margin=1.5){
 if(items.length<2)return items;
 const bodies=items.map(v=>geometry(v)),costs=items.map(v=>boardCost(v));
 function penetration(a,b){
  const dx=a.x-b.x,dy=a.y-b.y;
  if(!a.s&&!b.s){const dist=Math.hypot(dx,dy),depth=a.r+b.r+margin-dist;return depth>0?(dist?[dx/dist,dy/dist,depth]:[1,0,depth]):null;}
  if(a.s&&b.s){const x=(a.s+b.s)/2+margin-Math.abs(dx),y=(a.s+b.s)/2+margin-Math.abs(dy);if(x<=0||y<=0)return null;return x<y?[Math.sign(dx)||1,0,x]:[0,Math.sign(dy)||1,y];}
  if(a.s){const q=penetration(b,a);return q?[-q[0],-q[1],q[2]]:null;}
  const sx=Math.max(-b.s/2,Math.min(b.s/2,dx)),sy=Math.max(-b.s/2,Math.min(b.s/2,dy)),x=dx-sx,y=dy-sy,d=Math.hypot(x,y);
  if(d){const depth=a.r+margin-d;return depth>0?[x/d,y/d,depth]:null;}
  const ex=b.s/2-Math.abs(dx),ey=b.s/2-Math.abs(dy);return ex<ey?[Math.sign(dx)||1,0,ex+a.r+margin]:[0,Math.sign(dy)||1,ey+a.r+margin];
 }
 // Resolve the actual footprint contact, not just center distance. A direct
 // repulsion can hit a block; try bounded sideways alternatives only when
 // needed, without deepening a third contact or the occupied-board cost.
 function depth(A,B){let max=0;for(const x of A)for(const y of B){const p=penetration(x,y);if(p)max=Math.max(max,p[2]);}return max;}
 function shift(i,dx,dy,other){const q=items[i];if(!q.mobility)return;const ox=q.x,oy=q.y,old=bodies[i],base=depth(old,bodies[other]);let best=base,choice=null;
  const near=items.flatMap((b,j)=>j!==i&&j!==other&&Math.hypot(q.x-b.x,q.y-b.y)<4*(q.rr+b.rr)?[[j,depth(old,bodies[j])]]:[]);
  function probe(vx,vy){let x=ox+vx,y=oy+vy,dist=Math.hypot(x-q.baseX,y-q.baseY);if(dist>q.limit){x=q.baseX+(x-q.baseX)*q.limit/dist;y=q.baseY+(y-q.baseY)*q.limit/dist;}if(!allow(q,x,y))return;q.x=x;q.y=y;const c=boardCost(q);if(c<=costs[i]+1e-6){const b=geometry(q),p=depth(b,bodies[other]);if(p<best-1e-6&&near.every(([j,prior])=>depth(b,bodies[j])<=Math.max(prior,margin)+1e-6)){best=p;choice={x,y,c,b};}}q.x=ox;q.y=oy;}
  probe(dx,dy);
  if(!choice||best>base*.65){for(const angle of [Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2]){const u=Math.cos(angle),v=Math.sin(angle);probe(dx*u-dy*v,dx*v+dy*u);}}
  if(choice){q.x=choice.x;q.y=choice.y;costs[i]=choice.c;bodies[i]=choice.b;}
 }
 for(let pass=0;pass<3;pass++)for(let i=0;i<items.length;i++)for(let j=0;j<i;j++){
  const a=items[i],b=items[j];if(Math.hypot(a.x-b.x,a.y-b.y)>4*(a.rr+b.rr))continue;let worst=null;for(const x of bodies[i])for(const y of bodies[j]){const v=penetration(x,y);if(v&&(!worst||v[2]>worst[2]))worst=v;}if(!worst||!a.mobility&&!b.mobility)continue;
  const [x,y,depth]=worst,weight=a.mobility+b.mobility,step=Math.min(depth*.8,Math.max(a.rr,b.rr)*.6);shift(i,x*step*a.mobility/weight,y*step*a.mobility/weight,j);shift(j,-x*step*b.mobility/weight,-y*step*b.mobility/weight,i);
 }
 return items;
}

// Keep a recent feasible lateral correction when the stateless solver jumps.
// This never alters the trajectory clock, pickup anchors or the game state.
// A previous offset is a preference, not permission to move through a block
// or deepen any of the sampled body/cargo contacts.
export function stabilizeOffsets(memory,items,t,allow,geometry,boardCost,rate,revision){
 const dt=t-memory.t,previous=memory.revision===revision&&dt>0&&dt<=150?memory.offsets:null;
 function penetration(a,b){const x=Math.abs(a.x-b.x),y=Math.abs(a.y-b.y);if(a.s&&b.s)return Math.min((a.s+b.s)/2-x,(a.s+b.s)/2-y);if(a.s)return penetration(b,a);if(b.s)return a.r-Math.hypot(Math.max(0,x-b.s/2),Math.max(0,y-b.s/2));return a.r+b.r-Math.hypot(x,y);}
 function overlap(a,b){let v=0;for(const x of a)for(const y of b)v=Math.max(v,penetration(x,y));return v;}
 if(previous){
  const shapes=items.map(geometry),costs=items.map(boardCost),maxStep=rate*dt/1000;
  for(let i=0;i<items.length;i++){
   const a=items[i],old=previous.get(a.p.i);if(!old||!a.mobility)continue;
   const x=a.x,y=a.y,ox=x-a.baseX,oy=y-a.baseY,dx=ox-old[0],dy=oy-old[1],distance=Math.hypot(dx,dy);
   if(distance<=maxStep)continue;
   const limits=shapes.map((b,j)=>j===i?0:overlap(shapes[i],b)),ratio=maxStep/distance;
   for(const fraction of [ratio,.5+.5*ratio,.75+.25*ratio]){
    const nx=old[0]+dx*fraction,ny=old[1]+dy*fraction;if(Math.hypot(nx,ny)>a.limit+1e-6)continue;
    if(!allow(a,a.baseX+nx,a.baseY+ny))continue;
    a.x=a.baseX+nx;a.y=a.baseY+ny;const candidate=geometry(a),cost=boardCost(a);
    if(cost<=costs[i]+1e-6&&shapes.every((b,j)=>j===i||overlap(candidate,b)<=limits[j]+1e-6)){shapes[i]=candidate;costs[i]=cost;break;}
    a.x=x;a.y=y;
   }
  }
 }
 memory.offsets=new Map(items.map(a=>[a.p.i,[a.x-a.baseX,a.y-a.baseY]]));memory.revision=revision;memory.t=t;return items;
}
