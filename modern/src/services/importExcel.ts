import {unzipSync,strFromU8} from 'fflate';
import {canMemorize,classifyText,type Word} from '../domain';

type ImportedSheet={name:string;rows:string[][]};
const normalized=(s:string)=>s.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
const key=(en:string,fa:string)=>JSON.stringify([normalized(en),normalized(fa)]);
const MAX_ROWS=10000;

export function collectImportedWords(sheets:ImportedSheet[],now=Date.now()){
 const entries=new Map<string,Word>();let invalid=0,duplicates=0,recognized=false,scanned=0;
 for(const {name,rows} of sheets){
  const headerIndex=rows.slice(0,20).findIndex(row=>row.some(c=>['english','word','english word','vocabulary'].includes(normalized(c??'')))&&row.some(c=>['dari','persian','farsi','translation','meaning','دری','فارسی','ترجمه'].includes(normalized(c??''))));
  if(headerIndex<0)continue;
  recognized=true;
  const header=rows[headerIndex].map(c=>normalized(c??''));
  const index=(aliases:string[])=>header.findIndex(c=>aliases.includes(c));
  const enCol=index(['english','word','english word','vocabulary']),faCol=index(['dari','persian','farsi','translation','meaning','دری','فارسی','ترجمه']);
  const memCol=index(['in memorize']),historyCol=index(['in history']),tagsCol=index(['tags']),exampleCol=index(['example']);
  const sheetName=normalized(name);
  for(const row of rows.slice(headerIndex+1)){
   if(++scanned>MAX_ROWS)throw Error('Import up to 10,000 rows at a time.');
   const en=(row[enCol]??'').trim(),fa=(row[faCol]??'').trim();
   if(!en&&!fa)continue;
   if(!en||!fa||en.length>4000||fa.length>4000){invalid++;continue;}
   const memorize=canMemorize(en,fa)&&(sheetName==='memorize'||memCol<0||normalized(row[memCol]??'')==='yes');
   const historyHidden=sheetName==='memorize'&&historyCol>=0&&normalized(row[historyCol]??'')==='no';
   const k=key(en,fa),existing=entries.get(k);
   if(existing){duplicates++;existing.memorize=!!existing.memorize||memorize;existing.historyHidden=!!existing.historyHidden&&historyHidden;continue;}
   const tags=(row[tagsCol]??'').split(',').map(t=>t.trim()).filter(Boolean).slice(0,30).map(t=>t.slice(0,100));
   const example=(row[exampleCol]??'').trim().slice(0,4000);
   entries.set(k,{en,fa,kept:false,memorize,historyHidden:historyHidden&&memorize,timestamp:now,kind:classifyText(en),...(tags.length?{tags}:{}),...(example?{example}:{})});
  }
 }
 if(!recognized)throw Error('Use an Excel sheet with English and Dari column headings.');
 return {entries:[...entries.values()],invalid,duplicates};
}

export function mergeImportedWords(existing:readonly Word[],incoming:readonly Word[]){
 const seen=new Set(existing.map(w=>key(w.en,w.fa))),added:Word[]=[];let skipped=0;
 for(const w of incoming){const k=key(w.en,w.fa);if(seen.has(k)){skipped++;continue;}seen.add(k);added.push(w);}
 return {words:[...existing,...added],added:added.length,skipped};
}

function xml(bytes:Uint8Array|undefined){
 if(!bytes)throw Error('The Excel workbook is incomplete.');
 const value=strFromU8(bytes);
 if(/<!DOCTYPE|<!ENTITY/i.test(value))throw Error('Unsupported Excel document.');
 const doc=new DOMParser().parseFromString(value,'application/xml');
 if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid Excel document.');
 return doc;
}
const elements=(node:Document|Element,name:string)=>Array.from(node.getElementsByTagNameNS('*',name));
const textOf=(node:Element)=>elements(node,'t').map(t=>t.textContent??'').join('');
function column(ref:string){let n=0;for(const char of ref.match(/^[A-Z]+/i)?.[0].toUpperCase()??'')n=n*26+char.charCodeAt(0)-64;return n-1;}

export function parseVocabularyExcel(bytes:Uint8Array){
 if(bytes.length>5*1024*1024)throw Error('Choose an Excel file smaller than 5 MB.');
 let total=0,count=0;
 const files=unzipSync(bytes,{filter:f=>{
  if(++count>1500)throw Error('Excel workbook has too many files.');
  if(!/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[\w.-]+\.xml)$/.test(f.name))return false;
  total+=f.originalSize;if(total>20*1024*1024)throw Error('Excel workbook is too large.');
  return true;
 }});
 const book=xml(files['xl/workbook.xml']),rels=xml(files['xl/_rels/workbook.xml.rels']);
 const shared=files['xl/sharedStrings.xml']?elements(xml(files['xl/sharedStrings.xml']),'si').map(textOf):[];
 const targets=new Map(elements(rels,'Relationship').filter(r=>r.getAttribute('TargetMode')!=='External').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')??'']));
 const sheets:ImportedSheet[]=[];let scanned=0;
 for(const sheet of elements(book,'sheet')){
  const name=sheet.getAttribute('name')??'';
  if(['overview','learning activity'].includes(normalized(name)))continue;
  const id=sheet.getAttribute('r:id')??Array.from(sheet.attributes).find(a=>a.localName==='id')?.value??'';
  const target=targets.get(id);if(!target)continue;
  const path=target.startsWith('/')?target.slice(1):'xl/'+target;
  if(!/^xl\/worksheets\/[\w.-]+\.xml$/.test(path)||!files[path])continue;
  const rows:string[][]=[];
  for(const row of elements(xml(files[path]),'row')){
   if(++scanned>MAX_ROWS+100)throw Error('Import up to 10,000 rows at a time.');
   const values:string[]=[];let next=0;
   for(const cell of elements(row,'c')){
    const ref=cell.getAttribute('r'),i=ref?column(ref):next;next=i+1;
    if(i<0||i>=256||elements(cell,'f').length)continue;
    const type=cell.getAttribute('t'),val=elements(cell,'v')[0]?.textContent??'';
    values[i]=type==='inlineStr'?textOf(cell):type==='s'?(shared[Number(val)]??''):type==='e'?'':val;
   }
   rows.push(values);
  }
  sheets.push({name,rows});
 }
 return collectImportedWords(sheets);
}
