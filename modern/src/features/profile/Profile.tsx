import {useState,useRef,useEffect} from 'react';
import {ProfileAvatar} from './ProfileAvatar';
import {accountAvatarUrl} from './accountAvatar';
import {motion} from 'motion/react';
import {PencilLine,Check,BookOpen,Brain,Target,RefreshCw,CalendarDays,ChartNoAxesColumn} from 'lucide-react';
import type {FormEvent} from 'react';
import type {User} from '@supabase/supabase-js';
import {BarChart,Bar,XAxis,YAxis,ResponsiveContainer,CartesianGrid} from 'recharts';
import {supabase} from '../../services/supabase';
import type {Word} from '../../domain';
import {metrics,activitySeries,readActivity} from './analytics';
const field=(value:unknown)=>typeof value==='string'?value:'';
export function Profile({user,words}:{user:User;words:Word[]}){
 const [activity,setActivity]=useState(()=>readActivity(user.id));
 useEffect(()=>{const refresh=()=>setActivity(readActivity(user.id));refresh();window.addEventListener('wf-activity-change',refresh);window.addEventListener('storage',refresh);return()=>{window.removeEventListener('wf-activity-change',refresh);window.removeEventListener('storage',refresh);};},[user.id]);
 const days=7 as const;
 const stats=metrics(words),series=activitySeries(activity,days);
 const activeDays=series.filter(d=>d.review+d.practice>0).length;
 const total=series.reduce((n,d)=>n+d.review+d.practice,0);
 const tiles=[{label:'Saved items',value:stats.words,Icon:BookOpen},{label:'Reviewed',value:stats.reviewed,Icon:Brain},{label:'Recall accuracy',value:stats.accuracy===null?'—':stats.accuracy+'%',Icon:Target},{label:'Due for review',value:stats.due,Icon:RefreshCw},{label:'Review attempts',value:stats.attempts,Icon:ChartNoAxesColumn},{label:'Active days',value:activeDays+' / '+days,Icon:CalendarDays}];
 return <section className="wf-profile-grid">
 <motion.section className="wf-panel wf-profile-hero" initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} transition={{duration:.18}}>
 <ProfileIdentity user={user} editable/>
 </motion.section>
 <div className="wf-profile-section-heading"><h2>Your progress</h2></div>
 <div className="wf-profile-metrics">{tiles.map(({label,value,Icon},i)=><motion.div key={label} className="wf-panel wf-profile-metric" initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} transition={{duration:.18,delay:i*.025}}><span className="wf-profile-symbol"><Icon size={22}/></span><div><strong>{value}</strong><p>{label}</p></div></motion.div>)}</div>
 <div className="wf-panel wf-profile-activity"><div className="wf-profile-activity-head"><div><h3>Learning activity</h3><p>{total} review & practice answers · last {days} days</p></div></div>
 <div className="wf-profile-chart">{total===0?<div className="wf-profile-empty"><ChartNoAxesColumn size={34}/><strong>No activity yet.</strong></div>:<ResponsiveContainer width="100%" height="100%"><BarChart accessibilityLayer={false} data={series} margin={{top:8,right:8,bottom:0,left:0}}><CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4"/><XAxis dataKey="label" minTickGap={18} axisLine={false} tickLine={false} tick={{fontSize:11,fill:'var(--muted)'}}/><YAxis allowDecimals={false} width={26} axisLine={false} tickLine={false} tick={{fontSize:11,fill:'var(--muted)'}}/><Bar dataKey="review" name="Review" fill="var(--wf-chart-review)" radius={[4,4,0,0]} isAnimationActive={false}/><Bar dataKey="practice" name="Practice" fill="var(--wf-chart-practice)" radius={[4,4,0,0]} isAnimationActive={false}/></BarChart></ResponsiveContainer>}</div>
 <div className="wf-profile-legend"><span><i style={{background:'var(--wf-chart-review)'}}/>Review</span><span><i style={{background:'var(--wf-chart-practice)'}}/>Practice</span><small>Activity across devices</small></div></div>
 </section>;
}

export function ProfileIdentity({user,editable=false}:{user:User;editable?:boolean}){
 const [freshUser,setFreshUser]=useState(user);
 const meta=freshUser.user_metadata??{};
 const original=[field(meta.first_name??meta.given_name),field(meta.last_name??meta.family_name)].filter(Boolean).join(' ');
 const name=field(meta.full_name??meta.name)||original||'Your Name';
 const [editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 const [draft,setDraft]=useState(name);
 const lock=useRef(false);
 // The auth subscription owns the latest identity after email or metadata updates.
 useEffect(()=>{setFreshUser(user);},[user]);
 useEffect(()=>{let active=true,reading=false;const refresh=async()=>{if(!active||reading||lock.current||document.hidden||!navigator.onLine)return;reading=true;try{const {data,error}=await supabase.auth.getUser();if(active&&!lock.current&&!error&&data.user?.id===user.id)setFreshUser(data.user);}catch{}finally{reading=false;}};void refresh();const timer=window.setInterval(refresh,5000);window.addEventListener('focus',refresh);window.addEventListener('online',refresh);return()=>{active=false;window.clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('online',refresh);};},[user]);
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const full=draft.trim().replace(/\s+/g,' ');if(lock.current||!full)return;if(full===(name)){setEditing(false);setMessage('');return;}lock.current=true;setBusy(true);setMessage('');setFailed(false);try{const {data:{user:current},error:authError}=await supabase.auth.getUser();if(authError||current?.id!==user.id)throw Error('Session changed');const [given,...rest]=full.split(' ');const family=rest.join(' ');const {data,error}=await supabase.auth.updateUser({data:{first_name:given,given_name:given,last_name:family,family_name:family,full_name:full,name:full}});if(error)throw error;if(data.user)setFreshUser(data.user);setEditing(false);setMessage('');}catch{setFailed(true);setMessage('Could not update profile. Try again.');}finally{lock.current=false;setBusy(false);}}

 return <div className="wf-profile-hero" style={{minHeight:0,padding:'10px 0',background:'transparent'}}>
 <ProfileAvatar key={user.id} userId={user.id} editing={editable&&editing} accountPhoto={accountAvatarUrl(freshUser)}/><div className="wf-profile-identity">{editable?<form noValidate className="wf-profile-inline-name" data-editing={editing} onSubmit={submit}><div className="wf-profile-name-slot"><strong className="wf-profile-name-text" aria-hidden={editing}>{editing?draft||' ':name}</strong>{editing&&<input className="wf-profile-inline-input" aria-label="Full name" autoFocus maxLength={120} value={draft} onChange={e=>setDraft(e.target.value)} disabled={busy} onKeyDown={e=>{if(e.key==='Escape'&&!busy){setDraft(name);setEditing(false);setMessage('');}}}/>}</div>{editing?<button key="save" type="submit" className="wf-profile-inline-action" aria-label="Save profile" disabled={busy||!draft.trim()}><Check size={17}/></button>:<button key="edit" type="button" className="wf-profile-inline-action" aria-label="Edit profile" onClick={()=>{setDraft(name);setEditing(true);setMessage('');}}><PencilLine size={17}/></button>}</form>:<strong className="wf-profile-name-text" style={{fontSize:20}}>{name}</strong>}<p className="wf-profile-email">{freshUser.email??user.email}</p>{message&&<p role="status" className={failed?'text-red-600 text-xs':'text-[var(--accent)] text-xs'}>{message}</p>}</div>
 </div>;
}
