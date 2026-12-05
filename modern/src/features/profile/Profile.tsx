import {useState,useRef} from 'react';
import {ProfileAvatar} from './ProfileAvatar';
import {accountAvatarUrl} from './accountAvatar';
import {motion} from 'motion/react';
import {PencilLine,Check,BookOpen,Brain,Target,RefreshCw,CalendarDays,ChartNoAxesColumn} from 'lucide-react';
import type {FormEvent} from 'react';
import type {User} from '@supabase/supabase-js';
import {BarChart,Bar,XAxis,YAxis,Tooltip,ResponsiveContainer,CartesianGrid} from 'recharts';
import {supabase} from '../../services/supabase';
import type {Word} from '../../domain';
import {metrics,activitySeries,readActivity} from './analytics';
const field=(value:unknown)=>typeof value==='string'?value:'';
export function Profile({user,words}:{user:User;words:Word[]}){
 const meta=user.user_metadata;
 const original=[field(meta.first_name??meta.given_name),field(meta.last_name??meta.family_name)].filter(Boolean).join(' ');
 const name=field(meta.full_name??meta.name)||original||'Your profile';
 const [editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false),[days,setDays]=useState<7|30>(7);
 const [draft,setDraft]=useState(name),[savedName,setSavedName]=useState('');
 const lock=useRef(false);
 const stats=metrics(words),activity=readActivity(user.id),series=activitySeries(activity,days);
 const activeDays=series.filter(d=>d.review+d.practice>0).length;
 const total=series.reduce((n,d)=>n+d.review+d.practice,0);
 const initials=(savedName||name).split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0]?.toUpperCase()).join('');
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const full=draft.trim().replace(/\s+/g,' ');if(lock.current||!full)return;if(full===(savedName||name)){setEditing(false);setMessage('');return;}lock.current=true;setBusy(true);setMessage('');setFailed(false);try{const {data:{user:current},error:authError}=await supabase.auth.getUser();if(authError||current?.id!==user.id)throw Error('Session changed');const [given,...rest]=full.split(' ');const family=rest.join(' ');const {error}=await supabase.auth.updateUser({data:{first_name:given,given_name:given,last_name:family,family_name:family,full_name:full,name:full}});if(error)throw error;setSavedName(full);setEditing(false);setMessage('');}catch{setFailed(true);setMessage('Could not update profile. Try again.');}finally{lock.current=false;setBusy(false);}}
 const tiles=[{label:'Saved items',value:stats.words,Icon:BookOpen,tone:'teal'},{label:'Reviewed',value:stats.reviewed,Icon:Brain,tone:'blue'},{label:'Recall accuracy',value:stats.accuracy===null?'—':stats.accuracy+'%',Icon:Target,tone:'violet'},{label:'Due for review',value:stats.due,Icon:RefreshCw,tone:'amber'},{label:'Review attempts',value:stats.attempts,Icon:ChartNoAxesColumn,tone:'teal'},{label:'Active days',value:activeDays+' / '+days,Icon:CalendarDays,tone:'blue'}];
 return <section className="wf-profile-grid">
 <motion.section className="wf-panel wf-profile-hero" initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} transition={{duration:.18}}>
 <ProfileAvatar key={user.id} userId={user.id} initials={initials} editing={editing} accountPhoto={accountAvatarUrl(user)}/><div className="wf-profile-identity"><form noValidate className="wf-profile-inline-name" data-editing={editing} onSubmit={submit}><div className="wf-profile-name-slot"><strong className="wf-profile-name-text" aria-hidden={editing}>{editing?draft||' ':savedName||name}</strong>{editing&&<input className="wf-profile-inline-input" aria-label="Full name" autoFocus maxLength={120} value={draft} onChange={e=>setDraft(e.target.value)} disabled={busy} onKeyDown={e=>{if(e.key==='Escape'&&!busy){setDraft(savedName||name);setEditing(false);setMessage('');}}}/>}</div>{editing?<button key="save" type="submit" className="wf-profile-inline-action" aria-label="Save profile" disabled={busy||!draft.trim()}><Check size={17}/></button>:<button key="edit" type="button" className="wf-profile-inline-action" aria-label="Edit profile" onClick={()=>{setDraft(savedName||name);setEditing(true);setMessage('');}}><PencilLine size={17}/></button>}</form><p className="wf-profile-email">{user.email}</p>{message&&<p role="status" className={failed?'text-red-600 text-xs':'text-[var(--accent)] text-xs'}>{message}</p>}</div>
 </motion.section>
 <div className="wf-profile-section-heading"><h2>Your progress</h2></div>
 <div className="wf-profile-metrics">{tiles.map(({label,value,Icon,tone},i)=><motion.div key={label} className="wf-panel wf-profile-metric" initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} transition={{duration:.18,delay:i*.025}}><span className="wf-profile-symbol" data-tone={tone}><Icon size={22}/></span><div><strong>{value}</strong><p>{label}</p></div></motion.div>)}</div>
 <div className="wf-panel wf-profile-activity"><div className="wf-profile-activity-head"><div><h3>Learning activity</h3><p>{total} review & practice answers · last {days} days</p></div><div className="wf-segments">{([7,30] as const).map(d=><button key={d} aria-pressed={days===d} onClick={()=>setDays(d)}>{d} days</button>)}</div></div>
 <div className="wf-profile-chart">{total===0?<div className="wf-profile-empty"><ChartNoAxesColumn size={34}/><strong>No activity yet.</strong></div>:<ResponsiveContainer width="100%" height="100%"><BarChart data={series} margin={{top:8,right:8,bottom:0,left:0}}><CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4"/><XAxis dataKey="label" minTickGap={18} axisLine={false} tickLine={false} tick={{fontSize:11,fill:'var(--muted)'}}/><YAxis allowDecimals={false} width={26} axisLine={false} tickLine={false} tick={{fontSize:11,fill:'var(--muted)'}}/><Tooltip contentStyle={{background:'var(--surface)',border:'1px solid var(--line)',borderRadius:10,color:'var(--ink)'}}/><Bar dataKey="review" name="Review" fill="#0d9488" radius={[4,4,0,0]}/><Bar dataKey="practice" name="Practice" fill="#7992b7" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer>}</div>
 <div className="wf-profile-legend"><span><i style={{background:'#0d9488'}}/>Review</span><span><i style={{background:'#7992b7'}}/>Practice</span><small>Activity on this device</small></div></div>
 </section>;
}
