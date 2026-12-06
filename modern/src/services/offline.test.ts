import 'fake-indexeddb/auto';
import {describe,it,expect,vi,beforeEach} from 'vitest';
import {loadLocal,storeLocal,makeSnapshot,openWorkspace,syncLocal,uploadSnapshot,acknowledgeSnapshot,fetchCleanUpdate,mergeWorkspace,reconcileSnapshot} from './offline';
import {readWorkspace,writeWorkspace} from './workspace';
vi.mock('./workspace',()=>({readWorkspace:vi.fn(),writeWorkspace:vi.fn()}));
const words=[{en:'apple',fa:'سیب',kept:false,timestamp:1}];
beforeEach(()=>vi.resetAllMocks());
describe('IndexedDB offline workspace',()=>{
 it('persists snapshots and isolates accounts',async()=>{const s=makeSnapshot('alice',words,2,true);await storeLocal(s,'');expect(await loadLocal('alice')).toEqual(s);expect(await loadLocal('bob')).toBeUndefined();});
 it('rejects a stale local version',async()=>{const s=makeSnapshot('tab',words,1,false);await storeLocal(s,'');const next=makeSnapshot('tab',[],1,true);await storeLocal(next,s.version);await expect(storeLocal(s,s.version)).rejects.toThrow('another tab');expect(await loadLocal('tab')).toEqual(next);});
 it('opens dirty data without replacing it from cloud',async()=>{const s=makeSnapshot('dirty',words,2,true);await storeLocal(s,'');expect(await openWorkspace('dirty')).toEqual(s);expect(readWorkspace).not.toHaveBeenCalled();});
 it('preserves local changes on remote conflict',async()=>{const s=makeSnapshot('conflict',words,2,true);await storeLocal(s,'');vi.mocked(readWorkspace).mockResolvedValue({words:[],revision:3,preferences:{}});await expect(syncLocal(s)).rejects.toThrow('Cloud workspace changed');expect(writeWorkspace).not.toHaveBeenCalled();expect(await loadLocal('conflict')).toEqual(s);});
 it('marks a successful upload clean',async()=>{const s=makeSnapshot('sync',words,2,true);await storeLocal(s,'');vi.mocked(readWorkspace).mockResolvedValue({words:[],revision:2,preferences:{}});vi.mocked(writeWorkspace).mockResolvedValue(3);const next=await syncLocal(s);expect(next).toMatchObject({dirty:false,revision:3,words});expect(await loadLocal('sync')).toEqual(next);});
 it('keeps local data when network fails',async()=>{const s=makeSnapshot('offline',words,2,false);await storeLocal(s,'');vi.mocked(readWorkspace).mockRejectedValue(Error('offline'));expect(await openWorkspace('offline')).toEqual(s);});
});

describe('nonblocking background sync',()=>{
 it('preserves a deletion made during cloud upload and advances its revision',async()=>{
  const original=makeSnapshot('during-upload',words,2,true);await storeLocal(original,'');
  vi.mocked(readWorkspace).mockResolvedValue({words:[],revision:2,preferences:{}});
  let finish!:(revision:number)=>void;
  vi.mocked(writeWorkspace).mockImplementation(()=>new Promise<number>(resolve=>{finish=resolve;}));
  const upload=uploadSnapshot(original);
  await vi.waitFor(()=>expect(writeWorkspace).toHaveBeenCalled());
  const edited=makeSnapshot(original.userId,[],2,true);await storeLocal(edited,original.version);
  finish(3);const revision=await upload;
  const latest=await loadLocal(original.userId);expect(latest).toEqual(edited);
  const acknowledged=acknowledgeSnapshot(original,latest!,revision);
  await storeLocal(acknowledged,edited.version);
  expect(await loadLocal(original.userId)).toMatchObject({words:[],revision:3,dirty:true});
 });
 it('never acknowledges a different account or revision',()=>{
  const s=makeSnapshot('a',words,2,true);
  expect(()=>acknowledgeSnapshot(s,makeSnapshot('b',words,2,true),3)).toThrow();
  expect(()=>acknowledgeSnapshot(s,makeSnapshot('a',words,4,true),3)).toThrow();
 });
 it('marks unchanged snapshots clean',()=>{
  const s=makeSnapshot('a',words,2,true);
  expect(acknowledgeSnapshot(s,s,3)).toMatchObject({words,revision:3,dirty:false});
 });
});

describe('cached-first startup refresh',()=>{
 it('does not download a dirty workspace or overwrite local edits',async()=>{
  const local=makeSnapshot('cached-dirty',words,1,true);
  expect(await fetchCleanUpdate(local)).toBeNull();expect(readWorkspace).not.toHaveBeenCalled();
 });
 it('skips an unchanged remote revision without creating another snapshot',async()=>{
  const local=makeSnapshot('cached-current',words,4,false);
  vi.mocked(readWorkspace).mockResolvedValue({words,revision:4,preferences:{}});
  expect(await fetchCleanUpdate(local)).toBeNull();
 });
 it('does not persist a remote response over a concurrent local edit',async()=>{
  const local=makeSnapshot('cached-race',words,1,false);await storeLocal(local,'');
  let finish!:(value:{words:typeof words;revision:number;preferences:object})=>void;
  vi.mocked(readWorkspace).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  const refresh=fetchCleanUpdate(local);
  const edited=makeSnapshot(local.userId,[],1,true);await storeLocal(edited,local.version);
  finish({words,revision:2,preferences:{}});
  const remote=await refresh;expect(remote?.revision).toBe(2);
  await expect(storeLocal(remote!,local.version)).rejects.toThrow('another tab');
  expect(await loadLocal(local.userId)).toEqual(edited);
 });
});

describe('safe automatic conflict reconciliation',()=>{
 const apple={en:'apple',fa:'سیب',kept:false,timestamp:1};
 const pear={en:'pear',fa:'گلابی',kept:false,timestamp:2};
 const plum={en:'plum',fa:'آلو',kept:false,timestamp:3};
 it('combines independent additions without losing a local deletion',()=>{
  expect(mergeWorkspace([apple,pear],[pear,plum],[apple,{...pear,memorize:true}])).toEqual([ {...pear,memorize:true},plum ]);
 });
 it('preserves a remote deletion when the local record is unchanged',()=>{
  expect(mergeWorkspace([apple],[apple,pear],[])).toEqual([pear]);
 });
 it('does not guess which concurrent edit should win',()=>{
  expect(mergeWorkspace([apple],[{...apple,memorize:true}],[{...apple,historyHidden:true}])).toBeNull();
 });
 it('rebases a dirty snapshot against a newer cloud revision',async()=>{
  const local=makeSnapshot('merge',[apple,pear],2,true,[apple]);
  vi.mocked(readWorkspace).mockResolvedValue({words:[apple,plum],revision:3,preferences:{}});
  const next=await reconcileSnapshot(local);
  expect(next).toMatchObject({revision:3,dirty:true,words:[apple,pear,plum],baseWords:[apple,plum]});
 });
 it('recovers both copies of a legacy dirty snapshot without a baseline',async()=>{
  const local=makeSnapshot('legacy',[apple],2,true);
  vi.mocked(readWorkspace).mockResolvedValue({words:[pear],revision:3,preferences:{}});
  expect(await reconcileSnapshot(local)).toMatchObject({revision:3,dirty:true,words:[apple,pear],baseWords:[pear]});
  expect(writeWorkspace).not.toHaveBeenCalled();
 });
 it('retains the uploaded base when edits arrive during a network write',()=>{
  const original=makeSnapshot('edit-during-upload',[apple],2,true,[]);
  const edited=makeSnapshot('edit-during-upload',[pear],2,true,[]);
  expect(acknowledgeSnapshot(original,edited,3)).toMatchObject({dirty:true,baseWords:[apple],words:[pear]});
 });
});
