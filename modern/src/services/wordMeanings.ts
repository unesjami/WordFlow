import type {Language} from './translation';
// Ordered, authored bilingual lexical entries. Only standalone words use
// these entries; contextual translation of phrases and sentences is unchanged.
const lexicon:Record<Language,Record<string,readonly string[]>>={
 "en": {
  "enterprise": [
   "شرکت",
   "مؤسسه",
   "بنگاه اقتصادی",
   "تشبث"
  ],
  "light": [
   "نور",
   "روشنایی",
   "سبک"
  ],
  "right": [
   "درست",
   "راست",
   "حق"
  ],
  "bank": [
   "بانک",
   "کنار رودخانه"
  ],
  "charge": [
   "هزینه",
   "اتهام",
   "شارژ",
   "مسئولیت"
  ],
  "issue": [
   "مسئله",
   "موضوع",
   "شمارهٔ نشریه",
   "صادر کردن"
  ],
  "account": [
   "حساب",
   "گزارش",
   "شرح"
  ],
  "run": [
   "دویدن",
   "اجرا کردن",
   "اداره کردن"
  ],
  "set": [
   "مجموعه",
   "تنظیم کردن",
   "قرار دادن"
  ],
  "fine": [
   "خوب",
   "جریمه",
   "ظریف"
  ],
  "mean": [
   "معنی داشتن",
   "قصد داشتن",
   "میانگین"
  ],
  "match": [
   "مسابقه",
   "تطابق",
   "گوگرد"
  ],
  "kind": [
   "نوع",
   "مهربان"
  ],
  "current": [
   "فعلی",
   "جریان"
  ],
  "address": [
   "آدرس",
   "خطاب کردن",
   "رسیدگی کردن"
  ],
  "record": [
   "ثبت",
   "رکورد",
   "سابقه"
  ],
  "audit": [
   "حسابرسی",
   "بازرسی"
  ],
  "security": [
   "امنیت",
   "محافظت"
  ],
  "confidentiality": [
   "محرمانگی",
   "محرمیت"
  ],
  "magnificent": [
   "باشکوه",
   "عالی",
   "شکوهمند"
  ],
  "implement": [
   "اجرا کردن",
   "پیاده‌سازی کردن"
  ],
  "implementing": [
   "اجرا کردن",
   "پیاده‌سازی کردن"
  ],
  "investigation": [
   "تحقیق",
   "بررسی"
  ],
  "policy": [
   "پالیسی",
   "سیاست",
   "خط‌مشی"
  ],
  "monitor": [
   "نظارت کردن",
   "مانیتور"
  ],
  "network": [
   "شبکه",
   "شبکه‌سازی کردن"
  ],
  "access": [
   "دسترسی",
   "راه ورود"
  ],
  "threat": [
   "تهدید",
   "خطر"
  ],
  "vulnerability": [
   "آسیب‌پذیری",
   "نقطه‌ضعف"
  ],
  "incident": [
   "رویداد",
   "حادثه"
  ],
  "practice": [
   "تمرین",
   "عمل",
   "روش"
  ],
  "recall": [
   "به یاد آوردن",
   "فراخوان"
  ],
  "conduct": [
   "رفتار",
   "هدایت کردن",
   "انجام دادن"
  ],
  "procedure": [
   "طرزالعمل",
   "رویه"
  ],
  "evidence": [
   "شواهد",
   "مدرک"
  ],
  "passionate": [
   "پرشور",
   "علاقه‌مند"
  ],
  "compromised": [
   "به خطر افتاده",
   "مصالحه‌شده"
  ]
 },
 "fa": {
  "شیر": [
   "Milk",
   "Lion",
   "Tap"
  ],
  "روشن": [
   "Bright",
   "Clear",
   "On"
  ],
  "سبک": [
   "Light",
   "Style"
  ],
  "حق": [
   "Right",
   "Entitlement"
  ],
  "حساب": [
   "Account",
   "Calculation"
  ],
  "شرکت": [
   "Company",
   "Enterprise",
   "Participation"
  ],
  "مؤسسه": [
   "Institution",
   "Organization",
   "Enterprise"
  ],
  "تشبث": [
   "Enterprise",
   "Initiative"
  ],
  "کار": [
   "Work",
   "Job",
   "Task"
  ],
  "راه": [
   "Way",
   "Road",
   "Method"
  ],
  "امنیت": [
   "Security",
   "Safety"
  ],
  "تحقیق": [
   "Investigation",
   "Research"
  ],
  "شبکه": [
   "Network",
   "Grid"
  ],
  "مکتب": [
   "School",
   "School of thought"
  ],
  "مهر": [
   "Affection",
   "Seal",
   "Stamp"
  ],
  "گوش": [
   "Ear",
   "Corner"
  ]
 }
};
export function singleWordKey(text:string,source:Language):string|null{
 if(/[\r\n]/.test(text))return null;
 const word=text.trim().normalize('NFC').replace(/^[\s"'“”‘’([{]+|[\s"'“”‘’.,!?،؟؛:;)}\]]+$/gu,'').replace(/[’‘]/g,"'");
 const valid=source==='en'?/^[A-Za-z]+(?:['-][A-Za-z]+)*$/.test(word):/^(?:(?=\p{Script=Arabic})\p{L})[\p{Script=Arabic}\p{M}\u200c\u200d]*$/u.test(word)&&!/[\p{N}\p{P}\p{S}]/u.test(word);
 return valid?(source==='en'?word.toLowerCase():word.replace(/ي/g,'ی').replace(/ك/g,'ک')):null;
}
export function localWordMeanings(text:string,source:Language):readonly string[]{
 const key=singleWordKey(text,source);return key&&Object.prototype.hasOwnProperty.call(lexicon[source],key)?lexicon[source][key]:[];
}
export function preferredWordMeaning(text:string,source:Language):string|undefined{return localWordMeanings(text,source)[0];}
function normalize(text:string){return text.trim().normalize('NFC').replace(/\s+/g,' ').replace(/ي/g,'ی').replace(/ك/g,'ک').toLowerCase();}
function validMeaning(value:string,source:Language){
 return value.length<=90&&value.split(/\s+/).length<=6&&!/[\r\n!?؟;؛]/.test(value)&&
 (source==='en'?Array.from(value).some(c=>/\p{Script=Arabic}/u.test(c)&&/\p{L}/u.test(c)):/[A-Za-z]/.test(value));
}
export function alternativeMeanings(text:string,source:Language,primary:string,values:readonly string[]):string[]{
 if(!singleWordKey(text,source)||!primary.trim())return [];
 const seen=new Set([normalize(primary)]),output:string[]=[];
 for(const raw of values){const value=raw.trim().replace(/\s+/g,' '),key=normalize(value);if(!key||seen.has(key)||!validMeaning(value,source))continue;seen.add(key);output.push(value);if(output.length===4)break;}
 return output;
}
// Google dictionary entries are optional. Never interpret ordinary
// sentence translations or source-language synonyms as bilingual senses.
export function parseProviderMeanings(data:unknown,source:Language):string[]{
 if(!Array.isArray(data)||!Array.isArray(data[1]))return [];
 const output:string[]=[];
 for(const group of data[1]){
  if(!Array.isArray(group)||!Array.isArray(group[1]))continue;
  for(const term of group[1])if(typeof term==='string'&&validMeaning(term.trim(),source))output.push(term.trim());
 }
 return output;
}
const cache=new Map<string,string[]>();
export async function fetchWordMeanings(text:string,source:Language,signal:AbortSignal):Promise<readonly string[]>{
 const key=singleWordKey(text,source);if(!key||signal.aborted)return [];
 const local=localWordMeanings(text,source);if(local.length)return local;
 const cacheKey=source+':'+key,cached=cache.get(cacheKey);if(cached)return cached;
 const target=source==='en'?'fa':'en';
 try{
  const response=await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl='+source+'&tl='+target+'&dt=bd&dt=t&q='+encodeURIComponent(key),{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok||signal.aborted)return [];
  const result=parseProviderMeanings(await response.json(),source);
  if(signal.aborted)return [];
  if(result.length){if(cache.size>=250)cache.delete(cache.keys().next().value!);cache.set(cacheKey,result);}
  return result;
 }catch{return [];}
}

/** Presentation only: keep the primary translation intact for saving and swapping. */
export function formatWordMeanings(text:string,source:Language,primary:string,values:readonly string[]):string{
 return [primary,...alternativeMeanings(text,source,primary,values)].join(source==='en'?'، ':', ');
}
