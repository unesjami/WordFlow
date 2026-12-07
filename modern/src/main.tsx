import { createRoot } from 'react-dom/client';
import { StrictMode,useLayoutEffect } from 'react';
import './styles.css';
import { App } from './App';
import {registerPwa} from './services/pwa';
import {prepareStartupFonts} from './services/startupFonts';
import {settleStartupFonts} from './services/startupGate';
import {StartupBoundary} from './features/startup/StartupBoundary';
const root=document.getElementById('root')!;
root.inert=true;
// Start the requests immediately; reveal only after React has committed a
// visible loading, recovery or application screen. Never block on fonts forever.
let fontStatus:'ready'|'fallback'|undefined,committed=false;
function reveal(){
 if(!committed||!fontStatus)return;
 root.inert=false;
 document.documentElement.dataset.wfFonts=fontStatus;
 document.getElementById('wf-font-gate')?.remove();
}
void settleStartupFonts(()=>prepareStartupFonts(),status=>{fontStatus=status;reveal();});
function Root(){useLayoutEffect(()=>{committed=true;reveal();},[]);return <StartupBoundary><App/></StartupBoundary>;}
createRoot(root).render(<StrictMode><Root/></StrictMode>);
registerPwa();
