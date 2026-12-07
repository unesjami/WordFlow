import {Component,type ErrorInfo,type ReactNode} from 'react';
type Props={children:ReactNode;scope?:'app'|'lesson';onRetry?:()=>void};
export class StartupBoundary extends Component<Props,{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(error:Error,info:ErrorInfo){console.error('WordFlow render recovery',error,info.componentStack);}
 render(){
  if(!this.state.failed)return this.props.children;
  const lesson=this.props.scope==='lesson';
  return <section className="wf-recovery" role="alert"><div className="wf-launch">
   <img src="./wordflow-mark-mono-v1.svg" alt="WordFlow" width="148" height="148"/>
   <div className="wf-launch-retry"><strong>{lesson?'Could not reopen this lesson.':'WordFlow could not start.'}</strong><span>Your saved progress has not been cleared.</span><button type="button" onClick={()=>{if(this.props.onRetry){this.setState({failed:false});this.props.onRetry();}else window.location.reload();}}>Retry</button></div>
  </div></section>;
 }
}
