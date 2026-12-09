import {describe,it,expect,vi,afterEach} from 'vitest';
import {translate,savedTranslation,translationDisplay,localizeNames,localizeDari,TRANSLATION_LIMIT,splitProviderText,inputLanguage,switchTranslationDirection,updateTranslationDrafts,acceptsDictationResult,isTranslationInTarget,isUntranslatedEcho,hasUntranslatedLine,knownTechnicalTranslation} from './translation';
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

describe('multiline and Persian names',()=>{
 afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
 it('preserves three lines and blank lines in both directions',async()=>{
  const dictionary:Record<string,string>={'Hello':'سلام','How are you?':'چطور هستی؟','Goodbye':'خداحافظ','سلام':'Hello','خداحافظ':'Goodbye'};
  const fetch=vi.fn(async(url:string)=>response([[[dictionary[new URL(url).searchParams.get('q')??'']]]]));vi.stubGlobal('fetch',fetch);
  expect(await translate('Hello\nHow are you?\n\nGoodbye','en','fa')).toBe('سلام\nچطور هستید؟\n\nخداحافظ');
  expect(await translate('سلام\r\nخداحافظ','fa','en')).toBe('Hello\nGoodbye');
 });
 it('does not reuse an old flattened translation for multiline input',()=>{
  const old={en:'Hello Goodbye',fa:'سلام خداحافظ',timestamp:1,kept:false};
  const broken={...old,en:'Hello\nGoodbye'};
  expect(savedTranslation([old,broken],'Hello\nGoodbye','en')).toBeUndefined();
 });
 it('transliterates retained names without changing already translated names or acronyms',()=>{
  expect(localizeNames('Hi my name is Unes Jami','سلام نام من Unes Jami است')).toBe('سلام نام من یونس جامی است');
  expect(localizeNames('My name is John Smith','نام من جان اسمیت است')).toBe('نام من جان اسمیت است');
  expect(localizeNames('I use HTML and API','من از HTML و API استفاده می‌کنم')).toBe('من از HTML و API استفاده می‌کنم');
  expect(localizeNames('my name is john smith','نام من john smith است')).toBe('نام من جان اسمیت است');
 });
 it('localizes a name even if the saved provider result retained Latin text',()=>{
  const words=[{en:'My name is Unes Jami',fa:'نام من Unes Jami است',timestamp:1,kept:false}];
  expect(savedTranslation(words,words[0].en,'en')).toBe('نام من یونس جامی است');
 });
});

describe('Afghan Dari localization',()=>{
 it('uses polite greetings and regional vocabulary',()=>{
  expect(localizeDari('Hello, how are you?','سلام چطوری؟')).toBe('سلام، چطور هستید؟');
  expect(localizeDari('What is your name?','اسمت چیه؟')).toBe('نام شما چیست؟');
  expect(localizeDari('The university and hospital','دانشگاه و بیمارستان')).toBe('پوهنتون و شفاخانه');
  expect(localizeDari('I study HTML','من HTML مطالعه می‌کنم')).toBe('من HTML مطالعه می‌کنم');
 });
 it('localizes cached multiline translations without modifying stored records',()=>{
  const words=[{en:'Hello, how are you?\nHospital',fa:'سلام چطوری؟\nبیمارستان',kept:false,timestamp:1}];
  expect(savedTranslation(words,words[0].en,'en')).toBe('سلام، چطور هستید؟\nشفاخانه');
  expect(words[0].fa).toBe('سلام چطوری؟\nبیمارستان');
 });
});

describe('5000 character translation input',()=>{
 afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
 it('accepts exactly 5000 characters and translates every part',async()=>{
  const input=('word '.repeat(999)+'words').slice(0,TRANSLATION_LIMIT);
  expect(input.length).toBe(5000);
  const requests:string[]=[];
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>{
   const q=new URL(url).searchParams.get('q')!;requests.push(q);
   return response([[[q.replace(/word/g,'واژه')]]]);
  }));
  expect(await translate(input,'en','fa')).toBe(input.replace(/word/g,'واژه'));
  expect(requests.join(' ')).toBe(input);
  expect(requests.length).toBeGreaterThan(1);
 });
 it('rejects more than 5000 characters before requesting a translation',async()=>{
  const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
  await expect(translate('a'.repeat(5001),'en','fa')).rejects.toThrow('5000');
  expect(fetch).not.toHaveBeenCalled();
 });
 it('preserves Unicode and all input characters while bounding request bytes',()=>{
  const input='سلام دنیا '.repeat(170)+'🙂'.repeat(400);
  const parts=splitProviderText(input,480);
  expect(parts.join('')).toBe(input);
  expect(parts.every(part=>new TextEncoder().encode(part).length<=480)).toBe(true);
 });
 it('splits fallback requests to fit their smaller payload limit',async()=>{
  const input='word '.repeat(150).trim(),requests:string[]=[];
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>{
   if(url.includes('googleapis'))return {ok:false};
   const q=new URL(url).searchParams.get('q')!;requests.push(q);
   return response({responseStatus:200,responseData:{translatedText:q}});
  }));
  expect(await translate(input,'en','fa')).toBe(input);
  expect(requests.length).toBeGreaterThan(1);
  expect(requests.every(q=>new TextEncoder().encode(q).length<=480)).toBe(true);
 });
});

describe('translation direction and input language',()=>{
 it('detects Persian input and retains the selected language for mixed or neutral text',()=>{
  expect(inputLanguage('اختصار','en')).toBe('fa');
  expect(inputLanguage('abbreviation','fa')).toBe('en');
  expect(inputLanguage('HTML در وب','fa')).toBe('fa');
  expect(inputLanguage('123','fa')).toBe('fa');
 });
 it('reverses a completed pair immediately when selecting Dari',()=>{
  const reversed=switchTranslationDirection('en','Abbreviation',{source:'en',text:'Abbreviation',value:'اختصار'},'fa');
  expect(reversed).toEqual({source:'fa',text:'اختصار',result:{source:'fa',text:'اختصار',value:'Abbreviation'}});
  expect(translationDisplay(reversed.result,reversed.source,reversed.text).current).toBe('Abbreviation');
 });
 it('does not reverse an outdated response and restores the requested draft',()=>{
  expect(switchTranslationDirection('en','New text',{source:'en',text:'Old text',value:'متن قدیمی'},'fa','سلام')).toEqual({source:'fa',text:'سلام',result:null});
 });
 it('preserves text already written in the newly selected language',()=>{
  expect(switchTranslationDirection('en','اختصار',null,'fa')).toEqual({source:'fa',text:'اختصار',result:null});
 });
 it('rejects an entirely Persian result for English, including bad history entries',()=>{
  expect(isTranslationInTarget('اختصار','en')).toBe(false);
  expect(savedTranslation([{en:'اختصار',fa:'اختصار',timestamp:1,kept:false}],'اختصار','fa')).toBeUndefined();
  expect(translationDisplay({source:'fa',text:'اختصار',value:'اختصار'},'fa','اختصار').current).toBe('');
 });
 it('allows a real English result including mixed script and numerals',()=>{
  expect(isTranslationInTarget('Abbreviation (اختصار)','en')).toBe(true);
  expect(isTranslationInTarget('123','en')).toBe(true);
 });
 it('requests English and falls back if a provider returns the Persian input',async()=>{
  const fetch=vi.fn().mockResolvedValueOnce(response([[['اختصار']]])).mockResolvedValueOnce(response({responseStatus:200,responseData:{translatedText:'Abbreviation'}}));
  vi.stubGlobal('fetch',fetch);
  try{expect(await translate('اختصار','fa','en')).toBe('Abbreviation');expect(fetch.mock.calls[0][0]).toContain('sl=fa&tl=en');}finally{vi.unstubAllGlobals();}
 });
});

describe('unverified translations without spelling judgments',()=>{
 it('does not display or accept echoed gibberish as a translation',()=>{
  const input='milisioze asdfas';
  expect(isUntranslatedEcho('en',input,input)).toBe(true);
  expect(translationDisplay({source:'en',text:input,value:input},'en',input)).toEqual({visible:'',current:''});
 });
 it('recognizes a provider echo despite case and whitespace changes',()=>{
  expect(isUntranslatedEcho('en','  Milisioze asdfas ','milisioze  asdfas')).toBe(true);
 });
 it('does not flag a valid translation or neutral numerals',()=>{
  expect(isUntranslatedEcho('en','Progress','پیشرفت')).toBe(false);
  expect(isUntranslatedEcho('fa','پیشرفت','Progress')).toBe(false);
  expect(isUntranslatedEcho('en','123','123')).toBe(false);
 });
 it('ignores invalid saved pairs without deleting history',()=>{
  const words=[{en:'milisioze asdfas',fa:'milisioze asdfas',timestamp:1,kept:false}];
  expect(savedTranslation(words,words[0].en,'en')).toBeUndefined();
  expect(words).toHaveLength(1);
 });
});

describe('live translator clear and request isolation',()=>{
 const previous={source:'fa' as const,text:'قابل مذاکره',value:'negotiable'};
 it('never revives an old English draft after deleting Dari input',()=>{
  expect(switchTranslationDirection('fa','',previous,'en','negotiable')).toEqual({source:'en',text:'',result:null});
 });
 it('never revives a Dari draft after deleting English input',()=>{
  expect(switchTranslationDirection('en','',null,'fa','قابل مذاکره')).toEqual({source:'fa',text:'',result:null});
 });
 it('treats whitespace-only input as a cleared session',()=>{
  expect(switchTranslationDirection('fa',' \n\t ',previous,'en','negotiable')).toEqual({source:'en',text:'',result:null});
  expect(updateTranslationDrafts({en:'negotiable',fa:'قابل مذاکره'},'fa','  ')).toEqual({en:'',fa:''});
 });
 it('clears both cached drafts when either input is deleted',()=>{
  for(const language of ['en','fa'] as const){
   const cleared=updateTranslationDrafts({en:'negotiable',fa:'قابل مذاکره'},language,'');
   expect(cleared).toEqual({en:'',fa:''});
  }
 });
 it('repeated switching after clear stays empty',()=>{
  const drafts=updateTranslationDrafts({en:'negotiable',fa:'قابل مذاکره'},'fa','');
  let state:{source:'en'|'fa';text:string;result:typeof previous|null|{source:'en'|'fa';text:string;value:string}}={source:'fa',text:'',result:null};
  for(const next of ['en','fa','en','fa'] as const){
   state=switchTranslationDirection(state.source,state.text,state.result,next,drafts[next]);
   expect(state.text).toBe('');expect(state.result).toBeNull();
  }
 });
 it('does not reuse a previous result when the current input is empty',()=>{
  expect(translationDisplay(previous,'fa','')).toEqual({visible:'',current:''});
 });
 it('rejects old dictation responses after clearing and retyping in the same language',()=>{
  expect(acceptsDictationResult(1,2,'fa','fa','سلام')).toBe(false);
  expect(acceptsDictationResult(1,1,'fa','fa','')).toBe(false);
  expect(acceptsDictationResult(1,1,'fa','en','Hello')).toBe(false);
  expect(acceptsDictationResult(1,1,'fa','fa','سلام دوست من')).toBe(true);
 });
 it('preserves a valid current pair across a deliberate reverse',()=>{
  expect(switchTranslationDirection('fa','قابل مذاکره',previous,'en','old')).toEqual({source:'en',text:'negotiable',result:{source:'en',text:'negotiable',value:'قابل مذاکره'}});
 });
 it('bounds an old draft to the input character limit',()=>{
  expect(switchTranslationDirection('fa','سلام',null,'en','a'.repeat(TRANSLATION_LIMIT+1)).text.length).toBe(TRANSLATION_LIMIT);
 });
});

describe('technical names and unverified provider responses',()=>{
 afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
 it('transliterates Splunk Enterprise without a network request in either direction',async()=>{
  const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
  expect(await translate('Splunk Enterprise','en','fa')).toBe('اسپلانک انترپرایز');
  expect(await translate('اسپلانک انترپرایز','fa','en')).toBe('Splunk Enterprise');
  expect(knownTechnicalTranslation('splunk enterprise','en')).toBe('اسپلانک انترپرایز');
  expect(fetch).not.toHaveBeenCalled();
 });
 it('localizes retained product names inside an otherwise translated sentence',()=>{
  expect(localizeDari('I use Splunk Enterprise','من از Splunk Enterprise استفاده می‌کنم')).toBe('من از اسپلانک انترپرایز استفاده می‌کنم');
 });
 it('uses the second provider when the first merely echoes the source',async()=>{
  const fetch=vi.fn().mockResolvedValueOnce(response([[['wonderful']]])).mockResolvedValueOnce(response({responseStatus:200,responseData:{translatedText:'عالی'}}));
  vi.stubGlobal('fetch',fetch);expect(await translate('wonderful','en','fa')).toBe('عالی');expect(fetch).toHaveBeenCalledTimes(2);
 });
 it('does not confuse a different English-only phrase with Dari',async()=>{
  const fetch=vi.fn().mockResolvedValueOnce(response([[['very good']]])).mockResolvedValueOnce(response({responseStatus:200,responseData:{translatedText:'عالی'}}));
  vi.stubGlobal('fetch',fetch);expect(await translate('wonderful','en','fa')).toBe('عالی');
 });
 it('retains an unverified echo only internally if both providers echo',async()=>{
  const input='unrecognizedxyz';
  const fetch=vi.fn().mockResolvedValueOnce(response([[[input]]])).mockResolvedValueOnce(response({responseStatus:200,responseData:{translatedText:input}}));
  vi.stubGlobal('fetch',fetch);const value=await translate(input,'en','fa');
  expect(fetch).toHaveBeenCalledTimes(2);expect(translationDisplay({source:'en',text:input,value},'en',input)).toEqual({visible:'',current:''});
 });
 it('does not promote a partially echoed multiline result to a saved pair',()=>{
  const text='Hello\nunknownxyz',value='سلام\nunknownxyz';
  expect(hasUntranslatedLine('en',text,value)).toBe(true);
  expect(translationDisplay({source:'en',text,value},'en',text)).toEqual({visible:'',current:''});
  expect(savedTranslation([{en:text,fa:value,timestamp:1,kept:false}],text,'en')).toBeUndefined();
 });
});
