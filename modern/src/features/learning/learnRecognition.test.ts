import {describe,it,expect} from 'vitest';
import {spokenMatch,passesSpeech} from './learnRecognition';
describe('Listen and repeat transcript matching',()=>{
 it('requires exact word recognition and ignores case and punctuation',()=>{expect(passesSpeech('word','You','you!')).toBe(true);expect(passesSpeech('word','you','young')).toBe(false);});
 it('accepts at least 70 percent sentence word accuracy',()=>{expect(passesSpeech('sentence','You are my friend','You are my')).toBe(true);expect(passesSpeech('sentence','You are my friend','You are')).toBe(false);});
 it('rejects empty and unrelated speech',()=>{expect(spokenMatch('You are my friend','')).toBe(0);expect(passesSpeech('sentence','You are my friend','one two three four')).toBe(false);});
 it('penalizes extra and repeated words',()=>{expect(passesSpeech('sentence','You are my friend','you you you you you')).toBe(false);expect(spokenMatch('one two three','one two three extra')).toBeCloseTo(2/3);});
 it('accepts exactly seven out of ten words',()=>{expect(passesSpeech('sentence','one two three four five six seven eight nine ten','one two three four five six seven')).toBe(true);});
});
