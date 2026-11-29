import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const folder=fileURLToPath(new URL('../src/generated-fonts/',import.meta.url));
await mkdir(folder,{recursive:true});
const fontshare='https://api.fontshare.com/v2/css?f[]=pilcrow-rounded@700&display=swap';
const mikhak='https://cdn.jsdelivr.net/npm/next-persian-fonts@1.5.0/mikhak/Mikhak-VF.woff2';
async function download(url,max){
 const parsed=new URL(url);
 if(parsed.protocol!=='https:'||!['api.fontshare.com','cdn.fontshare.com','cdn.jsdelivr.net'].includes(parsed.hostname))throw Error('Unexpected font source');
 let last;
 for(let i=0;i<3;i++){
  try{
   const response=await fetch(parsed,{signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error('HTTP '+response.status);
   const bytes=Buffer.from(await response.arrayBuffer());
   if(!bytes.length||bytes.length>max)throw Error('Unexpected font asset size');
   return bytes;
  }catch(e){last=e;}
 }
 throw last;
}
async function saveFont(file,url){
 const path=resolve(folder,file);
 let bytes;
 try{bytes=await readFile(path);if(bytes.subarray(0,4).toString()!=='wOF2')throw Error('Invalid cached font');}
 catch{bytes=await download(url,600000);}
 if(bytes.subarray(0,4).toString()!=='wOF2')throw Error('Expected a WOFF2 font');
 await writeFile(path,bytes);
 console.log(file+': '+Math.round(bytes.length/1024)+' KiB');
}
async function preparePilcrow(){
 const source=(await download(fontshare,40000)).toString('utf8');
 const faces=[...source.matchAll(/@font-face\s*\{([^}]+)\}/g)];
 const declarations=[];
 for(const [_,body] of faces){
  if(!/pilcrow rounded/i.test(body)||!/font-weight:\s*700\s*;/.test(body))continue;
  const match=[...body.matchAll(/url\(\s*['"]?([^'")\s]+)['"]?\s*\)/g)].find(m=>/\.woff2(?:\?|$)/i.test(m[1]));
  if(!match)continue;
  const url=new URL(match[1],fontshare).href;
  const file='pilcrow-rounded-700-'+declarations.length+'.woff2';
  await saveFont(file,url);
  const range=body.match(/unicode-range:\s*([^;]+);/i)?.[1];
  declarations.push("@font-face{font-family:'Pilcrow Rounded';font-style:normal;font-weight:700;font-display:block;src:url('./"+file+"') format('woff2');"+(range?'unicode-range:'+range+';':'')+"}");
 }
 if(!declarations.length)throw Error('No Pilcrow Rounded WOFF2 face found in Fontshare CSS');
 return declarations.join('\n');
}
const [pilcrow]=await Promise.all([preparePilcrow(),saveFont('mikhak-variable.woff2',mikhak)]);
await writeFile(resolve(folder,'fonts.css'),pilcrow+"\n@font-face{font-family:'Mikhak';font-style:normal;font-weight:100 900;font-display:block;src:url('./mikhak-variable.woff2') format('woff2');}\n");
