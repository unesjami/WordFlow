import { useEffect, useState, useRef } from 'react';
import type { FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './services/supabase';
import { motion, MotionConfig, AnimatePresence, useReducedMotion } from 'motion/react';
import { Eye, EyeOff, RefreshCw, ArrowLeft, AlertCircle, Languages, Brain, Check, ArrowRight, Layers, BookOpen, ListChecks, Keyboard, Headphones, TextCursorInput, Trophy, Plus, Volume2, Pause, Play } from 'lucide-react';
import './features/auth/auth-preview.css';
import { OtpInput } from './features/auth/OtpInput';
import { Vocabulary } from './features/vocabulary/Vocabulary';


// Use one delegated tooltip for current and dynamically mounted controls.
function useWordFlowTooltips(){
 useEffect(()=>{
  const tip=document.createElement('div');
  tip.className='wf-custom-tooltip';tip.setAttribute('aria-hidden','true');document.body.appendChild(tip);
  let active:HTMLElement|null=null;
  const selector='[title],[data-wf-tooltip]';
  const convert=(root:ParentNode)=>{for(const node of root.querySelectorAll<HTMLElement>('button[title],a[title],[role="button"][title]')){const label=node.getAttribute('title');if(label){node.dataset.wfTooltip=label;node.removeAttribute('title');}}};
  convert(document);
  const observer=new MutationObserver(records=>{for(const record of records){if(record.type==='attributes'&&record.target instanceof HTMLElement){const node=record.target;if(node.matches('button[title],a[title],[role="button"][title]')){const label=node.getAttribute('title');if(label){node.dataset.wfTooltip=label;node.removeAttribute('title');}}}else for(const node of record.addedNodes){if(node instanceof HTMLElement){if(node.matches('button[title],a[title],[role="button"][title]')){const label=node.getAttribute('title');if(label){node.dataset.wfTooltip=label;node.removeAttribute('title');}}convert(node);}}}if(active&&!active.isConnected)hide();});
  function hide(){active=null;tip.dataset.visible='false';}
  function show(node:HTMLElement){
   // Only explicitly useful tooltips survive; accessible names remain intact.
   if(!node.matches('.wf-pronounce,.wf-sidebar-toggle,.wf-nav-button')||
      (node.matches('.wf-nav-button')&&!node.closest('.wf-workspace[data-sidebar-collapsed="true"]'))||
      node.matches('.wf-pronounce')&&node.innerText.trim()){hide();return;}
   const raw=node.dataset.wfTooltip||node.getAttribute('title');if(!raw)return;
   const label=node.classList.contains('wf-pronounce')?'Pronounce':raw;
   active=node;tip.textContent=label;const rect=node.getBoundingClientRect();const width=tip.offsetWidth,height=tip.offsetHeight;
   tip.style.left=Math.max(8,Math.min(window.innerWidth-width-8,rect.left+(rect.width-width)/2))+'px';
   tip.style.top=(rect.bottom+8+height<=window.innerHeight?rect.bottom+8:Math.max(8,rect.top-height-8))+'px';tip.dataset.visible='true';
  }
  function target(event:Event){return event.target instanceof Element?event.target.closest<HTMLElement>(selector):null;}
  function over(event:PointerEvent){if(event.pointerType!=='mouse')return;const node=target(event);if(node?.dataset.wfTooltip&&node!==active)show(node);}
  function out(event:PointerEvent){if(active&&!(event.relatedTarget instanceof Node&&active.contains(event.relatedTarget)))hide();}
  function focus(event:FocusEvent){const node=target(event);if(node?.dataset.wfTooltip&&node.matches(':focus-visible'))show(node);}
  function key(event:KeyboardEvent){if(event.key==='Escape')hide();}
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['title']});
  document.addEventListener('pointerover',over);document.addEventListener('pointerout',out);document.addEventListener('focusin',focus);document.addEventListener('focusout',hide);document.addEventListener('keydown',key);document.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);
  return()=>{observer.disconnect();tip.remove();document.removeEventListener('pointerover',over);document.removeEventListener('pointerout',out);document.removeEventListener('focusin',focus);document.removeEventListener('focusout',hide);document.removeEventListener('keydown',key);document.removeEventListener('scroll',hide,true);window.removeEventListener('resize',hide);};
 },[]);
}

// Track the actual visible viewport, including iOS overlay keyboards.
// CSS owns layout; no React renders or polling are needed for keyboard changes.
function useMobileKeyboard(){
 useEffect(()=>{
  const root=document.documentElement,viewport=window.visualViewport;
  const mobile=window.matchMedia('(max-width:760px), (pointer:coarse) and (max-width:1000px)');
  let frame=0,baseline=0,lastWidth=0,keyboardOpen=false;
  const editable=()=>{const node=document.activeElement;return node instanceof HTMLElement&&node.matches('textarea:not([readonly]):not([disabled]),input:not([readonly]):not([disabled]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]):not([type=range]):not([type=hidden]):not([type=color]),[contenteditable=true]')?node:null;};
  function update(){
   frame=0;
   if(!mobile.matches){root.removeAttribute('data-wf-keyboard');root.style.removeProperty('--wf-visible-height');root.style.removeProperty('--wf-visible-top');baseline=0;lastWidth=0;keyboardOpen=false;return;}
   const height=viewport?.height??window.innerHeight,width=window.innerWidth,scale=viewport?.scale??1,field=editable();
   if(Math.abs(width-lastWidth)>40){baseline=0;lastWidth=width;keyboardOpen=false;}
   if(Math.abs(scale-1)>.03)return;
   const full=Math.max(window.innerHeight,document.documentElement.clientHeight,height);
   if(!field&&!keyboardOpen)baseline=full;
   else baseline=Math.max(baseline,full);
   const lost=baseline-height;
   const open=lost>Math.max(110,baseline*.17)&&!!(field||keyboardOpen);
   root.dataset.wfKeyboard=open?'open':'closed';
   if(open){
    root.style.setProperty('--wf-visible-height',Math.round(height)+'px');
    root.style.setProperty('--wf-visible-top',Math.round(viewport?.offsetTop??0)+'px');
    if(!keyboardOpen&&field){
     const rect=field.getBoundingClientRect(),top=viewport?.offsetTop??0;
     if(rect.top<top||rect.bottom>top+height-12)field.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'});
    }
   }else{
    root.style.removeProperty('--wf-visible-height');root.style.removeProperty('--wf-visible-top');
    if(!field)baseline=full;
   }
   keyboardOpen=open;
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(update);}
  function rotate(){baseline=0;lastWidth=0;keyboardOpen=false;schedule();}
  schedule();viewport?.addEventListener('resize',schedule);viewport?.addEventListener('scroll',schedule);
  window.addEventListener('resize',schedule);window.addEventListener('orientationchange',rotate);document.addEventListener('focusin',schedule);document.addEventListener('focusout',schedule);mobile.addEventListener('change',schedule);
  return()=>{cancelAnimationFrame(frame);viewport?.removeEventListener('resize',schedule);viewport?.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);window.removeEventListener('orientationchange',rotate);document.removeEventListener('focusin',schedule);document.removeEventListener('focusout',schedule);mobile.removeEventListener('change',schedule);root.removeAttribute('data-wf-keyboard');root.style.removeProperty('--wf-visible-height');root.style.removeProperty('--wf-visible-top');};
 },[]);
}
const journeyStages=[{label:'Translate',Icon:Languages},{label:'Prepare',Icon:Layers},{label:'Learn',Icon:BookOpen},{label:'Recall',Icon:Brain},{label:'Choice',Icon:ListChecks},{label:'Typing',Icon:Keyboard},{label:'Listen',Icon:Headphones},{label:'Blank',Icon:TextCursorInput},{label:'Finish',Icon:Trophy}];
function AuthPreview(){
 const [tick,setTick]=useState(0);
 const [paused,setPaused]=useState(false);
 const [reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
 useEffect(()=>{
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const update=()=>setReduced(media.matches);
  media.addEventListener('change',update);
  return()=>media.removeEventListener('change',update);
 },[]);
 useEffect(()=>{
  if(reduced||paused||tick>=180)return;
  const timer=window.setInterval(()=>{if(!document.hidden)setTick(t=>Math.min(180,t+1));},220);
  return()=>window.clearInterval(timer);
 },[paused,reduced,tick>=180]);
 const t=reduced?180:tick;
 const stage=Math.min(8,Math.floor(t/20));
 const phase=t%20,done=stage===8;
 const answer=phase>=11;
 const workspaceRef=useRef<HTMLDivElement>(null);
 const pointerRef=useRef<HTMLDivElement>(null);
 const completed=t>=180;
 const typing=stage===0&&phase>=4&&phase<12||stage===5&&phase>=9&&phase<17||stage===6&&phase>=14&&phase<18||stage===7&&phase>=12&&phase<16;
 // Every pointer appearance corresponds to an actual action or a brief reading cue.
 const cue=stage===0?(phase<12?{target:'.wf-journey-translation>div:first-child',start:0,click:2,end:4}:{target:'.wf-journey-action',start:12,click:17,end:20})
  :stage===1?(phase<10?{target:'.wf-journey-word',start:0,click:7,end:10}:{target:'.wf-journey-action',start:10,click:17,end:20})
  :stage===2?{target:'.wf-journey-card',start:2,click:-1,end:9}
  :stage===3?{target:'.wf-journey-card',start:3,click:11,end:15}
  :stage===4?{target:'.wf-journey-options>span:nth-child(2)',start:2,click:11,end:15}
  :stage===5?{target:'.wf-journey-input',start:0,click:7,end:9}
  :stage===6?(phase<9?{target:'.wf-journey-audio',start:0,click:7,end:9}:{target:'.wf-journey-input',start:9,click:13,end:14})
  :stage===7?{target:'.wf-journey-blank',start:2,click:10,end:12}
  :{target:'.wf-journey-finish',start:0,click:-1,end:0};
 const target=cue.target;
 const pointerActive=!typing&&!done&&phase>=cue.start&&phase<cue.end;
 const clicking=!paused&&!reduced&&pointerActive&&cue.click>=0&&phase>=cue.click&&phase<cue.click+2;
 const pointerRoute=cue.click<0?(phase<cue.start+3?'approach':'leave'):phase<cue.click-2?'approach':phase>=cue.click+2?'leave':'target';
 const zoomed=!reduced&&!done&&phase>=4&&phase<18;
 useEffect(()=>{
  const workspace=workspaceRef.current,pointer=pointerRef.current;
  if(!workspace||!pointer||reduced||done)return;
  let frame=0;
  let focused:HTMLElement|null=null;
  const measure=()=>{
   frame=0;
   const scene=workspace.querySelector<HTMLElement>('[data-journey-stage="'+stage+'"]');
   const element=scene?.querySelector<HTMLElement>(target);
   if(!element)return;
   // Place the pointer tip just inside the lower-right edge, not over the text.
   let x=element.offsetWidth-3,y=element.offsetHeight-1;
   let node:HTMLElement|null=element;
   while(node&&node!==workspace){x+=node.offsetLeft;y+=node.offsetTop;node=node.offsetParent as HTMLElement|null;}
   if(node!==workspace)return;
   if(focused!==element){
    focused?.removeAttribute('data-journey-focus');
    focused=element;
    focused.dataset.journeyFocus='true';
   }
   pointer.style.left=Math.max(6,Math.min(workspace.clientWidth-24,x))+'px';
   pointer.style.top=Math.max(6,Math.min(workspace.clientHeight-23,y))+'px';
   pointer.dataset.ready='true';
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
  const observer=new MutationObserver(schedule);
  observer.observe(workspace,{childList:true,subtree:true});
  const resize=new ResizeObserver(schedule);resize.observe(workspace);
  schedule();
  return()=>{cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();focused?.removeAttribute('data-journey-focus');};
 },[stage,target,reduced,done]);
 return <section className="wf-journey" aria-label="WordFlow example: translate a word, learn it, recall it, choose an answer, type it, listen, fill a blank and complete a practice session">
  <div className="wf-journey-window" data-paused={paused}>
   <div className="wf-journey-workspace" ref={workspaceRef} data-typing={typing&&!reduced}>
    <header><AnimatePresence mode="wait" initial={false}><motion.span className="wf-journey-stage-title" key={stage} initial={reduced?false:{opacity:0,y:5}} animate={{opacity:1,y:0}} exit={reduced?{opacity:1}:{opacity:0,y:-4}} transition={{duration:reduced?0:.25,ease:[.4,0,.2,1]}}>{["Translate","Prepare practice","Learn","Recall the meaning","Multiple choice","Typing","Listening & dictation","Fill in the blank","Complete"][stage]}</motion.span></AnimatePresence>{!reduced&&<button className="wf-journey-pause" type="button" onClick={()=>{if(completed){setTick(0);setPaused(false);}else setPaused(v=>!v);}} aria-label={completed?"Replay demonstration":paused?"Resume demonstration":"Pause demonstration"}>{completed?<RefreshCw size={15}/>:paused?<Play size={15}/>:<Pause size={15}/>}</button>}</header>
    <div className="wf-journey-progress" role="progressbar" aria-label="Example learning progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(t/180*100)}><i style={{width:(Math.min(1,t/180)*100)+'%'}}/></div>
    <AnimatePresence mode="wait" initial={false}><motion.div key={stage} className="wf-journey-scene" aria-hidden="true" data-journey-stage={stage} initial={reduced?false:{opacity:0,y:8,scale:.99}} animate={{opacity:1,y:0,scale:zoomed?1.022:1}} exit={reduced?{opacity:1}:{opacity:0,y:-6,scale:.99}} transition={{duration:reduced?0:.42,ease:[.42,0,.25,1],scale:{duration:reduced?0:.85,ease:[.45,0,.2,1]}}}>
     {stage===0?<><div className="wf-journey-translation"><div><small>English</small><strong>{'Progress'.slice(0,Math.max(0,Math.min(8,phase-3)))}<i className="wf-journey-caret"/></strong></div><div><small>دری</small><strong lang="fa-AF" dir="rtl">{phase>=12?'پیشرفت':''}</strong></div></div><div className="wf-journey-action" data-selected={phase>=17}>{phase>=17?<Check size={16}/>:<Plus size={16}/>} {phase>=17?'Added to Memorize':'Memorize'}</div></>
     :stage===1?<><div className="wf-journey-word"><span className="wf-journey-check"><Check size={16}/></span><strong>Progress</strong><span lang="fa-AF">پیشرفت</span></div><div className="wf-journey-action">Start practice <ArrowRight size={16}/></div></>
     :stage===2?<><div className="wf-journey-card"><strong>Progress</strong><span lang="fa-AF">پیشرفت</span></div></>
     :stage===3?<><div className="wf-journey-card"><strong>Progress</strong><span lang="fa-AF" className={answer?'wf-journey-reveal':'wf-journey-hidden'}>{answer?'پیشرفت':'···'}</span></div><div className="wf-journey-feedback">{answer&&<><Check size={15}/> Remembered</>}</div></>
     :stage===4?<><strong className="wf-journey-question">Progress</strong><div className="wf-journey-options">{['تلاش','پیشرفت','امید'].map((v,i)=><span key={v} data-correct={answer&&i===1} lang="fa-AF">{v}{answer&&i===1&&<Check size={15}/>}</span>)}</div></>
     :stage===5?<><strong className="wf-journey-question" lang="fa-AF">پیشرفت</strong><div className="wf-journey-input">{'Progress'.slice(0,Math.max(0,Math.min(8,phase-8)))}<i className="wf-journey-caret"/></div><div className="wf-journey-feedback">{phase>=17&&<><Check size={15}/> Correct</>}</div></>
     :stage===6?<><div className="wf-journey-audio"><Volume2 size={23}/>{[0,1,2,3,4].map(i=><i key={i} style={{animationDelay:i*.12+'s'}}/>)}</div><div className="wf-journey-input">{'Progress'.slice(0,Math.max(0,Math.min(8,(phase-13)*2)))}</div><div className="wf-journey-feedback">{phase>=17&&<><Check size={15}/> Correct</>}</div></>
     :stage===7?<><div className="wf-journey-card"><strong>Small steps make <span className="wf-journey-blank">{phase<12?'______':'progress'.slice(0,Math.min(8,(phase-11)*2))}</span>.</strong></div><div className="wf-journey-feedback">{phase>=16&&<><Check size={15}/> Correct</>}</div></>
     :<div className="wf-journey-finish"><span><Trophy size={36}/></span><strong>Session complete!</strong><div><Check size={16}/> 1 word learned</div></div>}
    </motion.div></AnimatePresence>
    {!reduced&&!done&&<div className="wf-journey-pointer" ref={pointerRef} data-clicking={clicking} data-typing={typing} data-active={pointerActive} data-route={pointerRoute} aria-hidden="true"><span className="wf-journey-pointer-pulse"/><svg className="wf-journey-cursor-shape" viewBox="0 0 32 32" width="22" height="22"><path d="M7.1 4.1C5 2.9 2.8 4.5 3.2 6.9L7 28c.4 2.4 3.1 2.8 4.4.9l5.5-8.4 10-2.1c2.5-.5 2.9-3.5.7-4.8Z" fill="var(--ink)" stroke="var(--surface)" strokeWidth="1.25" strokeLinejoin="round"/></svg><svg className="wf-journey-click-rays" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2.7" strokeLinecap="round"><path d="M12 7l-3-4M7 14l-5-1M19 5l1-4"/></svg></div>}
    <div className="wf-journey-nodes" aria-hidden="true" style={{gridTemplateColumns:journeyStages.map((_,i)=>i===stage?"minmax(58px,2.6fr)":"minmax(0,1fr)").join(" ")}}>{journeyStages.map(({label,Icon:Step},i)=>{const complete=i<stage||completed;return <span key={label} data-current={i===stage} data-complete={complete}><i>{complete?<svg className="wf-journey-step-check" key="complete" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path pathLength="1" d="m5 12 4 4L19 6"/></svg>:<Step size={12}/>}</i><small>{label}</small></span>})}</div>
   </div>
  </div>
 </section>;
}

export function App() {
  const reduceAuthMotion=useReducedMotion();
  useWordFlowTooltips();
  useMobileKeyboard();
  const [theme,setTheme]=useState<'system'|'light'|'dark'>(()=>{try{const t=localStorage.getItem('wf-appearance');return t==='light'||t==='dark'?t:'system';}catch{return 'system';}});
  useEffect(()=>{document.documentElement.dataset.theme=theme;try{localStorage.setItem('wf-appearance',theme);}catch{}},[theme]);
  const [session,setSession]=useState<Session|null>(null);
  const [ready,setReady]=useState(false);
  const [startupError,setStartupError]=useState(false);
  const [startupAttempt,setStartupAttempt]=useState(0);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [showPassword,setShowPassword]=useState(false);
  const [signup,setSignup]=useState(()=>{try{return localStorage.getItem('wf-auth-visited')!=='1';}catch{return false;}});
  useEffect(()=>{try{localStorage.setItem('wf-auth-visited','1');}catch{}},[]);
  const [googleBusy,setGoogleBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [email,setEmail]=useState('');
  const [pendingEmail,setPendingEmail]=useState('');
  const [otp,setOtp]=useState('');

  const verifying=!!pendingEmail&&pendingEmail===email.trim();
  const verifyLock=useRef(false);
  async function verifyCode(e:FormEvent<HTMLFormElement>){e.preventDefault();if(verifyLock.current||busy||resendBusy||googleBusy||!verifying||!/^\d{6}$/.test(otp))return;verifyLock.current=true;setBusy(true);setError('');setNotice('');try{const {data,error}=await supabase.auth.verifyOtp({email:pendingEmail,token:otp,type:'email'});if(error)throw error;setOtp('');setPendingEmail('');if(!data.session){setSignup(false);setNotice('Email verified. Sign in.');}}catch{setError('Invalid or expired code.');}finally{verifyLock.current=false;setBusy(false);}}
  function switchMode(mode:boolean){if(mode!==signup){const field=document.getElementById('wf-password') as HTMLInputElement|null;if(field){field.value='';field.removeAttribute('aria-invalid');field.closest('.wf-auth-password')?.classList.remove('wf-field-shake');}document.getElementById('wf-email')?.removeAttribute('aria-invalid');document.getElementById('wf-email')?.classList.remove('wf-field-shake');}setSignup(mode);setShowPassword(false);setError('');setNotice('');setOtp('');setPendingEmail('');}
  const [resendBusy,setResendBusy]=useState(false);
  const [resendAt,setResendAt]=useState(0);
  const [now,setNow]=useState(Date.now());
  const resendLock=useRef(false);
  const seconds=Math.max(0,Math.ceil((resendAt-now)/1000));
  useEffect(()=>{if(session||!verifying)return;if(resendAt<=Date.now()){setNow(Date.now());return;}const tick=()=>{const time=Date.now();setNow(time);if(time>=resendAt)window.clearInterval(timer);};const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer);},[resendAt,verifying,session]);
  async function resendConfirmation(){if(resendLock.current||busy||googleBusy||!pendingEmail||email.trim()!==pendingEmail||Date.now()<resendAt)return;resendLock.current=true;setResendBusy(true);setError('');setNotice('');try{const {error}=await supabase.auth.resend({type:'signup',email:pendingEmail,options:{emailRedirectTo:redirectTo}});if(error)throw error;setOtp('');setNotice('Check your inbox and spam.');}catch{setError('Could not resend. Try again shortly.');}finally{setResendAt(Date.now()+60000);setNow(Date.now());resendLock.current=false;setResendBusy(false);}}

  const redirectTo=new URL('./',window.location.href).href;
  async function googleSignIn(){setGoogleBusy(true);setError('');setNotice('');try{const {error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo}});if(error)throw error;}catch{setError('Could not connect to Google. Try again.');setGoogleBusy(false);}}
  useEffect(()=>{
    let active=true, resolved=false;
    setStartupError(false);
    const timer=window.setTimeout(()=>{if(active&&!resolved)setStartupError(true);},10000);
    const apply=(next:Session|null)=>{if(!active)return;resolved=true;window.clearTimeout(timer);setStartupError(false);setSession(next);setReady(true);if(next){setSignup(false);setPendingEmail('');setOtp('');setError('');setNotice('');setGoogleBusy(false);setShowPassword(false);}};
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>apply(next));
    void supabase.auth.getSession().then(({data,error})=>{if(!active||resolved)return;if(error){setStartupError(true);return;}apply(data.session);}).catch(()=>{if(active&&!resolved)setStartupError(true);});
    return ()=>{active=false;window.clearTimeout(timer);subscription.unsubscribe();};
  },[startupAttempt]);
  const clearFieldError=(field:HTMLInputElement)=>{field.removeAttribute('aria-invalid');field.classList.remove('wf-field-shake');field.closest('.wf-auth-password')?.classList.remove('wf-field-shake');};
  function validateCredentials(form:HTMLFormElement){const fields=Array.from(form.querySelectorAll<HTMLInputElement>('input[name="email"],input[name="password"]'));const invalid=fields.filter(field=>{clearFieldError(field);return !field.validity.valid||(field.name==='password'&&signup&&field.value.length<12);});for(const field of invalid){field.setAttribute('aria-invalid','true');const target=field.closest('.wf-auth-password')||field;void (target as HTMLElement).offsetWidth;target.classList.add('wf-field-shake');}if(invalid.length){const field=invalid[0];setError(field.name==='email'?'Enter a valid email address.':signup?'Use a password with at least 12 characters.':'Enter your password.');field.focus({preventScroll:true});}return invalid.length===0;}
  async function signIn(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();if(busy||resendBusy||googleBusy)return;setError('');setNotice('');if(!validateCredentials(event.currentTarget))return;setBusy(true);setError('');setNotice('');setShowPassword(false);
    const form=new FormData(event.currentTarget);
    try {const credentials={email:String(form.get('email')).trim(),password:String(form.get('password'))};const result=signup?await supabase.auth.signUp({...credentials,options:{emailRedirectTo:redirectTo}}):await supabase.auth.signInWithPassword(credentials);if(result.error)throw result.error;if(!result.data.session){setPendingEmail(credentials.email);setResendAt(Date.now()+60000);setNow(Date.now());setNotice('');}}
    catch(e){const code=typeof e==='object'&&e!==null&&'code' in e?String(e.code):'';if(code==='email_not_confirmed'){setPendingEmail(String(form.get('email')).trim());setOtp('');setNow(Date.now());}setError(code==='invalid_credentials'?'Incorrect email or password.':code==='user_already_exists'||code==='email_exists'?'Try signing in or continuing with Google.':code==='email_not_confirmed'?'Verify your email.':code==='over_request_rate_limit'||code==='over_email_send_rate_limit'?'Too many requests. Try again later.':code==='signup_disabled'?'Sign up is unavailable.':!navigator.onLine?'You are offline.':'Unable to sign in. Try again.');}
    finally{setBusy(false);}
  }
  return <MotionConfig reducedMotion="user"><main className={ready&&!session?"wf-auth-shell":ready&&session?"wf-shell wf-signed-in":"wf-shell"}>

    {session&&error&&<p role="alert" className="wf-error wf-session-error">{error}</p>}
    <AnimatePresence mode="wait" initial={false}>{!ready?<div key="loading" className="wf-startup" role="status" aria-label="Loading WordFlow">{startupError?<div className="wf-startup-retry"><strong>Connection taking too long.</strong><p className="text-sm">Your saved data has not been changed.</p><button className="wf-primary px-4" onClick={()=>{setStartupError(false);setStartupAttempt(n=>n+1);}}>Retry</button><button className="wf-action" onClick={()=>window.location.reload()}>Reload page</button></div>:<><aside className="wf-startup-rail" aria-hidden="true"><i/><i/><i/><i/></aside><div className="wf-startup-content" aria-hidden="true"><i/><i/><div className="wf-startup-list">{[0,1,2,3,4,5].map(n=><i key={n}/>)}</div></div></>}</div>:!session?<motion.section key="auth" initial={reduceAuthMotion?false:{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduceAuthMotion?0:.28,ease:[.22,1,.36,1]}} className="wf-auth-body"><section className="wf-auth-story" data-verifying={verifying}><div className="wf-auth-brand"><img src="./wordflow-logo-hd-v3.svg" alt="" width="88" height="88"/><span>WordFlow</span></div><div className="wf-auth-story-content"><div className="wf-demo-intro"><h2>Turn new words into <span>lasting knowledge.</span></h2></div>{!verifying&&<AuthPreview/>}</div></section><section className="wf-auth-main"><div className="wf-auth-form" data-mode={verifying?"verify":signup?"signup":"login"}><h1>{verifying?'Verify your email.':signup?'Create your account.':'Welcome back.'}</h1>{verifying?<form onSubmit={verifyCode} className="wf-email-form wf-verification-form" ><p className="text-sm break-all">Enter the 6-digit code from your email.</p><OtpInput value={otp} onChange={v=>{setOtp(v);setError('');}} disabled={busy||resendBusy||googleBusy} error={!!error}/><button className="wf-email-submit" aria-busy={busy} disabled={busy||resendBusy||googleBusy||otp.length!==6}>{busy?'Verifying…':'Verify email'}</button><div className="wf-auth-links"><button type="button" disabled={busy||resendBusy||googleBusy} onClick={()=>switchMode(signup)}><ArrowLeft size={14}/>Change email</button><button className="wf-resend-code" type="button" aria-busy={resendBusy} disabled={busy||googleBusy||resendBusy||seconds>0} onClick={()=>void resendConfirmation()}><RefreshCw size={14}/>{resendBusy?'Sending…':seconds>0?'Resend in '+seconds+'s':'Resend code'}</button></div></form>:<form noValidate onSubmit={signIn} className="wf-email-form" onInput={e=>{if(e.target instanceof HTMLInputElement){clearFieldError(e.target);setError('');}}} onAnimationEnd={e=>{if(e.animationName==="wf-field-shake")e.target instanceof Element&&e.target.classList.remove("wf-field-shake");}}><label>Email<input id="wf-email" aria-describedby={error?"wf-auth-feedback":undefined} name="email" type="email" autoComplete="email" value={email} onChange={e=>{setEmail(e.target.value);setPendingEmail('');setOtp('');setError('');setNotice('');}} disabled={busy||resendBusy||googleBusy} required/></label><div className="wf-auth-field"><div className="wf-auth-field-label"><label htmlFor="wf-password">Password</label>{signup&&<span id="wf-password-hint">12+ characters</span>}</div><div className="wf-auth-password"><input disabled={busy||resendBusy||googleBusy} id="wf-password" aria-describedby={[signup?"wf-password-hint":"",error?"wf-auth-feedback":""].filter(Boolean).join(" ")||undefined} name="password" type={showPassword?'text':'password'} autoComplete={signup?'new-password':'current-password'} minLength={signup?12:undefined} required/><button type="button" disabled={busy||googleBusy} aria-label={showPassword?'Hide password':'Show password'} aria-controls="wf-password" onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></div><button className="wf-email-submit" aria-busy={busy} disabled={busy||googleBusy}>{busy?(signup?'Creating account…':'Signing in…'):(signup?'Sign up':'Sign in')}</button></form>}<div id="wf-auth-feedback" className="wf-auth-feedback" aria-live="polite" aria-atomic="true">{error?<p className="wf-auth-error"><AlertCircle size={15} aria-hidden="true"/><span>{error}</span></p>:notice?<p className="text-sm">{notice}</p>:null}</div>{!verifying&&<div className="wf-auth-secondary"><div className="wf-auth-divider">or</div><button type="button" disabled={busy||googleBusy||resendBusy} className="wf-google" aria-busy={googleBusy} onClick={googleSignIn}><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24v7.43h11.02a9.42 9.42 0 0 1-4.09 6.19v5.14h6.63c3.88-3.57 6.05-8.82 6.05-14.84z"/><path fill="#34A853" d="M24 44c5.51 0 10.13-1.82 13.51-4.93l-6.63-5.14c-1.82 1.22-4.15 1.95-6.88 1.95-5.33 0-9.85-3.6-11.47-8.44H5.69v5.29A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.53 27.44A12 12 0 0 1 12 24c0-1.2.19-2.36.53-3.44v-5.29H5.69a20 20 0 0 0 0 17.46z"/><path fill="#EA4335" d="M24 12.12c3.01 0 5.7 1.04 7.83 3.08l5.87-5.87C34.12 5.99 29.51 4 24 4A20 20 0 0 0 5.69 15.27l6.84 5.29C14.15 15.72 18.67 12.12 24 12.12z"/></svg><span>{googleBusy?(signup?'Signing up…':'Signing in…'):'Continue with Google'}</span></button><div className="wf-auth-mode-switch"><span>{signup?"Already have an account?":"New to WordFlow?"}</span><button type="button" disabled={busy||googleBusy||resendBusy} onClick={()=>switchMode(!signup)}>{signup?"Sign in":"Sign up"}</button></div></div>}</div></section></motion.section>:<motion.div className="wf-app-body" key={session.user.id} initial={reduceAuthMotion?false:{opacity:0}} animate={{opacity:1}} transition={{duration:reduceAuthMotion?0:.28,ease:[.22,1,.36,1]}}><Vocabulary userId={session.user.id} user={session.user} theme={theme} setTheme={setTheme} signOut={async()=>{const {error}=await supabase.auth.signOut({scope:"local"});if(error)setError("Could not sign out.");}}/></motion.div>}</AnimatePresence>
  </main></MotionConfig>;
}
