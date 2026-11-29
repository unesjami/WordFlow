import {useRef,useState} from 'react';
import {Camera,LoaderCircle,Trash2} from 'lucide-react';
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
export function ProfileAvatar({userId,initials}:{userId:string;initials:string}){
 const [photo,setPhoto]=useState(()=>readPhoto(userId));
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 const input=useRef<HTMLInputElement>(null),lock=useRef(false);
 async function choose(e:ChangeEvent<HTMLInputElement>){
  const file=e.currentTarget.files?.[0];e.currentTarget.value='';
  if(!file||lock.current)return;lock.current=true;setBusy(true);setMessage('');setFailed(false);
  try{const next=await preparePhoto(file);localStorage.setItem(key(userId),next);setPhoto(next);setMessage('Photo saved on this device.');}
  catch(err){setFailed(true);setMessage(err instanceof Error&&err.message.startsWith('Choose')?err.message:'Could not save photo. Try a JPG or PNG image.');}
  finally{lock.current=false;setBusy(false);}
 }
 function remove(){if(lock.current)return;try{localStorage.removeItem(key(userId));setPhoto('');setFailed(false);setMessage('Photo removed.');}catch{setFailed(true);setMessage('Could not remove photo.');}}
 return <div className="wf-avatar-editor">
  <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/heic,image/heif" hidden onChange={e=>void choose(e)}/>
  <button type="button" className="wf-profile-avatar wf-avatar-picker" disabled={busy} aria-label={photo?'Change profile photo':'Add profile photo'} onClick={()=>input.current?.click()}>
   {photo?<img src={photo} alt="Profile photo"/>:<span aria-hidden="true">{initials}</span>}
   <span className="wf-avatar-edit-mark" aria-hidden="true">{busy?<LoaderCircle size={13} className="wf-pronounce-spinner"/>:<Camera size={14}/>}</span>
  </button>
  {photo&&<button type="button" className="wf-avatar-remove" disabled={busy} aria-label="Remove profile photo" onClick={remove}><Trash2 size={14}/></button>}
  {message&&<span className="wf-avatar-message" data-error={failed} role="status">{message}</span>}
 </div>;
}
