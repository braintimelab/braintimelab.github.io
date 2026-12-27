import {probeMain} from './app-entry.mjs?v=7';

// A failed browser check can also mean a local network problem. Never infer
// that a member lost access, or move a session, from a failed request.
export function nextState(previous,observation){
  if(['offline','access','unknown'].includes(observation))return {state:observation,count:0};
  if(observation==='ready'){
    if(['waiting','recovering'].includes(previous.state))return previous.state==='recovering'?{state:'ready',count:0}:{state:'recovering',count:0};
    return {state:'ready',count:0};
  }
  const count=previous.state==='recovering'?3:Math.min(previous.count+1,3);
  return {state:count===3?'waiting':'checking',count};
}

export async function observe(fetchImpl,online,now=Date.now){
  if(online===false)return 'offline';
  let code;
  const ready=await probeMain({now,fetchImpl:async (...args)=>{
    const response=await fetchImpl(...args);code=response.status;return response;
  }});
  if(ready)return 'ready';
  if(code===401||code===403)return 'access';
  if(code>=500&&code<600)return 'unavailable';
  return 'unknown';
}

const copy={
  ready:['Workspace is reachable','The main server is ready for sign-in and data access.'],
  checking:['Waiting for Workspace','The server hasn’t responded normally yet. We’ll check again shortly.'],
  waiting:['Workspace is temporarily unavailable','Keep any unsaved work open. When Workspace returns, check whether your last change was saved before submitting it again.'],
  recovering:['Workspace is responding again','We’ll confirm the connection with a second check.'],
  offline:['This device is offline','Reconnect to the internet. Keep any unsaved work open.'],
  access:['The check was denied','Open Workspace to sign in. This result does not confirm a service outage.'],
  unknown:['Can’t verify the connection','Check your internet connection or try opening Workspace directly. Keep unsaved work open.']
};
if(typeof document!=='undefined'){
  const label=document.querySelector('#state'),detail=document.querySelector('#detail'),stamp=document.querySelector('#checked'),button=document.querySelector('button');
  let current={state:'initial',count:0},timer,seq=0;
  async function update(){
    const run=++seq;
    clearTimeout(timer);
    if(document.hidden)return;
    button.disabled=true;
    const observation=await observe(window.fetch.bind(window),navigator.onLine);
    if(run!==seq)return;
    current=nextState(current,observation);
    const {state}=current;
    label.dataset.state=state;
    [label.textContent,detail.textContent]=copy[state];
    const secs=['access','offline'].includes(state)?0:state==='ready'?60:['checking','recovering'].includes(state)?5:20;
    const hour=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date());
    stamp.textContent='Checked '+hour+' Taipei time'+(secs?' · Rechecking in '+secs+' seconds':'');
    button.disabled=false;
    if(secs)timer=setTimeout(update,secs*1000);
  }
  button.addEventListener('click',update);
  for(const evt of ['online','offline','pageshow'])window.addEventListener(evt,e=>{if(evt!=='pageshow'||e.persisted)update()});
  document.addEventListener('visibilitychange',update);
  window.addEventListener('pagehide',()=>{++seq;clearTimeout(timer)});
  void update();
}
