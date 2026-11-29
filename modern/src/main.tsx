import { createRoot } from 'react-dom/client';
import { StrictMode } from 'react';
import './styles.css';
import { App } from './App';
import {registerPwa} from './services/pwa';
import {prepareStartupFonts} from './services/startupFonts';
const root=document.getElementById('root')!;
root.inert=true;
// Begin font requests and session initialization in parallel.
const fonts=prepareStartupFonts();
createRoot(root).render(<StrictMode><App /></StrictMode>);
void fonts.then(()=>{
 root.inert=false;
 document.documentElement.dataset.wfFonts='ready';
 document.getElementById('wf-font-gate')?.remove();
}).catch(()=>{
 document.documentElement.dataset.wfFonts='failed';
 const retry=document.getElementById('wf-font-retry');
 if(retry){retry.hidden=false;retry.addEventListener('click',()=>window.location.reload(),{once:true});}
});
registerPwa();
