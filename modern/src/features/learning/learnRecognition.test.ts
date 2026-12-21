import {describe,it,expect} from 'vitest';
import {spokenMatch,passesSpeech,passesExerciseSpeech,matchedWordIndices,bestTranscript,canAdvanceStudy} from './learnRecognition';
describe('Listen and repeat transcript matching',()=>{
 it('requires exact word recognition and ignores case and punctuation',()=>{expect(passesSpeech('word','You','you!')).toBe(true);expect(passesSpeech('word','you','young')).toBe(false);});
 it('accepts more than 50 percent sentence word accuracy',()=>{expect(passesSpeech('sentence','You are my friend','You are my')).toBe(true);expect(passesSpeech('sentence','You are my friend','You are')).toBe(false);});
 it('rejects empty and unrelated speech',()=>{expect(spokenMatch('You are my friend','')).toBe(0);expect(passesSpeech('sentence','You are my friend','one two three four')).toBe(false);});
 it('penalizes extra and repeated words',()=>{expect(passesSpeech('sentence','You are my friend','you you you you you')).toBe(false);expect(spokenMatch('one two three','one two three extra')).toBeCloseTo(2/3);});
 it('accepts seven out of ten words',()=>{expect(passesSpeech('sentence','one two three four five six seven eight nine ten','one two three four five six seven')).toBe(true);});
});

describe('live recognition feedback and progression',()=>{
 it('accepts the recognized sound U for you and repeated correct single-word attempts',()=>{expect(passesSpeech('word','you','U')).toBe(true);expect(passesSpeech('word','you','you you')).toBe(true);expect(passesSpeech('word','you','you young')).toBe(false);});
 it('highlights only recognized sentence words in sequence',()=>{expect(matchedWordIndices('You are my friend.','you are friend')).toEqual([0,1,3]);expect(matchedWordIndices('You are young.','young')).toEqual([2]);});
 it('uses interim results for feedback without treating them as final',()=>{const result={isFinal:false,length:2,0:{transcript:'young'},1:{transcript:'you'}};expect(bestTranscript([result],'word','you')).toBe('you');expect(bestTranscript([result],'word','you',true)).toBe('');});
 it('does not unlock Next for an unverified word or a pending sentence',()=>{expect(canAdvanceStudy('word',false,false)).toBe(false);expect(canAdvanceStudy('sentence',true,false)).toBe(false);expect(canAdvanceStudy('sentence',false,true)).toBe(false);expect(canAdvanceStudy('complete',true,false)).toBe(true);expect(canAdvanceStudy('sentence',false,false)).toBe(true);});
});

it('accepts six of ten words but not exactly five',()=>{const s='one two three four five six seven eight nine ten';expect(passesSpeech('sentence',s,'one two three four five six')).toBe(true);expect(passesSpeech('sentence',s,'one two three four five')).toBe(false);});

it('requires at least 80 percent sentence match in speaking exercises, without changing Learn',()=>{const sentence='I practice English every day.';expect(passesExerciseSpeech('sentence',sentence,'I practice English')).toBe(false);expect(passesExerciseSpeech('sentence',sentence,'I practice English every')).toBe(true);expect(passesExerciseSpeech('sentence',sentence,'I practice English every day')).toBe(true);expect(passesSpeech('sentence',sentence,'I practice English')).toBe(true);});
