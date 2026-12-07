/** Fonts are a visual enhancement, never a prerequisite for using saved data. */
export async function settleStartupFonts(load:()=>Promise<void>,release:(status:'ready'|'fallback')=>void,timeoutMs=2800):Promise<void>{
 let timeout:ReturnType<typeof setTimeout>|undefined;
 let status:'ready'|'fallback'='fallback';
 try{
  await Promise.race([Promise.resolve().then(load),new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(Error('Startup font deadline')),timeoutMs);})]);
  status='ready';
 }catch{/* Browser fallback fonts remain usable, and late fonts still apply. */}
 finally{if(timeout!==undefined)clearTimeout(timeout);release(status);}
}
