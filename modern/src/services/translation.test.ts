import {describe,it,expect,vi,afterEach} from 'vitest';
import {translate,savedTranslation,translationDisplay} from './translation';
const response=(value:unknown)=>({ok:true,json:async()=>value}) as Response;
describe('fast translation fallback',()=>{
 afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
 it('uses existing exact translations for both directions',()=>{
  const words=[{en:'Apple',fa:'سیب',timestamp:1,kept:false}];
  expect(savedTranslation(words,' Apple ','en')).toBe('سیب');
  expect(savedTranslation(words,'سیب','fa')).toBe('Apple');
  expect(savedTranslation(words,'apple','en')).toBeUndefined();
 });
 it('does not contact a second provider when Google succeeds quickly',async()=>{
  const fetch=vi.fn().mockResolvedValue(response([[['سیب']]]));vi.stubGlobal('fetch',fetch);
  expect(await translate('Apple','en','fa')).toBe('سیب');expect(fetch).toHaveBeenCalledTimes(1);
 });
 it('starts the alternative after one second and aborts the stalled request',async()=>{
  vi.useFakeTimers();let primarySignal:AbortSignal|undefined;
  const fetch=vi.fn().mockImplementationOnce((_url,options)=>{primarySignal=options.signal;return new Promise(()=>{});}).mockResolvedValueOnce(response({responseStatus:200,responseData:{translatedText:'سیب'}}));
  vi.stubGlobal('fetch',fetch);
  const pending=translate('Apple','en','fa');await vi.advanceTimersByTimeAsync(1250);
  expect(await pending).toBe('سیب');expect(fetch).toHaveBeenCalledTimes(2);expect(primarySignal?.aborted).toBe(true);
 });
 it('cancels immediately without launching another request',async()=>{
  vi.useFakeTimers();const fetch=vi.fn().mockImplementation(()=>new Promise(()=>{}));vi.stubGlobal('fetch',fetch);
  const controller=new AbortController(),pending=translate('Apple','en','fa',controller.signal);
  const check=expect(pending).rejects.toMatchObject({name:'AbortError'});controller.abort();await check;
  await vi.advanceTimersByTimeAsync(1500);expect(fetch).toHaveBeenCalledTimes(1);
 });
});

describe('stable live translation display',()=>{
 const previous={source:'en' as const,text:'Hello',value:'سلام'};
 it('keeps the previous Persian output visible during edits without allowing stale saves',()=>{
  expect(translationDisplay(previous,'en','Hello, how are you?')).toEqual({visible:'سلام',current:''});
 });
 it('replaces the displayed translation when the latest result arrives',()=>{
  expect(translationDisplay({...previous,text:'Hello there',value:'سلام بر شما'},'en','Hello there')).toEqual({visible:'سلام بر شما',current:'سلام بر شما'});
 });
 it('clears the output on empty input or a different source language',()=>{
  expect(translationDisplay(previous,'en','  ')).toEqual({visible:'',current:''});
  expect(translationDisplay(previous,'fa','سلام')).toEqual({visible:'',current:''});
 });
 it('retains English output while editing Persian input',()=>{
  expect(translationDisplay({source:'fa',text:'سلام',value:'Hello'},'fa','سلام دوست من')).toEqual({visible:'Hello',current:''});
 });
});
