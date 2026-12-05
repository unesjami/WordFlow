// Pixel-derived text dissolution, independently implemented for the browser.
type Particle={x:number;y:number;vx:number;vy:number;delay:number;life:number;size:number;color:string};
export type DustSnapshot={left:number;top:number;width:number;height:number;particles:Particle[];surface?:boolean};
// Fractional spacing avoids rounding up to coarse blocks on large rows.
// Cap each effect's density to keep consecutive deletions responsive.
export function particleSpacing(width:number,height:number,budget:number){return Math.max(1,Math.sqrt(width*height/budget));}
export function captureDust(row:HTMLElement,scroll:HTMLElement,budget=10000,fine=false):DustSnapshot|null{
 const box=row.getBoundingClientRect(),width=Math.ceil(box.width),height=Math.ceil(box.height);
 if(!width||!height||width*height>400000)return null;
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return null;
 // Reconstruct the actual row surface, not the enclosing collection card.
 let surface:HTMLElement|null=row;
 while(surface&&!fine){
  const color=getComputedStyle(surface).backgroundColor;
  if(color!=='transparent'&&!/^rgba\([^)]*,\s*0\)$/.test(color)){ctx.fillStyle=color;ctx.fillRect(0,0,width,height);break;}
  surface=surface.parentElement;
 }
 const rowStyle=getComputedStyle(row);
 const border=parseFloat(rowStyle.borderBottomWidth);
 if(border>0&&rowStyle.borderBottomStyle!=='none'){
  ctx.fillStyle=rowStyle.borderBottomColor;ctx.fillRect(0,height-border,width,border);
 }
 for(const el of row.querySelectorAll<HTMLElement>('.wf-entry-english>span,.wf-entry-persian>span,.wf-entry-example')){
  const style=getComputedStyle(el),walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
  ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
  ctx.fillStyle=style.color;ctx.textBaseline='middle';ctx.direction=style.direction==='rtl'?'rtl':'ltr';ctx.textAlign=ctx.direction==='rtl'?'right':'left';
  let node:Node|null;
  while((node=walker.nextNode())){
   const value=(node.textContent??'').slice(0,fine?500:180);const range=document.createRange();let line='',bounds:DOMRect|null=null;
   // Most vocabulary entries fit on one line. Avoid per-character layout reads in that case.
   if(fine&&value.length){range.setStart(node,0);range.setEnd(node,value.length);const rects=range.getClientRects();if(rects.length===1){const r=rects[0];ctx.fillText(value,(ctx.direction==='rtl'?r.right:r.left)-box.left,r.top-box.top+r.height/2);continue;}}
   const flush=()=>{if(bounds&&line.trim())ctx.fillText(line,(ctx.direction==='rtl'?bounds.right:bounds.left)-box.left,bounds.top-box.top+bounds.height/2);line='';bounds=null;};
   let offset=0;
   for(const ch of value){range.setStart(node,offset);offset+=ch.length;range.setEnd(node,offset);const r=range.getBoundingClientRect();if(!r.width||!r.height){if(ch==='\n')flush();continue;}if(bounds&&Math.abs(bounds.top-r.top)>3)flush();line+=ch;if(!bounds)bounds=r;else{const l=Math.min(bounds.left,r.left),right=Math.max(bounds.right,r.right);bounds=new DOMRect(l,bounds.top,right-l,bounds.height);}}
   flush();
  }
 }
 // Draw the visible Lucide controls using their real SVG geometry and color.
 for(const svg of row.querySelectorAll<SVGSVGElement>('button svg')){
  const bounds=svg.getBoundingClientRect();
  if(!bounds.width||!bounds.height)continue;
  for(const shape of svg.querySelectorAll<SVGGeometryElement>('path,rect,circle,ellipse,line,polyline,polygon')){
   const matrix=shape.getScreenCTM();if(!matrix)continue;
   const style=getComputedStyle(shape);
   if(style.visibility==='hidden'||style.display==='none')continue;
   const path=new Path2D();
   const n=(name:string)=>Number(shape.getAttribute(name)||0);
   switch(shape.localName){
    case 'path':{const data=shape.getAttribute('d');if(data)path.addPath(new Path2D(data));break;}
    case 'rect':{const radius=Math.min(n('rx'),n('width')/2,n('height')/2);path.roundRect(n('x'),n('y'),n('width'),n('height'),radius);break;}
    case 'circle':path.arc(n('cx'),n('cy'),n('r'),0,Math.PI*2);break;
    case 'ellipse':path.ellipse(n('cx'),n('cy'),n('rx'),n('ry'),0,0,Math.PI*2);break;
    case 'line':path.moveTo(n('x1'),n('y1'));path.lineTo(n('x2'),n('y2'));break;
    default:{
     const points=(shape.getAttribute('points')??'').trim().split(/[\s,]+/).map(Number);
     if(points.length>=2){path.moveTo(points[0],points[1]);for(let j=2;j+1<points.length;j+=2)path.lineTo(points[j],points[j+1]);if(shape.localName==='polygon')path.closePath();}
    }
   }
   ctx.save();ctx.setTransform(matrix.a,matrix.b,matrix.c,matrix.d,matrix.e-box.left,matrix.f-box.top);
   if(style.fill!=='none'){ctx.fillStyle=style.fill;ctx.fill(path);}
   if(style.stroke!=='none'&&parseFloat(style.strokeWidth)>0){ctx.strokeStyle=style.stroke;ctx.lineWidth=parseFloat(style.strokeWidth);ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke(path);}
   ctx.restore();
  }
 }
 const clip=scroll.getBoundingClientRect();
 const xStart=Math.max(0,Math.ceil(clip.left-box.left)),xEnd=Math.min(width,Math.floor(clip.right-box.left));
 const yStart=Math.max(0,Math.ceil(clip.top-box.top)),yEnd=Math.min(height,Math.floor(clip.bottom-box.top));
 const visibleWidth=xEnd-xStart,visibleHeight=yEnd-yStart;
 if(visibleWidth<=0||visibleHeight<=0)return null;
 const pixels=ctx.getImageData(0,0,width,height).data,particles:Particle[]=[];
 if(fine){
  // Sample actual ink, not the blank row background. Keep the visible dots
  // under a CSS pixel even when a dense list needs adaptive subsampling.
  let count=0;
  for(let y=yStart;y<yEnd;y++)for(let x=xStart;x<xEnd;x++)if(pixels[(y*width+x)*4+3]>=40)count++;
  const stride=Math.max(1,Math.ceil(count/Math.max(1,budget)));
  let seen=0;
  for(let y=yStart;y<yEnd;y++)for(let x=xStart;x<xEnd;x++){
   const k=(y*width+x)*4;if(pixels[k+3]<40)continue;
   if(seen++%stride!==0)continue;
   const alpha=Math.round(pixels[k+3]/32)*32/255;
   particles.push({x:x-xStart,y:y-yStart,vx:(Math.random()-.5)*34,vy:-42-Math.random()*92,delay:(1-(y-yStart)/Math.max(1,visibleHeight))*.08+Math.random()*.045,life:.30+Math.random()*.30,size:.65+Math.random()*.35,color:'rgba('+pixels[k]+','+pixels[k+1]+','+pixels[k+2]+','+Math.min(1,alpha)+')'});
  }
  particles.sort((a,b)=>a.color<b.color?-1:a.color>b.color?1:0);
  return {left:box.left+xStart,top:box.top+yStart,width:visibleWidth,height:visibleHeight,particles,surface:false};
 }
 const step=particleSpacing(visibleWidth,visibleHeight,budget);
 const addParticle=(x:number,y:number,size:number)=>{
  const k=(Math.floor(y)*width+Math.floor(x))*4;if(pixels[k+3]<40)return;
  particles.push({x:x-xStart,y:y-yStart,vx:-24-Math.random()*100,vy:(Math.random()-.5)*100,delay:(x-xStart)/visibleWidth*.12+Math.random()*.08,life:.30+Math.random()*.30,size,color:'rgba('+pixels[k]+','+pixels[k+1]+','+pixels[k+2]+','+pixels[k+3]/255+')'});
 };
 for(let y=yStart;y<yEnd;y+=step)for(let x=xStart;x<xEnd;x+=step)addParticle(x,y,step);
 // Sample the bottom separator explicitly so a 1px border is not missed by
 // the coarser surface sampling grid.
 if(border>0&&yEnd>=height-1&&height-1>=yStart){
  for(let x=xStart;x<xEnd;x+=budget<10000?Math.max(1,step/2):1)addParticle(x,height-1,1);
 }
 return {left:box.left+xStart,top:box.top+yStart,width:visibleWidth,height:visibleHeight,particles,surface:true};
}
// Reconstruct the small toast surface at native CSS pixel resolution. No DOM
// screenshot library, remote assets or additional dependency are required.
export function captureUndoDust(card:HTMLElement):DustSnapshot|null{
 const box=card.getBoundingClientRect(),style=getComputedStyle(card);
 if(!box.width||!box.height||style.visibility==='hidden'||style.display==='none')return null;
 const parent=card.parentElement;
 const area=parent?.getBoundingClientRect();
 const expanded=card.closest('.wf-undo-stack')?.getAttribute('data-expanded')==='true';
 const next=card.nextElementSibling?.getBoundingClientRect();
 const covered=card.dataset.covered==='true';
 const top=Math.max(box.top,expanded&&area?area.top:0);
 const bottom=Math.min(box.bottom,expanded&&area?area.bottom:window.innerHeight,covered&&next?next.top:Infinity);
 const visibleHeight=Math.floor(bottom-top);
 const width=Math.ceil(box.width),height=Math.ceil(box.height);
 if(visibleHeight<2||width*height>30000)return null;
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return null;
 const radius=Math.min(height/2,parseFloat(style.borderTopLeftRadius)||11);
 ctx.beginPath();ctx.roundRect(.5,.5,width-1,height-1,radius);
 ctx.fillStyle=style.backgroundColor;ctx.fill();
 ctx.strokeStyle=style.borderTopColor;ctx.lineWidth=1;ctx.stroke();
 if(!covered){
  for(const el of card.querySelectorAll<HTMLElement>('.wf-undo-description [role="status"],button,.wf-undo-count>span')){
   const bounds=el.getBoundingClientRect(),textStyle=getComputedStyle(el);
   if(!bounds.width||textStyle.visibility==='hidden')continue;
   ctx.font=textStyle.fontWeight+' '+textStyle.fontSize+' '+textStyle.fontFamily;
   ctx.textBaseline='middle';ctx.fillStyle=textStyle.color;
   ctx.textAlign='center';ctx.fillText(el.textContent??'',bounds.left-box.left+bounds.width/2,bounds.top-box.top+bounds.height/2);
  }
  const ring=card.querySelector<HTMLElement>('.wf-undo-ring');
  if(ring){
   const bounds=ring.getBoundingClientRect(),track=ring.querySelector('.wf-undo-ring-bg');
   ctx.beginPath();ctx.arc(bounds.left-box.left+bounds.width/2,bounds.top-box.top+bounds.height/2,bounds.width*11/28,0,Math.PI*2);
   ctx.lineWidth=1.7;ctx.strokeStyle=track?getComputedStyle(track).stroke:style.borderTopColor;ctx.stroke();
  }
 }
 const pixels=ctx.getImageData(0,0,width,height).data,particles:Particle[]=[];
 const yStart=Math.max(0,Math.floor(top-box.top)),yEnd=Math.min(height,Math.ceil(bottom-box.top));
 const step=particleSpacing(width,visibleHeight,6500);
 for(let y=yStart;y<yEnd;y+=step)for(let x=0;x<width;x+=step){
  const k=(Math.floor(y)*width+Math.floor(x))*4;if(pixels[k+3]<40)continue;
  particles.push({x,y:y-yStart,vx:-24-Math.random()*100,vy:(Math.random()-.5)*100,delay:x/width*.12+Math.random()*.08,life:.30+Math.random()*.30,size:step,color:'rgba('+pixels[k]+','+pixels[k+1]+','+pixels[k+2]+','+pixels[k+3]/255+')'});
 }
 return {left:box.left,top:box.top+yStart,width,height:visibleHeight,particles,surface:true};
}
export function playDust(snapshot:DustSnapshot,scroll:HTMLElement|null,zIndex=60,onComplete:()=>void=()=>{},durationMs?:number):()=>void{
 if(!snapshot.particles.length||document.hidden||window.matchMedia('(prefers-reduced-motion: reduce)').matches){onComplete();return ()=>{};}
 const pad=36,canvas=document.createElement('canvas'),w=snapshot.width+pad*2,h=snapshot.height+pad*2;
 const left=snapshot.left-pad,top=snapshot.top-pad,clip=scroll?.getBoundingClientRect()??{top:0,left:0,right:window.innerWidth,bottom:window.innerHeight};
 canvas.width=w;canvas.height=h;
 Object.assign(canvas.style,{position:'fixed',left:left+'px',top:top+'px',width:w+'px',height:h+'px',pointerEvents:'none',zIndex:String(zIndex),clipPath:'inset('+Math.max(0,clip.top-top)+'px '+Math.max(0,left+w-clip.right)+'px '+Math.max(0,top+h-clip.bottom)+'px '+Math.max(0,clip.left-left)+'px)'});
 canvas.setAttribute('aria-hidden','true');const ctx=canvas.getContext('2d');if(!ctx){onComplete();return ()=>{};}
 document.body.append(canvas);let frame=0,stopped=false;const start=performance.now();
 const stop=()=>{if(stopped)return;stopped=true;cancelAnimationFrame(frame);canvas.remove();scroll?.removeEventListener('scroll',stop);window.removeEventListener('resize',stop);document.removeEventListener('visibilitychange',stop);onComplete();};
 scroll?.addEventListener('scroll',stop,{passive:true});window.addEventListener('resize',stop,{passive:true});document.addEventListener('visibilitychange',stop);
 const draw=(now:number)=>{if(stopped||(scroll&&!scroll.isConnected)){stop();return;}const elapsed=(now-start)/1000*(durationMs?800/Math.max(1,durationMs):1);ctx.clearRect(0,0,w,h);let alive=false;let previousColor='';
 for(const p of snapshot.particles){const t=Math.max(0,elapsed-p.delay),f=t/p.life;if(f>=1)continue;alive=true;ctx.globalAlpha=1-f*f;if(previousColor!==p.color){ctx.fillStyle=p.color;previousColor=p.color;}const size=snapshot.surface?p.size*Math.max(.22,1-f*.78):p.size;ctx.fillRect(pad+p.x+p.vx*t*t,pad+p.y+p.vy*t-20*t*t,size,size);}
 if(alive)frame=requestAnimationFrame(draw);else stop();};draw(start);return stop;
}

// A single clipped canvas and animation loop for all overlapping history rows.
// Canvas allocation and listeners do not grow with the number of rows.
export function createHistoryDustRenderer(scroll:HTMLElement){
 const clip=scroll.getBoundingClientRect(),left=Math.max(0,clip.left),top=Math.max(0,clip.top);
 const w=Math.min(window.innerWidth,clip.right)-left,h=Math.min(window.innerHeight,clip.bottom)-top;
 if(w<=0||h<=0)return null;
 const canvas=document.createElement('canvas'),scale=Math.min(window.devicePixelRatio||1,2,Math.sqrt(2500000/(w*h)));
 canvas.width=Math.max(1,Math.ceil(w*scale));canvas.height=Math.max(1,Math.ceil(h*scale));
 Object.assign(canvas.style,{position:'fixed',left:left+'px',top:top+'px',width:w+'px',height:h+'px',pointerEvents:'none',zIndex:'60'});
 canvas.setAttribute('aria-hidden','true');const ctx=canvas.getContext('2d');if(!ctx)return null;
 ctx.scale(scale,scale);document.body.append(canvas);
 type Batch={snapshot:DustSnapshot;start:number;duration:number;done:()=>void};
 let batches:Batch[]=[],frame=0,closed=false;
 function draw(now:number){
  frame=0;if(closed||!ctx)return;
  ctx.clearRect(0,0,w,h);
  const active:Batch[]=[];
  for(const batch of batches){
   const elapsed=Math.max(0,now-batch.start)/Math.max(1,batch.duration)*.72;
   const {snapshot}=batch,ox=snapshot.left-left,oy=snapshot.top-top;
   let alive=false,lastColor='',lastAlpha=-1;
   for(const p of snapshot.particles){
    const t=Math.max(0,elapsed-p.delay),f=t/p.life;if(f>=1)continue;
    alive=true;
    const alpha=Math.ceil((1-f*f)*16)/16;
    if(alpha!==lastAlpha){ctx.globalAlpha=alpha;lastAlpha=alpha;}
    if(p.color!==lastColor){ctx.fillStyle=p.color;lastColor=p.color;}
    const size=p.size*Math.max(.35,1-f*.65);
    ctx.fillRect(ox+p.x+p.vx*t*t,oy+p.y+p.vy*t-20*t*t,size,size);
   }
   if(alive&&now-batch.start<batch.duration)active.push(batch);else batch.done();
  }
  batches=active;
  if(batches.length)frame=requestAnimationFrame(draw);
 }
 return {
  add(snapshot:DustSnapshot,duration:number,done:()=>void){
   if(closed||!snapshot.particles.length){done();return;}
   batches.push({snapshot,start:performance.now(),duration,done});
   if(!frame)frame=requestAnimationFrame(draw);
  },
  dispose(){
   if(closed)return;closed=true;cancelAnimationFrame(frame);canvas.remove();
   const remaining=batches;batches=[];remaining.forEach(batch=>batch.done());
  }
 };
}
