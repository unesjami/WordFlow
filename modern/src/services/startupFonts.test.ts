import {describe,it,expect,vi} from 'vitest';
import {prepareStartupFonts} from './startupFonts';
describe('startup fonts',()=>{
 it('waits for all three original font families before resolving',async()=>{
  let finish!: (value:unknown)=>void;
  const final=new Promise(resolve=>{finish=resolve;});
  const load=vi.fn().mockResolvedValueOnce([{status:'loaded'}]).mockResolvedValueOnce([{status:'loaded'}]).mockReturnValueOnce(final);
  const pending=prepareStartupFonts({load} as unknown as FontFaceSet);
  expect(load).toHaveBeenCalledTimes(3);
  finish([{status:'loaded'}]);await expect(pending).resolves.toBeUndefined();
 });
 it('rejects missing fonts instead of displaying a fallback',async()=>{
  const load=vi.fn().mockResolvedValue([]);
  await expect(prepareStartupFonts({load} as unknown as FontFaceSet)).rejects.toThrow('Required font unavailable');
 });
});
