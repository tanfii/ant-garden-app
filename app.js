import {state,move,legal,won} from './core.js';import {artNames,artComplexity,artSizes,archiveCount,curatedStart,newStart,designedStart,illustratedStart,latest48Start,paint,sample} from './art.js';import {createMotion,freeSlot,appendMotion,advanceMotion,routeAt,antPose,spreadAnts,separateFootprints,stabilizeOffsets} from './motion.js';
const $=id=>document.getElementById(id),hex=c=>'#'+c.toString(16).padStart(6,'0'),canvas=$('board'),ctx=canvas.getContext('2d',{alpha:true}),grid=document.createElement('canvas'),gc=grid.getContext('2d',{alpha:true});let level=null,s=null,history=[],name='',worker=null,pending=null,job=0,anim=0,motion=null,lastFrame=0,ghosts=new Map(),queueMoves=new Set(),busy=false,db=null,saved=null,speed=1,highlight=-1,hintMessage='',view=null,settings={sound:false,haptic:true,relax:false,fps:30,antSpeed:1,blockLook:"cube",style:{mode:"game",contour:"medium",steps:"standard",clarity:"high",palette:"simple"}},audio=null,metrics={maxFrame:0,moves:0,ms:0};
// All motion times are on a virtual clock; changing speed keeps in-flight progress continuous.
let stage=null,initialLevel=null,completedArt=new Set();
let clockReal=performance.now(),clockTime=clockReal,clockPaused=false,motionTime=clockTime,lastMotionSave=clockTime;
function motionNow(real=performance.now()){return clockTime+(clockPaused?0:(real-clockReal)*speed);}
function motionAnimations(){return [...queueMoves,...[...ghosts.values()].flatMap(g=>g.getAnimations?.()||[])];}
function pauseMotion(){if(clockPaused)return;clockTime=motion?motionTime:motionNow();clockReal=performance.now();clockPaused=true;if(anim)cancelAnimationFrame(anim);anim=0;for(const a of motionAnimations())if(a.playState==='running'||a.pending)a.pause();}
function resumeMotion(){if(clockPaused){clockReal=performance.now();clockPaused=false;for(const a of motionAnimations())if(a.playState==='paused')a.play();}if(motion&&!anim&&!document.hidden)startFrames();}
function motionSnapshot(){if(!motion)return null;return {time:motionTime,boxes:motion.boxes,events:motion.events,ants:motion.ants,transfers:motion.transfers,left:motion.left,ready:[...motion.ready]};}
function restoreTimeline(v){if(!v)return;const {time,ready,...rest}=v;motion={...rest,ready:new Map(ready)};clockTime=motionTime=lastMotionSave=time;clockReal=performance.now();clockPaused=document.hidden;}
function speedLabel(){return Number(speed.toFixed(2)).toLocaleString('ru-RU')+'×';}
function setSpeed(value,persist=true){const v=Math.max(.35,Math.min(4,Number(value)||1)),real=performance.now();clockTime=motionNow(real);clockReal=real;speed=v;settings.antSpeed=v;for(const a of [...queueMoves,...[...ghosts.values()].flatMap(g=>g.getAnimations?.()||[])]){if(a.updatePlaybackRate)a.updatePlaybackRate(v);else a.playbackRate=v;}$('speed').textContent=speedLabel();$('ant-speed').value=v;$('speed-value').textContent=speedLabel();if(persist)put('settings',settings);}
const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0],presets={easy:[6,3,7,72],normal:[10,4,5,52],hard:[14,5,3,40]};function notice(t=''){$('notice').textContent=t;if($('completion').open)$('completion-error').textContent=t;}function setBusy(v){busy=v;$('gallery').setAttribute('aria-busy',String(v));$('gallery-loading').hidden=!v||$('gallery').hidden;if(v)$('gallery-loading').textContent='Подготовка уровня…';document.querySelectorAll('#gallery button,#gallery select,#file').forEach(e=>e.disabled=v||e.classList.contains('picture')&&e.dataset.ready!=='1');if(!v)syncGalleryNavigation();renderUI();for(const id of ['complete-repeat','complete-home','complete-next'])$(id).disabled=v||(id==='complete-next'&&nextArt()===null);if(!v)syncCompletion();}function rpc(kind,args,transfer=[]){if(pending)return Promise.reject(Error('Вычисление уже запущено'));if(!worker){worker=new Worker('./worker.js',{type:'module'});worker.onmessage=e=>{if(pending&&e.data.id===pending.id){const p=pending;pending=null;e.data.error?p.reject(Error(e.data.error)):p.resolve(e.data.result);}};worker.onerror=e=>{const p=pending;pending=null;worker.terminate();worker=null;p?.reject(Error(e.message||'Ошибка вычисления'));};}return new Promise((resolve,reject)=>{pending={id:++job,resolve,reject};worker.postMessage({id:job,kind,args},transfer);});}function stopWorker(){if(worker)worker.terminate();worker=null;if(pending){pending.reject(Error('Вычисление остановлено'));pending=null;}}
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open('ant-garden',1);req.onupgradeneeded=()=>req.result.createObjectStore('data');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}function get(key){return new Promise((resolve,reject)=>{const r=db.transaction('data').objectStore('data').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}function put(key,value){if(!db)return;const t=db.transaction('data','readwrite');t.objectStore('data').put(value,key);t.onerror=()=>notice('Не удалось сохранить игру.');}function save(){if(!level)return;lastMotionSave=motionTime;saved={version:1,level,history:[...history],name,motion:motionSnapshot(),stage,original:initialLevel===level?null:initialLevel};put('game',saved);$('resume').hidden=false;}function showGame(){stopPreview();galleryWorker?.terminate();galleryWorker=null;document.getElementById('gallery').hidden=true;$('game').hidden=false;resize();renderUI();draw();}function showGallery(){const done=s&&!motion&&won(s),prior=stage;hideCompletion();if(done){saved=null;put('game',null);$('resume').hidden=true;}else save();finish();$('game').hidden=true;$('gallery').hidden=false;level=null;s=null;stage=null;initialLevel=null;antSprites.clear();cargoSprites.clear();history=[];view=null;rasterCache.delete(grid);grid.width=grid.height=1;canvas.width=canvas.height=1;outline=null;notice();if(prior){$('size').value=String(prior.size);$('art-filter').value=prior.filter;$('difficulty').value=prior.difficulty;filterGallery();const pos=galleryIndices.indexOf(prior.art);if(pos>=0){pageIndex=Math.floor(pos/pageSize);renderGallery();}}else renderGallery();updatePreview();maybeApplyUpdate();}function initLevel(l,n,h=[],restored=null,timeline=null,meta=null,original=null){hideCompletion();finish();antSprites.clear();cargoSprites.clear();level=l;initialLevel=original||l;stage=normalizeStage(meta,n,initialLevel);s=restored||state(l);history=[...h];$('queues').replaceChildren();name=n;highlight=-1;hintMessage='';metrics={maxFrame:0,moves:0,ms:0};grid.width=l.w;grid.height=l.h;view=gc.createImageData(l.w,l.h);restoreTimeline(timeline);refreshPixels();showGame();makeOutline();draw();save();if(motion)resumeMotion();else syncCompletion();}function refreshPixels(){if(!view)return;const d=view.data;for(let i=0;i<s.board.length;i++){const p=s.board[i]>=0?level.palette[s.board[i]]:0,j=i*4;d[j]=p>>16;d[j+1]=(p>>8)&255;d[j+2]=p&255;d[j+3]=s.board[i]>=0?255:0;}if(motion)for(const e of motion.events)if(!e.picked){const p=level.palette[e.color],j=e.i*4;d[j]=p>>16;d[j+1]=(p>>8)&255;d[j+2]=p&255;d[j+3]=255;}gc.putImageData(view,0,0);rasterCache.delete(grid);}function resize(){if(!level||$('game').hidden)return;const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2),size=Math.max(1,Math.round(rect.width*dpr));if(canvas.width!==size||canvas.height!==size){canvas.width=canvas.height=size;makeOutline();}draw();}const PORTAL={x:.5,y:.93};
const flightCanvas=document.createElement('canvas'),flightCtx=flightCanvas.getContext('2d');flightCanvas.id='flight-layer';flightCanvas.setAttribute('aria-hidden','true');$('game').append(flightCanvas);
function flightGeometry(){const board=canvas.getBoundingClientRect(),game=$('game').getBoundingClientRect(),slots=$('slots').getBoundingClientRect(),d=canvas.width/Math.max(1,board.width),w=Math.max(1,Math.round(game.width*d)),h=Math.max(1,Math.ceil((slots.bottom-board.top+4)*d));flightCanvas.style.top=(board.top-game.top)+'px';flightCanvas.style.width=game.width+'px';flightCanvas.style.height=(h/d)+'px';if(flightCanvas.width!==w||flightCanvas.height!==h){flightCanvas.width=w;flightCanvas.height=h;}flightCtx.setTransform(1,0,0,1,0,0);flightCtx.clearRect(0,0,w,h);flightCtx.translate((board.left-game.left)*d,0);return flightCtx;}
function spawnPoint(slot){const a=$('slots').children[slot]?.getBoundingClientRect(),b=canvas.getBoundingClientRect();return a&&b.width?[(a.left+a.width/2-b.left)/b.width,(a.top+a.height/2-b.top)/b.height]:[.5,1.08];}
function boardGeometry(n,w,h){const raw=Math.min(n*.85/w,n*.77/h),k=raw>=4?Math.floor(raw):raw;return {k,x:Math.round((n-k*w)/2),y:Math.round((n*.83-k*h)/2)};}
function geometry(){return boardGeometry(canvas.width,level.w,level.h);}
let outline=null;function boundaryPath(b,w,h,k,x,y){const path=new Path2D();for(let i=0;i<b.length;i++){if(b[i]<0)continue;const col=i%w,row=Math.floor(i/w),xx=x+col*k,yy=y+row*k;if(col===0||b[i-1]!==b[i]){path.moveTo(xx,yy);path.lineTo(xx,yy+k);}if(row===0||b[i-w]!==b[i]){path.moveTo(xx,yy);path.lineTo(xx+k,yy);}if(col===w-1||b[i+1]<0){path.moveTo(xx+k,yy);path.lineTo(xx+k,yy+k);}if(row===h-1||b[i+w]<0){path.moveTo(xx,yy+k);path.lineTo(xx+k,yy+k);}}return path;}
function makeOutline(){if(!level){outline=null;return;}const {k,x,y}=geometry();outline=level.styleSettings?.contour==='high'&&view?boundaryPath(Int16Array.from(level.board,(c,i)=>view.data[i*4+3]?c:-1),level.w,level.h,k,x,y):null;}
function strokeOutline(ctx,path,contour,k){if(!path||contour!=='high')return;ctx.save();ctx.globalCompositeOperation='source-atop';ctx.strokeStyle='rgba(32,26,45,.10)';ctx.lineWidth=Math.min(.65,k*.07);ctx.stroke(path);ctx.restore();}
// A reusable relief texture: neutral shading on the side faces, unchanged palette on the top face.
const cubeTile=document.createElement('canvas');cubeTile.width=cubeTile.height=32;
const cubeInk=cubeTile.getContext('2d');
function cubeFace(points,fill){cubeInk.fillStyle=fill;cubeInk.beginPath();points.forEach(([x,y],i)=>i?cubeInk.lineTo(x,y):cubeInk.moveTo(x,y));cubeInk.closePath();cubeInk.fill();}
// Same-size toy blocks, with a continuous bottom shadow on every occupied cell.
cubeFace([[26,0],[32,5],[32,32],[26,26]],'rgba(0,0,0,.24)');
cubeFace([[0,25],[26,25],[32,32],[0,32]],'rgba(0,0,0,.34)');
cubeInk.fillStyle='rgba(0,0,0,.22)';cubeInk.fillRect(0,30,32,2);cubeInk.fillRect(30,0,2,32);
cubeInk.fillStyle='rgba(255,255,255,.32)';cubeInk.fillRect(1,1,25,2);cubeInk.fillRect(1,3,2,22);
cubeInk.fillStyle='rgba(255,255,255,.12)';cubeInk.fillRect(3,3,23,2);
// Preserve the original cargo texture. Only exposed lower board edges
// have deep faces; inside the picture the seams remain thin.
// One consistent one-device-pixel seam at each cell boundary. Snap the
// boundaries instead of filtering a scaled raster texture (which made
// alternating lines disappear on fractional cell sizes).
const rasterCache=new WeakMap();
function drawCellSurface(g,source,rgba,w,h,x,y,k){
 const left=Math.round(x),top=Math.round(y),width=Math.round(x+w*k)-left,height=Math.round(y+h*k)-top;
 if(width<1||height<1)return;
 g.imageSmoothingEnabled=false;
 if(Number.isInteger(k)&&Number.isInteger(x)&&Number.isInteger(y)){g.drawImage(source,left,top,width,height);return;}
 const key=[w,h,x,y,k].join(':');let entry=rasterCache.get(source);
 if(!entry||entry.key!==key){
  const c=document.createElement('canvas');c.width=width;c.height=height;
  const cg=c.getContext('2d'),im=cg.createImageData(width,height),dst=new Uint32Array(im.data.buffer),src=new Uint32Array(rgba.buffer,rgba.byteOffset,rgba.byteLength/4),line=new Uint32Array(width);
  for(let row=0;row<h;row++){
   const fromY=Math.round(y+row*k)-top,toY=Math.round(y+(row+1)*k)-top;if(fromY===toY)continue;
   for(let col=0;col<w;col++)line.fill(src[row*w+col],Math.round(x+col*k)-left,Math.round(x+(col+1)*k)-left);
   for(let yy=fromY;yy<toY;yy++)dst.set(line,yy*width);
  }
  cg.putImageData(im,0,0);entry={key,c};rasterCache.set(source,entry);
 }
 g.drawImage(entry.c,left,top);
}
function cubeRelief(g,x,y,k,w,h,contour){
 if(settings.blockLook!=='cube'||k<2)return;
 const left=Math.round(x),top=Math.round(y),right=Math.round(x+w*k),bottom=Math.round(y+h*k),line=Math.max(1,Math.round(k*.075));
 g.save();g.globalCompositeOperation='source-atop';g.fillStyle=contour==='high'?'rgba(0,0,0,.19)':'rgba(0,0,0,.14)';
 for(let row=1;row<=h;row++)g.fillRect(left,Math.round(y+row*k)-line,right-left,line);
 g.fillStyle=contour==='high'?'rgba(0,0,0,.12)':'rgba(0,0,0,.085)';
 for(let col=1;col<=w;col++)g.fillRect(Math.round(x+col*k)-line,top,line,bottom-top);
 g.restore();
}
// Use the live alpha mask, not the original board, to expose lower faces.
function lowerFaces(g,x,y,k,w,h,rgba){
 if(settings.blockLook!=='cube'||k<2)return;const depth=Math.max(1,Math.round(k*.56)),shadow=Math.max(1,Math.round(depth*.22)),line=Math.max(1,Math.round(k*.075));
 for(let row=0;row<h;row++)for(let col=0;col<w;col++){
  const i=row*w+col,j=i*4;if(!rgba[j+3]||(row<h-1&&rgba[(i+w)*4+3]))continue;
  const rgb=rgba[j]<<16|rgba[j+1]<<8|rgba[j+2],xx=Math.round(x+col*k),yy=Math.round(y+(row+1)*k),ww=Math.round(x+(col+1)*k)-xx;
  g.fillStyle=shade(rgb,.54);g.fillRect(xx,yy,ww,depth);g.fillStyle='rgba(0,0,0,.20)';g.fillRect(xx,yy+depth-shadow,ww,shadow);g.fillStyle='rgba(0,0,0,.085)';g.fillRect(xx+ww-line,yy,line,depth);
 }
}
// One board renderer for actual play and all gallery previews. The preview
// displays the quantized game map, with exactly the same cube faces and seams.
function renderBoard(g,source,rgba,w,h,x,y,k,contour,path){
 drawCellSurface(g,source,rgba,w,h,x,y,k);
 cubeRelief(g,x,y,k,w,h,contour);if(settings.blockLook!=='cube')strokeOutline(g,path,contour,k);lowerFaces(g,x,y,k,w,h,rgba);
}
function renderPicturePreview(c,q,w,h,n=160){
 n=Math.max(n,Math.ceil(Math.max(w/.85,h/.77)));
 const tmp=document.createElement('canvas');tmp.width=w;tmp.height=h;
 const tg=tmp.getContext('2d'),im=tg.createImageData(w,h);
 for(let i=0;i<q.board.length;i++){const v=q.pixels[i];im.data.set([v>>16,v>>8&255,v&255,q.board[i]<0?0:255],4*i);}
 tg.putImageData(im,0,0);c.width=c.height=n;const g=c.getContext('2d'),{x,y,k}=boardGeometry(n,w,h),contour=q.styleSettings?.contour||'medium';
 const path=contour==='high'?boundaryPath(q.board,w,h,k,x,y):null;
 renderBoard(g,tmp,im.data,w,h,x,y,k,contour,path);tmp.width=tmp.height=1;
}
function setBlockLook(value,persist=true){settings.blockLook=value==='flat'?'flat':'cube';document.body.dataset.blockLook=settings.blockLook;$('block-look').value=settings.blockLook;if(persist)put('settings',settings);if(level)draw();else if(persist){renderGallery();updatePreview();}}
// Four cached colored ant frames per palette color and one shaded cargo tile per color. The cache is
// cleared when a new level starts; no per-ant gradients or new canvases per frame.
const antSprites=new Map();
function shade(rgb,k){return 'rgb('+[rgb>>16,(rgb>>8)&255,rgb&255].map(v=>Math.max(0,Math.min(255,Math.round(v*k+(k>1?(k-1)*65:0))))).join(',')+')';}
function antSprite(rgb,frame){const key=rgb*4+frame;if(antSprites.has(key))return antSprites.get(key);const c=document.createElement('canvas');c.width=48;c.height=76;const g=c.getContext('2d');g.translate(24,38);g.lineCap='round';g.lineJoin='round';
 // Three pairs of short articulated legs attach only to the thorax.
 g.strokeStyle=shade(rgb,.48);g.lineWidth=3.5;g.beginPath();for(let j=0;j<3;j++){const y=-1+j*4,reach=[-9,1,11][j],wave=Math.sin(frame*Math.PI/2+j*Math.PI)*3;for(const sign of [-1,1]){g.moveTo(sign*5,y);g.quadraticCurveTo(sign*10,y+reach*.28,sign*14,y+reach+wave*sign);}}g.stroke();
 // Rounded antennae grow from the head, not the abdomen.
 g.strokeStyle=shade(rgb,.72);g.lineWidth=3.2;g.beginPath();for(const sign of [-1,1]){g.moveTo(sign*5,-21);g.quadraticCurveTo(sign*7,-31,sign*12,-32);}g.stroke();
 for(const [y,rx,ry] of [[17,10,13],[1,6.5,7],[-13,11,11]]){const gr=g.createRadialGradient(-rx*.28,y-ry*.37,0,0,y,Math.max(rx,ry));gr.addColorStop(0,shade(rgb,1.35));gr.addColorStop(.52,hex(rgb));gr.addColorStop(1,shade(rgb,.54));g.fillStyle=gr;g.strokeStyle=shade(rgb,.38);g.lineWidth=1.4;g.beginPath();g.ellipse(0,y,rx,ry,0,0,Math.PI*2);g.fill();g.stroke();}
 for(const x of [-5,5]){g.fillStyle='#fffef8';g.beginPath();g.ellipse(x,-16,3.8,4.5,0,0,Math.PI*2);g.fill();g.fillStyle='#211c28';g.beginPath();g.ellipse(x,-17,2,2.7,0,0,Math.PI*2);g.fill();g.fillStyle='#fff';g.fillRect(x-1,-19,1.5,1.5);}antSprites.set(key,c);return c;}
const cargoSprites=new Map();
function cargoSprite(rgb){if(cargoSprites.has(rgb))return cargoSprites.get(rgb);const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');g.fillStyle=hex(rgb);g.fillRect(0,0,32,32);g.drawImage(cubeTile,0,0);cargoSprites.set(rgb,c);return c;}
function antRadius(k){const d=canvas.width/Math.max(1,canvas.clientWidth);return Math.max(8.5*d,Math.min(12*d,k*1.1));}
// A single entrance, shared by every party. The image is above it; no
// cargo is sent to the DOM containers. Those still account for each color.
function drawPortal(n,t){const x=PORTAL.x*n,y=PORTAL.y*n,rx=n*.065,ry=n*.037;ctx.save();ctx.fillStyle='#95836c';ctx.beginPath();ctx.ellipse(x,y+ry*.15,rx*1.13,ry*1.25,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#e7d4ad';ctx.lineWidth=n*.006;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle='#29262a';ctx.fill();ctx.stroke();ctx.fillStyle='#14131a';ctx.beginPath();ctx.ellipse(x,y+ry*.15,rx*.83,ry*.68,0,0,Math.PI*2);ctx.fill();if(motion){let hit=null;for(const p of motion.ants)if(t>=p.land&&t<p.end)hit=p;if(hit){const u=(t-hit.land)/(hit.end-hit.land),a=Math.sin(Math.PI*u);ctx.strokeStyle=hex(level.palette[hit.color]);ctx.globalAlpha=a*.85;ctx.lineWidth=n*.006;ctx.beginPath();ctx.ellipse(x,y,rx*(1+.35*u),ry*(1+.35*u),0,0,Math.PI*2);ctx.stroke();}}ctx.restore();}
const unit=v=>Math.max(0,Math.min(1,v));
function cargoPlacement(p,t,pose,k,n,r,xx,yy){const {phase,x,y,angle}=pose,homeX=PORTAL.x*n,homeY=PORTAL.y*n;if(!pose.cargo)return null;if(phase==='deposit'){const u=unit((t-p.land)/(p.end-p.land));return {cx:homeX,cy:homeY+k*.12*u,size:k*(1-u),alpha:1-u};}const z=phase==='pickup'?unit((t-p.pick)/(p.depart-p.pick)):1,e=z*z*(3-2*z),bob=phase==='return'?Math.sin(t/115)*Math.min(k*.05,r*.08):0;let cx=x*n*(1-e)+(xx+Math.cos(angle)*(r*1.05+k*.5))*e,cy=y*n*(1-e)+(yy+Math.sin(angle)*(r*1.05+k*.5)-k*.18)*e+bob;if(phase==='return'){const a=1-unit((p.land-t)/200);cx+=(homeX-cx)*a;cy+=(homeY-cy)*a;}return {cx,cy,size:k,alpha:1};}
function antVisual(p,t,k,n,r,serial){const pose=antPose(p,t);if(!pose)return null;const {phase,x,y,angle}=pose;let xx=x*n,yy=y*n;const near=phase==='outbound'?Math.max(0,1-(p.grasp-t)/240):phase==='pickup'?1:phase==='return'?Math.max(0,1-(t-p.depart)/240):0;if(near>0){const heading=routeAt(p.route,1)[2];xx-=Math.cos(heading)*r*1.35*near;yy-=Math.sin(heading)*r*1.35*near;}
 const scale=phase==='outbound'?.35+.65*unit((t-p.start)/270):phase==='return'?.45+.55*unit((p.land-t)/330):phase==='deposit'?.45*(1-unit((t-p.land)/(p.end-p.land))):1,rr=r*scale;
 const mobility=phase==='outbound'?unit((t-p.start)/350)*unit((p.grasp-t)/350):phase==='return'?unit((t-p.depart)/350)*unit((p.land-t)/420):0;return {p,pose,scale,rr,radius:rr+(pose.cargo?k*.22:0),serial,x:xx,y:yy,baseX:xx,baseY:yy,mobility,limit:r*1.7*mobility};}
// Conservative body cores match the ellipses in antSprite; cargo uses the
// actual animated square, including the pickup turn and final portal approach.
function antFootprint(a,t,k,n,r){
 const angle=a.pose.angle+Math.PI/2,shapes=[[17,10,13],[1,6.5,7],[-13,11,11]].map(([y,rx,ry])=>{const z=y*a.rr*3.24/76;return {x:a.x-z*Math.sin(angle),y:a.y+z*Math.cos(angle),r:Math.min(rx*a.rr*1.92/48,ry*a.rr*3.24/76)};});
 const c=cargoPlacement(a.p,t,a.pose,k,n,r,a.x,a.y);if(c&&c.alpha>0)shapes.push({x:c.cx,y:c.cy,s:c.size});return shapes;
}
function occupiedPenetration(a,shapes,rgba,w,h,x,y,k,margin=0){
 let max=0;
 for(const q of shapes){const radius=(q.s?q.s/2:q.r)+margin,loX=Math.max(0,Math.floor((q.x-radius-x)/k)),hiX=Math.min(w-1,Math.floor((q.x+radius-x)/k)),loY=Math.max(0,Math.floor((q.y-radius-y)/k)),hiY=Math.min(h-1,Math.floor((q.y+radius-y)/k));
  for(let row=loY;row<=hiY;row++)for(let col=loX;col<=hiX;col++){const i=row*w+col;if(i===a.p.i||!rgba[i*4+3])continue;const dx=Math.abs(q.x-x-(col+.5)*k),dy=Math.abs(q.y-y-(row+.5)*k);
   const p=q.s?Math.min((q.s+k)/2-dx,(q.s+k)/2-dy):q.r-Math.hypot(Math.max(0,dx-k/2),Math.max(0,dy-k/2));max=Math.max(max,p+margin);}
 }
 return max;
}
function drawAnt(p,t,k,n,r,g,v){const {pose,scale,rr,x:xx,y:yy}=v,{phase,x,y,angle,cargo}=pose,rgb=level.palette[p.color],frame=phase==='pickup'||phase==='deposit'?0:Math.floor(t/95)%4;
 g.save();g.translate(xx,yy);g.rotate(angle+Math.PI/2);g.fillStyle='#120f183f';g.beginPath();g.ellipse(1.6*scale,3.6*scale,rr*.68,rr*1.34,0,0,Math.PI*2);g.fill();g.imageSmoothingEnabled=true;g.drawImage(antSprite(rgb,frame),-rr*.96,-rr*1.62,rr*1.92,rr*3.24);g.restore();
 if(phase==='pickup'&&!cargo){const cx=x*n,cy=y*n,u=(t-p.grasp)/(p.pick-p.grasp),j=Math.sin(u*Math.PI*4)*Math.min(k*.18,r*.16);g.save();g.strokeStyle='#fff9ed';g.lineWidth=Math.max(1,k*.15);g.strokeRect(cx-k/2+j,cy-k/2,k,k);g.drawImage(cargoSprite(rgb),cx-k*.5+j,cy-k*.5,k,k);g.restore();}
 const load=cargoPlacement(p,t,pose,k,n,r,xx,yy);if(load){const {cx,cy,size,alpha}=load;g.save();g.globalAlpha=alpha;g.fillStyle='#1512214f';g.beginPath();g.ellipse(cx,cy+size*.35,size*.39,size*.19,0,0,Math.PI*2);g.fill();g.imageSmoothingEnabled=true;g.drawImage(cargoSprite(rgb),cx-size/2,cy-size/2,size,size);g.restore();}}
function animateQueue(rects,fresh){if(!rects)return;for(const el of fresh.querySelectorAll('[data-id]')){const from=rects.get(el.dataset.id);if(!from)continue;const to=el.getBoundingClientRect(),dy=from.top-to.top;if(Math.abs(dy)<1)continue;const a=el.animate?.([{transform:'translateY('+dy+'px)'},{transform:'translateY(0)'}],{duration:420,easing:'cubic-bezier(.2,.8,.25,1)'});if(a){a.playbackRate=speed;queueMoves.add(a);a.onfinish=a.oncancel=()=>queueMoves.delete(a);}}}
function draw(t=motionNow()){
 if(!level||$('game').hidden)return;const {k,x,y}=geometry(),n=canvas.width;ctx.clearRect(0,0,n,n);renderBoard(ctx,grid,view.data,level.w,level.h,x,y,k,level.styleSettings?.contour||'medium',outline);
 drawPortal(n,t);if(!motion){if(flightCanvas.width!==1||flightCanvas.height!==1)flightCanvas.width=flightCanvas.height=1;return;}const r=antRadius(k),g=flightGeometry(),items=[];
 const clear=(xx,yy)=>{const col=Math.floor((xx-x)/k),row=Math.floor((yy-y)/k);return col<0||row<0||col>=level.w||row>=level.h||view.data[(row*level.w+col)*4+3]===0;};
 const allow=(v,xx,yy)=>{if(xx<r*.35||xx>n-r*.35||yy<r*.25)return false;const dx=xx-v.baseX,dy=yy-v.baseY,steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(1,k*.45)));for(let j=1;j<=steps;j++)if(!clear(v.baseX+dx*j/steps,v.baseY+dy*j/steps))return false;return true;};
 for(let i=0;i<motion.ants.length;i++){const p=motion.ants[i],v=antVisual(p,t,k,n,r,p.i);if(!v)continue;
  const {angle,phase}=v.pose,side=(phase==='return'||phase==='outbound')?r*.72*v.mobility:0,dx=-Math.sin(angle)*side,dy=Math.cos(angle)*side;
  if(allow(v,v.x+dx,v.y+dy)){v.x+=dx;v.y+=dy;}
  // Give walking ants a small visual clearance from occupied cubes. Prefer
  // the existing lane, then the closest feasible sideways correction. The
  // mobility envelope fades at pickup, departure and the portal.
  if(v.mobility){
   const cost=()=>occupiedPenetration(v,antFootprint(v,t,k,n,r),view.data,level.w,level.h,x,y,k,r*.24*v.mobility);
   let best=cost(),bx=v.x,by=v.y;const originX=v.x,originY=v.y;
   if(best>1e-6)for(const factor of [0,-.36,.36,-.72,1.08,-1.08,1.44,-1.44]){
    const xx=v.baseX-Math.sin(angle)*r*factor*v.mobility,yy=v.baseY+Math.cos(angle)*r*factor*v.mobility;
    if(!allow(v,xx,yy))continue;v.x=xx;v.y=yy;const q=cost();
    if(q<best-1e-6||Math.abs(q-best)<1e-6&&Math.hypot(xx-originX,yy-originY)<Math.hypot(bx-originX,by-originY)){best=q;bx=xx;by=yy;}
   }
   v.x=bx;v.y=by;
  }
  items.push(v);
 }
 spreadAnts(items,allow);const footprint=v=>antFootprint(v,t,k,n,r),boardCost=v=>occupiedPenetration(v,footprint(v),view.data,level.w,level.h,x,y,k);separateFootprints(items,allow,footprint,boardCost,r*1.5/17);stabilizeOffsets(motion.offsetHistory||(motion.offsetHistory={}),items,t,allow,footprint,v=>occupiedPenetration(v,footprint(v),view.data,level.w,level.h,x,y,k,r*.24*v.mobility),90*r/17,[n,k,x,y].join(':'));items.sort((a,b)=>a.y-b.y||a.serial-b.serial);for(const v of items)drawAnt(v.p,t,k,n,r,g,v);
}
// Route a representative ant through accessible cells to the common entrance.
function routeTo(board,p,slot,ready,earliest){
 const w=level.w,h=level.h,W=w+2,H=h+2,N=W*H,parent=new Int32Array(N),q=new Int32Array(N),dest=(Math.floor(p.i/w)+1)*W+p.i%w+1;
 const g=geometry(),n=canvas.width,origin=spawnPoint(slot),bottom=x=>(H-1)*W+Math.min(w,Math.max(1,Math.round((x*n-g.x)/g.k+.5))),portal=bottom(PORTAL.x);
 function search(start,cutoff,bottomY){parent.fill(-1);let head=0,tail=1;q[0]=start;parent[start]=start;
  function pass(i,target=false){const x=i%W,y=Math.floor(i/W);if(target&&i===dest)return true;if(x===0||x===W-1||y===0||y===H-1)return true;const cell=(y-1)*w+x-1;return board[cell]<0&&(ready.get(cell)||0)<=cutoff;}
  function visit(i,from){if(parent[i]>=0||!pass(i,true))return;parent[i]=from;q[tail++]=i;}
  while(head<tail&&parent[dest]<0){const i=q[head++];if(i%W)visit(i-1,i);if(i%W<W-1)visit(i+1,i);if(i>=W)visit(i-W,i);if(i<N-W)visit(i+W,i);const x=i%W,y=Math.floor(i/W);for(const dx of [-1,1])for(const dy of [-1,1]){if(x+dx<0||x+dx>=W||y+dy<0||y+dy>=H)continue;const a=i+dx,b=i+dy*W,j=a+dy*W;if(pass(a)&&pass(b))visit(j,i);}}
  if(parent[dest]<0)return null;const pts=[],times=[];for(let i=dest;;i=parent[i]){const xx=i%W,yy=Math.floor(i/W);const time=j=>{const x=j%W,y=Math.floor(j/W);return j!==dest&&x>0&&x<W-1&&y>0&&y<H-1?ready.get((y-1)*w+x-1)||0:0;};const prev=parent[i],dx=i%W-prev%W,dy=Math.floor(i/W)-Math.floor(prev/W);times.push(Math.max(time(i),dx&&dy?Math.max(time(prev+dx),time(prev+dy*W)):0));pts.push([xx===0?.018:xx===W-1?.982:(g.x+(xx-.5)*g.k)/n,yy===0?.016:yy===H-1?bottomY:(g.y+(yy-.5)*g.k)/n]);if(i===start)break;}pts.reverse();times.reverse();return {pts,times};
 }
 // The lower board edge is at or above .80. Use separate exterior tracks:
 // empty ants enter through lateral gates; loaded ants converge below them.
 // Inside the board the existing accessible-cell search remains unchanged.
 const laneX=origin[0]<.5?.23:.77,outY=.815,returnY=.87;
 const entry=bottom(laneX),out=search(entry,earliest,outY)||search(entry,Infinity,outY);if(!out)throw Error('No exterior route');
 // Return uses its own BFS from the hole, never the box's entry. Any cell
 // on this route is ready no later than the last outbound dependency.
 const ret=search(portal,Math.max(earliest,...out.times),returnY);if(!ret)throw Error('No route to hole');
 const pts=out.pts;
 pts.unshift(origin,[origin[0],1.01],[laneX,.98],[laneX,outY]);pts.readyTimes=[0,0,0,0,...out.times];
 pts.returnRoute=[[PORTAL.x,PORTAL.y],[PORTAL.x,.89],...ret.pts];return pts;
}
function finish(){if(anim)cancelAnimationFrame(anim);anim=0;motion=null;for(const g of ghosts.values())g.remove();ghosts.clear();for(const a of queueMoves)a.cancel();queueMoves.clear();if(s&&view){refreshPixels();renderUI();draw();}}
function animate(out,before,selected,origin){const now=motionNow();motionTime=now;if(!motion)throw Error('Missing timeline');const {slot,arrive}=appendMotion(motion,selected,out,before,now,1,0,routeTo,level.w,level.h);renderUI();const dest=$('slots').children[slot];if(origin&&dest){dest.classList.add('arriving');const to=dest.getBoundingClientRect(),g=dest.cloneNode(true);g.classList.remove('arriving');g.classList.add('transfer-box');Object.assign(g.style,{left:to.left+'px',top:to.top+'px',width:to.width+'px',height:to.height+'px',transform:'translate('+(origin.left-to.left)+'px,'+(origin.top-to.top)+'px)'});document.body.append(g);ghosts.set(selected.id,g);const a=g.animate?.([{transform:g.style.transform},{transform:'translate(0,0)'}],{duration:arrive-now,easing:'ease-out',fill:'forwards'});if(a)a.playbackRate=speed;}
 startFrames();}
function startFrames(){if(anim||clockPaused||document.hidden)return;lastFrame=0;function frame(t){if(document.hidden){pauseMotion();save();return;}if(!motion){anim=0;return;}if(t-lastFrame>=1000/settings.fps-1){const begin=performance.now(),vt=motionNow(t),delta=advanceMotion(motion,vt);motionTime=vt;for(const a of delta.arrived){ghosts.get(a.id)?.remove();ghosts.delete(a.id);}for(const p of delta.picked)view.data[p.i*4+3]=0;if(delta.picked.length){gc.putImageData(view,0,0);rasterCache.delete(grid);if(level.styleSettings?.contour==='high')makeOutline();$('count').textContent=motion.left+' блоков';}if(delta.returned.some(p=>p.visible))deliveryFeedback(t);if(delta.arrived.length||delta.started.some(p=>!motion.boxes[p.slot]))renderUI();else for(const p of delta.started){const label=$('slots').children[p.slot]?.querySelector('b');if(label)label.textContent=motion.boxes[p.slot]?.n??0;}draw(vt);metrics.maxFrame=Math.max(metrics.maxFrame,performance.now()-begin);lastFrame=t;if(delta.done){finish();save();syncCompletion();if(!won(s)&&!legal(s).length&&settings.relax)shuffle();return;}if(vt-lastMotionSave>=2000*Math.max(.35,speed))save();}anim=requestAnimationFrame(frame);}anim=requestAnimationFrame(frame);
}
// Select readable count ink using relative sRGB luminance. Palette RGB itself
// stays identical on the board, ants, cargo and containers.
function boxInk(rgb){const linear=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4,L=.2126*linear(rgb>>16)+.7152*linear(rgb>>8&255)+.0722*linear(rgb&255);return 1.05/(L+.05)>=(L+.05)/(linear(5)+.05)?'#fff':'#050505';}
function box(b,clickable){const e=document.createElement(clickable?'button':'div');e.className='box'+(clickable?'':' next');e.dataset.color=b.color;e.dataset.id=b.id;const rgb=level.palette[b.color];e.style.setProperty('--box-color',hex(rgb));e.style.setProperty('--box-ink',boxInk(rgb));e.innerHTML='<b>'+b.n+'</b>';return e;}function renderUI(){if(!s)return;$('stage-label').textContent=stage?'Уровень '+(stage.order.indexOf(stage.art)+1)+' из '+stage.order.length:'Своя картина';$('levelName').textContent=name+(level.strategic?' · Стратегия':'');$('count').textContent=(motion?motion.left:s.left)+' блоков';const slots=$('slots'),queues=$('queues');slots.style.setProperty('--cols',s.slots);slots.replaceChildren();for(let i=0;i<s.slots;i++){const b=(motion?motion.boxes:s.active)[i],el=b?box(b,false):document.createElement('div');el.classList.remove('next');el.classList.add('slot');if(!b)el.textContent='·';if(motion&&b&&ghosts.has(b.id))el.classList.add('arriving');slots.append(el);}queues.style.setProperty('--cols',s.queues.length);const allowed=legal(s);while(queues.children.length>s.queues.length)queues.lastElementChild.remove();s.queues.forEach((q,i)=>{let col=queues.children[i];const key=q.length+':'+q.slice(0,3).map(b=>b.id).join(',');if(!col||col.dataset.key!==key){const fresh=document.createElement('div');fresh.className='column';fresh.dataset.key=key;if(q.length){const b=box(q[0],true);b.dataset.col=i;b.onclick=()=>play(i);b.setAttribute('aria-label','Очередь '+(i+1)+', '+q[0].n+' муравьёв');fresh.append(b);for(const tail of q.slice(1,3))fresh.append(box(tail,false));}else{const e=document.createElement('div');e.className='slot';e.textContent='—';fresh.append(e);}const count=document.createElement('div');count.className='queuecount';count.textContent=q.length+' партий';fresh.append(count);const rects=col?new Map([...col.querySelectorAll('[data-id]')].map(e=>[e.dataset.id,e.getBoundingClientRect()])):null;if(col)col.replaceWith(fresh);else queues.append(fresh);animateQueue(rects,fresh);col=fresh;}const b=col.querySelector('button');if(b){b.disabled=busy||(motion&&freeSlot(motion)<0)||!allowed.includes(i);b.classList.toggle('highlight',i===highlight);}});$('status').textContent=motion?'Муравьи в пути…':hintMessage|| (won(s)?'Картина разобрана!':!allowed.length?'Тупик — отмени ход или перемешай.':s.active.length?'Муравьёв в коробочках: '+s.active.reduce((n,b)=>n+b.n,0):'Выбери верхнюю партию муравьёв');$('back').disabled=busy;$('undo').disabled=busy||!!motion||!history.length;$('hint').disabled=busy||!!motion||!allowed.length;$('shuffle').disabled=busy||!!motion||!s.left;$('speed').textContent=speedLabel();}
let lastFeedback=-Infinity;
function deliveryFeedback(t){if(t-lastFeedback<95||document.hidden)return;lastFeedback=t;if(settings.haptic&&typeof navigator.vibrate==='function')try{navigator.vibrate(12);}catch{}beep(620,.022,.06);}
function beep(frequency=440,volume=.035,duration=.1){if(!settings.sound)return;try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=frequency;g.gain.setValueAtTime(volume,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration*.9);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+duration);o.onended=()=>{o.disconnect();g.disconnect();};}catch{}}function play(col){if(busy||!legal(s).includes(col)||(motion&&freeSlot(motion)<0))return;const t=performance.now(),selected={...s.queues[col][0]},origin=document.querySelector('button[data-col="'+col+'"]')?.getBoundingClientRect(),before=s.board.slice();if(!motion)motion=createMotion(s.active,s.slots,s.left);const out=move(s,col);history.push(col);highlight=-1;hintMessage='';metrics.moves++;metrics.ms+=performance.now()-t;animate(out,before,selected,origin);beep();save();}
async function task(fn){if(busy)return;setBusy(true);notice('Вычисление…');try{await fn();notice();}catch(e){notice(e.message);}finally{stopWorker();setBusy(false);maybeApplyUpdate();}}function generateFrom(source,n,meta=null,style=settings.style){stopPreview();return task(async()=>{$('gallery-loading').textContent='Готовим «'+n+'»…';const {w,h,data}=sample(source,meta?.size??Number($('size').value)),difficulty=meta?.difficulty??$('difficulty').value,[groups,columns,slots,batch]=presets[difficulty],l=await rpc('generate',{w,h,data,seed:source.dataset?.strategic==='1'&&difficulty==='normal'?42:seed(),groups,columns,slots,batch:w*h<1024?Math.min(batch,Math.max(4,Math.round(w*h/28))):batch,style,sourceArt:source.dataset?.pixelArt==='1',builtIn:source.dataset?.builtIn==='1',nativePrepared:source.dataset?.nativePrepared==='1',curated:source.dataset?.curated==='1'?true:source.dataset?.curated==='0'?false:source.dataset?.curated||false,strategic:source.dataset?.strategic==='1'&&difficulty!=='easy',pictureSeed:source.dataset?.builtIn==='1'?42:undefined,difficulty},[data.buffer]);initLevel(l,n,[],null,null,meta);});}async function shuffle(){return task(async()=>{finish();const l=await rpc('shuffle',{l:level,s,seed:seed(),batch:32});initLevel(l,name,[],null,null,stage,initialLevel);});}async function restore(record){return task(async()=>{const restored=await rpc('restore',{l:record.level,history:record.history});if(record.original)await rpc('restore',{l:record.original,history:[]});initLevel(record.level,record.name,record.history,restored,record.motion||null,record.stage,record.original);});}
canvas.addEventListener('click',e=>{if(!s||motion||busy)return;const rect=canvas.getBoundingClientRect(),g=geometry(),x=Math.floor(((e.clientX-rect.left)*canvas.width/rect.width-g.x)/g.k),y=Math.floor(((e.clientY-rect.top)*canvas.height/rect.height-g.y)/g.k);if(x<0||y<0||x>=s.w||y>=s.h)return;const c=s.board[y*s.w+x];if(c<0)return;highlight=-1;hintMessage='Контейнеры этого цвета подсвечены';renderUI();for(const el of document.querySelectorAll('[data-color]'))if(Number(el.dataset.color)===c)el.classList.add('highlight');});$('back').onclick=showGallery;$('resume').onclick=()=>saved&&restore(saved);$('undo').onclick=()=>{if(!history.length)return;return restore({...saved,level,name,history:history.slice(0,-1),motion:null});};$('hint').onclick=()=>task(async()=>{const preferred=history.every((col,i)=>col===level.solution[i])?level.solution.slice(history.length):[];const result=await rpc('hint',{s,preferred});if(result){highlight=result.col;hintMessage=result.proven?'Подтверждённый ход':'Возможный ход, полное решение не подтверждено';renderUI();}else notice('Нет доступного хода');});$('shuffle').onclick=shuffle;$('speed').onclick=()=>setSpeed([.5,1,2,4].find(v=>v>speed)||.5);
const styles={game:['medium','standard','high'],soft:['low','more','standard'],contrast:['high','standard','high'],natural:['low','more','natural'],poster:['high','less','high']};let previewWorker=null,previewTimer=0;
function syncStyle(){const v=settings.style||{mode:'game',contour:'medium',steps:'standard',clarity:'high'};for(const id of ['mode','contour','steps','clarity','palette'])$('style-'+id).value=id==='palette'?(v.palette||'simple'):v[id];}
function stopPreview(){clearTimeout(previewTimer);previewTimer=0;previewWorker?.terminate();previewWorker=null;}
function updatePreview(){stopPreview();if(document.hidden||$('gallery').hidden||busy)return;previewTimer=setTimeout(()=>{
 const n=Number($('size').value),example=galleryIndices[0]??artSizes.findIndex((size,i)=>size===n&&i>=(n===48?illustratedStart:newStart));
 if(example<0){$('palette-count').textContent='Нет рисунков для выбранного размера';return;}
 const source=document.createElement('canvas');paint(source,example);const {w,h,data}=sample(source,n),curated=source.dataset.curated==='1'?true:source.dataset.curated==='0'?false:source.dataset.curated;
 const nativePrepared=source.dataset.nativePrepared==='1';source.width=source.height=1;
 const worker=new Worker('./worker.js',{type:'module'});previewWorker=worker;worker.onmessage=e=>{if(previewWorker!==worker)return;const q=e.data.result,c=$('style-preview');if(q){$('palette-count').textContent=q.palette.length+' цветов в примере';renderPicturePreview(c,q,w,h,160);}else $('palette-count').textContent=e.data.error||'Предпросмотр недоступен';stopPreview();};worker.onerror=stopPreview;worker.postMessage({id:0,kind:'preview',args:{w,h,data,seed:42,groups:presets[$('difficulty').value][0],style:settings.style,sourceArt:true,builtIn:true,nativePrepared,curated}},[data.buffer]);},100);}
function initStyle(){syncStyle();for(const id of ['mode','contour','steps','clarity','palette'])$('style-'+id).onchange=()=>{const mode=$('style-mode').value;if(id==='mode'){const [contour,steps,clarity]=styles[mode];settings.style={...settings.style,mode,contour,steps,clarity};syncStyle();}else settings.style={...settings.style,[id]:$('style-'+id).value};put('settings',settings);renderGallery();updatePreview();};$('difficulty').onchange=()=>{renderGallery();updatePreview();};$('size').onchange=()=>{filterGallery();updatePreview();};updatePreview();}
let pageIndex=0;const pageSize=6;let galleryIndices=[],galleryWorker=null;
function collectionOrder(n,f){
 const first=n===48?illustratedStart:curatedStart,last=n===48?artNames.length:designedStart;
 return artNames.map((_,i)=>i).filter(i=>artSizes[i]===n&&(f==='original'?i<archiveCount:f==='previous'?i>=archiveCount&&i<(n===48?latest48Start:first):i>=first&&i<last&&(f==='all'||artComplexity[i]===f))).sort((a,b)=>(n===48?(Number(b>=latest48Start)-Number(a>=latest48Start)||Number(b>=illustratedStart)-Number(a>=illustratedStart)):0)||Number(b>=newStart)-Number(a>=newStart)||a-b);
}
function normalizeStage(meta,n,l){
 const validSize=[16,24,32,48,64,96,128],filters=['all','previous','original','simple','medium','detailed'];
 if(meta&&validSize.includes(meta.size)&&filters.includes(meta.filter)&&Object.hasOwn(presets,meta.difficulty)&&Array.isArray(meta.order)&&meta.order.length<=artNames.length&&new Set(meta.order).size===meta.order.length&&meta.order.includes(meta.art)&&meta.order.every(i=>Number.isInteger(i)&&i>=0&&i<artNames.length&&artSizes[i]===meta.size)&&artNames[meta.art]===n&&l.w===meta.size&&l.h===meta.size)return {art:meta.art,order:[...meta.order],size:meta.size,filter:meta.filter,difficulty:meta.difficulty};
 // Old saves had only a title: recover an identity only if unambiguous.
 if(meta||l.w!==l.h)return null;
 const matches=artNames.map((v,i)=>v===n&&artSizes[i]===l.w?i:-1).filter(i=>i>=0);
 if(matches.length!==1)return null;
 const art=matches[0],size=l.w,filter=['all','previous','original'].find(f=>collectionOrder(size,f).includes(art));
 if(!filter)return null;
 return {art,size,filter,order:collectionOrder(size,filter),difficulty:l.slots===7?'easy':l.slots===3?'hard':'normal'};
}
function nextArt(){if(!stage)return null;return stage.order[stage.order.indexOf(stage.art)+1]??null;}
function hideCompletion(){const dlg=$('completion');if(dlg.open)dlg.close();$('completion-preview').width=$('completion-preview').height=1;$('completion-error').textContent='';}
function syncCompletion(){
 if(!s||motion||busy||!won(s)||$('game').hidden||document.hidden||$('prefs').open||$('completion').open)return;
 if(stage&&!completedArt.has(stage.art)){completedArt.add(stage.art);put('completedArt',[...completedArt]);}
 const original=initialLevel||level,total=original.board.reduce((n,c)=>n+Number(c>=0),0),next=nextArt();
 $('completion-kicker').textContent=stage?'Уровень '+(stage.order.indexOf(stage.art)+1)+' пройден':'Картина разобрана';
 $('completion-name').textContent=name;$('completion-count').textContent=total.toLocaleString('ru-RU')+' кубиков доставлено';
 $('complete-next').disabled=next===null;$('complete-next-title').textContent=next===null?'Следующего уровня нет':artNames[next];
 $('completion-end').hidden=next!==null;$('completion-end').textContent=stage?'Последний уровень этой коллекции. Можно выбрать другую картину.':'Свою картину можно повторить или выбрать новую в галерее.';
 renderPicturePreview($('completion-preview'),original,original.w,original.h,320);
 $('completion').showModal();
}
async function selectArt(i,meta=null,style=settings.style){
 if(busy)return;const context=meta||{art:i,order:[...galleryIndices],size:Number($('size').value),filter:$('art-filter').value,difficulty:$('difficulty').value};
 const source=document.createElement('canvas');paint(source,i);
 try{await generateFrom(source,artNames[i],context,style);}finally{source.width=source.height=1;}
}
$('completion').addEventListener('cancel',e=>e.preventDefault());
$('complete-repeat').onclick=()=>{if(!busy&&initialLevel)initLevel(initialLevel,name,[],null,null,stage);};
$('complete-next').onclick=()=>{const i=nextArt();if(!busy&&i!==null)selectArt(i,{...stage,art:i},initialLevel?.styleSettings||settings.style);};
$('complete-home').onclick=()=>{if(!busy)showGallery();};
$('prefs').addEventListener('close',syncCompletion);
function filterGallery(){
 const n=Number($('size').value),select=$('art-filter'),option=select.querySelector('option[value="original"]');option.disabled=n!==64&&n!==96;if(option.disabled&&select.value==='original')select.value='all';const f=select.value;
 galleryIndices=collectionOrder(n,f);
 pageIndex=0;renderGallery();updatePreview();
}
function syncGalleryNavigation(){const pages=Math.max(1,Math.ceil(galleryIndices.length/pageSize)),jump=$('gallery-jump');if(jump.options.length!==pages){jump.replaceChildren();for(let i=0;i<pages;i++)jump.add(new Option(String(i+1),"p-"+i));}jump.value="p-"+pageIndex;$('galleryPage').textContent=(pageIndex+1)+' / '+pages+' · '+galleryIndices.length+' картин';$('prevArt').disabled=busy||pageIndex===0;$('nextArt').disabled=busy||pageIndex+1>=pages;}
function renderGallery(){galleryWorker?.terminate();galleryWorker=null;$('collection-name').textContent=$('art-filter').value==='original'?'Архив исходных изображений':$('art-filter').value==='previous'?'Прежняя коллекция':('Новая коллекция '+$('size').value+' × '+$('size').value+(Number($('size').value)===48?' · оригинальная сетка':Number($('size').value)>32?' · увеличенная сетка':''));const root=$('pictures'),cards=new Map();if(galleryIndices.length){galleryWorker=new Worker('./worker.js',{type:'module'});const current=galleryWorker;current.onmessage=e=>{if(galleryWorker!==current)return;const card=cards.get(e.data.id);if(!card)return;cards.delete(e.data.id);if(e.data.error){card.button.disabled=true;card.label.textContent+=' · '+e.data.error;}else{const q=e.data.result,c=card.thumb;renderPicturePreview(c,q,card.w,card.h,160);card.button.dataset.ready='1';card.button.disabled=busy;}if(!cards.size){current.terminate();if(galleryWorker===current)galleryWorker=null;}};}for(const c of root.querySelectorAll('canvas'))c.width=c.height=1;root.replaceChildren();for(const i of galleryIndices.slice(pageIndex*pageSize,(pageIndex+1)*pageSize)){const n=artNames[i],button=document.createElement('button'),thumb=document.createElement('canvas'),label=document.createElement('span');button.className='picture';button.dataset.art=String(i);button.dataset.stage=String(galleryIndices.indexOf(i)+1);if(completedArt.has(i))button.dataset.completed='1';const source=document.createElement('canvas');paint(source,i);thumb.width=thumb.height=160;// Do not display unprocessed source art while waiting for the actual game map.
const {w,h,data}=sample(source,Number($('size').value));button.disabled=true;cards.set(i,{button,thumb,label,w,h});galleryWorker.postMessage({id:i,kind:'preview',args:{w,h,data,seed:42,groups:presets[$('difficulty').value][0],style:settings.style,sourceArt:true,builtIn:true,nativePrepared:i>=archiveCount,curated:i>=illustratedStart?'illustrated48':i>=designedStart?'designed48':i>=newStart?'new':i>=curatedStart}},[data.buffer]);source.width=source.height=1;label.textContent=n;button.append(thumb,label);button.onclick=()=>selectArt(i);root.append(button);}syncGalleryNavigation();}
$('prevArt').onclick=()=>{if(pageIndex>0){pageIndex--;renderGallery();}};$('nextArt').onclick=()=>{if((pageIndex+1)*pageSize<galleryIndices.length){pageIndex++;renderGallery();}};
$('art-filter').onchange=filterGallery;$('gallery-jump').onchange=()=>{pageIndex=Number($('gallery-jump').value.slice(2));renderGallery();};
filterGallery();setBlockLook(settings.blockLook,false);initStyle();$('file').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file||busy)return;if(file.size>15*1024*1024){notice('Выбери файл до 15 МБ.');return;}let bmp=null,url=null;try{if(typeof createImageBitmap==='function'){try{bmp=await createImageBitmap(file);}catch{}}if(!bmp){url=URL.createObjectURL(file);bmp=new Image();bmp.src=url;await bmp.decode();}if(!bmp.width||!bmp.height||bmp.width*bmp.height>36000000)throw Error('Слишком большое изображение');await generateFrom(bmp,'Моя картинка');}catch(e){notice(e.message||'Не удалось открыть изображение. Попробуй JPEG или PNG.');}finally{bmp?.close?.();if(url)URL.revokeObjectURL(url);}};
$('settings').onclick=()=>{$('sound').checked=settings.sound;$('haptic').checked=settings.haptic;$('haptic').disabled=typeof navigator.vibrate!=='function';$('haptic-status').textContent=$('haptic').disabled?'Вибрация недоступна в этом браузере.':'Лёгкая отдача при попадании кубика.';$('relax').checked=settings.relax;$('fps').value=settings.fps;$('block-look').value=settings.blockLook;$('ant-speed').value=speed;$('speed-value').textContent=speedLabel();$('diagnostics').textContent='Ходов: '+metrics.moves+'; среднее время логики: '+(metrics.ms/Math.max(1,metrics.moves)).toFixed(2)+' мс; максимум отрисовки: '+metrics.maxFrame.toFixed(2)+' мс. Это время исполнения, не измерение общей памяти.';$('prefs').showModal();};$('close').onclick=()=>{$('prefs').close();maybeApplyUpdate();};$('block-look').onchange=e=>setBlockLook(e.target.value);$('ant-speed').oninput=e=>setSpeed(e.target.value,false);$('ant-speed').onchange=()=>put('settings',settings);for(const id of ['sound','haptic','relax','fps'])$(id).onchange=()=>{settings={...settings,sound:$('sound').checked,haptic:$('haptic').checked,relax:$('relax').checked,fps:Number($('fps').value)};put('settings',settings);};$('export').onclick=()=>{if(!saved)return notice('Нет сохранения');const pack=l=>({...l,board:Array.from(l.board),pixels:Array.from(l.pixels)}),record={...saved,motion:null,level:pack(saved.level),original:saved.original?pack(saved.original):null};const url=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='ant-garden-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};$('importSave').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{if(file.size>2e6)throw Error();const v=JSON.parse(await file.text()),l=v.level;if(v.version!==1||!Array.isArray(l.board)||!Array.isArray(l.pixels)||l.board.length>16384||l.pixels.length!==l.board.length||!Array.isArray(v.history)||v.history.length>16384||typeof v.name!=='string')throw Error();l.board=Int16Array.from(l.board);l.pixels=Uint32Array.from(l.pixels);if(v.original){const o=v.original;if(!Array.isArray(o.board)||!Array.isArray(o.pixels)||o.board.length>16384||o.pixels.length!==o.board.length||o.w!==l.w||o.h!==l.h)throw Error();o.board=Int16Array.from(o.board);o.pixels=Uint32Array.from(o.pixels);}$('prefs').close();await restore({...v,motion:null});}catch{notice('Некорректное сохранение');}};
// Switch only at a safe gallery boundary, without deleting IndexedDB.
let swRegistration=null,swReloadPending=false,swReloading=false,swUpdateAt=0,swControlled=!!navigator.serviceWorker?.controller;
function maybeApplyUpdate(){if(swReloading||document.hidden||busy||!$('game').hidden||$('prefs').open)return;if(swReloadPending){swReloading=true;location.reload();return;}swRegistration?.waiting?.postMessage('ACTIVATE_UPDATE');}
function checkUpdate(){if(!swRegistration||document.hidden||Date.now()-swUpdateAt<60000)return;swUpdateAt=Date.now();swRegistration.update().catch(()=>{});}
function watchUpdate(reg){swRegistration=reg;const watch=()=>{const worker=reg.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed')maybeApplyUpdate();});};reg.addEventListener('updatefound',watch);watch();maybeApplyUpdate();checkUpdate();}
if('serviceWorker'in navigator)navigator.serviceWorker.addEventListener('controllerchange',()=>{if(swControlled){swReloadPending=true;maybeApplyUpdate();}swControlled=!!navigator.serviceWorker.controller;});
window.addEventListener('resize',resize);document.addEventListener('visibilitychange',()=>{if(document.hidden){pauseMotion();stopWorker();stopPreview();galleryWorker?.terminate();galleryWorker=null;save();audio?.suspend().catch(()=>{});}else{resumeMotion();resize();syncCompletion();if(!$('gallery').hidden){renderGallery();updatePreview();}checkUpdate();maybeApplyUpdate();}});window.addEventListener('pagehide',()=>{pauseMotion();stopWorker();stopPreview();save();});window.addEventListener('pageshow',()=>{if(!document.hidden){resumeMotion();resize();}});
(async()=>{try{db=await openDB();saved=await get('game');const completed=await get('completedArt');if(Array.isArray(completed))completedArt=new Set(completed.filter(i=>Number.isInteger(i)&&i>=0&&i<artNames.length));settings={...settings,...await get('settings')};settings.style={palette:'simple',...settings.style};setSpeed(settings.antSpeed,false);setBlockLook(settings.blockLook,false);syncStyle();renderGallery();updatePreview();$('resume').hidden=!saved;}catch{notice('Локальное хранилище недоступно');}try{navigator.storage?.persist?.().catch(()=>{});if(!('serviceWorker'in navigator))throw Error();const registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});watchUpdate(registration);const reg=await navigator.serviceWorker.ready;const ch=new MessageChannel();ch.port1.onmessage=e=>{$('offline').textContent=e.data.ok?'Доступно офлайн':'Офлайн не готов';};reg.active.postMessage('CHECK_OFFLINE',[ch.port2]);}catch{$('offline').textContent='Офлайн не подтверждён';}})();
