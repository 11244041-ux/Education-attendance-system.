export const operations = Object.freeze(['education_get_access','education_list_records','education_domain_list',
 'education_save_student_profile','education_create_class_session','education_save_student_attendance',
 'education_save_staff_attendance','education_assign_role','education_assign_teacher_location',
 'education_create_class','education_set_class_active','education_save_enrollment',
 'education_link_legacy_session','education_create_assessment','education_save_mark','education_portal_directory',
 'education_add_course','education_save_activity_program','education_assign_activity_pic','education_save_activity',
 'education_list_access_requests','education_decide_access_request']);
const origins = new Set(['https://fernandocossa-bot.github.io']);
export function createHandler({authenticate,dispatch}) {
 return async req => {
  const origin=req.headers.get('origin')||'';
  const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',
   ...(origins.has(origin)?{'Access-Control-Allow-Origin':origin}:{}),
   'Access-Control-Allow-Headers':'authorization,content-type,apikey,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'};
  const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
  if(origin&&!origins.has(origin))return reply(403,{error:'Origin denied'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply(405,{error:'POST required'});
  const authorization=req.headers.get('authorization')||'';
  if(!/^Bearer \S+$/.test(authorization))return reply(401,{error:'Portal sign-in required'});
  try {
   const actor=await authenticate(authorization);
   if(!actor)return reply(401,{error:'Portal session has ended or access is unavailable'});
   let size=0,raw='';const reader=req.body?.getReader(),decoder=new TextDecoder();
   if(!reader)return reply(400,{error:'Request required'});
   while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;
    if(size>65536){await reader.cancel();return reply(413,{error:'Request too large'});}
    raw+=decoder.decode(chunk.value,{stream:true});
   }
   raw+=decoder.decode();
   let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:'Invalid request'});}
   if(!body||!operations.includes(body.rpc)||!body.args||Array.isArray(body.args)||typeof body.args!=='object'||
     Object.keys(body).some(k=>!['rpc','args'].includes(k)))return reply(400,{error:'Unsupported module request'});
   const {data,error}=await dispatch(actor,body.rpc,body.args);
   if(error){const code=error.code;return reply(code==='42501'?403:code==='40001'?409:400,
    {error:['42501','22023','23505','23514','40001'].includes(code)?error.message:'The operation could not be completed.',code});}
   return reply(200,{data});
  } catch {return reply(503,{error:'Education could not verify access. Try again shortly.'});}
 };
}
