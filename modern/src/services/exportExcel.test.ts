import {describe,it,expect} from 'vitest';
import {unzipSync,strFromU8} from 'fflate';
import {buildVocabularyExcel,groupExportWords} from './exportExcel';
import type {Word} from '../domain';
const data:Word[]=[
 {en:'Hurricane Plans',fa:'طرح‌های طوفان',timestamp:1,kept:false},
 {en:'I go.',fa:'من می‌روم.',timestamp:2,kept:false},
 {en:'Apple',fa:'سیب',timestamp:3,kept:true},
 {en:'=1+1 & <text>',fa:'متن',timestamp:4,kept:false}
];
describe('Excel export',()=>{
 it('groups entries and sorts newest first without changing originals',()=>{
  const groups=groupExportWords(data);
  expect(groups.Words.map(w=>w.en)).toEqual(['=1+1 & <text>','Hurricane Plans']);
  expect(groups.Learned[0].en).toBe('Apple');
  expect(groups.Sentences[0].en).toBe('I go.');
  expect(data[0].en).toBe('Hurricane Plans');
 });
 it('creates a real workbook with styled worksheets, frozen headers and literal text',()=>{
  const files=unzipSync(buildVocabularyExcel(data));
  const workbook=strFromU8(files['xl/workbook.xml']);
  for(const name of ['Words','Learned','Sentences'])expect(workbook).toContain('name="'+name+'"');
  const sheet=strFromU8(files['xl/worksheets/sheet1.xml']);
  expect(sheet).toContain('state="frozen"');
  expect(sheet).toContain('autoFilter ref="A1:F3"');
  expect(sheet).toContain('=1+1 &amp; &lt;text&gt;');
  expect(sheet).not.toContain('<f>');
  expect(sheet).toContain('طرح‌های طوفان');
 });
 it('exports empty collections with headers',()=>{
  const files=unzipSync(buildVocabularyExcel([]));
  expect(strFromU8(files['xl/worksheets/sheet3.xml'])).toContain('autoFilter ref="A1:F1"');
 });
});
