import type {Word} from '../../domain';
const common:Record<string,string>={
 'you':'You are my friend.','thank you':'Thank you for your help.','what':'What is your name?','why':'Why are you late?','hi':'Hi, how are you?','hello':'Hello, my name is Sara.','do':'I do my homework every day.','done':'I am done with my work.','no':'No, I do not need help.','yes':'Yes, I can help you.','hill':'We walked up the hill.','conflict':'They solved the conflict peacefully.','to discourage':'I do not want to discourage you.','discourage':'Do not discourage your friends.','mayor':'The mayor visited our school.','bitter':'This coffee tastes bitter.','chores':'I do my chores after school.','collected evidence':'The team collected evidence carefully.','procedures':'Follow the safety procedures.','negotiable':'The price is negotiable.','progress':'You are making good progress.','apple':'I eat an apple every day.','abbreviation':'Dr. is an abbreviation for doctor.','good':'Have a good day.','work':'I work at home.','learn':'We learn new words every day.','help':'Can you help me?','friend':'She is my best friend.','water':'Please drink some water.','book':'I read a book every night.','school':'We go to school together.','practice':'I practice English every day.','machine learning':'Machine learning helps computers recognize patterns.','thank you buddy':'Thank you, buddy, for your help.'
};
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
