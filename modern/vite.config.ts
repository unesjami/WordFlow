import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type {Plugin} from 'vite';
import {createHash} from 'node:crypto';
function offlineShell():Plugin{return {name:'wordflow-offline-shell',apply:'build',enforce:'post',generateBundle(_options,bundle){const assets=Object.keys(bundle).filter(name=>/\.(js|css|html|woff2)$/.test(name));const paths=['./index.html','./manifest.webmanifest','./wordflow-icon-mono-v2.svg','./wordflow-favicon-auto-v4.svg','./wordflow-favicon-light-v4.svg','./wordflow-favicon-dark-v4.svg','./wordflow-mark-mono-v1.svg',...assets.filter(name=>name!=='index.html').map(name=>'./'+name)];const version=createHash('sha256').update(JSON.stringify(paths)).update(JSON.stringify(Object.values(bundle).map(item=>item.type==='chunk'?item.code:String(item.source)))).digest('hex').slice(0,16);this.emitFile({type:'asset',fileName:'sw.js',source:`const CACHE='wf-modern-shell-${version}';const FILES=${JSON.stringify(paths)};const urls=new Set(FILES.map(p=>new URL(p,self.registration.scope).href));const index=new URL('index.html',self.registration.scope).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(p=>new Request(p,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('wf-modern-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin||!u.pathname.startsWith(new URL(self.registration.scope).pathname))return;if(r.mode==='navigate'){e.respondWith(fetch(r,{cache:'no-cache'}).catch(()=>caches.open(CACHE).then(c=>c.match(index)).then(v=>v||Response.error())));return;}if(urls.has(u.href))e.respondWith(caches.open(CACHE).then(c=>c.match(r)).then(v=>v||fetch(r)));});`});}};}
function preloadCriticalFonts():Plugin{
 return {name:'wordflow-critical-fonts',apply:'build',transformIndexHtml:{order:'post',handler(html,ctx){
  const names=Object.keys(ctx.bundle??{}).filter(name=>/\.woff2$/.test(name)&&(/nunito-latin-wght-normal/i.test(name)||/pilcrow-rounded-700-0/i.test(name)||/mikhak-variable/i.test(name)));
  return {html,tags:names.map(name=>({tag:'link',attrs:{rel:'preload',as:'font',type:'font/woff2',crossorigin:'anonymous',href:'./'+name},injectTo:'head' as const}))};
 }}};
}
export default defineConfig({plugins:[react(),tailwindcss(),offlineShell(),preloadCriticalFonts()],base:'./'});
