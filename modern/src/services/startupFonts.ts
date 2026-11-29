const criticalFonts=[
 ['600 16px "Nunito Variable"','WordFlow Beautiful'],
 ['700 24px "Pilcrow Rounded"','WordFlow Profile'],
 ['500 16px "Mikhak"','سلام فارسی دری'],
] as const;
export async function prepareStartupFonts(fonts:FontFaceSet=document.fonts,timeoutMs=8000):Promise<void>{
 if(!fonts||typeof fonts.load!=='function')throw Error('Font loading unavailable');
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  await Promise.race([
   Promise.all(criticalFonts.map(async ([font,sample])=>{
    const faces=await fonts.load(font,sample);
    if(!faces.length||faces.some(face=>face.status!=='loaded'))throw Error('Required font unavailable: '+font);
   })),
   new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('Font loading timed out')),timeoutMs);}),
  ]);
 }finally{if(timer!==undefined)clearTimeout(timer);}
}
