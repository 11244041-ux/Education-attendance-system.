// The original application stays intact. Only RPC transport is delegated to the
// authenticated Portal parent. No access or refresh token is sent to this frame.
(() => {
 const query=new URLSearchParams(location.search);
 if(query.get('tcms')!=='1')return;
 const allowed=new Set(['https://fernandocossa-bot.github.io']);
 const origin=query.get('portal_origin')||'https://fernandocossa-bot.github.io';
 if(window.parent===window||!allowed.has(origin))return;
 const channel='tcms-education-v1',pending=new Map();let serial=0;
 window.addEventListener('message',event=>{
  if(event.source!==window.parent||event.origin!==origin||event.data?.channel!==channel)return;
  const item=pending.get(event.data.id);if(!item)return;
  pending.delete(event.data.id);clearTimeout(item.timer);
  if(event.data.error){const error=Error(event.data.error);error.status=event.data.status;item.reject(error);}else item.resolve(event.data.data);
 });
 const send=(method,name,args)=>new Promise((resolve,reject)=>{
  const id=String(++serial)+'-'+crypto.randomUUID();
  const timer=setTimeout(()=>{pending.delete(id);reject(Error('Portal connection timed out. Reopen Education from the Portal.'));},25000);
  pending.set(id,{resolve,reject,timer});window.parent.postMessage({channel,id,method,name,args},origin);
 });
 const queue=[];let running=0,closed=false;
 function drain(){while(!closed&&running<4&&queue.length){const job=queue.shift();running++;
  send('rpc',job.name,job.args).then(job.resolve,job.reject).finally(()=>{running--;drain();});}}
 const gateway={request:(name,args={})=>new Promise((resolve,reject)=>{
   if(closed){reject(Error('Education session cleared.'));return;}queue.push({name,args,resolve,reject});drain();}),
  signOut:()=>send('sign_out'),
  clear(){closed=true;for(const job of queue.splice(0))job.reject(Error('Education session cleared.'));for(const item of pending.values()){clearTimeout(item.timer);item.reject(Error('Education session cleared.'));}pending.clear();}};
 async function start(){
  const loaded=await window.educationPortal.setGateway(gateway);
  if(!loaded)return;
  // The People in Education list is part of the application (submodules.js) since 22 Dec 2026.
 }
 start().catch(error=>{const message=document.querySelector('#portal-message');if(message)message.textContent=error.message;});
})();
