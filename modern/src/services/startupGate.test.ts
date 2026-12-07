import {describe,it,expect,vi,afterEach} from 'vitest';
import {settleStartupFonts} from './startupGate';
describe('startup gate recovery',()=>{
 afterEach(()=>vi.useRealTimers());
 it('releases normal startup when fonts resolve',async()=>{const release=vi.fn();await settleStartupFonts(async()=>{},release);expect(release).toHaveBeenCalledExactlyOnceWith('ready');});
 it('reveals the app when a font request rejects',async()=>{const release=vi.fn();await settleStartupFonts(async()=>{throw Error('missing font');},release);expect(release).toHaveBeenCalledExactlyOnceWith('fallback');});
 it('releases a stalled font request at the deadline exactly once',async()=>{vi.useFakeTimers();const release=vi.fn();let finish!:()=>void;const pending=settleStartupFonts(()=>new Promise<void>(resolve=>{finish=resolve;}),release,100);await vi.advanceTimersByTimeAsync(100);await pending;expect(release).toHaveBeenCalledExactlyOnceWith('fallback');finish();await vi.advanceTimersByTimeAsync(100);expect(release).toHaveBeenCalledTimes(1);});
});
