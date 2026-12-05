import { describe, it, expect } from 'vitest';
import { parseLegacyWords, classifyText, entryKind, canMemorize } from './domain';
describe('legacy vocabulary compatibility', () => { it('preserves bilingual words and review information', () => { const words = [{en:'Apple',fa:'سیب',kept:false,timestamp:1,review:{due:2,interval:1,count:1,correct:1}}]; expect(parseLegacyWords(JSON.stringify(words))).toEqual(words); }); it('rejects malformed data instead of silently clearing it', () => { expect(() => parseLegacyWords('[{}]')).toThrow(); }); });

describe('sentence classification',()=>{
 it.each(['Hurricane Plans','Christian church','visual hierarchy','this book','a very long list of vocabulary words','New York City.','the blue sky','twentieth century.'])('keeps phrase %s in Words',text=>expect(classifyText(text)).toBe('word'));
 it.each(['I go.','I like apples','She is happy','Is he a priest?','What are you doing?',"it's your property.",'Put all those plastic flamingos on her lawn?','The dog runs.','Stop!'])('recognizes clause %s',text=>expect(classifyText(text)).toBe('sentence'));
 it('repairs previously misclassified phrases without modifying data',()=>{const w={en:'Hurricane Plans',fa:'طرح‌های طوفان',timestamp:1,kept:false,kind:'sentence' as const};expect(entryKind(w)).toBe('word');expect(w.kind).toBe('sentence');});
});

describe('Memorize lexical eligibility',()=>{
 it.each(['apple','cybersecurity','machine learning','artificial intelligence','Hurricane Plans','New York City.','in spite of','look up','carry out','take care of','state-of-the-art','good morning','thank you'])('allows the lexical item %s',text=>expect(canMemorize(text,'معنی یک عبارت')).toBe(true));
 it.each(['I am fine','How are you','I agree','she sings','Birds fly','The dog runs','John likes apples','Do it','Stop!','What is this?','Hello\nworld','a very long phrase','Persian language is one of the most beautiful languages in the world',''])('excludes non-lexical text %s',text=>expect(canMemorize(text,'ترجمه')).toBe(false));
 it('allows a longer Dari definition for a short English term',()=>expect(canMemorize('integrity','پایبندی به اصول اخلاقی و صداقت')).toBe(true));
});
