import {describe,it,expect} from 'vitest';
import {recognitionText,configureRecognition} from './useVoiceInput';
const item=(transcript:string,isFinal=false)=>({0:{transcript},isFinal});
describe('live speech input',()=>{
 it('shows interim words and replaces earlier partial text rather than appending duplicates',()=>{
  expect(recognitionText([item('I am learn')])).toBe('I am learn');
  expect(recognitionText([item('I am learning')])).toBe('I am learning');
  expect(recognitionText([item('I am learning.',true),item('English')])).toBe('I am learning. English');
 });
 it('supports Persian interim speech and enforces the input length',()=>{
  expect(recognitionText([item('سلام',true),item('چطور هستی')])).toBe('سلام چطور هستی');
  expect(recognitionText([item('a'.repeat(550))])).toHaveLength(500);
 });
 it('requests continuous interim recognition for both languages',()=>{
  const rec={lang:'',continuous:false,interimResults:false};configureRecognition(rec,'en');expect(rec).toEqual({lang:'en-US',continuous:true,interimResults:true});configureRecognition(rec,'fa');expect(rec.lang).toBe('fa-IR');
 });
});
