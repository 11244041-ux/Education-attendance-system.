import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.117.2';
import {createHandler} from './handler.mjs';
const portal='https://yvrrfedbaugqfgrvnmar.supabase.co';
const publicKey='sb_publishable_HkGBBomCCo6byp1XYgYKyw_9ARjTTuy';
const education=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
 {auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(createHandler({
 async authenticate(authorization:string){
  const client=createClient(portal,publicKey,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error}=await client.auth.getUser(authorization.slice(7));
  if(error||!user)return null;
  const {data:context,error:denied}=await client.rpc('core_education_session_context');
  return !denied&&context?.can_enter===true&&context?.user_id===user.id?{id:user.id,top:context.top_management===true}:null;
 },
 dispatch:(actor:{id:string,top:boolean},name:string,args:unknown)=>education.rpc(
  actor.top && ['education_get_access','education_list_records'].includes(name)
    ? 'education_management_view' : 'education_portal_dispatch',
  {p_portal_user_id:actor.id,p_rpc:name,p_args:args})
}));
