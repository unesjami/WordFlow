import type {Word} from '../../domain';
import {translate,isUntranslatedEcho} from '../../services/translation';
const common:Record<string,string>={
 'you':'You are my friend.','thank you':'Thank you for your help.','what':'What is your name?','why':'Why are you late?','hi':'Hi, how are you?','hello':'Hello, my name is Sara.','do':'I do my homework every day.','done':'I am done with my work.','no':'No, I do not need help.','yes':'Yes, I can help you.','hill':'We walked up the hill.','conflict':'They solved the conflict peacefully.','to discourage':'I do not want to discourage you.','discourage':'Do not discourage your friends.','mayor':'The mayor visited our school.','bitter':'This coffee tastes bitter.','chores':'I do my chores after school.','collected evidence':'The team collected evidence carefully.','procedures':'Follow the safety procedures.','negotiable':'The price is negotiable.','progress':'You are making good progress.','apple':'I eat an apple every day.','abbreviation':'Dr. is an abbreviation for doctor.','good':'Have a good day.','work':'I work at home.','learn':'We learn new words every day.','help':'Can you help me?','friend':'She is my best friend.','water':'Please drink some water.','book':'I read a book every night.','school':'We go to school together.','practice':'I practice English every day.','machine learning':'Machine learning helps computers recognize patterns.','thank you buddy':'Thank you, buddy, for your help.'
};
const extraPairs:Record<string,readonly [string,string]>={"implementing":["We are implementing a new plan.","ما یک برنامهٔ جدید را عملی می‌کنیم."],"investigations":["The investigations took several weeks.","تحقیقات چند هفته طول کشید."],"investigation":["The investigation began yesterday.","تحقیق دیروز آغاز شد."],"conducting":["She is conducting a survey.","او یک نظرسنجی انجام می‌دهد."],"malicious":["Do not open malicious links.","لینک‌های مخرب را باز نکنید."],"be aware":["Be aware of the risks.","از خطرها آگاه باشید."],"manipulation":["The report revealed data manipulation.","گزارش دستکاری داده‌ها را آشکار کرد."],"passionate":["She is passionate about learning.","او به یادگیری علاقهٔ فراوان دارد."],"emphasizes":["The teacher emphasizes daily practice.","معلم بر تمرین روزانه تأکید می‌کند."],"well-being":["Sleep supports your well-being.","خواب به سلامت و رفاه شما کمک می‌کند."],"priceless artifact":["The museum protects a priceless artifact.","موزیم از یک اثر گران‌بها محافظت می‌کند."],"grandniece":["My grandniece loves reading.","نوهٔ خواهر یا برادرم به مطالعه علاقه دارد."],"ethics":["We discussed ethics in class.","ما در صنف دربارهٔ اخلاق صحبت کردیم."],"compromised":["The account was compromised.","امنیت حساب به خطر افتاد."],"adhere":["Please adhere to the rules.","لطفاً به مقررات پایبند باشید."],"disclose":["Do not disclose your password.","رمز عبور خود را فاش نکنید."],"beyond":["The village is beyond the hill.","قریه آن‌سوی تپه است."],"neglect":["Do not neglect your studies.","از درس‌هایت غفلت نکن."],"done":["I am done with my work.","کارم تمام شده است."]};
for(const [word,pair] of Object.entries(extraPairs))common[word]=pair[0];
function normalize(s:string){return s.toLowerCase().replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}'-]+/gu,' ').trim();}
export function usableExample(value:unknown,word:string):string|undefined{
 if(typeof value!=='string')return;
 const text=value.trim().replace(/\s+/g,' '),tokens=normalize(text).split(' '),target=normalize(word);
 if(!target||tokens.length<3||tokens.length>15||text.length>140||!/[.!?]$/.test(text)||!/[a-z]/i.test(text))return;
 if(!(' '+normalize(text)+' ').includes(' '+target+' '))return;
 return text;
}
export function localLessonExample(word:Pick<Word,'en'|'example'>):string|undefined{
 return usableExample(word.example,word.en)??usableExample(common[normalize(word.en)],word.en);
}
const cache=new Map<string,string>();
export function selectDictionaryExample(data:unknown,word:string):string|undefined{
 if(!Array.isArray(data))return;
 const candidates:string[]=[];
 for(const entry of data){
  if(!Array.isArray(entry?.meanings))continue;
  for(const meaning of entry.meanings){
   if(!Array.isArray(meaning?.definitions))continue;
   for(const definition of meaning.definitions){const example=usableExample(definition?.example,word);if(example)candidates.push(example);}
  }
 }
 return candidates.sort((a,b)=>a.length-b.length)[0];
}
export async function fetchLessonExample(word:Pick<Word,'en'|'example'>,signal:AbortSignal):Promise<string|undefined>{
 const local=localLessonExample(word);if(local)return local;
 const target=word.en.trim().toLowerCase();
 if(!/^[a-z]+(?:['’-][a-z]+)*$/i.test(target)||signal.aborted)return;
 const cached=cache.get(target);if(cached)return cached;
 try{
  const response=await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(target),{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok||signal.aborted)return;
  const example=selectDictionaryExample(await response.json(),target);
  if(signal.aborted)return;
  if(example){if(cache.size>=250)cache.delete(cache.keys().next().value!);cache.set(target,example);}
  return example;
 }catch{return undefined;}
}

// Exact bilingual pairs for common authored examples. Network translation is
// only needed for other examples; do not present an untranslated echo as Dari.
const commonDari:Record<string,string>={"You are my friend.":"شما دوست من هستید.","Thank you for your help.":"از کمک شما تشکر.","What is your name?":"نام شما چیست؟","Why are you late?":"چرا دیر آمدید؟","Hi, how are you?":"سلام، چطور هستید؟","Hello, my name is Sara.":"سلام، نام من سارا است.","I do my homework every day.":"من هر روز کار خانگی‌ام را انجام می‌دهم.","I am done with my work.":"کارم تمام شده است.","No, I do not need help.":"نخیر، به کمک نیاز ندارم.","Yes, I can help you.":"بلی، می‌توانم به شما کمک کنم.","We walked up the hill.":"ما از تپه بالا رفتیم.","They solved the conflict peacefully.":"آن‌ها اختلاف را به‌صورت مسالمت‌آمیز حل کردند.","I do not want to discourage you.":"نمی‌خواهم شما را دلسرد کنم.","Do not discourage your friends.":"دوستان خود را دلسرد نکنید.","The mayor visited our school.":"شاروال از مکتب ما دیدن کرد.","This coffee tastes bitter.":"این قهوه مزهٔ تلخ دارد.","I do my chores after school.":"بعد از مکتب کارهای خانه را انجام می‌دهم.","The team collected evidence carefully.":"تیم شواهد را با دقت جمع‌آوری کرد.","Follow the safety procedures.":"طرزالعمل‌های ایمنی را رعایت کنید.","The price is negotiable.":"قیمت قابل مذاکره است.","You are making good progress.":"شما پیشرفت خوبی می‌کنید.","I eat an apple every day.":"من هر روز یک سیب می‌خورم.","Dr. is an abbreviation for doctor.":"Dr. مخفف کلمهٔ doctor است.","Have a good day.":"روز خوبی داشته باشید.","I work at home.":"من در خانه کار می‌کنم.","We learn new words every day.":"ما هر روز لغات جدید یاد می‌گیریم.","Can you help me?":"می‌توانید به من کمک کنید؟","She is my best friend.":"او بهترین دوست من است.","Please drink some water.":"لطفاً کمی آب بنوشید.","I read a book every night.":"من هر شب یک کتاب می‌خوانم.","We go to school together.":"ما با هم به مکتب می‌رویم.","I practice English every day.":"من هر روز انگلیسی تمرین می‌کنم.","Machine learning helps computers recognize patterns.":"یادگیری ماشینی به کمپیوترها کمک می‌کند الگوها را تشخیص دهند.","Thank you, buddy, for your help.":"رفیق، از کمکت تشکر."};
for(const pair of Object.values(extraPairs))commonDari[pair[0]]=pair[1];
export type LessonExample={en:string;fa?:string};
export function localBilingualExample(word:Pick<Word,'en'|'example'>):LessonExample|undefined{
 const en=localLessonExample(word);if(en&&commonDari[en])return {en,fa:commonDari[en]};
 const curated=common[normalize(word.en)];if(curated&&commonDari[curated])return {en:curated,fa:commonDari[curated]};return en?{en}:undefined;
}
const translatedExamples=new Map<string,string>();
export async function fetchBilingualExample(word:Pick<Word,'en'|'example'>,signal:AbortSignal):Promise<LessonExample|undefined>{
 const local=localBilingualExample(word);if(local?.fa)return local;
 const en=await fetchLessonExample(word,signal);if(!en||signal.aborted)return;
 const known=commonDari[en]??translatedExamples.get(en);if(known)return {en,fa:known};
 try{
  const fa=(await translate(en,'en','fa',signal)).trim();
  if(signal.aborted)return;
  if(fa&&/[\p{Script=Arabic}]/u.test(fa)&&!isUntranslatedEcho('en',en,fa)){
   if(translatedExamples.size>=250)translatedExamples.delete(translatedExamples.keys().next().value!);
   translatedExamples.set(en,fa);return {en,fa};
  }
 }catch{}
 return signal.aborted?undefined:{en};
}
// Highlight exact whole words/phrases (case insensitive), not substrings.
// Token offsets preserve all punctuation and spacing in the original sentence.
export function exampleParts(sentence:string,word:string):{text:string;highlight:boolean}[]{
 const tokens=[...sentence.matchAll(/[\p{L}\p{N}]+(?:['’‘-][\p{L}\p{N}]+)*/gu)],target=normalize(word).split(' ').filter(Boolean);
 if(!target.length)return [{text:sentence,highlight:false}];
 const parts:{text:string;highlight:boolean}[]=[];let cursor=0;
 for(let i=0;i<=tokens.length-target.length;i++){
  if(!target.every((token,j)=>normalize(tokens[i+j][0])===token))continue;
  const start=tokens[i].index!,last=tokens[i+target.length-1],end=last.index!+last[0].length;
  if(start>cursor)parts.push({text:sentence.slice(cursor,start),highlight:false});
  parts.push({text:sentence.slice(start,end),highlight:true});cursor=end;i+=target.length-1;
 }
 if(cursor<sentence.length)parts.push({text:sentence.slice(cursor),highlight:false});
 return parts;
}
