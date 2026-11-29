import { describe, it, expect } from 'vitest';
import { parseLegacyWords, classifyText, entryKind } from './domain';
describe('legacy vocabulary compatibility', () => { it('preserves bilingual words and review information', () => { const words = [{en:'Apple',fa:'سیب',kept:false,timestamp:1,review:{due:2,interval:1,count:1,correct:1}}]; expect(parseLegacyWords(JSON.stringify(words))).toEqual(words); }); it('rejects malformed data instead of silently clearing it', () => { expect(() => parseLegacyWords('[{}]')).toThrow(); }); });

describe('sentence classification',()=>{
 it.each(['Hurricane Plans','Christian church','visual hierarchy','this book','a very long list of vocabulary words','New York City.','the blue sky','twentieth century.'])('keeps phrase %s in Words',text=>expect(classifyText(text)).toBe('word'));
 it.each(['I go.','I like apples','She is happy','Is he a priest?','What are you doing?',"it's your property.",'Put all those plastic flamingos on her lawn?','The dog runs.','Stop!'])('recognizes clause %s',text=>expect(classifyText(text)).toBe('sentence'));
 it('repairs previously misclassified phrases without modifying data',()=>{const w={en:'Hurricane Plans',fa:'طرح‌های طوفان',timestamp:1,kept:false,kind:'sentence' as const};expect(entryKind(w)).toBe('word');expect(w.kind).toBe('sentence');});
});
