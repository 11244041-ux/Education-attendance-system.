// Submodule access, Literacy, courses and the activity log, through the Portal dispatcher.
// Everything here is fictional.
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const uid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const NAMES={admin:1,teacher:2,staff:3,school:4,pic:5,actadmin:6,lit:7};
(async()=>{const db=new PGlite();let checks=0;
const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};
const deny=async(fn,pattern)=>{await assert.rejects(fn,pattern);checks++;};
const run=async(role,sql,args=[])=>{await db.exec('begin;set local role '+role);try{const r=await db.query(sql,args);await db.exec('commit');return r.rows;}catch(e){await db.exec('rollback');throw e;}};
const rpc=async(who,name,args={})=>(await run('service_role','select public.education_portal_dispatch($1,$2,$3) as data',[uid(100+NAMES[who]),name,JSON.stringify(args)]))[0].data;
const list=(who,resource,domain=true)=>rpc(who,domain?'education_domain_list':'education_list_records',{p_resource:resource,p_limit:500});
const one=async(sql,args=[])=>(await db.query(sql,args)).rows[0];
try{
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;
insert into auth.users select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,7) n;`);
const dir=path.join(__dirname,'../migrations'),files=fs.readdirSync(dir).sort(),mine='20261222120000_education_submodules.sql';
await db.exec('create table if not exists public.training_sessions(id int);create table if not exists public.attendance_records(id int);');
for(const f of files.filter(f=>f<mine))await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));

// The state before the change: one administrator, one teacher, one staff member.
for(const [name,n] of Object.entries(NAMES)){
 await db.query('update education_private.identities set portal_user_id=$1 where id=$2',[uid(100+n),uid(n)]);
 await db.query('insert into public.education_employees(id,auth_user_id,display_name) values($1,$2,$3)',[uid(10+n),uid(n),'Fictional '+name]);
}
await db.query(`insert into public.education_user_roles values($1,'administrator'),($2,'teacher'),($3,'staff')`,[uid(1),uid(2),uid(3)]);
const place=await one(`select id from public.education_locations where name='Ndeja'`),other=await one(`select id from public.education_locations where name='Kura'`);
await db.query('insert into public.education_teacher_locations values($1,$2)',[uid(12),place.id]);
const course=await one(`select id from public.education_courses where name='Electricity'`);
const make=(program,extra)=>({p_name:'Class '+program,p_location_id:place.id,p_program_code:program,p_course_id:null,p_grade_level:null,p_shift:null,p_academic_year:2026,p_teacher_id:uid(12),...extra});
const voc=(await rpc('admin','education_create_class',make('VOCATIONAL',{p_course_id:course.id})))[0];
const cram=(await rpc('admin','education_create_class',make('CRAM',{p_grade_level:5,p_shift:'MORNING'})))[0];
const student=async(who,n,location=place.id)=>(await rpc(who,'education_save_student_profile',{p_id:null,p_student_number:'F'+n,p_display_name:'Fictional student '+n,p_location_id:location,p_active:true}))[0];
const enroll=(who,s,c)=>rpc(who,'education_save_enrollment',{p_id:null,p_student_id:s.id,p_class_id:c.id,p_status:'ACTIVE',p_enrolled_on:'2026-01-10',p_ended_on:null});
const sVoc=await student('admin',1),sCram=await student('admin',2),sFree=await student('admin',3);
await enroll('admin',sVoc,voc);await enroll('admin',sCram,cram);
const before={};for(const t of ['classes','enrollments','students','employees','courses'])before[t]=(await db.query(`select * from public.education_${t} order by id`)).rows;

await db.exec(fs.readFileSync(path.join(dir,mine),'utf8'));

// Existing records and reach are unchanged.
for(const t in before)eq((await db.query(`select * from public.education_${t} order by id`)).rows,before[t],t+' unchanged');
eq((await db.query('select auth_user_id,role,submodule_code from public.education_user_roles order by 1,2,3')).rows.map(r=>[r.auth_user_id,r.role,r.submodule_code]),
 [[uid(1),'administrator','ACTIVITIES'],[uid(1),'administrator','SCHOOL'],[uid(1),'administrator','VOCATIONAL'],[uid(2),'teacher','SCHOOL'],[uid(2),'teacher','VOCATIONAL'],[uid(3),'staff',null]]);
let a=await rpc('admin','education_get_access');eq(a.roles,['administrator']);eq(a.submodules.map(s=>s.code),['SCHOOL','VOCATIONAL','ACTIVITIES']);
a=await rpc('teacher','education_get_access');eq(a.roles,['teacher']);eq(a.submodules.map(s=>[s.code,s.roles]),[['SCHOOL',['teacher']],['VOCATIONAL',['teacher']]]);
a=await rpc('staff','education_get_access');eq(a.allowed,true);eq(a.submodules,[]);
a=await rpc('school','education_get_access');eq(a.allowed,false);
eq((await list('teacher','classes')).length,2);eq((await list('teacher','students',false)).length,3);

// Grants belong to one submodule and nobody extends their own access.
const grant=(who,target,role,sub,on=true)=>rpc(who,'education_assign_role',{p_target_auth_user_id:uid(NAMES[target]),p_role:role,p_grant:on,p_submodule:sub});
eq((await grant('admin','school','administrator','SCHOOL')).changed,true);
await grant('admin','actadmin','administrator','ACTIVITIES');await grant('admin','pic','pic','ACTIVITIES');await grant('admin','lit','teacher','SCHOOL');
await deny(()=>grant('school','school','administrator','VOCATIONAL'),/Only an administrator of this submodule/);
await deny(()=>grant('school','school','teacher','SCHOOL'),/own access/);
await deny(()=>grant('school','pic','teacher','VOCATIONAL'),/Only an administrator of this submodule/);
await deny(()=>grant('actadmin','pic','administrator','SCHOOL'),/Only an administrator of this submodule/);
await deny(()=>grant('teacher','pic','teacher','SCHOOL'),/Only an administrator of this submodule/);
await deny(()=>grant('admin','pic','teacher','ACTIVITIES'),/not used in this submodule/);
await deny(()=>grant('admin','pic','pic','SCHOOL'),/not used in this submodule/);
await deny(()=>grant('admin','pic','teacher',null),/Choose the submodule/);
await deny(()=>grant('admin','admin','administrator','VOCATIONAL',false),/last administrator of a submodule/);
await deny(()=>db.query(`update public.education_user_roles set submodule_code='VOCATIONAL' where auth_user_id=$1 and role='administrator' and submodule_code='ACTIVITIES'`,[uid(1)]));
eq((await grant('admin','staff','staff',null,false)).changed,true);eq((await grant('admin','staff','staff',null)).changed,true);
eq((await list('school','user_roles',false)).some(r=>r.submodule_code==='VOCATIONAL'),false);
eq((await list('school','role_audit',false)).some(r=>r.submodule_code==='VOCATIONAL'||r.submodule_code==='ACTIVITIES'),false);
eq((await one(`select count(*)::int n from public.education_role_audit where source='administrator' and submodule_code='SCHOOL'`)).n,2);

// A School administrator reads and changes School only.
eq((await list('school','classes')).map(c=>c.program_code),['CRAM']);
eq((await list('school','enrollments')).map(e=>e.student_id),[sCram.id]);
await deny(()=>rpc('school','education_create_class',make('VOCATIONAL',{p_course_id:course.id})),/this submodule/);
await deny(()=>rpc('school','education_set_class_active',{p_class_id:voc.id,p_active:false}),/this submodule/);
await deny(()=>enroll('school',sFree,voc),/denied/);
await deny(()=>rpc('school','education_add_course',{p_name:'Carpentry'}),/Vocational administrator/);
await deny(()=>list('school','activities'),/Activities access/);

// Literacy: a School program with no grade, shift or course.
await rpc('school','education_assign_teacher_location',{p_employee_id:uid(17),p_location_id:place.id});
const literacy=(await rpc('school','education_create_class',make('LITERACY',{p_teacher_id:uid(17)})))[0];
eq([literacy.grade_level,literacy.shift,literacy.course_id],[null,null,null]);
await deny(()=>rpc('school','education_create_class',make('LITERACY',{p_teacher_id:uid(17),p_grade_level:2,p_shift:'MORNING',p_name:'x'})));
await deny(()=>rpc('school','education_create_class',make('CRAM',{p_name:'y'})));
await deny(()=>rpc('admin','education_create_class',make('VOCATIONAL',{p_name:'z'})));
await deny(()=>rpc('admin','education_create_class',make('VOCATIONAL',{p_course_id:course.id,p_teacher_id:uid(17),p_name:'w'})),/teacher of this submodule/);
eq((await list('lit','classes')).map(c=>c.id),[literacy.id]);
eq((await list('lit','students',false)).map(s=>s.id).sort(),[sCram.id,sFree.id].sort(),'no vocational-only student');
await deny(()=>rpc('lit','education_save_student_profile',{p_id:sVoc.id,p_student_number:'F1',p_display_name:'Changed',p_location_id:place.id,p_active:true}),/denied/);
await deny(()=>enroll('lit',sVoc,literacy),/Ask an administrator/);
await enroll('lit',sFree,literacy);
const session=(await rpc('lit','education_create_class_session',{p_class_id:literacy.id,p_title:'Reading',p_session_date:'2026-02-03'}))[0];
await rpc('lit','education_save_student_attendance',{p_id:null,p_session_id:session.id,p_student_id:sFree.id,p_status:'Present'});
eq((await list('lit','student_attendance',false)).length,1);
const subjects=await list('lit','subjects'),litSubject=subjects.find(s=>s.program_code==='LITERACY'),vocSubject=subjects.find(s=>s.program_code==='VOCATIONAL');
eq((await rpc('lit','education_create_assessment',{p_class_id:literacy.id,p_subject_id:litSubject.id,p_title:'Reading check',p_assessment_date:'2026-03-01'})).length,1);
await deny(()=>rpc('lit','education_create_assessment',{p_class_id:literacy.id,p_subject_id:vocSubject.id,p_title:'Wrong',p_assessment_date:'2026-03-01'}),/Choose a subject/);
eq((await list('teacher','classes')).length,2,'other teacher does not see the Literacy class');
await grant('admin','teacher','teacher','VOCATIONAL',false);
eq((await list('teacher','classes')).map(c=>c.id),[cram.id]);
eq((await list('teacher','students',false)).some(s=>s.id===sVoc.id),false);
await deny(()=>rpc('teacher','education_create_class_session',{p_class_id:voc.id,p_title:'No',p_session_date:'2026-02-03'}),/denied/);

// New vocational courses come with their assessment subject.
const carpentry=(await rpc('admin','education_add_course',{p_name:' Carpentry '}))[0];eq(carpentry.name,'Carpentry');
eq((await list('admin','subjects')).filter(s=>s.course_id===carpentry.id).length,1);
await deny(()=>rpc('admin','education_add_course',{p_name:'carpentry'}),/already exists/);
await deny(()=>rpc('admin','education_add_course',{p_name:'  '}),/Enter a course name/);
await deny(()=>rpc('teacher','education_add_course',{p_name:'Welding'}),/Vocational administrator/);

// Activities: a person in charge records only the programs assigned to them.
const programs=await list('actadmin','activity_programs');eq(programs.length,6);
const moral=programs.find(p=>p.name==='Moral Classes'),visits=programs.find(p=>p.name==='Government Visits');
eq(await list('pic','activity_programs'),[]);
const activity=extra=>({p_id:null,p_program_id:moral.id,p_activity_type:'MORAL_CLASS',p_activity_date:'2026-05-04',p_place:'Fictional school',p_hours:2.5,p_staff:1,p_volunteers:3,p_teachers:2,p_students:40,p_parents:0,p_community:0,p_partner:null,p_involvement:null,p_notes:null,p_active:true,p_expected_revision:null,...extra});
const save=(who,extra)=>rpc(who,'education_save_activity',activity(extra));
await deny(()=>save('pic'),/not in charge/);
await deny(()=>rpc('pic','education_assign_activity_pic',{p_employee_id:uid(15),p_program_id:moral.id,p_assign:true}),/administrator/);
await deny(()=>rpc('school','education_assign_activity_pic',{p_employee_id:uid(15),p_program_id:moral.id,p_assign:true}),/administrator/);
await deny(()=>rpc('actadmin','education_assign_activity_pic',{p_employee_id:uid(12),p_program_id:moral.id,p_assign:true}),/role first/);
eq((await rpc('actadmin','education_assign_activity_pic',{p_employee_id:uid(15),p_program_id:moral.id,p_assign:true})).changed,true);
const saved=(await save('pic'))[0];eq([Number(saved.hours),saved.student_count,saved.revision,saved.recorded_by],[2.5,40,1,uid(15)]);
await deny(()=>save('pic',{p_program_id:visits.id}),/not in charge/);
await deny(()=>save('pic',{p_id:saved.id,p_program_id:visits.id,p_expected_revision:1}),/not in charge/);
const fixed=(await save('pic',{p_id:saved.id,p_hours:3,p_expected_revision:1}))[0];eq(fixed.revision,2);
await deny(()=>save('pic',{p_id:saved.id,p_expected_revision:1}),/changed since/);
eq((await one('select count(*)::int n from public.education_activity_history')).n,2);
await deny(()=>save('pic',{p_hours:null}));await deny(()=>save('pic',{p_hours:0}));await deny(()=>save('pic',{p_students:-1}));await deny(()=>save('pic',{p_place:' '}));
await deny(()=>save('pic',{p_activity_date:'2999-01-01'}),/after it takes place/);
await deny(()=>save('pic',{p_activity_type:'PARTNER_VISIT'}));
await deny(()=>save('pic',{p_activity_type:'PARTNER_VISIT',p_partner:'Fictional partner'}));
eq((await save('pic',{p_activity_type:'PARTNER_VISIT',p_partner:'Fictional partner',p_involvement:'Lent a room'})).length,1);
const seen=(await save('actadmin',{p_program_id:visits.id,p_activity_type:'GOVERNMENT_VISIT'}))[0];
await deny(()=>save('pic',{p_id:seen.id,p_expected_revision:1}),/not in charge/);
eq((await list('pic','activities')).length,2);eq((await list('actadmin','activities')).length,3);
for(const who of ['pic','actadmin']){for(const r of ['students','sessions','student_attendance'])await deny(()=>list(who,r,false),/denied/);for(const r of ['classes','marks','enrollments'])await deny(()=>list(who,r),/teaching access/);}
await deny(()=>list('teacher','activities'),/Activities access/);await deny(()=>list('staff','activities'),/Activities access/);
eq((await list('pic','employees',false)).map(e=>e.id),[uid(15)]);
await deny(()=>rpc('pic','education_save_activity_program',{p_id:null,p_name:'New',p_active:true}),/administrator/);
const added=(await rpc('actadmin','education_save_activity_program',{p_id:null,p_name:'Home visits',p_active:true}))[0];
await rpc('actadmin','education_save_activity_program',{p_id:added.id,p_name:'Home visits',p_active:false});
await deny(()=>save('actadmin',{p_program_id:added.id}),/active program/);
await rpc('actadmin','education_assign_activity_pic',{p_employee_id:uid(15),p_program_id:moral.id,p_assign:false});eq(await list('pic','activities'),[]);
await rpc('actadmin','education_assign_activity_pic',{p_employee_id:uid(15),p_program_id:moral.id,p_assign:true});await grant('admin','pic','pic','ACTIVITIES',false);
await deny(()=>list('pic','activities'));

// Browsers cannot reach the tables or helpers, and the Portal directory names submodules.
for(const t of ['education_activities','education_activity_history','education_activity_pics','education_activity_programs','education_submodules'])for(const r of ['anon','authenticated'])await deny(()=>run(r,'select * from public.'+t),/permission denied/);
for(const f of [`education_add_course('x')`,`education_assign_role(null,null,null,null)`])await deny(()=>run('anon','select public.'+f),/permission denied/);
eq((await one(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='education_private' and has_function_privilege('anon',p.oid,'execute')`)).n,0);
eq((await one(`select count(*)::int n from (select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' group by proname having count(*)>1) x`)).n,0);
const directory=await rpc('admin','education_portal_directory');
eq(directory.find(d=>d.identity_id===uid(4)).roles,['administrator · School']);
const view=(await run('service_role','select public.education_management_view($1,$2,$3) d',[uid(109),'education_get_access','{}']))[0].d;eq(view.roles,['Top Management']);
console.log('PASS '+checks+' submodule checks');
}finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
