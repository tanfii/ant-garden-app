// Numerical diagnostic of the real renderer and scheduler. Not a UI or
// continuous collision proof. Usage: node tools/lane-diagnostic.mjs dist [old-dist]
// Conservative three inscribed body circles, square cargo, >1 physical px.
// Fixed virtual 390 CSS px square, DPR 2, five slot centers. No game changes.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
async function run(dir){
 const m=await import(pathToFileURL(resolve(dir,'motion.js')).href),app=readFileSync(resolve(dir,'app.js'),'utf8');
 const section=(name,end)=>{const a=app.indexOf(name),b=app.indexOf(end,a+name.length);if(a<0||b<0)throw Error('Production source changed: '+name);return app.slice(a,b);};
 const routeSrc=section('function routeTo(','\nfunction '),visSrc=section('const unit=','function drawAnt('),drawSrc=section(' const clear=(xx,yy)=>','items.sort((a,b)=>a.y'),geometrySrc=section('function boardGeometry(','\nfunction ');
 const geometry=Function(geometrySrc+'return boardGeometry')(),v=Function('antPose','routeAt','PORTAL',visSrc+'return {antVisual,cargoPlacement,antFootprint:typeof antFootprint==='function'?antFootprint:undefined,occupiedPenetration:typeof occupiedPenetration==='function'?occupiedPenetration:undefined}')(m.antPose,m.routeAt,{x:.5,y:.93}),draw=Function('antVisual','spreadAnts','separateFootprints','stabilizeOffsets','antFootprint','occupiedPenetration','level','view','motion','t','k','n','r','x','y','const items=[];'+drawSrc+'return items;');
 const rows=[];
 for(const w of [32,48,64])for(const kind of [0,1]){
  const h=w,slots=5,n=780,canvas={width:n,clientWidth:390},PORTAL={x:.5,y:.93},level={w,h,slots},g=geometry(n,w,h),r=Math.max(17,Math.min(24,g.k*1.1)),spawnPoint=slot=>[(slot+.5)/slots,1.3];
  const routeTo=Function('level','geometry','canvas','spawnPoint','PORTAL',routeSrc+'return routeTo')(level,()=>g,canvas,spawnPoint,PORTAL),board=new Int16Array(w*h).fill(-1),count=kind===0?8:16,pts=[];
  for(let c=0;c<3;c++){const a=[];for(let j=0;j<count;j++){const i=kind===0?Math.floor(w/2)*w+Math.floor(w*.10)+Math.floor(w*.31)*c+j:(Math.floor(w*.2)+Math.floor(j/4)*3)*w+Math.floor(w*.12)+Math.floor(w*.28)*c+j%4;if(board[i]>=0)throw Error('duplicate fixture cell');board[i]=c;a.push(i);}pts.push(a);}
  const view={data:new Uint8ClampedArray(w*h*4)};for(let i=0;i<board.length;i++)view.data[i*4+3]=board[i]>=0?255:0;
  const mm=m.createMotion([],slots,3*count);for(let c=0;c<3;c++){const before=board.slice(),out=pts[c].map(i=>({i,id:c,color:c}));for(const p of out)board[p.i]=-1;m.appendMotion(mm,{id:c,color:c,n:count},out,before,c*100,1,0,routeTo,w,h);}
  const end=Math.max(...mm.events.map(e=>e.end)),starts=mm.events.map(e=>e.start).sort((a,b)=>a-b),maxGap=Math.max(...starts.slice(1).map((x,i)=>x-starts[i]));let frames=0,bf=0,cf=0,bcf=0,peak=0,depth=0,regions={},picked=0,returned=0;
  const geom=(a,t)=>{const angle=a.pose.angle+Math.PI/2,shapes=[[17,10,13],[1,6.5,7],[-13,11,11]].map(([y,rx,ry])=>{const z=y*a.rr*3.24/76;return {x:a.x-z*Math.sin(angle),y:a.y+z*Math.cos(angle),r:Math.min(rx*a.rr*1.92/48,ry*a.rr*3.24/76)};});const c=v.cargoPlacement(a.p,t,a.pose,g.k,n,r,a.x,a.y);return {a,shapes,cargo:c&&c.alpha>0?c:null};};
  const bc=(a,b)=>a.r-Math.hypot(Math.max(0,Math.abs(a.x-b.cx)-b.size/2),Math.max(0,Math.abs(a.y-b.cy)-b.size/2));
  for(let t=0;t<=end;t+=1000/60){
   const delta=m.advanceMotion(mm,t);picked+=delta.picked.length;returned+=delta.returned.length;for(const p of delta.picked)view.data[p.i*4+3]=0;const items=draw(v.antVisual,m.spreadAnts,m.separateFootprints,m.stabilizeOffsets,v.antFootprint,v.occupiedPenetration,level,view,mm,t,g.k,n,r,g.x,g.y).map(a=>geom(a,t));peak=Math.max(peak,items.length);let b=0,c=0,d=0;
   for(let i=0;i<items.length;i++)for(let j=0;j<i;j++){const A=items[i],B=items[j];let bb=0,cc=0,dd=0;for(const x of A.shapes)for(const y of B.shapes)bb=Math.max(bb,x.r+y.r-Math.hypot(x.x-y.x,x.y-y.y));if(A.cargo&&B.cargo)cc=Math.max(0,Math.min((A.cargo.size+B.cargo.size)/2-Math.abs(A.cargo.cx-B.cargo.cx),(A.cargo.size+B.cargo.size)/2-Math.abs(A.cargo.cy-B.cargo.cy)));if(B.cargo)for(const x of A.shapes)dd=Math.max(dd,bc(x,B.cargo));if(A.cargo)for(const x of B.shapes)dd=Math.max(dd,bc(x,A.cargo));b=Math.max(b,bb);c=Math.max(c,cc);d=Math.max(d,dd);if(Math.max(bb,cc,dd)>1){const y=(A.a.y+B.a.y)/2/n,reg=y>.97?'entry':y>.83?'portal':y>.79?'lower':'field';regions[reg]=(regions[reg]||0)+1;}}
   frames+=Number(Math.max(b,c,d)>1);bf+=Number(b>1);cf+=Number(c>1);bcf+=Number(d>1);depth=Math.max(depth,b,c,d);
  }
  const last=m.advanceMotion(mm,Infinity);picked+=last.picked.length;returned+=last.returned.length;if(picked!==3*count||returned!==3*count||mm.left)throw Error('lost delivery');
  rows.push({w,kind,frames,bf,cf,bcf,peak,depth:+depth.toFixed(2),regions,end:Math.round(end),maxGap:Math.round(maxGap),picked,returned});
 }
 return {dir,rows,frames:rows.reduce((s,x)=>s+x.frames,0),end:rows.reduce((s,x)=>s+x.end,0)};
}
const result=[];for(const dir of process.argv.slice(2).length?process.argv.slice(2):['dist'])result.push(await run(dir));console.log(JSON.stringify(result,null,2));
if(result[0].frames)process.exitCode=1; // not collision-free
