import {describe,it,expect} from 'vitest';
import {unzipSync,strFromU8} from 'fflate';
import {buildVocabularyExcel,groupExportWords,exportSheets} from './exportExcel';
import type {Word} from '../domain';
const data:Word[]=[
 {en:'Hurricane Plans',fa:'طرح‌های طوفان',timestamp:1,kept:false,memorize:true},
 {en:'I go.',fa:'من می‌روم.',timestamp:2,kept:false,memorize:true},
 {en:'Apple',fa:'سیب',timestamp:3,kept:true,historyHidden:true,review:{due:100,interval:1,count:4,correct:3}},
 {en:'=1+1 & <text>',fa:'متن',timestamp:4,kept:false}
];
describe('Excel export',()=>{
 it('matches visible history and lexical study collection without mutating data',()=>{
  const groups=groupExportWords(data);
  expect(groups.History.map(w=>w.en)).toEqual(['=1+1 & <text>','I go.','Hurricane Plans']);
  expect(groups.Memorize.map(w=>w.en)).toEqual(['Apple','Hurricane Plans']);
  expect(data[0].en).toBe('Hurricane Plans');
 });
 it('creates styled sheets with frozen headers and literal text',()=>{
  const files=unzipSync(buildVocabularyExcel(data));
  const workbook=strFromU8(files['xl/workbook.xml']);
  for(const name of ['Overview','History','Memorize','Learning activity'])expect(workbook).toContain('name="'+name+'"');
  const sheet=strFromU8(files['xl/worksheets/sheet2.xml']);
  expect(sheet).toContain('state="frozen"');
  expect(sheet).toContain('autoFilter ref="A1:H4"');
  expect(sheet).toContain('=1+1 &amp; &lt;text&gt;');
  expect(sheet).not.toContain('<f>');
  expect(sheet).toContain('طرح‌های طوفان');
  expect(strFromU8(files['xl/_rels/workbook.xml.rels'])).toContain('Id="rId5"');
 });
 it('exports empty collections with headers',()=>{
  const files=unzipSync(buildVocabularyExcel([]));
  expect(strFromU8(files['xl/worksheets/sheet3.xml'])).toContain('autoFilter ref="A1:K1"');
 });
 it('includes cached cross-device activity and matching profile statistics',()=>{
  const now=new Date(2026,11,6);
  const sheets=exportSheets(data,{'2026-12-06':{review:2,practice:3,correct:4}},now,'Local snapshot');
  expect(sheets.Overview.rows).toContainEqual(['Recall accuracy','75%']);
  expect(sheets.Overview.rows).toContainEqual(['Active days (7 days)',1]);
  expect(sheets['Learning activity'].rows.at(-1)).toEqual(['2026-12-06',2,3,4,5]);
 });
});
