// The original application stays intact. Only RPC transport is delegated to the
// authenticated Portal parent. No access or refresh token is sent to this frame.
(() => {
 const query=new URLSearchParams(location.search);
 if(query.get('tcms')!=='1')return;
 const allowed=new Set(['https://fernandocossa-bot.github.io','http://127.0.0.1:5500','http://localhost:5500']);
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
  const access=await window.educationPortal.getAccess();
  if(!access.roles?.includes('administrator'))return;
  const form=document.querySelector('#role-form');
  const label=document.querySelector('label[for="target-auth-user"]');if(label)label.textContent='Education identity ID';
  const section=document.createElement('section');section.id='portal-requests';
  const title=document.createElement('h3');title.textContent='Portal access requests';section.append(title);
  const help=document.createElement('p');help.textContent='Choose an identity below, then grant or revoke its roles using the existing form. Permissions remain managed by Education.';section.append(help);
  const button=document.createElement('button');button.type='button';button.textContent='Refresh Portal identities';section.append(button);
  const list=document.createElement('ul');section.append(list);form.after(section);
  async function refresh(){button.disabled=true;list.replaceChildren();try{
   const rows=await gateway.request('education_portal_directory');
   for(const row of rows){const li=document.createElement('li'),pick=document.createElement('button');pick.type='button';
    pick.textContent=row.identity_id+' · '+(row.roles.join(', ')||'No roles');
    pick.addEventListener('click',()=>{document.querySelector('#target-auth-user').value=row.identity_id;document.querySelector('#target-auth-user').focus();});li.append(pick);list.append(li);
   }
  }catch(error){list.textContent=error.message;}finally{button.disabled=false;}}
  button.addEventListener('click',refresh);await refresh();
 }
 start().catch(error=>{const message=document.querySelector('#portal-message');if(message)message.textContent=error.message;});
})();
