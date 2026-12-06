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
// Rebase nonoverlapping changes on the newest server revision; never guess
// about deleted entries in an older cache without a known common ancestor.
export async function reconcileSnapshot(local:Snapshot):Promise<Snapshot>{
 const remote=await readWorkspace(local.userId),revision=remote?.revision??null,cloud=remote?.words??[];
 if(local.revision===revision)return local;
 const merged=local.baseWords?mergeWorkspace(local.baseWords,local.words,cloud):null;
 if(!merged)throw Error('Cloud workspace changed. Local changes are preserved.');
 return makeSnapshot(local.userId,merged,revision,true,cloud);
}
