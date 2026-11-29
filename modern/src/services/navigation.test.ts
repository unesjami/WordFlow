import {describe,it,expect,vi,afterEach} from 'vitest';
import {normalizeWorkspaceView,readWorkspaceView,writeWorkspaceView} from './navigation';
describe('workspace navigation persistence',()=>{
 afterEach(()=>vi.unstubAllGlobals());
 it('restores the last tab for the same account without leaking it across accounts',()=>{
  const values=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v)});
  expect(readWorkspaceView('a')).toBe('vocabulary');
  for(const view of ['learn','profile','settings','vocabulary'] as const){writeWorkspaceView('a',view);expect(readWorkspaceView('a')).toBe(view);}
  writeWorkspaceView('a','settings');expect(readWorkspaceView('b')).toBe('vocabulary');
 });
 it('falls back safely for invalid or unavailable saved values',()=>{
  expect(normalizeWorkspaceView('unknown')).toBe('vocabulary');
  vi.stubGlobal('localStorage',{getItem:()=>{throw Error('blocked');},setItem:()=>{throw Error('blocked');}});
  expect(readWorkspaceView('a')).toBe('vocabulary');
  expect(()=>writeWorkspaceView('a','learn')).not.toThrow();
 });
});
