import {describe,it,expect} from 'vitest';
import {particleSpacing} from './dust';
describe('fine dissolve sampling',()=>{
 it('uses finer spacing than the previous rounded grid',()=>{
  expect(particleSpacing(800,52,10000)).toBeLessThan(3);
  expect(particleSpacing(218,42,6500)).toBeLessThan(2);
 });
 it('bounds density for large surfaces and avoids subpixel sampling',()=>{
  expect(particleSpacing(100,10,6500)).toBe(1);
  const step=particleSpacing(1000,400,10000);
  expect(step).toBeGreaterThan(1);
  expect(Math.ceil(1000/step)*Math.ceil(400/step)).toBeLessThan(10400);
 });
});
