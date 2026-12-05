import {generate,verify,hint,state,move,legal,won,clone,reshuffle,rng,challenge,diversifyQueues} from './core.js';
function lab(r,g,b){const f=x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;};r=f(r);g=f(g);b=f(b);let l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];}
const dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;

const styleDefaults={mode:'game',contour:'medium',steps:'standard',clarity:'high'};
const styleParams={game:[1.20,1.42,.09],soft:[.94,.88,.26],contrast:[1.30,1.50,.06],natural:[1,1,0],poster:[1.18,1.30,.31]};
function styleConfig(v){const c={...styleDefaults,...v};if(!styleParams[c.mode])c.mode='game';if(!['low','medium','high'].includes(c.contour))c.contour='medium';if(!['less','standard','more'].includes(c.steps))c.steps='standard';if(!['natural','standard','high'].includes(c.clarity))c.clarity='high';if(c.palette!==undefined&&!['few','simple','balanced','rich'].includes(c.palette))c.palette='balanced';return c;}
function stylize(w,h,data,config){const [contrast,saturation,smooth]=styleParams[config.mode],out=new Uint8ClampedArray(data.length);for(let i=0;i<w*h;i++){const j=i*4;out[j+3]=data[j+3];if(data[j+3]<90)continue;let r=data[j],g=data[j+1],b=data[j+2],sumR=0,sumG=0,sumB=0,n=0;const candidates=[i%w?i-1:-1,i%w<w-1?i+1:-1,i>=w?i-w:-1,i<w*(h-1)?i+w:-1];for(const k of candidates){if(k<0||data[k*4+3]<90)continue;const a=k*4;if(Math.abs(r-data[a])+Math.abs(g-data[a+1])+Math.abs(b-data[a+2])>90)continue;sumR+=data[a];sumG+=data[a+1];sumB+=data[a+2];n++;}if(n){r=r*(1-smooth)+sumR/n*smooth;g=g*(1-smooth)+sumG/n*smooth;b=b*(1-smooth)+sumB/n*smooth;}const y=.2126*r+.7152*g+.0722*b;out[j]=128+(y+(r-y)*saturation-128)*contrast;out[j+1]=128+(y+(g-y)*saturation-128)*contrast;out[j+2]=128+(y+(b-y)*saturation-128)*contrast;}return out;}
// The authored pixel palette already contains the intended lighting. Merge only
// perceptually close shades, keeping the dominant original RGB of each group.
function authored(w,h,data,config){const n=w*h,board=new Int16Array(n).fill(-1),pixels=new Uint32Array(n),counts=new Map();for(let i=0;i<n;i++){const j=i*4;if(data[j+3]<90)continue;const c=(data[j]<<16)|(data[j+1]<<8)|data[j+2];pixels[i]=c;counts.set(c,(counts.get(c)||0)+1);}if(!counts.size)throw Error('Картинка пустая');const colors=[...counts].sort((a,b)=>b[1]-a[1]||a[0]-b[0]),palette=[],labs=[],mapping=new Map(),threshold={natural:.038,standard:.055,high:.07}[config.clarity],max={less:16,standard:24,more:28}[config.steps];for(const [c] of colors){const v=lab(c>>16,(c>>8)&255,c&255);let near=-1,d=Infinity;for(let j=0;j<labs.length;j++){const a=dist(v,labs[j]);if(a<d){near=j;d=a;}}if(near<0||(d>=threshold**2&&palette.length<max)){near=palette.length;palette.push(c);labs.push(v);}mapping.set(c,near);}for(let i=0;i<n;i++){if(data[i*4+3]<90)continue;board[i]=mapping.get(pixels[i]);pixels[i]=palette[board[i]];}return {board,pixels,palette,styleSettings:config};}
function quantize(w,h,data,k,seed,style,sourceArt=false){const config=styleConfig(style);if(sourceArt&&config.mode==='game')return authored(w,h,data,config);data=stylize(w,h,data,config);k=Math.max(2,Math.min(20,Math.round(k*({less:.72,standard:1,more:1.35}[config.steps]))));const n=w*h,board=new Int16Array(n).fill(-1),pixels=new Uint32Array(n),coords=new Float32Array(n*3),valid=[];for(let i=0;i<n;i++){let j=i*4;if(data[j+3]<90)continue;const r=data[j],g=data[j+1],b=data[j+2];pixels[i]=(r<<16)|(g<<8)|b;coords.set(lab(r,g,b),i*3);valid.push(i);}if(!valid.length)throw Error('Картинка пустая');const point=i=>coords.subarray(i*3,i*3+3),r=rng(seed),centers=[Array.from(point(valid[Math.floor(r()*valid.length)]))];while(centers.length<Math.min(k,valid.length)){let best=-1,far=-1;for(const i of valid){let d=Math.min(...centers.map(c=>dist(c,point(i))));if(d>far){far=d;best=i;}}if(far<1e-8)break;centers.push(Array.from(point(best)));}let palette=[];for(let pass=0;pass<8;pass++){const sums=centers.map(()=>[0,0,0,0,0,0,0]);for(const i of valid){const p=point(i);let best=0,d=Infinity;for(let j=0;j<centers.length;j++){let v=dist(p,centers[j]);if(v<d){best=j;d=v;}}board[i]=best;const s=sums[best],rgb=pixels[i];s[0]+=p[0];s[1]+=p[1];s[2]+=p[2];s[3]++;s[4]+=rgb>>16;s[5]+=(rgb>>8)&255;s[6]+=rgb&255;}palette=sums.map((s,i)=>{if(!s[3])return 0;for(let j=0;j<3;j++)centers[i][j]=s[j]/s[3];return (Math.round(s[4]/s[3])<<16)|(Math.round(s[5]/s[3])<<8)|Math.round(s[6]/s[3]);});}// Merge perceptually near-identical group colors and render exactly the resulting palette.
const compact=[],labs=[],remap=[];for(const color of palette){const v=lab(color>>16,(color>>8)&255,color&255);let nearest=-1,d=({natural:.065,standard:.085,high:.105}[config.clarity])**2;for(let j=0;j<labs.length;j++){const a=dist(v,labs[j]);if(a<d){nearest=j;d=a;}}if(nearest<0){nearest=compact.length;compact.push(color);labs.push(v);}remap.push(nearest);}for(const i of valid){board[i]=remap[board[i]];pixels[i]=compact[board[i]];}return {board,pixels,palette:compact,styleSettings:config};}
// Do not fabricate extra shades to break a monochrome field. For built-in
// art, try a richer real palette, then reject an incompatible style.
function dominant(q){const counts=new Uint32Array(q.palette.length);let n=0,max=0;for(const c of q.board)if(c>=0){n++;max=Math.max(max,++counts[c]);}return n?max/n:1;}
// Choose representative existing colors, prioritizing visible area and perceptual
// separation. Every cell and its container still use exactly the same RGB.
// A palette range sets the number of game colors, not the number of shaded
// pixels. Retain real source representatives; never invent colors to meet a minimum.
const paletteRanges={few:[3,6,.14],simple:[7,10,.105],balanced:[10,12,.085]};
function reducePalette(q,builtIn,override){const c=q.styleSettings,range=override||paletteRanges[c.palette];if(!range)return q;const [lower,upper,base]=range,max=c.steps==='less'?lower:c.steps==='more'?upper:upper,min=base*({natural:.85,standard:.93,high:1}[c.clarity]),counts=new Uint32Array(q.palette.length),labs=q.palette.map(v=>lab(v>>16,(v>>8)&255,v&255));let total=0;for(const v of q.board)if(v>=0){counts[v]++;total++;}let first=0;for(let i=1;i<counts.length;i++)if(counts[i]>counts[first])first=i;
 function choose(first,weight){const chosen=[first],nearest=new Float64Array(counts.length).fill(Infinity);while(true){const last=chosen[chosen.length-1];let best=-1,score=-1;for(let i=0;i<counts.length;i++){nearest[i]=Math.min(nearest[i],dist(labs[i],labs[last]));if(!counts[i]||nearest[i]<min*min)continue;const value=nearest[i]*(weight?Math.sqrt(counts[i]):1);if(value>score){best=i;score=value;}}if(best<0||chosen.length>=max)break;chosen.push(best);}const population=new Uint32Array(chosen.length);let error=0;const remap=labs.map((v,i)=>{let best=0,d=Infinity;for(let j=0;j<chosen.length;j++){const a=dist(v,labs[chosen[j]]);if(a<d){best=j;d=a;}}population[best]+=counts[i];error+=counts[i]*d;return best;});return {chosen,remap,share:Math.max(...population)/Math.max(1,total),error};}
 let best=choose(first,true);if(builtIn&&(best.share>.45||best.chosen.length<lower)){const rank=x=>[x.share>.5?1:0,x.chosen.length<lower?lower-x.chosen.length:0,x.share>.45?1:0,x.share>.45?x.share:0,x.error];for(let i=0;i<counts.length;i++)if(counts[i])for(const weight of [false,true]){const candidate=choose(i,weight),a=rank(candidate),b=rank(best);if(a.some((v,j)=>v<b[j]&&a.slice(0,j).every((x,k)=>x===b[k])))best=candidate;}}
 const palette=best.chosen.map(i=>q.palette[i]);for(let i=0;i<q.board.length;i++)if(q.board[i]>=0){q.board[i]=best.remap[q.board[i]];q.pixels[i]=palette[q.board[i]];}return {...q,palette};}
// Remove tiny disconnected flecks, not entire narrow connected contours. Only
// join a larger touching region; preserve the alpha mask and every game color.
function coherent(q,w,h,builtIn,refined=false){if(!q.styleSettings.palette||q.styleSettings.mode!=='game')return q;const b=q.board,n=b.length,limit=refined?Math.max(1,Math.floor(Math.min(w,h)/32)**2):Math.max(1,Math.min(8,Math.floor(Math.min(w,h)/16))),labels=new Int32Array(n).fill(-1),regions=[],work=new Int32Array(n),counts=new Uint32Array(q.palette.length),labs=q.palette.map(c=>lab(c>>16,c>>8&255,c&255));let total=0;
 function adjacent(i,fn){if(i%w)fn(i-1);if(i%w<w-1)fn(i+1);if(i>=w)fn(i-w);if(i<n-w)fn(i+w);}
 for(let i=0;i<n;i++){if(b[i]<0)continue;counts[b[i]]++;total++;if(labels[i]>=0)continue;const id=regions.length,color=b[i];let tail=1;work[0]=i;labels[i]=id;for(let j=0;j<tail;j++)adjacent(work[j],k=>{if(labels[k]<0&&b[k]===color){labels[k]=id;work[tail++]=k;}});regions.push({color,size:tail,cells:tail<=limit?Array.from(work.subarray(0,tail)):null});}
 // A small region can bridge two large areas; measure the entire resulting
 // connected component, not just the number of pixels being changed.
 const parents=refined?Int32Array.from(regions,(_,i)=>i):null,sizes=refined?Int32Array.from(regions,r=>r.size):null;
 const root=i=>{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;};
 const cap=refined?Math.max(...sizes)+Math.max(1,Math.floor(total*.02)):Infinity;
 function neighboringRoots(cells,color){const roots=new Set();for(const i of cells)adjacent(i,k=>{if(b[k]===color)roots.add(root(labels[k]));});return roots;}
 function mergedSize(cells,color){let size=cells.length;for(const id of neighboringRoots(cells,color))size+=sizes[id];return size;}
 const ceiling=builtIn?Math.floor(total*Math.max(.45,dominant(q))):total;for(const r of regions){if(!r.cells||counts[r.color]<=r.size)continue;const edges=new Map();for(const i of r.cells)adjacent(i,k=>{const id=labels[k];if(id>=0&&regions[id].size>limit&&b[k]!==r.color)edges.set(b[k],(edges.get(b[k])||0)+1);});let best=-1,score=-Infinity;for(const [color,edge] of edges){if(counts[color]+r.size>ceiling||refined&&(edge<2||dist(labs[r.color],labs[color])>.22**2||mergedSize(r.cells,color)>cap))continue;const v=edge/(.035+dist(labs[r.color],labs[color]));if(v>score){best=color;score=v;}}if(best<0)continue;if(refined){const target=neighboringRoots(r.cells,best),id=root(labels[r.cells[0]]);for(const j of target){const k=root(j);if(k!==id){parents[k]=id;sizes[id]+=sizes[k];}}}for(const i of r.cells){b[i]=best;q.pixels[i]=q.palette[best];}counts[r.color]-=r.size;counts[best]+=r.size;}return q;}
// Keep the already-selected game groups and their geometry. Increase chroma
// and tonal separation, without collapsing a pair into indistinguishable RGB.
function cleanGamePalette(q){
 const original=q.palette,proposed=original.map(c=>{
  const r=(c>>16)/255,g=(c>>8&255)/255,b=(c&255)/255,m=Math.max(r,g,b),lo=Math.min(r,g,b),d=m-lo;
  let h=0;if(d){h=m===r?(g-b)/d:m===g?2+(b-r)/d:4+(r-g)/d;if(h<0)h+=6;}
  let s=m?d/m:0,v=m;
  if(m<.46){v=m*.78;s=Math.min(.85,s*1.12+.05);}
  else if(m>.88&&s<.30){v=Math.min(1,m+.045);s*=.72;}
  else if(s>.18){s=Math.min(.96,s+(1-s)*.46);v=Math.min(1,m+(1-m)*.32);}
  const c0=v*s,x=c0*(1-Math.abs(h%2-1)),z=v-c0,arr=h<1?[c0,x,0]:h<2?[x,c0,0]:h<3?[0,c0,x]:h<4?[0,x,c0]:h<5?[x,0,c0]:[c0,0,x];
  return arr.reduce((a,f)=>a*256+Math.round((f+z)*255),0);
 });
 return guardedPalette(q,proposed);
}
// Change only display RGB, keeping distinct color IDs, populations and topology.
function guardedPalette(q,proposed){const original=q.palette,metric=c=>lab(c>>16,c>>8&255,c&255),old=original.map(metric);
 let palette=original;
 for(const amount of [1,.85,.7,.5,.3,.15]){
  const cand=original.map((c,i)=>[16,8,0].reduce((a,k)=>a*256+Math.round(((c>>k)&255)*(1-amount)+((proposed[i]>>k)&255)*amount),0)),labs=cand.map(metric);
  if(new Set(cand).size!==cand.length)continue;
  let valid=true;for(let i=0;i<labs.length&&valid;i++)for(let j=0;j<i;j++)if(dist(labs[i],labs[j])+1e-8<Math.max(dist(old[i],old[j])*.72,Math.min(dist(old[i],old[j]),(q.styleSettings.palette==='few'?.12:q.styleSettings.palette==='simple'?.115:.095)**2))){valid=false;break;}
  if(valid){palette=cand;break;}
 }
 const pixels=q.pixels.slice();for(let i=0;i<q.board.length;i++)if(q.board[i]>=0)pixels[i]=palette[q.board[i]];
 return {...q,palette,pixels};
}
// A native drawing has an explicit pixel grid and authored colors. Keep its mask
// and spatial layout; only merge source colors when the player asks for fewer.
function nativePicture(w,h,data,style){const config=styleConfig(style),board=new Int16Array(w*h).fill(-1),pixels=new Uint32Array(w*h),palette=[],mapping=new Map();for(let i=0;i<board.length;i++){const j=i*4;if(data[j+3]<90)continue;const c=data[j]<<16|data[j+1]<<8|data[j+2];if(!mapping.has(c)){mapping.set(c,palette.length);palette.push(c);}board[i]=mapping.get(c);pixels[i]=c;}if(!palette.length)throw Error('Картинка пустая');let q={board,pixels,palette,styleSettings:config};if(config.palette!=='rich'){q=reducePalette(q,true);}if(dominant(q)>.5)throw Error('Слишком много одного цвета. Выбери более богатую палитру.');return q;}
// The new series is already authored at the target pixel scale. A style
// change adjusts its color ramp, never re-segments or blurs a contour.
function curatedStyle(q){const mode=q.styleSettings.mode;if(mode==='game'||mode==='natural')return q;const [contrast,saturation]=styleParams[mode],clamp=x=>Math.round(Math.max(0,Math.min(255,x)));const colors=q.palette.map(c=>{const r=c>>16,g=c>>8&255,b=c&255,y=.2126*r+.7152*g+.0722*b;return [r,g,b].reduce((v,p)=>v*256+clamp(128+(y+(p-y)*saturation-128)*contrast),0);});return guardedPalette(q,colors);}
// Measure connected color areas and exposed palette distribution. The
// material-boundary edit is accepted only if it preserves mask, avoids
// new speckles and never enlarges the largest flat region after palette selection.
function mapStructure(b,w,h,palette){
 const n=b.length,seen=new Uint8Array(n),work=new Int32Array(n),counts=new Uint32Array(palette.length),edge=new Uint32Array(palette.length);
 let total=0,front=0,largest=0,isolated=0;
 const adj=(i,fn)=>{if(i%w)fn(i-1);if(i%w<w-1)fn(i+1);if(i>=w)fn(i-w);if(i<n-w)fn(i+w);};
 for(let i=0;i<n;i++){if(b[i]<0)continue;total++;counts[b[i]]++;let exposed=i%w===0||i%w===w-1||i<w||i>=n-w;adj(i,j=>{if(b[j]<0)exposed=true;});if(exposed){front++;edge[b[i]]++;}if(seen[i])continue;
  let tail=1;seen[i]=1;work[0]=i;for(let k=0;k<tail;k++)adj(work[k],j=>{if(!seen[j]&&b[j]===b[i]){seen[j]=1;work[tail++]=j;}});
  largest=Math.max(largest,tail);if(tail===1)isolated++;
 }return {total,largest,isolated,dominant:Math.max(...counts)/Math.max(1,total),rim:Math.max(...edge)/Math.max(1,front),darkRim:edge.reduce((s,n,i)=>s+(lab(palette[i]>>16,palette[i]>>8&255,palette[i]&255)[0]<.31?n:0),0)/Math.max(1,front)};
}
function materialBoundary(q,w,h){
 const b=q.board,n=b.length,adj=(i,fn)=>{if(i%w)fn(i-1);if(i%w<w-1)fn(i+1);if(i>=w)fn(i-w);if(i<n-w)fn(i+w);},before=mapStructure(b,w,h,q.palette);
 if(before.darkRim<.6)return q;
 const dark=q.palette.map(c=>lab(c>>16,c>>8&255,c&255)[0]<.31),band=new Int16Array(n).fill(-1),queue=new Int32Array(n);let tail=0;
 for(let i=0;i<n;i++){if(b[i]<0||!dark[b[i]])continue;let e=i%w===0||i%w===w-1||i<w||i>=n-w;adj(i,j=>{if(b[j]<0)e=true;});if(e){band[i]=0;queue[tail++]=i;}}
 const depth=Math.max(1,Math.round(Math.min(w,h)/32));
 for(let k=0;k<tail;k++){const i=queue[k];if(band[i]>=depth)continue;adj(i,j=>{if(b[j]>=0&&dark[b[j]]&&band[j]<0){band[j]=band[i]+1;queue[tail++]=j;}});}
 const colors=new Int16Array(n).fill(-1),d=new Int16Array(n).fill(-1);tail=0;
 for(let i=0;i<n;i++){if(band[i]<0)continue;const votes=new Map();adj(i,j=>{if(b[j]>=0&&!dark[b[j]])votes.set(b[j],(votes.get(b[j])||0)+1);});if(votes.size){colors[i]=[...votes].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0][0];d[i]=0;queue[tail++]=i;}}
 for(let k=0;k<tail;k++){const i=queue[k];adj(i,j=>{if(band[j]>=0&&d[j]<0){d[j]=d[i]+1;colors[j]=colors[i];queue[tail++]=j;}});}
 // Try connected material segments, not alternating pixels or random marks.
 const seen=new Uint8Array(n),segments=[];for(let i=0;i<n;i++){if(colors[i]<0||seen[i])continue;const cells=[i],c=colors[i];seen[i]=1;for(let k=0;k<cells.length;k++)adj(cells[k],j=>{if(!seen[j]&&colors[j]===c){seen[j]=1;cells.push(j);}});segments.push({c,cells});}
 let out=b.slice(),last=before;
 for(const {c,cells} of segments.sort((a,b)=>b.cells.length-a.cells.length)){
  if(cells.length<2)continue;
  // Preserve a selective outline when continuing the material would nearly
  // merge its edge with the actual board background (#e8e4d7).
  const rgb=q.palette[c],background=lab(232,228,215);
  if(dist(lab(rgb>>16,rgb>>8&255,rgb&255),background)<.1**2&&cells.some(i=>band[i]===0))continue;
  const trial=out.slice();for(const i of cells)trial[i]=c;
  const s=mapStructure(trial,w,h,q.palette);
  if(s.darkRim<last.darkRim&&s.rim<=last.rim&&s.dominant<=.5&&s.largest<=before.largest&&s.isolated<=before.isolated){out=trial;last=s;}
 }
 if(last===before)return q;
 const population=new Uint32Array(q.palette.length);for(const v of out)if(v>=0)population[v]++;
 // Preserve the actual number of available color groups rather than erase
 // an entire group by merging a border.
 if(population.some(v=>!v))return q;
 const pixels=q.pixels.slice();for(let i=0;i<n;i++)if(out[i]>=0)pixels[i]=q.palette[out[i]];return {...q,board:out,pixels};
}
function preparePicture(w,h,data,k,seed,style,sourceArt,builtIn,nativePrepared=false,curated=false){if(nativePrepared&&curated==='designed48')return curatedStyle(nativePicture(w,h,data,style));if(nativePrepared&&curated){let q=nativePicture(w,h,data,style);if(q.styleSettings.palette==='rich'){const trial=reducePalette({...q,board:q.board.slice(),pixels:q.pixels.slice()},true,[12,16,.085]);if(dominant(trial)<=.5)q=trial;}return curatedStyle(curated==='new'?coherent(materialBoundary(q,w,h),w,h,true,true):materialBoundary(q,w,h));}if(nativePrepared&&style?.mode==='game')return cleanGamePalette(nativePicture(w,h,data,style));const make=n=>coherent(reducePalette(quantize(w,h,data,n,seed,style,sourceArt),builtIn),w,h,builtIn);let q=make(k);if(!builtIn||dominant(q)<=.45)return q;if(!sourceArt||q.styleSettings.mode!=='game')for(const extra of [4,8]){const next=make(Math.min(20,k+extra));if(dominant(next)<dominant(q))q=next;if(dominant(q)<=.45)break;}if(dominant(q)>.5)throw Error('Слишком много одного цвета. Выбери более богатую палитру или другую стилистику.');return q;}
// Keep meaningful shape boundaries whenever a modest display-color correction
// can separate an existing pair. Never create additional gameplay groups.
function rgbFromLab([L,a,b]){
 const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;
 const f=v=>Math.round(255*Math.max(0,Math.min(1,v<=.0031308?12.92*v:1.055*Math.max(0,v)**(1/2.4)-.055)));
 return (f(4.0767416621*l-3.3077115913*m+.2309699292*s)<<16)|(f(-1.2684380046*l+2.6097574011*m-.3413193965*s)<<8)|f(-.0041960863*l-.7034186147*m+1.707614701*s);
}
function finalSeparation(q){
 const min=q.styleSettings.palette==='few'?.12:q.styleSettings.palette==='simple'?.12:.105;
 const metric=c=>lab(c>>16,c>>8&255,c&255),original=q.palette.map(metric),labs=original.map(x=>x.slice()),palette=q.palette.slice(),count=palette.length,counts=new Uint32Array(count);
 for(const c of q.board)if(c>=0)counts[c]++;
 const score=(v,i)=>{let s=0;for(let j=0;j<count;j++)if(j!==i&&counts[j])s+=Math.max(0,min-Math.sqrt(dist(v,labs[j])))**2;return s;};
 const bg=metric(0xe8e4d7),candidates=new Map();
 function options(i){
  if(candidates.has(i))return candidates.get(i);
  const a=original[i],out=[],seen=new Set();
  for(const x of [-2,-1,0,1,2])for(const y of [-2,-1,0,1,2])for(const z of [-2,-1,0,1,2]){
   if(x*x+y*y+z*z>6)continue;
   const rgb=rgbFromLab([a[0]+x*.024,a[1]+y*.024,a[2]+z*.024]),v=metric(rgb),delta=dist(v,a);
   if(seen.has(rgb)||delta>.065**2)continue;
   // Do not turn a contrasting material into the board background.
   if(dist(a,bg)>=.1**2&&dist(v,bg)<.1**2)continue;
   seen.add(rgb);out.push({rgb,v,delta});
  }
  candidates.set(i,out);return out;
 }
 for(let pass=0;pass<4;pass++){
  let changed=false;
  for(const i of Array.from(counts.keys()).filter(i=>counts[i]).sort((a,b)=>score(labs[b],b)-score(labs[a],a)||counts[a]-counts[b])){
   const initial=score(labs[i],i);if(initial<1e-14)continue;
   let best=null,bestScore=initial;
   for(const c of options(i)){const s=score(c.v,i);if(s<bestScore-1e-12||Math.abs(s-bestScore)<1e-12&&best&&c.delta<best.delta){best=c;bestScore=s;}}
   if(best&&bestScore<initial-1e-12){palette[i]=best.rgb;labs[i]=best.v;changed=true;}
  }if(!changed)break;
 }
 // If the source simply cannot support a separated group, merge it into
 // the nearest existing representative before level generation.
 const selected=[],remap=new Int16Array(count).fill(-1);
 for(const i of Array.from(counts.keys()).filter(i=>counts[i]).sort((a,b)=>counts[b]-counts[a]||a-b)){
  let best=-1,d=Infinity;for(let j=0;j<selected.length;j++){const v=dist(labs[i],labs[selected[j]]);if(v<d){best=j;d=v;}}
  if(d>=min*min-1e-14){best=selected.length;selected.push(i);}remap[i]=best;
 }
 const preserve=selected.length===count,colors=preserve?palette:selected.map(i=>palette[i]),board=preserve?q.board:q.board.slice(),pixels=q.pixels.slice();
 for(let i=0;i<board.length;i++)if(board[i]>=0){if(!preserve)board[i]=remap[board[i]];pixels[i]=colors[board[i]];}
 return {...q,board,pixels,palette:colors};
}
function balancedQuantize(...args){const prepared=preparePicture(...args),q=args[7]&&!args[8]?prepared:finalSeparation(prepared);if(args[7]&&dominant(q)>.5)throw Error('Для этой картины нужно больше различимых цветов. Выбери другую палитру.');return q;}
function queueQuality(l){let repeats=0,long=0;for(const q of l.queues){let run=0,last=-1;for(const b of q){run=b.color===last?run+1:1;last=b.color;if(run>1)repeats++;if(run>2)long++;}}return {long,repeats};}
// A strategic label is earned by a witnessed, legal losing sequence, not a heuristic score.
function losingSequence(l){const r=rng(l.seed^0x7f4a7c15);for(let policy=0;policy<5;policy++){const s=state(l),path=[];for(let i=0;i<Math.min(60,l.solution.length);i++){const choices=legal(s);if(!choices.length)break;let col=choices[0];if(policy===1)col=choices[choices.length-1];else if(policy===2)col=choices[Math.floor(r()*choices.length)];else if(policy===3)col=choices.reduce((a,b)=>s.queues[a][0].n>=s.queues[b][0].n?a:b);else if(policy===4){let best=Infinity;for(const c of choices){const t=clone(s),removed=move(t,c).length,v=removed-t.active.length*100;if(v<best){best=v;col=c;}}}move(s,col);path.push(col);}if(!won(s)&&!legal(s).length&&s.left>0)return path;}return null;}
function makeLevel(q,w,h,seed,columns,slots,batch,difficulty,builtIn,strategic=false){const intensity=difficulty==='hard'?3:difficulty==='normal'?2:0,make=(seed,capacity=slots)=>diversifyQueues(challenge(generate(w,h,q.board,q.pixels,q.palette,seed,columns,capacity,batch,2),intensity));let l=make(seed),quality=queueQuality(l);if(builtIn&&quality.long){const candidate=make((seed^0x6a09e667)>>>0),next=queueQuality(candidate);if(next.long<quality.long||(next.long===quality.long&&next.repeats<quality.repeats))l=candidate;}if(strategic){let losing=losingSequence(l);for(let attempt=0;!losing&&attempt<6;attempt++){const candidate=make((seed+Math.imul(attempt+1,0x9e3779b9))>>>0,Math.max(2,Math.min(slots,attempt<3?3:2))),bad=losingSequence(candidate);if(bad){l=candidate;losing=bad;}}if(losing)l={...l,strategic:true,losingSequence:losing};else if(builtIn&&seed!==42){const fallback=makeLevel(q,w,h,42,columns,slots,batch,difficulty,builtIn,true);if(fallback.strategic)return fallback;}}verify(l);return l;}
self.onmessage=e=>{const {id,kind,args}=e.data;try{let result;switch(kind){case 'generate':{const {w,h,data,seed,groups,columns,slots,batch,style,sourceArt,difficulty,builtIn,nativePrepared,curated,strategic,pictureSeed}=args;const q=balancedQuantize(w,h,data,groups,pictureSeed??seed,style,sourceArt,builtIn,nativePrepared,curated);result=makeLevel(q,w,h,seed,columns,slots,batch,difficulty,builtIn,strategic);result.styleSettings=q.styleSettings;break;}case 'preview':{const {w,h,data,groups,seed,style,sourceArt,builtIn,nativePrepared,curated}=args;result=balancedQuantize(w,h,data,groups,seed,style,sourceArt,builtIn,nativePrepared,curated);break;}case 'hint':result=hint(args.s,args.preferred,160);break;case 'shuffle':result=diversifyQueues(reshuffle(args.l,args.s,args.seed,args.batch));verify(result);result.styleSettings=args.l.styleSettings;break;case 'restore':{verify(args.l);const s=state(args.l);for(const col of args.history)move(s,col);result=s;break;}default:throw Error('unknown task');}self.postMessage({id,result});}catch(err){self.postMessage({id,error:String(err.message||err)});}};
