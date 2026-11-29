export type WorkspaceView='vocabulary'|'learn'|'profile'|'settings';
export function normalizeWorkspaceView(value:unknown):WorkspaceView {
 return value==='learn'||value==='profile'||value==='settings'||value==='vocabulary'?value:'vocabulary';
}
const key=(userId:string)=>'wf-last-view:'+userId;
export function readWorkspaceView(userId:string):WorkspaceView {
 try{return normalizeWorkspaceView(localStorage.getItem(key(userId)));}catch{return 'vocabulary';}
}
export function writeWorkspaceView(userId:string,view:WorkspaceView):void {
 try{localStorage.setItem(key(userId),view);}catch{/* Private or unavailable storage. */}
}
