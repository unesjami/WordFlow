import {describe,it,expect,vi,afterEach} from 'vitest';
import {recognitionText,configureRecognition,createVoiceTimer,voiceSilenceMs,recognitionWatchdogMs} from './useVoiceInput';
const item=(transcript:string,isFinal=false)=>({0:{transcript},isFinal});
describe('live speech input',()=>{
 it('shows interim words and replaces earlier partial text rather than appending duplicates',()=>{
  expect(recognitionText([item('I am learn')])).toBe('I am learn');
  expect(recognitionText([item('I am learning')])).toBe('I am learning');
  expect(recognitionText([item('I am learning.',true),item('English')])).toBe('I am learning. English');
 });
 it('supports Persian interim speech and enforces the input length',()=>{
  expect(recognitionText([item('سلام',true),item('چطور هستی')])).toBe('سلام چطور هستی');
  expect(recognitionText([item('a'.repeat(5000))])).toHaveLength(5000);
  expect(recognitionText([item('a'.repeat(5500))])).toHaveLength(5000);
 });
 it('requests continuous interim recognition for both languages',()=>{
  const rec={lang:'',continuous:false,interimResults:false};configureRecognition(rec,'en');expect(rec).toEqual({lang:'en-US',continuous:true,interimResults:true});configureRecognition(rec,'fa');expect(rec.lang).toBe('fa-IR');
 });
});

describe('automatic silence detection',()=>{
 afterEach(()=>vi.useRealTimers());
 it('stops once after a short pause and resets when speech resumes',()=>{
  vi.useFakeTimers();const stop=vi.fn(),timer=createVoiceTimer(stop);
  timer.arm();vi.advanceTimersByTime(1000);timer.clear();vi.advanceTimersByTime(2000);expect(stop).not.toHaveBeenCalled();
  timer.arm();vi.advanceTimersByTime(voiceSilenceMs-1);expect(stop).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);expect(stop).toHaveBeenCalledTimes(1);vi.advanceTimersByTime(5000);expect(stop).toHaveBeenCalledTimes(1);
 });
 it('restarts the deadline after new recognition results',()=>{
  vi.useFakeTimers();const stop=vi.fn(),timer=createVoiceTimer(stop);
  timer.arm();vi.advanceTimersByTime(1000);timer.arm();vi.advanceTimersByTime(1000);expect(stop).not.toHaveBeenCalled();vi.advanceTimersByTime(800);expect(stop).toHaveBeenCalledTimes(1);
 });
});

describe('speech recognition watchdog',()=>{
 afterEach(()=>vi.useRealTimers());
 it('does not let background noise keep a session open when no new words are recognized',()=>{
  vi.useFakeTimers();const stop=vi.fn(),watchdog=createVoiceTimer(stop);
  watchdog.arm(recognitionWatchdogMs);
  vi.advanceTimersByTime(recognitionWatchdogMs);
  expect(stop).toHaveBeenCalledTimes(1);
 });
});
