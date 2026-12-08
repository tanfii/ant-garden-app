// Actual presentation timeline and renderer position comparison. No DOM,
// screenshot or continuous-time collision proof. Baseline/candidate must
// have identical game core, worker, artwork; only presentation differs.
// node tools/offset-diagnostic.mjs dist /path/to/old/dist
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const [candidate,baseline]=process.argv.slice(2);
if(!candidate||!baseline)throw Error('Provide candidate and baseline directories');
const load=(dir,name)=>import(pathToFileURL(resolve(dir,name)).href);
const read=(dir,name)=>readFileSync(resolve(dir,name),'utf8');
for(const name of ['core.js','worker.js','illustrated48.js','designed48.js'])assert.equal(read(candidate,name),read(baseline,name),'Game data differs: '+name);
const [core,ar,oldAr]=await Promise.all(['core.js','illustrated48.js','designed48.js'].map(name=>load(candidate,name)));
let response;globalThis.self={postMessage:r=>response=r};await load(candidate,'worker.js');
const levels=[];
for(const [kind,names,draw,indices] of [['new',ar.illustratedNames,ar.drawIllustratedArt,[0,1,2,3,4,5]],['old',oldAr.designedNames,oldAr.drawDesignedArt,[0,2,4,8]]])for(const i of indices){
 let data;const c={dataset:{},getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:x=>data=x.data})};draw(c,i);
 self.onmessage({data:{id:i,kind:'generate',args:{w:48,h:48,data,seed:42,pictureSeed:42,groups:10,slots:5,columns:4,batch:52,difficulty:'normal',sourceArt:true,builtIn:true,nativePrepared:true,curated:kind==='new'?'illustrated48':'designed48',strategic:i%2===0,style:{mode:'game',contour:'medium',steps:'standard',clarity:'high',palette:'simple'}}}});
 if(response.error)throw Error(response.error);const l=response.result;assert.equal(l.slots,5);levels.push({kind,name:names[i],l});
}
async function adapter(dir){
 const m=await load(dir,'motion.js'),a=read(dir,'app.js'),section=(name,end)=>{const i=a.indexOf(name),j=a.indexOf(end,i+name.length);if(i<0||j<0)throw Error('Production section missing '+name);return a.slice(i,j);};
 const geometry=Function(section('function boardGeometry(','\nfunction ')+'return boardGeometry')(),routeSrc=section('function routeTo(','\nfunction '),PORTAL={x:.5,y:.93};
 const v=Function('antPose','routeAt','PORTAL',section('const unit=','function drawAnt(')+'return {antVisual,cargoPlacement,antFootprint,occupiedPenetration}')(m.antPose,m.routeAt,PORTAL);
 const draw=Function('antVisual','spreadAnts','separateFootprints','stabilizeOffsets','antFootprint','occupiedPenetration','level','view','motion','t','k','n','r','x','y','const items=[];'+section(' const clear=(xx,yy)=>','items.sort((a,b)=>a.y')+'return items;');
 return {m,geometry,routeSrc,PORTAL,v,draw};
}
function run(adapter,fixture){
 const {m,geometry,routeSrc,PORTAL,v,draw}=adapter,{css=390,dpr=2,hz=30,rate=1}=fixture,w=fixture.l?.w||fixture.w,h=w,slots=5,n=css*dpr,canvas={width:n,clientWidth:css},level={w,h,slots};
 const g=geometry(n,w,h),r=Math.max(8.5*dpr,Math.min(12*dpr,g.k*1.1)),spawnPoint=slot=>[(slot+.5)/slots,1.3];
 const routeTo=Function('level','geometry','canvas','spawnPoint','PORTAL',routeSrc+'return routeTo')(level,()=>g,canvas,spawnPoint,PORTAL);
 let board,pts=[];const l=fixture.l,s=l?core.state(l):null;if(l)board=l.board.slice();else{board=new Int16Array(w*h).fill(-1);for(let c=0;c<3;c++){let a=[];for(let j=0;j<8;j++){const i=Math.floor(w/2)*w+Math.floor(w*.10)+Math.floor(w*.31)*c+j;assert(i<w*h&&board[i]<0);board[i]=c;a.push(i);}pts.push(a);}}
 const view={data:new Uint8ClampedArray(w*h*4)};for(let i=0;i<board.length;i++)view.data[i*4+3]=board[i]>=0?255:0;
 const mm=m.createMotion([],slots,l?s.left:24);let t=0,next=0,picked=0,returned=0,planned=0,frames=0,boardFrames=0,depth=0,peak=0,jumps=0,maxJump=0,previous=new Map(),compute=0,activeFrames=0,maxFrame=0;
 function pen(a,b){const x=Math.abs(a.x-b.x),y=Math.abs(a.y-b.y);if(a.s&&b.s)return Math.min((a.s+b.s)/2-x,(a.s+b.s)/2-y);if(a.s)return pen(b,a);if(b.s)return a.r-Math.hypot(Math.max(0,x-b.s/2),Math.max(0,y-b.s/2));return a.r+b.r-Math.hypot(x,y);}
 const step=1000/hz*rate;
 for(;t<500000&&(next<3||mm.events.length);t+=step){
  const delta=m.advanceMotion(mm,t);for(const z of delta.picked){assert(view.data[z.i*4+3],'duplicate pickup');view.data[z.i*4+3]=0;}picked+=delta.picked.length;returned+=delta.returned.length;
  if(next<3&&m.freeSlot(mm)>=0&&t>=next*120){let selected,before,out;if(l){const col=l.solution[next];selected={...s.queues[col][0]};before=s.board.slice();out=core.move(s,col);}else{selected={id:next,color:next,n:8};before=board.slice();out=pts[next].map(i=>({i,id:next,color:next}));for(const p of out)board[p.i]=-1;}next++;planned+=out.length;m.appendMotion(mm,selected,out,before,t,1,0,routeTo,w,h);}
  const st=performance.now(),items=draw(v.antVisual,m.spreadAnts,m.separateFootprints,m.stabilizeOffsets,v.antFootprint,v.occupiedPenetration,level,view,mm,t,g.k,n,r,g.x,g.y),ms=performance.now()-st;compute+=ms;maxFrame=Math.max(maxFrame,ms);activeFrames+=!!items.length;
  const nextPos=new Map();for(const a of items){const old=previous.get(a.p.i);if(old){const jump=Math.hypot(a.x-a.baseX-old[0],a.y-a.baseY-old[1]);maxJump=Math.max(maxJump,jump);if(jump>6*dpr/2*step/(1000/30))jumps++;}nextPos.set(a.p.i,[a.x-a.baseX,a.y-a.baseY]);}previous=nextPos;
  const aa=items.map(a=>v.antFootprint(a,t,g.k,n,r));peak=Math.max(peak,aa.length);let b=0,z=0;
  for(let i=0;i<aa.length;i++){z=Math.max(z,v.occupiedPenetration(items[i],aa[i],view.data,w,h,g.x,g.y,g.k));for(let j=0;j<i;j++)for(const x of aa[i])for(const y of aa[j])b=Math.max(b,pen(x,y));}
  frames+=Number(b>dpr/2);depth=Math.max(depth,b);boardFrames+=Number(z>dpr/2);
 }
 assert.equal(picked,planned);assert.equal(returned,planned);return {planned,frames,boardFrames,depth:+depth.toFixed(1),peak,end:Math.round(t),jumps,maxJump:+maxJump.toFixed(1),compute:Math.round(compute),activeFrames,maxFrame:+maxFrame.toFixed(2)};
}
const cases=[...levels,...[32,48,64].map(w=>({kind:'sparse',name:'sparse-'+w,w})),{kind:'small-dpr',name:levels[0].name,l:levels[0].l,css:320,dpr:1},{kind:'small-dpr',name:levels[2].name,l:levels[2].l,css:320,dpr:1},{kind:'60Hz',name:levels[1].name,l:levels[1].l,hz:60},{kind:'60Hz',name:levels[8].name,l:levels[8].l,hz:60},{kind:'fast',name:levels[0].name,l:levels[0].l,hz:60,rate:4}];
const [a,b]=await Promise.all([adapter(baseline),adapter(candidate)]),rows=[];
for(const fixture of cases){const old=run(a,fixture),next=run(b,fixture);assert.equal(old.planned,next.planned);assert.equal(old.end,next.end);assert(next.frames<=old.frames,fixture.name+' inter-agent overlap regression');assert(next.boardFrames<=old.boardFrames,fixture.name+' occupied overlap regression');assert(next.jumps<old.jumps,fixture.name+' no offset improvement');rows.push({kind:fixture.kind,name:fixture.name,old,next});}
console.log(JSON.stringify(rows,null,2));
