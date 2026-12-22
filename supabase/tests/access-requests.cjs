// Portal access requests: pending grants nothing, an administrator approves or
// rejects, nobody decides their own request. Everything here is fictional.
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const uid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
(async()=>{const db=new PGlite();let checks=0;
const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};
const deny=async(fn,pattern)=>{await assert.rejects(fn,pattern);checks++;};
const run=async(role,sql,args=[])=>{await db.exec('begin;set local role '+role);try{const r=await db.query(sql,args);await db.exec('commit');return r.rows;}catch(e){await db.exec('rollback');throw e;}};
const rpc=async(portal,name,args={})=>(await run('service_role','select public.education_portal_dispatch($1,$2,$3) as data',[portal,name,JSON.stringify(args)]))[0].data;
const register=async(portal,label)=>(await run('service_role','select public.education_register_portal_request($1,$2,$3) as data',[portal,label,uid(999)]))[0].data;
const one=async(sql,args=[])=>(await db.query(sql,args)).rows[0];
try{
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;
insert into auth.users values ('${uid(1)}'),('${uid(2)}');`);
const dir=path.join(__dirname,'../migrations'),mine='20261222140000_education_access_requests.sql';
await db.exec('create table if not exists public.training_sessions(id int);create table if not exists public.attendance_records(id int);');
const files=fs.readdirSync(dir).sort().filter(f=>f<mine);
const submodules=files.indexOf('20261222120000_education_submodules.sql');
for(const f of files.slice(0,submodules))await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));
// Two administrators (A runs the module, B is a second admin) and one Portal account already sent earlier with no role.
const ADMIN_A=uid(101),ADMIN_B=uid(102),EARLIER=uid(103);
await db.query('update education_private.identities set portal_user_id=$1 where id=$2',[ADMIN_A,uid(1)]);
await db.query('update education_private.identities set portal_user_id=$1 where id=$2',[ADMIN_B,uid(2)]);
await db.query(`insert into public.education_user_roles values($1,'administrator'),($2,'administrator')`,[uid(1),uid(2)]);
await db.query('insert into public.education_employees(auth_user_id,display_name) values($1,$2),($3,$4)',[uid(1),'Fictional Admin A',uid(2),'Fictional Admin B']);
await db.query('insert into education_private.identities(portal_user_id) values($1)',[EARLIER]);
for(const f of files.slice(submodules))await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));
await db.exec(fs.readFileSync(path.join(dir,mine),'utf8'));

// The earlier Portal account becomes a pending request; administrators are not listed as pending.
let requests=await rpc(ADMIN_A,'education_list_access_requests');
eq(requests.map(r=>r.status),['PENDING']);
const earlier=requests[0];

// The Portal sends three new people. Pending grants nothing.
const T=uid(201),S=uid(202),R=uid(203);
eq((await register(T,'Fictional Teacher')).status,'pending');
eq((await register(S,'Fictional Staff')).status,'pending');
eq((await register(R,'Fictional Rejected')).status,'pending');
eq((await register(T,'Fictional Teacher')).status,'pending','sending twice keeps one request');
let access=await rpc(T,'education_get_access');eq([access.allowed,access.roles,access.request_status],[false,[],'pending']);
await deny(()=>rpc(T,'education_domain_list',{p_resource:'classes'}),/not been approved/);
await deny(()=>rpc(T,'education_list_access_requests'),/not been approved/);
requests=await rpc(ADMIN_A,'education_list_access_requests');
eq(requests.filter(r=>r.status==='PENDING').length,4);
const id=label=>requests.find(r=>r.display_label===label).id;

// Only administrators decide, the registration path is not dispatchable or open to browsers.
await deny(()=>rpc(T,'education_decide_access_request',{p_request_id:id('Fictional Staff'),p_approve:true,p_role:'staff'}),/not been approved/);
await deny(()=>rpc(ADMIN_A,'education_register_portal_request',{p_portal_user_id:uid(300)}),/Unknown module operation/);
eq((await one(`select has_function_privilege('authenticated','public.education_register_portal_request(uuid,text,uuid)','execute') a`)).a,false);
eq((await one(`select has_function_privilege('anon','public.education_list_access_requests()','execute') a`)).a,false);
await deny(()=>run('authenticated','select * from education_private.access_requests'));

// Approve a teacher in Vocational; the role rules still apply.
await deny(()=>rpc(ADMIN_A,'education_decide_access_request',{p_request_id:id('Fictional Teacher'),p_approve:true}),/Choose the role/);
await deny(()=>rpc(ADMIN_A,'education_decide_access_request',{p_request_id:id('Fictional Teacher'),p_approve:true,p_role:'teacher',p_submodule:'ACTIVITIES'}),/not used in this submodule/);
let decided=await rpc(ADMIN_A,'education_decide_access_request',{p_request_id:id('Fictional Teacher'),p_approve:true,p_role:'teacher',p_submodule:'VOCATIONAL'});
eq(decided.status,'APPROVED');
access=await rpc(T,'education_get_access');
eq([access.allowed,access.roles,access.submodules.map(s=>s.code),access.employee.display_name,access.request_status],[true,['teacher'],['VOCATIONAL'],'Fictional Teacher','approved']);
eq((await one(`select actor_auth_user_id,source from public.education_role_audit where target_auth_user_id=(select identity_id from education_private.access_requests where id=$1) and action='grant'`,[id('Fictional Teacher')])),{actor_auth_user_id:uid(1),source:'administrator'});
await deny(()=>rpc(ADMIN_B,'education_decide_access_request',{p_request_id:id('Fictional Teacher'),p_approve:false}),/already been decided/);

// Staff approval, and a rejection that grants nothing.
await rpc(ADMIN_B,'education_decide_access_request',{p_request_id:id('Fictional Staff'),p_approve:true,p_role:'staff'});
eq((await rpc(S,'education_get_access')).roles,['staff']);
await rpc(ADMIN_A,'education_decide_access_request',{p_request_id:id('Fictional Rejected'),p_approve:false,p_note:'Not on the Education team'});
access=await rpc(R,'education_get_access');eq([access.allowed,access.request_status],[false,'rejected']);
eq((await one('select count(*)::int n from public.education_user_roles where auth_user_id=(select identity_id from education_private.access_requests where id=$1)',[id('Fictional Rejected')])).n,0);
requests=await rpc(ADMIN_A,'education_list_access_requests');
eq(requests.find(r=>r.display_label==='Fictional Rejected').decided_by_name,'Fictional Admin A');

// Sent again after a rejection: pending again. Sent for someone already approved: stays approved.
eq((await register(R,'Fictional Rejected')).status,'pending');
eq((await rpc(R,'education_get_access')).request_status,'pending');
eq((await register(T,'Fictional Teacher')).status,'approved');
eq((await rpc(T,'education_get_access')).roles,['teacher']);

// Nobody decides their own request: an administrator whose request is pending cannot approve it.
const SELF=uid(204);await register(SELF,'Fictional Self');
requests=await rpc(ADMIN_A,'education_list_access_requests');
const selfId=requests.find(r=>r.display_label==='Fictional Self').id;
await rpc(ADMIN_A,'education_decide_access_request',{p_request_id:selfId,p_approve:true,p_role:'administrator',p_submodule:'SCHOOL'});
await db.query(`update education_private.access_requests set status='PENDING',decided_at=null,decided_by=null where id=$1`,[selfId]);
await deny(()=>rpc(SELF,'education_decide_access_request',{p_request_id:selfId,p_approve:true,p_role:'administrator',p_submodule:'VOCATIONAL'}),/own access request/);
eq((await rpc(SELF,'education_list_access_requests')).find(r=>r.id===selfId).own_request,true);
// A School administrator cannot approve into Vocational.
await deny(()=>rpc(SELF,'education_decide_access_request',{p_request_id:earlier.id,p_approve:true,p_role:'teacher',p_submodule:'VOCATIONAL'}),/Only an administrator of this submodule/);
eq((await one('select status from education_private.access_requests where id=$1',[earlier.id])).status,'PENDING','a refused approval leaves the request pending');
console.log('PASS '+checks+' access request checks');
}finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
