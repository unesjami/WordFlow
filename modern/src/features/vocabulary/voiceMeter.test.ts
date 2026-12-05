import {describe,it,expect} from 'vitest';
import {voiceLevels,quietVoiceLevels} from './voiceMeter';
describe('local voice visualization',()=>{
 it('stays flat without recognized speech even with loud background sound',()=>{
  expect(voiceLevels(new Uint8Array(512).fill(255),48000,1024,.07,false)).toEqual([...quietVoiceLevels]);
 });
 it('responds to actual measured speech-band energy and ignores low energy noise',()=>{
  const low=new Uint8Array(512).fill(10),high=new Uint8Array(512).fill(220);
  expect(voiceLevels(low,48000,1024,.1,true)).toEqual([...quietVoiceLevels]);
  expect(voiceLevels(high,48000,1024,.1,true).every(level=>level>.8&&level<=1)).toBe(true);
 });
});
