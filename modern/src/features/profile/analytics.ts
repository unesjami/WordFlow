import type {Word} from '../../domain';
import {reviewAvailability} from '../../domain';
export interface Activity {review:number;practice:number;correct:number}
export type ActivityMap=Record<string,Activity>;
export function dayKey(d:Date){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
const count=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)?Math.max(0,Math.floor(n)):0;
export function readDeviceActivity(userId:string):ActivityMap{try{const raw=JSON.parse(localStorage.getItem('wf-modern-activity:'+userId)||'{}');const result:ActivityMap={};for(const [key,value] of Object.entries(raw)){if(!/^\d{4}-\d{2}-\d{2}$/.test(key)||!value||typeof value!=='object')continue;const a=value as Partial<Activity>;result[key]={review:count(a.review),practice:count(a.practice),correct:Math.min(count(a.correct),count(a.practice)+count(a.review))};}return result;}catch{return {};}}
export function recordActivity(userId:string,kind:'review'|'practice',correct:boolean){try{const data=readDeviceActivity(userId),key=dayKey(new Date()),a=data[key]??{review:0,practice:0,correct:0};data[key]={...a,[kind]:a[kind]+1,correct:a.correct+(correct?1:0)};localStorage.setItem('wf-modern-activity:'+userId,JSON.stringify(data));window.dispatchEvent(new Event('wf-activity-change'));}catch{/* Local activity may be unavailable. */}}
export function metrics(words:Word[],now=Date.now()){const attempts=words.reduce((n,w)=>n+count(w.review?.count),0);const correct=words.reduce((n,w)=>n+Math.min(count(w.review?.correct),count(w.review?.count)),0);return {words:words.length,reviewed:words.filter(w=>count(w.review?.count)>0).length,attempts,accuracy:attempts?Math.round(correct/attempts*100):null,due:reviewAvailability(words,now).count};}
export function activitySeries(data:ActivityMap,days:7|30,now=new Date()){return Array.from({length:days},(_,i)=>{const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-days+1+i);const date=dayKey(d);return {date,label:date.slice(5),review:count(data[date]?.review),practice:count(data[date]?.practice)};});}

export type ActivityDevices=Record<string,ActivityMap>;
export function combineActivity(devices:ActivityDevices):ActivityMap{
 const result:ActivityMap={};
 for(const data of Object.values(devices))for(const [key,value] of Object.entries(data)){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(key)||!value||typeof value!=='object')continue;
  const a=result[key]??{review:0,practice:0,correct:0},review=count(value.review),practice=count(value.practice);
  result[key]={review:a.review+review,practice:a.practice+practice,correct:a.correct+Math.min(count(value.correct),review+practice)};
 }return result;
}
function deviceId(userId:string){const key='wf-activity-device:'+userId;let id=localStorage.getItem(key);if(!id){id=crypto.randomUUID();localStorage.setItem(key,id);}return id;}
function cachedDevices(userId:string):ActivityDevices{try{return JSON.parse(localStorage.getItem('wf-activity-cloud:'+userId)||'{}')??{};}catch{return {};}}
function withDevice(devices:ActivityDevices,id:string,local:ActivityMap):ActivityDevices{
 const result={...devices},prior=result[id]??{},next={...prior};
 for(const [day,value] of Object.entries(local)){const old=prior[day];next[day]={review:Math.max(old?.review??0,value.review),practice:Math.max(old?.practice??0,value.practice),correct:Math.max(old?.correct??0,value.correct)};}
 result[id]=next;return result;
}
export function readActivity(userId:string):ActivityMap{try{return combineActivity(withDevice(cachedDevices(userId),deviceId(userId),readDeviceActivity(userId)));}catch{return readDeviceActivity(userId);}}
export async function syncActivity(userId:string):Promise<boolean>{
 const {supabase}=await import('../../services/supabase');
 const id=deviceId(userId);
 const {data,error}=await supabase.from('wordflow_workspaces').select('preferences').eq('user_id',userId).maybeSingle();
 if(error)throw error;if(!data)return false;
 const preferences=(data.preferences??{}) as Record<string,unknown>;
 const remote=(preferences.activityDevices??{}) as ActivityDevices;
 const merged=withDevice(remote,id,readDeviceActivity(userId));
 if(JSON.stringify(merged)!==JSON.stringify(remote)){
  let query=supabase.from('wordflow_workspaces').update({preferences:{...preferences,activityDevices:merged}}).eq('user_id',userId);
  query=data.preferences===null?query.is('preferences',null):query.eq('preferences',JSON.stringify(data.preferences));
  const {data:updated,error:failure}=await query.select('user_id').maybeSingle();
  if(failure)throw failure;if(!updated)return false;
 }
 const encoded=JSON.stringify(merged),key='wf-activity-cloud:'+userId;
 if(localStorage.getItem(key)!==encoded){localStorage.setItem(key,encoded);window.dispatchEvent(new Event('wf-activity-change'));}
 return true;
}
