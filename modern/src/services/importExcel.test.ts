import {describe,expect,it} from 'vitest';
import {collectImportedWords,mergeImportedWords} from './importExcel';
import type {Word} from '../domain';
describe('Excel vocabulary import',()=>{
 it('accepts normal bilingual sheets, skips missing translations and classifies entries',()=>{
  const result=collectImportedWords([{name:'Sheet1',rows:[['English','Dari'],['apple','سیب'],['I am here.','من اینجا هستم.'],['missing','']]}],10);
  expect(result.entries.map(w=>[w.en,w.memorize,w.timestamp])).toEqual([['apple',true,10],['I am here.',false,10]]);
  expect(result.invalid).toBe(1);
 });
 it('merges exported History and Memorize without duplicates',()=>{
  const result=collectImportedWords([{name:'History',rows:[['English','Dari','In Memorize'],['Apple','سیب','Yes']]},{name:'Memorize',rows:[['English','Dari','In history'],['apple','سیب','Yes'],['book','کتاب','No']]}]);
  expect(result.entries).toHaveLength(2);expect(result.duplicates).toBe(1);
  expect(result.entries[1].historyHidden).toBe(true);
 });
 it('keeps existing learning data and permits alternative meanings',()=>{
  const old:Word={en:'Apple',fa:'سیب',kept:true,timestamp:1,review:{due:1,interval:1,count:2,correct:2}};
  const incoming=collectImportedWords([{name:'Vocabulary',rows:[['English','Dari'],[' apple ','سیب'],['apple','درخت سیب']]}]).entries;
  const result=mergeImportedWords([old],incoming);
  expect(result.words[0]).toBe(old);expect(result.added).toBe(1);expect(result.skipped).toBe(1);
 });
 it('rejects unrelated spreadsheets',()=>expect(()=>collectImportedWords([{name:'Sheet1',rows:[['Date','Price'],['today','10']]}])).toThrow('English and Dari'));
});
