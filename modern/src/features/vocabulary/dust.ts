// Pixel-derived text dissolution, independently implemented for the browser.
type Particle={x:number;y:number;vx:number;vy:number;delay:number;life:number;size:number;color:string};
export type DustSnapshot={left:number;top:number;width:number;height:number;particles:Particle[];surface?:boolean};
export function captureDust(row:HTMLElement):DustSnapshot|null{
 const box=row.getBoundingClientRect(),width=Math.ceil(box.width),height=Math.ceil(box.height);
 if(!width||!height||width*height>400000)return null;
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return null;
 for(const el of row.querySelectorAll<HTMLElement>('.wf-entry-english>span,.wf-entry-persian>span,.wf-entry-example')){
  const style=getComputedStyle(el),walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
  ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
  ctx.fillStyle=style.color;ctx.textBaseline='middle';ctx.direction=style.direction==='rtl'?'rtl':'ltr';ctx.textAlign=ctx.direction==='rtl'?'right':'left';
  let node:Node|null;
  while((node=walker.nextNode())){
   const value=(node.textContent??'').slice(0,180);const range=document.createRange();let line='',bounds:DOMRect|null=null;
   const flush=()=>{if(bounds&&line.trim())ctx.fillText(line,(ctx.direction==='rtl'?bounds.right:bounds.left)-box.left,bounds.top-box.top+bounds.height/2);line='';bounds=null;};
   let offset=0;
   for(const ch of value){range.setStart(node,offset);offset+=ch.length;range.setEnd(node,offset);const r=range.getBoundingClientRect();if(!r.width||!r.height){if(ch==='\n')flush();continue;}if(bounds&&Math.abs(bounds.top-r.top)>3)flush();line+=ch;if(!bounds)bounds=r;else{const l=Math.min(bounds.left,r.left),right=Math.max(bounds.right,r.right);bounds=new DOMRect(l,bounds.top,right-l,bounds.height);}}
   flush();
  }
 }
 const pixels=ctx.getImageData(0,0,width,height).data,particles:Particle[]=[];
 const step=Math.max(1,Math.ceil(Math.sqrt(width*height/18000)));
 for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step){const k=(y*width+x)*4;if(pixels[k+3]<65)continue;const rand=Math.random();particles.push({x,y,vx:-28-Math.random()*100,vy:(Math.random()-.55)*90,delay:x/width*.06+Math.random()*.04,life:.23+Math.random()*.25,size:step*(.7+rand*.6),color:'rgba('+pixels[k]+','+pixels[k+1]+','+pixels[k+2]+','+pixels[k+3]/255+')'});}
 if(particles.length>650){const stride=Math.ceil(particles.length/650);return {left:box.left,top:box.top,width,height,particles:particles.filter((_,i)=>i%stride===0)};}
 return {left:box.left,top:box.top,width,height,particles};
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
 const step=Math.max(2,Math.ceil(Math.sqrt(width*visibleHeight/3200)));
 for(let y=yStart;y<yEnd;y+=step)for(let x=0;x<width;x+=step){
  const k=(y*width+x)*4;if(pixels[k+3]<40)continue;
  particles.push({x,y:y-yStart,vx:-24-Math.random()*100,vy:(Math.random()-.5)*100,delay:x/width*.12+Math.random()*.08,life:.30+Math.random()*.30,size:step,color:'rgba('+pixels[k]+','+pixels[k+1]+','+pixels[k+2]+','+pixels[k+3]/255+')'});
 }
 return {left:box.left,top:box.top+yStart,width,height:visibleHeight,particles,surface:true};
}
export function playDust(snapshot:DustSnapshot,scroll:HTMLElement|null,zIndex=60):()=>void{
 if(!snapshot.particles.length||document.hidden||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return ()=>{};
 const pad=36,canvas=document.createElement('canvas'),w=snapshot.width+pad*2,h=snapshot.height+pad*2;
 const left=snapshot.left-pad,top=snapshot.top-pad,clip=scroll?.getBoundingClientRect()??{top:0,left:0,right:window.innerWidth,bottom:window.innerHeight};
 canvas.width=w;canvas.height=h;
 Object.assign(canvas.style,{position:'fixed',left:left+'px',top:top+'px',width:w+'px',height:h+'px',pointerEvents:'none',zIndex:String(zIndex),clipPath:'inset('+Math.max(0,clip.top-top)+'px '+Math.max(0,left+w-clip.right)+'px '+Math.max(0,top+h-clip.bottom)+'px '+Math.max(0,clip.left-left)+'px)'});
 canvas.setAttribute('aria-hidden','true');const ctx=canvas.getContext('2d');if(!ctx)return ()=>{};
 document.body.append(canvas);let frame=0,stopped=false;const start=performance.now();
 const stop=()=>{if(stopped)return;stopped=true;cancelAnimationFrame(frame);canvas.remove();scroll?.removeEventListener('scroll',stop);window.removeEventListener('resize',stop);document.removeEventListener('visibilitychange',stop);};
 scroll?.addEventListener('scroll',stop,{passive:true});window.addEventListener('resize',stop,{passive:true});document.addEventListener('visibilitychange',stop);
 const draw=(now:number)=>{if(stopped||(scroll&&!scroll.isConnected)){stop();return;}const elapsed=(now-start)/1000;ctx.clearRect(0,0,w,h);let alive=false;
 for(const p of snapshot.particles){const t=Math.max(0,elapsed-p.delay),f=t/p.life;if(f>=1)continue;alive=true;ctx.globalAlpha=1-f*f;ctx.fillStyle=p.color;const size=snapshot.surface?p.size*Math.max(.3,1-f*.7):p.size;ctx.fillRect(pad+p.x+p.vx*t*t,pad+p.y+p.vy*t-20*t*t,size,size);}
 if(alive)frame=requestAnimationFrame(draw);else stop();};draw(start);return stop;
}
