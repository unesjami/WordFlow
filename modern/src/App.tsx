import { translate } from './services/translation';
import { useEffect, useState, useRef } from 'react';
import type { FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './services/supabase';
import { motion, MotionConfig, AnimatePresence } from 'motion/react';
import { Eye, EyeOff, RefreshCw, ArrowLeft, AlertCircle, Languages, Bookmark, Brain, Pause, Play, Check, ArrowRight } from 'lucide-react';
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
const demoExamples = [
 { english: 'A little progress every day.', dari: 'هر روز اندکی پیشرفت.', word: 'Progress', meaning: 'پیشرفت' },
 { english: 'Learning opens new doors.', dari: 'یادگیری درهای تازه‌ای را باز می‌کند.', word: 'Learning', meaning: 'یادگیری' },
];
const demoLength=132;
function demoText(value:string,tick:number,from:number,to:number){
 const letters=Array.from(value);
 return letters.slice(0,Math.floor(letters.length*Math.max(0,Math.min(1,(tick-from)/(to-from))))).join('');
}
function AuthPreview(){
 const [frame,setFrame]=useState(0);
 const [paused,setPaused]=useState(false);
 const [guest,setGuest]=useState(false);
 const [source,setSource]=useState<'en'|'fa'>('en');
 const [input,setInput]=useState('');
 const [result,setResult]=useState('');
 const [status,setStatus]=useState<'idle'|'loading'|'ready'|'error'>('idle');
 const [savedPair,setSavedPair]=useState<{en:string;fa:string}|null>(null);
 const [flipped,setFlipped]=useState(false);
 const [reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
 const [visible,setVisible]=useState(()=>!document.hidden);
 const request=useRef<AbortController|null>(null);
 useEffect(()=>{
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const update=()=>setReduced(media.matches), visibility=()=>setVisible(!document.hidden);
  media.addEventListener('change',update);document.addEventListener('visibilitychange',visibility);
  return()=>{media.removeEventListener('change',update);document.removeEventListener('visibilitychange',visibility);request.current?.abort();};
 },[]);
 useEffect(()=>{
  if(paused||guest||reduced||!visible)return;
  const timer=window.setInterval(()=>setFrame(n=>(n+1)%(demoLength*demoExamples.length)),85);
  return()=>window.clearInterval(timer);
 },[paused,guest,reduced,visible]);
 const example=demoExamples[Math.floor(frame/demoLength)];
 const tick=reduced?110:frame%demoLength;
 const stage=guest?(savedPair?2:status==='ready'?1:0):tick<70?0:tick<84?1:2;
 const saved=guest?!!savedPair:tick>=70;
 const reveal=guest?flipped:tick>=98;
 const running=!guest&&!paused&&!reduced&&visible;
 function edit(lang:'en'|'fa',value:string){
  request.current?.abort();setGuest(true);setSource(lang);setInput(value.slice(0,300));setResult('');setStatus('idle');setSavedPair(null);setFlipped(false);
 }
 async function run(){
  if(!guest||!input.trim()||status==='loading')return;
  request.current?.abort();const controller=new AbortController();request.current=controller;
  setStatus('loading');setResult('');setSavedPair(null);setFlipped(false);
  try{const value=await translate(input,source,source==='en'?'fa':'en',controller.signal);if(!controller.signal.aborted){setResult(value);setStatus('ready');}}
  catch{if(!controller.signal.aborted)setStatus('error');}
 }
 function reset(){request.current?.abort();setGuest(false);setPaused(false);setFrame(0);setInput('');setResult('');setStatus('idle');setSavedPair(null);setFlipped(false);}
 const pair=source==='en'?{en:input,fa:result}:{en:result,fa:input};
 return <section className="wf-auth-preview wf-live-demo" aria-label="Try WordFlow before signing in" data-running={running} data-saved={saved} data-flipped={reveal}>
  <div className="wf-demo-header"><div className="wf-demo-caption"><span className="wf-demo-indicator" aria-hidden="true"/>Try WordFlow · No account needed</div><div className="wf-guest-controls">{guest?<button type="button" className="wf-demo-pause" onClick={reset} aria-label="Restart demonstration"><RefreshCw size={14}/></button>:!reduced&&<button type="button" className="wf-demo-pause" onClick={()=>setPaused(p=>!p)} aria-label={paused?'Play demo':'Pause demo'}>{paused?<Play size={14}/>:<Pause size={14}/>}</button>}</div></div>
  <div className="wf-demo-window">
   <div className="wf-demo-window-head"><span><Languages size={16}/> Translate</span><span>English <ArrowRight size={13}/> Dari</span></div>
   <div className="wf-demo-translation">
    {(['en','fa'] as const).map(lang=><label className="wf-demo-language" key={lang}><small>{lang==='en'?'English':'Dari'}</small><textarea aria-label={lang==='en'?'English text':'Dari text'} lang={lang==='fa'?'fa-AF':'en'} dir={lang==='fa'?'rtl':'ltr'} maxLength={300} placeholder={lang==='en'?'Type here…':'اینجا بنویسید…'} value={guest?(lang===source?input:result):lang==='en'?demoText(example.english,tick,0,30):demoText(example.dari,tick,36,62)} onFocus={()=>{if(!guest){setGuest(true);setSource(lang);setInput('');setResult('');setStatus('idle');}}} onChange={e=>edit(lang,e.target.value)}/></label>)}
   </div>
   <div className="wf-guest-actions"><button type="button" className="wf-guest-translate" disabled={!guest||!input.trim()||status==='loading'} onClick={()=>void run()}><Languages size={15}/>{status==='loading'?'Translating…':'Translate'}</button><button type="button" className="wf-guest-save" disabled={!guest||status!=='ready'||saved} onClick={()=>{setSavedPair(pair);setFlipped(false);}}><Bookmark size={15} fill={saved?'currentColor':'none'}/>{saved?'Saved':'Save'}</button></div>
   {guest&&status==='error'&&<p className="wf-guest-error" role="status">Translation unavailable. Try again.</p>}
   <div className="wf-demo-practice"><div className="wf-demo-practice-label"><Brain size={16}/> Practice <small>{guest?'Temporary flashcard':'Example flashcard'}</small></div><button type="button" className="wf-demo-flashcard" data-active={stage===2} disabled={guest?!savedPair:true} onClick={()=>setFlipped(v=>!v)} aria-label={reveal?'Show English':'Reveal Dari meaning'}><span className="wf-demo-flip"><span className="wf-demo-face"><small>{guest?'Tap to reveal':'English'}</small><strong>{guest?savedPair?.en??'Save a translation':example.word}</strong></span><span className="wf-demo-face wf-demo-back"><small>Dari</small><strong lang="fa-AF" dir="rtl">{guest?savedPair?.fa??'':example.meaning}</strong></span></span></button></div>
  </div>
  <ol className="wf-auth-roadmap wf-demo-roadmap" aria-label="Learning roadmap">{[{label:'Translate',Icon:Languages},{label:'Save',Icon:Bookmark},{label:'Practice',Icon:Brain}].map(({label,Icon},i)=><li key={label} data-active={stage===i} data-complete={stage>i}><span className="wf-demo-step-icon">{stage>i?<Check size={16}/>:<Icon size={16}/>}</span><span>{label}</span></li>)}</ol>
  <p className="wf-guest-note">Text is sent to translation providers. Avoid private information. Sign in to keep your progress.</p>
 </section>;
}

export function App() {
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
  function validateCredentials(form:HTMLFormElement){const fields=Array.from(form.querySelectorAll<HTMLInputElement>('input[name="email"],input[name="password"]'));const invalid=fields.filter(field=>{clearFieldError(field);return !field.validity.valid||(field.name==='password'&&signup&&field.value.length<12);});for(const field of invalid){field.setAttribute('aria-invalid','true');const target=field.closest('.wf-auth-password')||field;void (target as HTMLElement).offsetWidth;target.classList.add('wf-field-shake');}invalid[0]?.focus({preventScroll:true});return invalid.length===0;}
  async function signIn(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();if(busy||resendBusy||googleBusy)return;setError('');setNotice('');if(!validateCredentials(event.currentTarget))return;setBusy(true);setError('');setNotice('');setShowPassword(false);
    const form=new FormData(event.currentTarget);
    try {const credentials={email:String(form.get('email')).trim(),password:String(form.get('password'))};const result=signup?await supabase.auth.signUp({...credentials,options:{emailRedirectTo:redirectTo}}):await supabase.auth.signInWithPassword(credentials);if(result.error)throw result.error;if(!result.data.session){setPendingEmail(credentials.email);setResendAt(Date.now()+60000);setNow(Date.now());setNotice('');}}
    catch(e){const code=typeof e==='object'&&e!==null&&'code' in e?String(e.code):'';if(code==='email_not_confirmed'){setPendingEmail(String(form.get('email')).trim());setOtp('');setNow(Date.now());}setError(code==='invalid_credentials'?'Incorrect email or password.':code==='user_already_exists'||code==='email_exists'?'Try signing in or continuing with Google.':code==='email_not_confirmed'?'Verify your email.':code==='over_request_rate_limit'||code==='over_email_send_rate_limit'?'Too many requests. Try again later.':code==='signup_disabled'?'Sign up is unavailable.':!navigator.onLine?'You are offline.':'Unable to sign in. Try again.');}
    finally{setBusy(false);}
  }
  return <MotionConfig reducedMotion="user"><main className={ready&&!session?"wf-auth-shell":ready&&session?"wf-shell wf-signed-in":"wf-shell"}>

    {session&&error&&<p role="alert" className="wf-error wf-session-error">{error}</p>}
    <AnimatePresence mode="wait" initial={false}>{!ready?<div key="loading" className="wf-startup" role="status" aria-label="Loading WordFlow">{startupError?<div className="wf-startup-retry"><strong>Connection taking too long.</strong><p className="text-sm">Your saved data has not been changed.</p><button className="wf-primary px-4" onClick={()=>{setStartupError(false);setStartupAttempt(n=>n+1);}}>Retry</button><button className="wf-action" onClick={()=>window.location.reload()}>Reload page</button></div>:<><aside className="wf-startup-rail" aria-hidden="true"><i/><i/><i/><i/></aside><div className="wf-startup-content" aria-hidden="true"><i/><i/><div className="wf-startup-list">{[0,1,2,3,4,5].map(n=><i key={n}/>)}</div></div></>}</div>:!session?<motion.section key="auth" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:.2}} className="wf-auth-body"><section className="wf-auth-story" data-verifying={verifying}><div className="wf-auth-brand"><img src="./wordflow-logo-hd-v3.svg" alt="" width="88" height="88"/><span>WordFlow</span></div><div className="wf-auth-story-content"><div className="wf-demo-intro"><h2>Make every word <span>count.</span></h2><p>Translate, save and remember new words.</p></div>{!verifying&&<AuthPreview/>}</div></section><section className="wf-auth-main"><div className="wf-auth-form"><h1>{verifying?'Verify your email.':signup?'Create your account.':'Welcome back.'}</h1><div className="wf-auth-toggle" data-mode={signup?'signup':'login'} role="group" aria-label="Account access">{[false,true].map(mode=><button key={String(mode)} type="button" disabled={busy||googleBusy||resendBusy} aria-pressed={signup===mode} onClick={()=>switchMode(mode)}>{mode?'Sign up':'Sign in'}</button>)}</div><button type="button" disabled={busy||googleBusy||resendBusy} className="wf-google" onClick={googleSignIn}><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24v7.43h11.02a9.42 9.42 0 0 1-4.09 6.19v5.14h6.63c3.88-3.57 6.05-8.82 6.05-14.84z"/><path fill="#34A853" d="M24 44c5.51 0 10.13-1.82 13.51-4.93l-6.63-5.14c-1.82 1.22-4.15 1.95-6.88 1.95-5.33 0-9.85-3.6-11.47-8.44H5.69v5.29A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.53 27.44A12 12 0 0 1 12 24c0-1.2.19-2.36.53-3.44v-5.29H5.69a20 20 0 0 0 0 17.46z"/><path fill="#EA4335" d="M24 12.12c3.01 0 5.7 1.04 7.83 3.08l5.87-5.87C34.12 5.99 29.51 4 24 4A20 20 0 0 0 5.69 15.27l6.84 5.29C14.15 15.72 18.67 12.12 24 12.12z"/></svg><span>{googleBusy?(signup?'Signing up…':'Signing in…'):'Continue with Google'}</span></button><div className="wf-auth-divider">or</div>{verifying?<form onSubmit={verifyCode} className="wf-email-form wf-verification-form" ><p className="text-sm break-all">Enter the 6-digit code from your email.</p><OtpInput value={otp} onChange={v=>{setOtp(v);setError('');}} disabled={busy||resendBusy||googleBusy} error={!!error}/><button className="wf-email-submit" aria-busy={busy} disabled={busy||resendBusy||googleBusy||otp.length!==6}>{busy?'Verifying…':'Verify email'}</button><div className="wf-auth-links"><button type="button" disabled={busy||resendBusy||googleBusy} onClick={()=>switchMode(signup)}><ArrowLeft size={14}/>Change email</button><button className="wf-resend-code" type="button" aria-busy={resendBusy} disabled={busy||googleBusy||resendBusy||seconds>0} onClick={()=>void resendConfirmation()}><RefreshCw size={14}/>{resendBusy?'Sending…':seconds>0?'Resend in '+seconds+'s':'Resend code'}</button></div></form>:<form noValidate onSubmit={signIn} className="wf-email-form" onInput={e=>{if(e.target instanceof HTMLInputElement)clearFieldError(e.target);}} onAnimationEnd={e=>{if(e.animationName==="wf-field-shake")e.target instanceof Element&&e.target.classList.remove("wf-field-shake");}}><label>Email<input id="wf-email" name="email" type="email" autoComplete="email" value={email} onChange={e=>{setEmail(e.target.value);setPendingEmail('');setOtp('');setError('');setNotice('');}} disabled={busy||resendBusy||googleBusy} required/></label><div className="grid gap-1"><label htmlFor="wf-password">Password</label><div className="wf-auth-password"><input id="wf-password" name="password" type={showPassword?'text':'password'} autoComplete={signup?'new-password':'current-password'} minLength={signup?12:undefined} required/><button type="button" aria-label={showPassword?'Hide password':'Show password'} aria-controls="wf-password" onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></div><button className="wf-email-submit" aria-busy={busy} disabled={busy||googleBusy}>{busy?(signup?'Creating account…':'Signing in…'):(signup?'Sign up':'Sign in')}</button></form>}<div className="wf-auth-feedback" aria-live="polite" aria-atomic="true">{error?<p className="wf-auth-error"><AlertCircle size={15} aria-hidden="true"/><span>{error}</span></p>:notice?<p className="text-sm">{notice}</p>:null}</div></div></section></motion.section>:<div className="wf-app-body" key={session.user.id}><Vocabulary userId={session.user.id} user={session.user} theme={theme} setTheme={setTheme} signOut={async()=>{const {error}=await supabase.auth.signOut({scope:"local"});if(error)setError("Could not sign out.");}}/></div>}</AnimatePresence>
  </main></MotionConfig>;
}
