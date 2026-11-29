import type {User} from '@supabase/supabase-js';
// WordFlow currently supports Google and email sign-in. Never load arbitrary
// metadata URLs as account images; accept the known Google image host only.
function googlePhoto(value:unknown):string {
 if(typeof value!=='string'||!value)return '';
 try{
  const url=new URL(value);
  const host=url.hostname.toLowerCase();
  if(url.protocol!=='https:'||url.username||url.password||url.port||!(host==='googleusercontent.com'||host.endsWith('.googleusercontent.com')))return '';
  return url.href;
 }catch{return '';}
}
export function accountAvatarUrl(user:Pick<User,'user_metadata'|'identities'>):string {
 const identities=(user.identities??[]).filter(identity=>identity.provider==='google');
 const candidates:unknown[]=[];
 for(const identity of identities){candidates.push(identity.identity_data?.picture,identity.identity_data?.avatar_url);}
 candidates.push(user.user_metadata?.picture,user.user_metadata?.avatar_url);
 return candidates.map(googlePhoto).find(Boolean)??'';
}
