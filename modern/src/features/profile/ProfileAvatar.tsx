import {useEffect,useRef,useState} from 'react';
import {supabase} from '../../services/supabase';
import {Camera,LoaderCircle} from 'lucide-react';
import type {ChangeEvent} from 'react';
const key=(userId:string)=>'wf-profile-photo:'+userId;
function readPhoto(userId:string){try{const saved=localStorage.getItem(key(userId));return saved?.startsWith('data:image/jpeg;base64,')?saved:'';}catch{return '';}}
async function preparePhoto(file:File):Promise<string>{
 if(!/^image\/(jpeg|png|webp|avif|gif|heic|heif)$/i.test(file.type)||file.size>10*1024*1024)throw Error('Choose a supported image smaller than 10 MB.');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight)throw Error('Invalid image.');
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing unavailable.');
  const size=Math.min(img.naturalWidth,img.naturalHeight);
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,256,256);
  ctx.drawImage(img,(img.naturalWidth-size)/2,(img.naturalHeight-size)/2,size,size,0,0,256,256);
  return canvas.toDataURL('image/jpeg',.82);
 }finally{URL.revokeObjectURL(url);}
}
export function ProfileAvatar({userId,editing,accountPhoto}:{userId:string;initials?:string;editing:boolean;accountPhoto:string}){
 const [photo,setPhoto]=useState(()=>readPhoto(userId));
 const [brokenPhoto,setBrokenPhoto]=useState('');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 const input=useRef<HTMLInputElement>(null),lock=useRef(false),version=useRef(0);
 function cache(next:string){try{localStorage.setItem(key(userId),next);}catch{}}
 useEffect(()=>{
  let alive=true,reading=false;
  async function refresh(){
   if(!alive||reading||lock.current||!navigator.onLine)return;
   reading=true;const epoch=version.current;
   try{
    const result=await supabase.from('profile_photos').select('photo').eq('user_id',userId).maybeSingle();
    if(result.error)throw result.error;
    if(!alive||version.current!==epoch||lock.current)return;
    let remote=typeof result.data?.photo==='string'?result.data.photo:'';
    if(!remote){
     const legacy=readPhoto(userId);
     if(legacy){
      // Migrate legacy device-local photos only when no cloud photo exists.
      const inserted=await supabase.from('profile_photos').upsert({user_id:userId,photo:legacy},{onConflict:'user_id',ignoreDuplicates:true});
      if(inserted.error)throw inserted.error;
      const latest=await supabase.from('profile_photos').select('photo').eq('user_id',userId).maybeSingle();
      if(latest.error)throw latest.error;
      remote=typeof latest.data?.photo==='string'?latest.data.photo:'';
     }
    }
    if(alive&&version.current===epoch&&!lock.current&&remote.startsWith('data:image/jpeg;base64,')){cache(remote);setPhoto(remote);}
   }catch{/* Preserve the cached image when offline or when cloud access fails. */}
   finally{reading=false;}
  }
  const focus=()=>{if(!document.hidden)void refresh();};
  void refresh();window.addEventListener('focus',focus);window.addEventListener('online',focus);document.addEventListener('visibilitychange',focus);
  const channel=supabase.channel('wf-photo:'+userId).on('postgres_changes',{event:'*',schema:'public',table:'profile_photos',filter:'user_id=eq.'+userId},focus).subscribe();
  const interval=window.setInterval(focus,10000);
  return()=>{alive=false;void supabase.removeChannel(channel);window.clearInterval(interval);window.removeEventListener('focus',focus);window.removeEventListener('online',focus);document.removeEventListener('visibilitychange',focus);};
 },[userId]);
 async function choose(e:ChangeEvent<HTMLInputElement>){
  const file=e.currentTarget.files?.[0];e.currentTarget.value='';
  if(!file||lock.current||!editing)return;
  lock.current=true;version.current++;setBusy(true);setMessage('');setFailed(false);
  try{
   const next=await preparePhoto(file);
   if(next.length>160000)throw Error('Choose a smaller image.');
   const {error}=await supabase.from('profile_photos').upsert({user_id:userId,photo:next,updated_at:new Date().toISOString()},{onConflict:'user_id'});
   if(error)throw error;
   cache(next);setBrokenPhoto('');setPhoto(next);setMessage('Photo synced.');
  }catch(err){setFailed(true);setMessage(err instanceof Error&&err.message.startsWith('Choose')?err.message:'Could not sync photo. Check your connection and retry.');}
  finally{lock.current=false;setBusy(false);}
 }
 const displayPhoto=photo&&photo!==brokenPhoto?photo:accountPhoto!==brokenPhoto?accountPhoto:'';
 const content=displayPhoto?<img key={displayPhoto} src={displayPhoto} alt="Profile photo" referrerPolicy="no-referrer" onError={()=>setBrokenPhoto(displayPhoto)}/>:<svg role="img" aria-label="Default profile avatar" viewBox="0 0 64 64" width="100%" height="100%" style={{display:"block",borderRadius:"inherit",background:"var(--soft)",color:"var(--ink)"}} fill="currentColor"><circle cx="32" cy="22" r="9"/><path d="M32 34C22.5 34 14 41.5 14 48.5C14 52 16.8 53 20.5 53h23c3.7 0 6.5-1 6.5-4.5C50 41.5 41.5 34 32 34Z"/></svg>;
 return <div className="wf-avatar-editor" data-editing={editing}>
  <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/heic,image/heif" hidden onChange={e=>void choose(e)}/>
  {editing?<button type="button" className="wf-profile-avatar wf-avatar-picker" disabled={busy} aria-label={displayPhoto?'Change profile photo':'Add profile photo'} onClick={()=>input.current?.click()}>
   {content}<span className="wf-avatar-edit-mark" aria-hidden="true">{busy?<LoaderCircle size={15} className="wf-pronounce-spinner"/>:<Camera size={15}/>}</span>
  </button>:<div className="wf-profile-avatar wf-avatar-static">{content}</div>}
  {editing&&message&&<span className="wf-avatar-message" data-error={failed} role="status">{message}</span>}
 </div>;
}
