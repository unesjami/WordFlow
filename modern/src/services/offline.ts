import type {Word} from '../domain';
import {readWorkspace,writeWorkspace} from './workspace';
export interface Snapshot {userId:string;words:Word[];revision:number|null;dirty:boolean;version:string;baseWords?:Word[]}
function database():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const req=indexedDB.open('wordflow-modern',1);req.onupgradeneeded=()=>req.result.createObjectStore('workspaces',{keyPath:'userId'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Local database is blocked'));});}
export async function loadLocal(userId:string):Promise<Snapshot|undefined>{const db=await database();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('workspaces','readonly');const req=tx.objectStore('workspaces').get(userId);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}finally{db.close();}}
export async function storeLocal(next:Snapshot,expected?:string):Promise<void>{const db=await database();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction('workspaces','readwrite');const store=tx.objectStore('workspaces');const req=store.get(next.userId);req.onsuccess=()=>{if(expected!==undefined&&(req.result?.version??'')!==expected){tx.abort();return;}store.put(next);};tx.oncomplete=()=>resolve();tx.onabort=()=>reject(Error('Local workspace changed in another tab. Reload before saving.'));tx.onerror=()=>reject(tx.error);});}finally{db.close();}}
export function makeSnapshot(userId:string,words:Word[],revision:number|null,dirty:boolean,baseWords?:Word[]):Snapshot{return {userId,words,revision,dirty,version:crypto.randomUUID(),baseWords:dirty?baseWords:words};}
export function canSync(local:Snapshot,remoteRevision:number|null){return local.revision===remoteRevision;}
// Network upload is independent of local editing. The caller serializes the local acknowledgement.
export async function uploadSnapshot(local:Snapshot):Promise<number>{
 const remote=await readWorkspace(local.userId);
 if(!canSync(local,remote?.revision??null))throw Error('Cloud workspace changed. Local changes are preserved; export a backup before resolving the conflict.');
 return writeWorkspace(local.userId,local.words,local.revision);
}
export function acknowledgeSnapshot(uploaded:Snapshot,latest:Snapshot,revision:number):Snapshot{
 if(uploaded.userId!==latest.userId||uploaded.revision!==latest.revision)throw Error('Workspace changed during sync. Local changes are preserved.');
 return makeSnapshot(latest.userId,latest.words,revision,latest.version!==uploaded.version,uploaded.words);
}
export async function syncLocal(local:Snapshot):Promise<Snapshot>{
 if(!local.dirty)return local;
 const revision=await uploadSnapshot(local);
 const clean=acknowledgeSnapshot(local,local,revision);
 await storeLocal(clean,local.version);
 return clean;
}
export async function openWorkspace(userId:string):Promise<Snapshot>{const local=await loadLocal(userId);if(local?.dirty)return local;try{const remote=await readWorkspace(userId);const next=makeSnapshot(userId,remote?.words??[],remote?.revision??null,false);await storeLocal(next,local?.version??'');return next;}catch(e){if(local)return local;throw e;}}

// Read-only refresh for an already displayed clean cache. The caller applies
// the result only if the cached version still matches, under its edit lock.
export async function fetchCleanUpdate(local:Snapshot):Promise<Snapshot|null>{
 if(local.dirty)return null;
 const remote=await readWorkspace(local.userId);
 if(!remote||remote.revision===local.revision)return null;
 return makeSnapshot(local.userId,remote.words,remote.revision,false);
}

const identity=(word:Word)=>JSON.stringify([word.timestamp,word.en,word.fa]);
function same(a:Word|undefined,b:Word|undefined):boolean{
 if(!a||!b)return a===b;
 const fields=(w:Word)=>JSON.stringify([w.en,w.fa,w.timestamp,w.kept,w.memorize??null,w.historyHidden??false,w.tags??null,w.example??null,w.kind??null,w.review?[w.review.due,w.review.interval,w.review.count,w.review.correct]:null]);
 return fields(a)===fields(b);
}
export function mergeWorkspace(base:Word[],local:Word[],remote:Word[]):Word[]|null{
 const maps=[base,local,remote].map(list=>new Map(list.map(w=>[identity(w),w])));
 if(maps.some((m,i)=>m.size!==[base,local,remote][i].length))return null;
 const [b,l,r]=maps;const keys=new Set([...l.keys(),...r.keys(),...b.keys()]);const merged:Word[]=[];
 for(const key of keys){const before=b.get(key),left=l.get(key),right=r.get(key);
  const selected=same(left,right)?left:same(left,before)?right:same(right,before)?left:null;
  if(selected===null)return null;if(selected)merged.push(selected);
 }
 return merged;
}
// Recovery favors keeping learning data and explicit history removals.
// For a legacy cache without a baseline, retain both sets of entries.
export function recoverWorkspace(base:Word[]|undefined,local:Word[],remote:Word[]):Word[]{
 const b=new Map((base??[]).map(w=>[identity(w),w]));
 const l=new Map(local.map(w=>[identity(w),w])),r=new Map(remote.map(w=>[identity(w),w]));
 const merged:Word[]=[];
 for(const key of new Set([...l.keys(),...r.keys()])){
  const before=b.get(key),left=l.get(key),right=r.get(key);
  if(base&&same(left,right)){if(left)merged.push(left);continue;}
  if(base&&same(left,before)){if(right)merged.push(right);continue;}
  if(base&&same(right,before)){if(left)merged.push(left);continue;}
  if(!left||!right){const item=left??right;if(item)merged.push(before?{...item,historyHidden:true}:item);continue;}
  const review=!left.review?right.review:!right.review?left.review:left.review.count>=right.review.count?left.review:right.review;
  const choose=<K extends keyof Word>(field:K):Word[K]=>before&&JSON.stringify(left[field])===JSON.stringify(before[field])?right[field]:left[field]??right[field];
  merged.push({...right,...left,kept:choose('kept'),memorize:choose('memorize'),historyHidden:before?choose('historyHidden'):!!left.historyHidden||!!right.historyHidden,review,tags:[...new Set([...(left.tags??[]),...(right.tags??[])])]});
 }
 return merged;
}
export async function reconcileSnapshot(local:Snapshot):Promise<Snapshot>{
 const remote=await readWorkspace(local.userId),revision=remote?.revision??null,cloud=remote?.words??[];
 if(local.revision===revision)return local;
 const merged=(local.baseWords?mergeWorkspace(local.baseWords,local.words,cloud):null)??recoverWorkspace(local.baseWords,local.words,cloud);
 return makeSnapshot(local.userId,merged,revision,true,cloud);
}

// Remove only the deleted account's device workspace; leave other accounts intact.
export async function removeLocalWorkspace(userId:string):Promise<void>{
 const db=await database();
 try{await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('workspaces','readwrite');
  tx.objectStore('workspaces').delete(userId);
  tx.oncomplete=()=>resolve();
  tx.onabort=()=>reject(tx.error??Error('Could not clear local workspace'));
  tx.onerror=()=>reject(tx.error??Error('Could not clear local workspace'));
 });}finally{db.close();}
}
