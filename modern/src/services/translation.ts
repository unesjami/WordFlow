import type {Word} from '../domain';
export type Language='en'|'fa';
export type TranslationResult={source:Language;text:string;value:string};
// Retain the last successful output only for the same source language.
// A visible previous translation is not a valid result for the current input.
export function translationDisplay(result:TranslationResult|null,source:Language,text:string){
 const clean=text.trim();
 const visible=clean&&result?.source===source?result.value:'';
 const current=visible&&result?.text===clean?visible:'';
 return {visible,current};
}
export function detectLanguage(text:string):Language{return /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/.test(text)?'fa':'en';}
const cleanText=(text:string)=>text.trim().replace(/\s+/g,' ');
// Exact text only: case and punctuation may change the meaning. Reuse
// successful translations already in this account, never another account.
export function savedTranslation(words:readonly Word[],text:string,source:Language):string|undefined{
 const query=cleanText(text);
 for(let i=words.length-1;i>=0;i--){
  const word=words[i],original=source==='en'?word.en:word.fa,result=source==='en'?word.fa:word.en;
  if(cleanText(original)===query&&result.trim())return result;
 }
}
export async function translate(text:string,source:Language,target:Language,signal?:AbortSignal):Promise<string>{
 const clean=cleanText(text);
 if(!clean||clean.length>500||source===target)throw new Error('Enter 1–500 characters in the source language.');
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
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
  let grace:ReturnType<typeof setTimeout>|undefined,secondaryResult:string|undefined,primaryFailed=false;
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
    const response=await fetch(provider.url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error('Translation service unavailable');
    const result=provider.parse(await response.json()).trim();
    if(!result)throw Error('Empty translation');
    if(settled)return;
    if(index===0||primaryFailed){finish(result);return;}
    secondaryResult=result;
    // A short grace period preserves the primary service when both are fast.
    grace=setTimeout(()=>finish(result),250);
   }catch{
    if(settled)return;
    failed++;
    if(index===0){primaryFailed=true;if(secondaryResult){finish(secondaryResult);return;}startSecondary();}
    if(failed===2)finish();
   }finally{controllers.delete(controller);}
  }
  signal?.addEventListener('abort',abort,{once:true});
  hedge=setTimeout(startSecondary,1000);
  deadline=setTimeout(()=>finish(secondaryResult),7500);
  void run(0);
 });
}
