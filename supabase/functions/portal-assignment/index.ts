import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.117.2';
const projects={dstzkaygqvxhzmefirdr:'foundation',nxrgqzeoylialaiplfxp:'logistics',stzxapveaocuzbidpfng:'education'};
const portal='https://yvrrfedbaugqfgrvnmar.supabase.co';
const key='sb_publishable_HkGBBomCCo6byp1XYgYKyw_9ARjTTuy';
const origins=new Set(['https://fernandocossa-bot.github.io']);
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(origins.has(origin)?{'Access-Control-Allow-Origin':origin}:{}),'Access-Control-Allow-Headers':'authorization,content-type,apikey,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'};
 const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
 if(origin&&!origins.has(origin))return reply(403,{error:'Origin denied'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405,{error:'POST required'});
 const authorization=req.headers.get('authorization')||'';
 if(!/^Bearer \S+$/.test(authorization))return reply(401,{error:'Portal sign-in required'});
 try{
  const url=Deno.env.get('SUPABASE_URL');const moduleCode=projects[new URL(url).hostname.split('.')[0]];
  if(!moduleCode)return reply(503,{error:'Module not configured'});
  const caller=createClient(portal,key,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:invalid}=await caller.auth.getUser(authorization.slice(7));
  if(invalid||!user)return reply(401,{error:'Invalid session'});
  const raw=await req.text();if(raw.length>1000)return reply(413,{error:'Request too large'});
  let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:'Invalid request'});}
  if(!body||typeof body.user_id!=='string'||Object.keys(body).some(k=>k!=='user_id'))return reply(400,{error:'Invalid target'});
  const {data:target,error:denied}=await caller.rpc('core_module_assignment_target',{p_user_id:body.user_id,p_module:moduleCode});
  if(denied||target?.user_id!==body.user_id)return reply(403,{error:'Only the System Owner can send an active, assigned account.'});
  const db=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
  const call=async(name,args)=>{const result=await db.rpc(name,args);if(result.error)throw Error('Module refused assignment');return result.data;};
  let state;
  if(moduleCode==='education'){
   // Sends an access request. It grants nothing until an Education administrator approves it.
   const request=await call('education_register_portal_request',{p_portal_user_id:target.user_id,
    p_display_label:target.display_name||null,p_requested_by:user.id});
   state=request?.status==='approved'?'approved':'pending';
  }else{
   const name=moduleCode==='foundation'?'ims_portal_access':'logistics_portal_dispatch';
   const payload={verified_email:target.email,verified_label:target.display_name||target.email,reason:'Assigned by Portal System Owner '+user.id};
   const access=await call(name,{p_actor:target.user_id,p_action:'access',p_payload:payload});
   state=access?.status||(access?.allowed?'approved':null);
   if(state==='none'||state==='not_requested'){
    const result=await call(name,{p_actor:target.user_id,p_action:'request_access',p_payload:payload});state=result?.status||'pending';
   }
   if(!state)throw Error('Unconfirmed module state');
  }
  return reply(200,{data:{module:moduleCode,status:state,delivered:true}});
 }catch{return reply(503,{error:'Delivery could not be confirmed. Retry; existing decisions are preserved.'});}
});
