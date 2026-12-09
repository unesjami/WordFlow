import type {Word} from '../domain';
import {preferredWordMeaning} from './wordMeanings';
export const TRANSLATION_LIMIT=5000;
export type Language='en'|'fa';
export type TranslationResult={source:Language;text:string;value:string};
export const oppositeLanguage=(language:Language):Language=>language==='en'?'fa':'en';
// Only infer a direction from unambiguous script; mixed text and numbers
// keep the explicitly selected language.
export function inputLanguage(text:string,fallback:Language):Language{
 const latin=/[A-Za-z]/.test(text); 
 const arabic=Array.from(text).some(char=>/\p{Script=Arabic}/u.test(char)&&/\p{L}/u.test(char));
 return latin===arabic?fallback:arabic?'fa':'en';
}
export function isTranslationInTarget(value:string,target:Language):boolean{
 // English output cannot be entirely Persian letters. Keep mixed text,
 // numerals, proper nouns and technical identifiers eligible.
 return target!=='en'||inputLanguage(value,'en')==='en';
}
// A provider may simply echo an unknown word. That is not evidence of
// a spelling error (names and acronyms can be unchanged), but it is not
// a verified bilingual vocabulary pair either. Numbers are exempt.
export function isUntranslatedEcho(source:Language,text:string,value:string):boolean{
 const normalize=(s:string)=>s.trim().replace(/\s+/gu,' ').toLowerCase();
 const original=normalize(text);
 return !!original&&original===normalize(value)&&/\p{L}/u.test(original)&&inputLanguage(original,source)===source;
}
export function switchTranslationDirection(source:Language,text:string,result:TranslationResult|null,next:Language,previousDraft=''){
 if(!text.trim())return {source:next,text:'',result:null};
 if(next===source)return {source,text,result};
 const current=translationDisplay(result,source,text).current;
 if(current&&current.length<=TRANSLATION_LIMIT&&isTranslationInTarget(text.trim(),source)){
  return {source:next,text:current,result:{source:next,text:current.trim(),value:text.trim()}};
 }
 // Never promote a stale translation. Keep the old input separately and
 // restore the last draft in the newly selected language, if available.
 return {source:next,text:inputLanguage(text,source)===next?text:previousDraft.slice(0,TRANSLATION_LIMIT),result:null};
}
// A deliberate clear invalidates both language drafts, including whitespace.
export function updateTranslationDrafts(drafts:Readonly<Record<Language,string>>,language:Language,text:string):Record<Language,string>{
 return text.trim()?{...drafts,[language]:text}:{en:'',fa:''};
}
// A late dictation reply belongs to a particular live editor generation.
// Interim results may remain visible while speech continues, never across clear/swap.
export function acceptsDictationResult(requestGeneration:number,currentGeneration:number,source:Language,currentSource:Language,currentText:string):boolean{
 return requestGeneration===currentGeneration&&source===currentSource&&!!currentText.trim();
}
// Retain the last successful output only for the same source language.
// A visible previous translation is not a valid result for the current input.
export function hasUntranslatedLine(source:Language,text:string,value:string):boolean{
 const originals=cleanText(text).split('\n'),translated=cleanText(value).split('\n');
 return isUntranslatedEcho(source,text,value)||(originals.length===translated.length&&originals.some((line,i)=>isUntranslatedEcho(source,line,translated[i])));
}
export function translationDisplay(result:TranslationResult|null,source:Language,text:string){
 const clean=text.trim();
 const visible=clean&&result?.source===source&&isTranslationInTarget(result.value,oppositeLanguage(source))&&!hasUntranslatedLine(source,result.text,result.value)?result.value:'';
 const current=visible&&result?.text===clean?visible:'';
 return {visible,current};
}
export function detectLanguage(text:string):Language{return /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/.test(text)?'fa':'en';}
const cleanText=(text:string)=>text.replace(/\r\n?/g,'\n').trim().split('\n').map(line=>line.trim().replace(/[^\S\n]+/g,' ')).join('\n');
const linePattern=(text:string)=>cleanText(text).split('\n').map(line=>line?'1':'0').join('');
// Preserve provider translations when a name is already written in Persian.
// For Latin names left untranslated, use common spellings first and a
// phonetic approximation only in an identifiable personal-name context.
const knownNames:Record<string,string>={unes:'یونس',yunes:'یونس',younes:'یونس',yunus:'یونس',younus:'یونس',jami:'جامی',john:'جان',smith:'اسمیت',james:'جیمز',mary:'مری',sarah:'سارا',sara:'سارا',michael:'مایکل',david:'دیوید',ali:'علی',ahmad:'احمد',ahmed:'احمد',mohammad:'محمد',muhammad:'محمد',fatima:'فاطمه',fatemeh:'فاطمه',hassan:'حسن',hasan:'حسن',reza:'رضا',alex:'الکس',emma:'اما',jack:'جک',william:'ویلیام',robert:'رابرت',joseph:'جوزف',anna:'آنا',sophia:'سوفیا',daniel:'دنیل',olivia:'اولیویا'};
const sounds:Record<string,string>={sh:'ش',ch:'چ',kh:'خ',gh:'غ',ph:'ف',th:'ت',zh:'ژ',oo:'و',ou:'و',ee:'ی',ea:'ی',ai:'ای',ay:'ای',a:'ا',b:'ب',c:'ک',d:'د',e:'ِ',f:'ف',g:'گ',h:'ه',i:'ی',j:'ج',k:'ک',l:'ل',m:'م',n:'ن',o:'و',p:'پ',q:'ق',r:'ر',s:'س',t:'ت',u:'و',v:'و',w:'و',x:'کس',y:'ی',z:'ز'};
function phoneticName(name:string){
 const lower=name.toLowerCase();
 if(knownNames[lower])return knownNames[lower];
 return (lower.match(/sh|ch|kh|gh|ph|th|zh|oo|ou|ee|ea|ai|ay|[a-z]/g)??[]).map((token,i)=>token==='a'&&i===0?'آ':token==='e'&&i===0?'ا':sounds[token]??token).join('').replace(/ِ/g,'');
}
export function localizeNames(source:string,translated:string):string{
 const candidates=new Set<string>();
 // Explicit introductions also cover names typed entirely in lowercase.
 for(const match of source.matchAll(/\b(?:my name is|my name's|call me|i am called|this is)\s+([A-Za-z]+(?:[ \t]+[A-Za-z]+){0,2})/gi)){
  for(const token of match[1].split(/\s+/)){
   if(/^(?:and|or|but|from|with|in|at|is|am|are|the|a|an|i|you|he|she|we|they|my|your|today|here|fine|good|happy|not)$/i.test(token))break;
   if(!/^[A-Z]{2,}$/.test(token))candidates.add(token);
  }
 }
 // A known personal name can also be translated when entered by itself.
 const isolated=source.trim().match(/^[A-Za-z]+(?:[ \t]+[A-Za-z]+){0,3}$/);
 if(isolated&&isolated[0].split(/\s+/).every(token=>!!knownNames[token.toLowerCase()]))for(const token of isolated[0].split(/\s+/))candidates.add(token);
 // Recognize common names anywhere when the provider has retained a
 // title-cased name. Leave acronyms and technical identifiers unchanged.
 for(const token of source.match(/[A-Z][a-z]+/g)??[])if(knownNames[token.toLowerCase()])candidates.add(token);
 return translated.replace(/\b[A-Za-z]+\b/g,token=>{
  const candidate=[...candidates].find(name=>name.toLowerCase()===token.toLowerCase());
  return candidate?phoneticName(candidate):token;
 });
}
// Free providers return general Persian; localize clear regional equivalents.
const dariTerms:ReadonlyArray<readonly [string,string]>=[
 ['سلام چطوری','سلام، چطور هستید'],['سلام، چطوری','سلام، چطور هستید'],
 ['حالت چطوره','حال شما چطور است'],['حالت چطور است','حال شما چطور است'],
 ['چطور هستی','چطور هستید'],['چطوری','چطور هستید'],['اسم تو چیه','نام شما چیست'],['اسمت چیه','نام شما چیست'],
 ['اهل کجایی','اهل کجا هستید'],['از کجا هستی','از کجا هستید'],['خوبم','خوب هستم'],
 ['دانشگاه','پوهنتون'],['دانشجویان','محصلان'],['دانشجو','محصل'],['دانش آموزان','شاگردان'],['دانش‌آموزان','شاگردان'],['دانش آموز','شاگرد'],['دانش‌آموز','شاگرد'],['مدرسه','مکتب'],
 ['خودرو','موتر'],['بیمارستان','شفاخانه'],['داروخانه','دواخانه'],['فرودگاه','میدان هوایی'],['تلفن همراه','موبایل'],['سیب زمینی','کچالو'],['سیب‌زمینی','کچالو'],['گوجه فرنگی','بادنجان رومی'],['گوجه‌فرنگی','بادنجان رومی'],['رایانه','کمپیوتر']
];
// Product names are not spelling errors. Preserve their identity using
// established or conservative phonetic Dari spellings, not invented meanings.
const technicalNames:ReadonlyArray<readonly [string,string]>=[
 ['Splunk Enterprise','اسپلانک انترپرایز'],
 ['Splunk Cloud Platform','اسپلانک کلود پلتفرم'],
 ['Splunk','اسپلانک']
];
export function knownTechnicalTranslation(text:string,source:Language):string|undefined{
 const normalized=cleanText(text).toLowerCase();
 for(const [en,fa] of technicalNames){
  if(source==='en'&&normalized===en.toLowerCase())return fa;
  if(source==='fa'&&normalized===fa)return en;
 }
}
export function localizeDari(source:string,translated:string):string{
 const known=knownTechnicalTranslation(source,'en');if(known)return known;
 const greeting=source.trim().toLowerCase().replace(/[,.!?،؟]+/g,' ').replace(/\s+/g,' ').trim();
 if(/^(?:hi|hello|hey) how are you$/.test(greeting))return 'سلام، چطور هستید؟';
 if(greeting==='how are you')return 'چطور هستید؟';
 if(/^(?:what is|what's) your name$/.test(greeting))return 'نام شما چیست؟';
 if(greeting==='where are you from')return 'شما اهل کجا هستید؟';
 let result=localizeNames(source,translated);
 for(const [en,fa] of technicalNames){
  const pattern=new RegExp('\\b'+en+'\\b','gi');
  if(new RegExp('\\b'+en+'\\b','i').test(source))result=result.replace(pattern,fa);
 }
 for(const [from,to] of dariTerms){
  const pattern=new RegExp('(?<![\\p{L}\\p{M}\\u200c])'+from+'(?![\\p{L}\\p{M}\\u200c])','gu');
  result=result.replace(pattern,to);
 }
 return result;
}
// Exact text only: case and punctuation may change the meaning. Reuse
// successful translations already in this account, never another account.
export function savedTranslation(words:readonly Word[],text:string,source:Language):string|undefined{
 const query=cleanText(text);
 for(let i=words.length-1;i>=0;i--){
  const word=words[i],original=source==='en'?word.en:word.fa,result=source==='en'?word.fa:word.en;
  if(cleanText(original)===query&&result.trim()&&linePattern(original)===linePattern(result)&&isTranslationInTarget(result,oppositeLanguage(source))&&!hasUntranslatedLine(source,original,result))return source==='en'?query.split('\n').map((line,i)=>line?localizeDari(line,cleanText(result).split('\n')[i]):'').join('\n'):result;
 }
}
export async function translate(text:string,source:Language,target:Language,signal?:AbortSignal):Promise<string>{
 const clean=cleanText(text);
 if(!clean||text.length>TRANSLATION_LIMIT||source===target)throw new Error('Enter 1–'+TRANSLATION_LIMIT+' characters in the source language.');
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 const preferred=preferredWordMeaning(text,source);if(preferred)return preferred;
 const lines=clean.split('\n'),results=Array<string>(lines.length).fill('');
 const controller=new AbortController(),abort=()=>controller.abort();
 signal?.addEventListener('abort',abort,{once:true});
 if(signal?.aborted)abort();
 // Translate explicit lines independently. Parallel workers keep short
 // multiline drafts fast while bounding the number of provider requests.
 const unique=new Map<string,Promise<string>>();
 let next=0;
 async function worker(){
  while(next<lines.length){
   const index=next++,line=lines[index];if(!line)continue;
   if(controller.signal.aborted)throw new DOMException('Aborted','AbortError');
   let pending=unique.get(line);
   if(!pending){
    pending=translateLongLine(line,source,target,controller.signal).then(value=>{
     const single=value.replace(/\s*\n\s*/g,' ').trim();
     return target==='fa'?localizeDari(line,single):single;
    });
    unique.set(line,pending);
   }
   results[index]=await pending;
  }
 }
 try{await Promise.all(Array.from({length:Math.min(4,lines.length)},worker));return results.join('\n');}
 catch(error){controller.abort();throw error;}
 finally{signal?.removeEventListener('abort',abort);}
}
// Bound URL payloads by UTF-8 bytes, preferring word boundaries and
// retaining every source character, including supplementary Unicode.
export function splitProviderText(text:string,maxBytes:number):string[]{
 const encoder=new TextEncoder(),parts:string[]=[];
 const limit=Math.max(4,Math.floor(maxBytes));
 let part='',bytes=0;
 for(const token of text.match(/\S+\s*|\s+/gu)??[]){
  const size=encoder.encode(token).length;
  if(bytes+size>limit&&part){parts.push(part);part='';bytes=0;}
  if(size<=limit){part+=token;bytes+=size;continue;}
  for(const char of token){
   const n=encoder.encode(char).length;
   if(bytes+n>limit&&part){parts.push(part);part='';bytes=0;}
   part+=char;bytes+=n;
  }
 }
 if(part)parts.push(part);
 return parts;
}
async function translateLongLine(line:string,source:Language,target:Language,signal:AbortSignal):Promise<string>{
 const parts=splitProviderText(line,1400);
 const translated:string[]=[];
 for(const part of parts){
  if(signal.aborted)throw new DOMException('Aborted','AbortError');
  if(part.trim())translated.push(await translateLine(part.trim(),source,target,signal));
 }
 return translated.join(' ');
}
async function translateLine(clean:string,source:Language,target:Language,signal?:AbortSignal):Promise<string>{
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 const known=knownTechnicalTranslation(clean,source);if(known)return known;
 const q=encodeURIComponent(clean);
 const providers=[
 {url:'https://translate.googleapis.com/translate_a/single?client=gtx&sl='+source+'&tl='+target+'&dt=t&q='+q,parse:(d:any)=>Array.isArray(d?.[0])?d[0].map((part:any)=>typeof part?.[0]==='string'?part[0]:'').join(''):''},
 {url:'https://api.mymemory.translated.net/get?q='+q+'&langpair='+source+'%7C'+target,parse:(d:any)=>Number(d?.responseStatus)===200&&typeof d?.responseData?.translatedText==='string'?d.responseData.translatedText:''}
 ];
 // Keep Google the preferred translator. Start a fallback only when it
 // stalls or fails; settle once and abort every outstanding request.
 return new Promise<string>((resolve,reject)=>{
  const controllers=new Set<AbortController>();
  let settled=false,secondaryStarted=false,failed=0;
  let hedge:ReturnType<typeof setTimeout>|undefined,deadline:ReturnType<typeof setTimeout>|undefined;
  let grace:ReturnType<typeof setTimeout>|undefined,secondaryResult:string|undefined,echoResult:string|undefined,primaryFailed=false;
  function finish(result?:string,error?:Error){
   if(settled)return;settled=true;clearTimeout(hedge);clearTimeout(deadline);clearTimeout(grace);
   signal?.removeEventListener('abort',abort);controllers.forEach(c=>c.abort());controllers.clear();
   if(result!==undefined)resolve(result);else reject(error??new Error('Translation unavailable. Try again.'));
  }
  function abort(){finish(undefined,new DOMException('Aborted','AbortError'));}
  function startSecondary(){if(!secondaryStarted&&!settled){secondaryStarted=true;void run(1);}}
  async function run(index:number){
   if(settled)return;
   const controller=new AbortController();controllers.add(controller);
   try{
    const provider=providers[index];
    // The alternate provider accepts smaller requests. Split only that
    // fallback to preserve context for the preferred provider.
    const parts=index===1?splitProviderText(clean,480).map(part=>part.trim()).filter(Boolean):[clean];
    const values:string[]=[];
    for(const part of parts){
     if(controller.signal.aborted)throw new DOMException('Aborted','AbortError');
     const url=index===1?provider.url.replace('q='+q+'&','q='+encodeURIComponent(part)+'&'):provider.url;
     const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
     if(!response.ok)throw Error('Translation service unavailable');
     const value=provider.parse(await response.json()).trim();
     if(!value||!isTranslationInTarget(value,target))throw Error('Invalid translation for target language');
     values.push(value);
    }
    const joined=values.join(' ');
    const result=target==='fa'?localizeDari(clean,joined):joined;
    if(!result)throw Error('Empty translation');
    if(settled)return;
    // An unchanged response is inconclusive, not a spelling judgment. Try
    // the other provider before returning an explicitly unverified echo.
    if(isUntranslatedEcho(source,clean,result)){
     echoResult=result;throw Error('Unverified translation');
    }
    // An English-only answer to substantive English input is not Dari,
    // even if a provider returns a different English phrase.
    if(target==='fa'&&/[A-Za-z]/.test(clean)&&!Array.from(result).some(c=>/\p{Script=Arabic}/u.test(c)&&/\p{L}/u.test(c)))throw Error('Invalid Dari translation');
    if(index===0||primaryFailed){finish(result);return;}
    secondaryResult=result;
    // A short grace period preserves the primary service when both are fast.
    grace=setTimeout(()=>finish(result),250);
   }catch{
    if(settled)return;
    failed++;
    if(index===0){primaryFailed=true;if(secondaryResult){finish(secondaryResult);return;}startSecondary();}
    if(failed===2)finish(echoResult);
   }finally{controllers.delete(controller);}
  }
  signal?.addEventListener('abort',abort,{once:true});
  hedge=setTimeout(startSecondary,1000);
  deadline=setTimeout(()=>finish(secondaryResult??echoResult),7500);
  void run(0);
 });
}
