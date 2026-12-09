import {describe,it,expect,vi,afterEach} from 'vitest';
import {singleWordKey,localWordMeanings,preferredWordMeaning,alternativeMeanings,parseProviderMeanings,fetchWordMeanings,formatWordMeanings} from './wordMeanings';
import {translate} from './translation';
describe('single-word dictionary meanings',()=>{
 afterEach(()=>vi.unstubAllGlobals());
 it('uses natural common meanings for Enterprise in both letter cases',()=>{expect(preferredWordMeaning('Enterprise','en')).toBe('شرکت');expect(alternativeMeanings('enterprise','en','شرکت',localWordMeanings('enterprise','en'))).toEqual(['مؤسسه','بنگاه اقتصادی','تشبث']);});
 it('limits dictionary mode to a single lexical word',()=>{expect(singleWordKey('light!','en')).toBe('light');expect(singleWordKey('well-being','en')).toBe('well-being');expect(singleWordKey('می‌روم','fa')).toBe('می‌روم');for(const text of ['Enterprise software','I run.','Light, right','light\n','123','test@example.com'])expect(singleWordKey(text,'en')).toBeNull();expect(singleWordKey('در خانه','fa')).toBeNull();});
 it('offers Dari to English meanings without duplicates',()=>{expect(preferredWordMeaning('شير','fa')).toBe('Milk');expect(alternativeMeanings('شیر','fa','Milk',localWordMeanings('شیر','fa'))).toEqual(['Lion','Tap']);});
 it('keeps phrases and sentences contextual even when they include a dictionary word',async()=>{const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>[[['نرم‌افزار سازمانی']]]});vi.stubGlobal('fetch',fetch);expect(await translate('Enterprise software','en','fa')).toBe('نرم‌افزار سازمانی');expect(fetch).toHaveBeenCalledTimes(1);expect(alternativeMeanings('Enterprise software','en','نرم‌افزار سازمانی',['شرکت'])).toEqual([]);});
 it('returns the known primary without calling a provider',async()=>{const fetch=vi.fn();vi.stubGlobal('fetch',fetch);expect(await translate('Enterprise','en','fa')).toBe('شرکت');expect(fetch).not.toHaveBeenCalled();});
 it('extracts target-language dictionary senses only, then deduplicates and limits them',()=>{const data=[null,[['noun',['رنگ','color','رنگ','رنگ‌آمیزی','رنگدانه','ظاهر','نما','فام']]]];expect(alternativeMeanings('color','en','رنگ',parseProviderMeanings(data,'en'))).toEqual(['رنگ‌آمیزی','رنگدانه','ظاهر','نما']);});
 it('does not request dictionary data for phrases or fabricate missing senses',async()=>{const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>[[['ترجمه']]]});vi.stubGlobal('fetch',fetch);const signal=new AbortController().signal;expect(await fetchWordMeanings('some phrase','en',signal)).toEqual([]);expect(fetch).not.toHaveBeenCalled();expect(await fetchWordMeanings('unknowntermxyz','en',signal)).toEqual([]);});
});

describe('inline word meanings',()=>{
 it('displays the primary first and joins Dari senses with commas',()=>{const primary='برو';expect(formatWordMeanings('go','en',primary,['رفتن','برو','شدن','گشتن'])).toBe('برو، رفتن، شدن، گشتن');expect(primary).toBe('برو');});
 it('joins English senses using English commas',()=>{expect(formatWordMeanings('شیر','fa','Milk',['Lion','Tap','milk'])).toBe('Milk, Lion, Tap');});
 it('never adds extra senses for phrases or sentences',()=>{expect(formatWordMeanings('go home','en','به خانه برو',['رفتن'])).toBe('به خانه برو');expect(formatWordMeanings('I go home.','en','من به خانه می‌روم.',['رفتن'])).toBe('من به خانه می‌روم.');});
 it('retains only a primary if no other valid senses exist',()=>{expect(formatWordMeanings('go','en','برو',['برو','go'])).toBe('برو');});
});
