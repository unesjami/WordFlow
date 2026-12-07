import {describe,it,expect} from 'vitest';
import {localLessonExample,usableExample,selectDictionaryExample} from './lessonExample';
describe('short teaching examples',()=>{
 it('provides a simple sentence for common words and phrases',()=>{expect(localLessonExample({en:'you'})).toBe('You are my friend.');expect(localLessonExample({en:'negotiable'})).toBe('The price is negotiable.');});
 it('prefers an existing relevant example',()=>{expect(localLessonExample({en:'you',example:'You can do it.'})).toBe('You can do it.');});
 it('rejects irrelevant examples and substrings',()=>{expect(usableExample('A young man arrived.','you')).toBeUndefined();expect(usableExample('This is a sentence.','apple')).toBeUndefined();});
 it('finds a short relevant dictionary example without inventing one',()=>{const data=[{meanings:[{definitions:[{example:'I saw a dog.'},{example:'I read a book.'}]}]}];expect(selectDictionaryExample(data,'book')).toBe('I read a book.');expect(selectDictionaryExample(data,'banana')).toBeUndefined();});
});
