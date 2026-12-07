import {describe,it,expect} from 'vitest';
import {localLessonExample,usableExample,selectDictionaryExample,localBilingualExample,exampleParts} from './lessonExample';
describe('short teaching examples',()=>{
 it('provides a simple sentence for common words and phrases',()=>{expect(localLessonExample({en:'you'})).toBe('You are my friend.');expect(localLessonExample({en:'negotiable'})).toBe('The price is negotiable.');});
 it('prefers an existing relevant example',()=>{expect(localLessonExample({en:'you',example:'You can do it.'})).toBe('You can do it.');});
 it('rejects irrelevant examples and substrings',()=>{expect(usableExample('A young man arrived.','you')).toBeUndefined();expect(usableExample('This is a sentence.','apple')).toBeUndefined();});
 it('finds a short relevant dictionary example without inventing one',()=>{const data=[{meanings:[{definitions:[{example:'I saw a dog.'},{example:'I read a book.'}]}]}];expect(selectDictionaryExample(data,'book')).toBe('I read a book.');expect(selectDictionaryExample(data,'banana')).toBeUndefined();});
});

describe('bilingual examples and target highlighting',()=>{
 it('has an offline Dari translation for the common lesson example',()=>expect(localBilingualExample({en:'you'})).toEqual({en:'You are my friend.',fa:'شما دوست من هستید.'}));
 it('highlights a full word without matching a substring',()=>expect(exampleParts('You are young.','you')).toEqual([{text:'You',highlight:true},{text:' are young.',highlight:false}]));
 it('highlights phrases and keeps punctuation',()=>expect(exampleParts('Thank you, buddy!','thank you')).toEqual([{text:'Thank you',highlight:true},{text:', buddy!',highlight:false}]));
 it('preserves text when the target is absent',()=>expect(exampleParts('A young man.','you')).toEqual([{text:'A young man.',highlight:false}]));
});
