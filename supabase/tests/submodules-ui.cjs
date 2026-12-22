// The real web files against the real migrations in an in-memory database.
// Only the Supabase transport is replaced; all people and records are fictional.
const {PGlite}=require('@electric-sql/pglite');
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {startStaticServer}=require('./static-server.cjs');
const uid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const axePath=require.resolve('axe-core/axe.min.js');
const shots=process.env.SCREENSHOT_DIR;
(async()=>{let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;},ok=(a,m)=>{assert.ok(a,m);checks++;};
const db=new PGlite();const {server,baseURL}=await startStaticServer();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
let queue=Promise.resolve();
const call=(user,name,args)=>queue=queue.catch(()=>{}).then(async()=>{await db.exec('begin;set local role service_role');try{const r=await db.query('select public.education_portal_dispatch($1,$2,$3) as d',[uid(100+user),name,JSON.stringify(args)]);await db.exec('commit');return r.rows[0].d;}catch(e){await db.exec('rollback');throw e;}});
try{
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table public.training_sessions(id int);create table public.attendance_records(id int);
insert into auth.users select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,5) n;`);
const dir=path.join(__dirname,'../migrations');for(const f of fs.readdirSync(dir).sort())await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));
for(const [n,name] of [[1,'Fictional Admin'],[2,'Fictional Teacher'],[3,'Fictional Helper'],[4,'Fictional School Lead'],[5,'Fictional Staff']]){
 await db.query('update education_private.identities set portal_user_id=$1 where id=$2',[uid(100+n),uid(n)]);
 await db.query('insert into public.education_employees(id,auth_user_id,display_name) values($1,$2,$3)',[uid(10+n),uid(n),name]);}
await db.query(`insert into public.education_user_roles(auth_user_id,role,submodule_code) values($1,'administrator','SCHOOL'),($1,'administrator','VOCATIONAL'),($1,'administrator','ACTIVITIES'),
 ($2,'teacher','SCHOOL'),($2,'teacher','VOCATIONAL'),($3,'staff',null),($4,'administrator','SCHOOL'),($5,'staff',null)`,[1,2,3,4,5].map(uid));
const id=async(table,name)=>(await db.query(`select id from public.education_${table} where name=$1`,[name])).rows[0].id;
const ndeja=await id('locations','Ndeja'),electricity=await id('courses','Electricity');
await call(1,'education_assign_teacher_location',{p_employee_id:uid(12),p_location_id:ndeja});
const cls=async(name,program,extra={})=>(await call(1,'education_create_class',{p_name:name,p_location_id:ndeja,p_program_code:program,p_course_id:null,p_grade_level:null,p_shift:null,p_academic_year:2026,p_teacher_id:uid(12),...extra}))[0];
const voc=await cls('Electricity A','VOCATIONAL',{p_course_id:electricity}),cram=await cls('Grade 5 morning','CRAM',{p_grade_level:5,p_shift:'MORNING'});
for(const [n,c] of [[1,voc],[2,cram],[3,cram]]){const s=(await call(1,'education_save_student_profile',{p_id:null,p_student_number:'F'+n,p_display_name:'Fictional Student '+n,p_location_id:ndeja,p_active:true}))[0];
 await call(1,'education_save_enrollment',{p_id:null,p_student_id:s.id,p_class_id:c.id,p_status:'ACTIVE',p_enrolled_on:'2026-01-10',p_ended_on:null});}
await call(1,'education_create_class_session',{p_class_id:voc.id,p_title:'Wiring',p_session_date:'2026-02-02'});
await call(1,'education_create_class_session',{p_class_id:cram.id,p_title:'Fractions',p_session_date:'2026-02-03'});

const open=async(user,options={})=>{
 const context=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:2,...options}),page=await context.newPage(),errors=[];page.errors=errors;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://stzxapveaocuzbidpfng.supabase.co/**',async route=>{
  const r=route.request(),url=new URL(r.url()),reply=(d,s=200)=>route.fulfill({status:s,contentType:'application/json',body:JSON.stringify(d)});
  if(url.pathname==='/auth/v1/user')return reply({id:uid(user)});
  try{return reply(await call(user,url.pathname.split('/').pop(),r.postDataJSON()));}
  catch(e){if(e.code==='42501')errors.push('Refused: '+e.message+' '+r.postData());return reply({code:e.code,message:e.message},400);}
 });
 await page.goto(baseURL+(options.query||''));await page.evaluate(()=>window.educationPortal.setSession({access_token:'fictional',expires_in:3600}));
 return page;
};
const nav=page=>page.locator('#workspace-nav button').allTextContents();
const go=(page,view)=>page.locator(`#workspace-nav button[data-view="${view}"]`).click();
const card=(page,code)=>page.locator(`.submodule-card[data-submodule="${code}"]`).click();
const column=(page,body,n)=>page.locator(`#${body} tr:not([data-empty]) td:nth-child(${n})`).allTextContents();
const saved=page=>page.waitForFunction(()=>document.getElementById('operation-message').textContent.startsWith('Saved successfully. Records'));
const axe=async(page,name)=>{await page.addScriptTag({path:axePath});const v=await page.evaluate(()=>axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}));eq(v.violations.map(x=>x.id+': '+x.nodes[0].html),[],name);
 ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' does not scroll sideways');};
const shot=async(page,name)=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png'),fullPage:true});};
const clean=page=>eq(page.errors,[]);

// Administrator of everything: entry cards, then each submodule shows only its own records.
let page=await open(1);
eq(await page.locator('.submodule-card strong').allTextContents(),['School Education','Vocational Training','Activities']);
eq(await nav(page),['Dashboard','Staff attendance','Administration']);
await axe(page,'entry');await shot(page,'1-entry');
await card(page,'SCHOOL');await go(page,'classes');eq(await column(page,'classes-body',1),['Grade 5 morning']);
await page.locator('[data-quick-for="class-form"]').click();
eq((await page.locator('#class-program option').allTextContents()).slice(1),['Cram School','Literacy']);
await page.fill('#class-name','Reading group');await page.selectOption('#class-location',ndeja);await page.selectOption('#class-program','LITERACY');
ok(!await page.locator('#cram-fields').isVisible());ok(!await page.locator('#course-fields').isVisible());
await page.selectOption('#class-teacher',uid(12));await shot(page,'2-literacy-class');await page.click('#class-form button[type=submit]');await saved(page);
eq((await column(page,'classes-body',3)).sort(),['Cram · Grade 5 · MORNING','Literacy']);
eq(await page.locator('#dashboard-heading').textContent(),'School Education');ok(!await page.locator('[data-editor-for="course-form"]').isVisible());
await go(page,'sessions');eq(await column(page,'sessions-body',1),['Fractions']);await go(page,'dashboard');await shot(page,'3-school');
await page.click('.submodule-back');await card(page,'VOCATIONAL');eq(await page.locator('.stat-card strong').first().textContent(),'1');
await go(page,'classes');eq(await column(page,'classes-body',1),['Electricity A']);
await page.locator('[data-editor-for="course-form"] summary').click();await page.fill('#course-name','Carpentry');await page.click('#course-form button[type=submit]');await saved(page);
ok((await page.locator('#class-program option').allTextContents()).includes('Vocational Training'));
await page.locator('[data-quick-for="class-form"]').click();await page.selectOption('#class-program','VOCATIONAL');ok((await page.locator('#class-course option').allTextContents()).includes('Carpentry'));
await axe(page,'vocational classes');
// Grant the person-in-charge role, assign a program.
await go(page,'administration');await page.locator('[data-quick-for="role-form"]').click();
await page.fill('#target-auth-user',uid(3));await page.selectOption('#assign-role','staff');ok(!await page.locator('#assign-submodule').isVisible());
await page.selectOption('#assign-role','teacher');eq((await page.locator('#assign-submodule option').allTextContents()).slice(1),['School Education','Vocational Training']);
await page.selectOption('#assign-role','pic');eq(await page.locator('#assign-submodule').inputValue(),'ACTIVITIES');
await page.click('#role-form button[type=submit]');await saved(page);ok((await column(page,'user-roles-body',3)).includes('Person in charge · Activities'));
await page.click('.submodule-back');await card(page,'ACTIVITIES');
eq(await nav(page),['All submodules','Dashboard','Activity log','Year totals','Programs & people','Staff attendance','Administration']);
await go(page,'activity-setup');await page.locator('[data-quick-for="activity-pic-form"]').click();
await page.selectOption('#pic-employee',uid(13));await page.selectOption('#pic-program',{label:'Moral Classes'});await page.click('#activity-pic-form button[type=submit]');await saved(page);
eq(await column(page,'activity-pics-body',1),['Fictional Helper']);await axe(page,'activity setup');await shot(page,'4-people');clean(page);await page.context().close();

// The person in charge goes straight to Activities and is not a teacher.
page=await open(3);eq(await nav(page),['Dashboard','Activity log','Year totals','My attendance']);eq(await page.locator('.submodule-card').count(),0);
await go(page,'activities');await page.locator('[data-quick-for="activity-form"]').click();
eq((await page.locator('#activity-program option').allTextContents()).slice(1),['Moral Classes']);
const fill=async values=>{for(const [k,v] of Object.entries(values))await page.fill('#activity-'+k,v);};
await page.selectOption('#activity-program',{label:'Moral Classes'});await page.selectOption('#activity-type','MORAL_CLASS');
await fill({date:'2026-05-04',place:'Fictional school',hours:'2.5',volunteers:'3',students:'40'});await axe(page,'activity form');await shot(page,'5-activity-form');
await page.click('#activity-submit');await saved(page);eq(await column(page,'activity-body',6),['40']);
await page.selectOption('#activity-program',{label:'Moral Classes'});await page.selectOption('#activity-type','PARTNER_VISIT');await fill({date:'2026-06-01',place:'Fictional office',hours:'1.25',community:'2',volunteers:'1'});
await page.click('#activity-submit');ok(await page.locator('#activity-partner-error').isVisible());
await fill({partner:'Fictional partner',involvement:'Lent a room'});await page.click('#activity-submit');await saved(page);
await page.locator('#activity-body tr',{hasText:'Moral class'}).filter({hasText:'Fictional school'}).locator('button').click();eq(await page.inputValue('#activity-students'),'40');
await page.fill('#activity-hours','3');await page.click('#activity-submit');await saved(page);
await go(page,'activity-totals');await page.selectOption('#activity-year','2026');
eq(await page.locator('#activity-totals-body tr').first().locator('td').allTextContents(),['Moral Classes','2','4.25','42','4','0','1']);
eq(await column(page,'partner-visits-body',1),['Fictional partner']);await axe(page,'year totals');await shot(page,'6-totals');clean(page);await page.context().close();

// One submodule opens directly; a staff member has none; a teacher keeps unsaved attendance.
page=await open(4);eq(await page.locator('#dashboard-heading').textContent(),'School Education');eq(await page.locator('.submodule-back').count(),0);
await go(page,'classes');eq((await column(page,'classes-body',1)).sort(),['Grade 5 morning','Reading group']);clean(page);await page.context().close();
page=await open(5);eq(await nav(page),['Dashboard','My attendance']);clean(page);await page.context().close();
page=await open(2);eq(await page.locator('.submodule-card').count(),2);await card(page,'VOCATIONAL');await go(page,'attendance');
eq((await page.locator('#roster-session option').allTextContents()).slice(1),['Wiring · 2026-02-02']);
await page.selectOption('#roster-session',{index:1});await page.locator('#roster-body label',{hasText:'Late'}).click();await page.click('.submodule-back');
ok((await page.locator('#operation-message').textContent()).startsWith('Save or discard'));eq(await page.locator('.submodule-card').count(),0);
await page.click('#roster-save');await page.waitForFunction(()=>document.getElementById('operation-message').textContent.startsWith('Saved 1 of 1'));
await page.click('.submodule-back');await card(page,'SCHOOL');await go(page,'attendance');eq(await column(page,'student-records',1),[]);
await page.click('.submodule-back');await card(page,'VOCATIONAL');await go(page,'attendance');eq(await column(page,'student-records',4),['Late']);
await page.click('#refresh');await page.waitForFunction(()=>document.getElementById('operation-message').textContent.startsWith('Records refreshed'));eq(await page.locator('#dashboard-heading').textContent(),'Vocational Training');clean(page);await page.context().close();

// Portal access requests: the Portal sends people, an administrator approves or rejects.
const sendFromPortal=async(n,label)=>{await db.exec('begin;set local role service_role');try{await db.query('select public.education_register_portal_request($1,$2,$3)',[uid(100+n),label,uid(999)]);await db.exec('commit');}catch(e){await db.exec('rollback');throw e;}};
await sendFromPortal(6,'Fictional Newcomer');await sendFromPortal(7,'Fictional Visitor');await sendFromPortal(8,'Fictional Waiting');
page=await open(8);await page.waitForFunction(()=>document.getElementById('load-message').textContent.includes('access request has been received'));
eq(await page.locator('#workspace-nav button').count(),0);clean(page);await page.context().close();
page=await open(1);await go(page,'administration');
eq(await column(page,'access-requests-body',3),['Pending','Pending','Pending']);
const review=async name=>{await page.locator('#access-requests-body tr',{hasText:name}).getByRole('button',{name:'Review'}).click();ok((await page.locator('#request-person').textContent()).includes(name));};
await review('Fictional Newcomer');await page.selectOption('#request-role','teacher');
eq((await page.locator('#request-submodule option').allTextContents()).slice(1),['School Education','Vocational Training']);
await page.selectOption('#request-submodule','VOCATIONAL');await axe(page,'access request review');await shot(page,'9-access-request');
await page.click('#request-form button[type=submit]');await saved(page);
ok((await column(page,'access-requests-body',3)).includes('Approved · Fictional Admin'));
ok((await page.locator('#user-roles-body tr',{hasText:'Fictional Newcomer'}).textContent()).includes('Teacher · Vocational Training'));
ok((await column(page,'user-roles-body',3)).includes('Education staff'),'staff role shown by name');
// People in Education: names and translated roles; Select fills the role form.
ok((await page.locator('#portal-directory-body tr',{hasText:'Fictional Waiting'}).textContent()).includes('No role'),'pending person named from the request');
ok((await column(page,'portal-directory-body',1)).includes('Fictional Newcomer'));
eq(await page.locator('#portal-directory-body tr',{hasText:'Fictional Helper'}).locator('td').nth(1).textContent(),'Person in charge · Activities, Education staff');
await page.locator('#portal-directory-body tr',{hasText:'Fictional Newcomer'}).getByRole('button',{name:'Select'}).click();
eq(await page.locator('#target-auth-user').inputValue(),(await db.query(`select identity_id from education_private.access_requests where display_label='Fictional Newcomer'`)).rows[0].identity_id);
ok((await page.locator('#role-message').textContent()).includes('Fictional Newcomer'));
await review('Fictional Visitor');await page.selectOption('#request-decision','reject');ok(!await page.locator('#request-role').isVisible());
await page.fill('#request-note','Not on the Education team');await page.click('#request-form button[type=submit]');await saved(page);
ok((await column(page,'access-requests-body',3)).includes('Rejected · Fictional Admin'));
eq(await page.locator('#access-requests-body tr',{hasText:'Fictional Visitor'}).getByRole('button').count(),0);
clean(page);await page.context().close();
page=await open(6);await page.waitForFunction(()=>document.getElementById('load-message').textContent==='Saved records loaded.');
eq(await page.locator('.submodule-card').count(),0);ok((await nav(page)).includes('Classes & locations'));clean(page);await page.context().close();
page=await open(7);await page.waitForFunction(()=>document.getElementById('load-message').textContent.includes('was not approved'));clean(page);await page.context().close();

// Phone, dark, and both other languages: nothing on the new screens is left in English.
for(const [lang,theme,width] of [['pt','light',360],['zh','dark',360],['zh','light',1366]]){
 page=await open(1,{viewport:{width,height:740},query:`/?lang=${lang}&theme=${theme}`});eq((await page.locator('.submodule-card').allTextContents()).filter(t=>/Education|Training|Activities/.test(t)),[]);await axe(page,lang+' entry');await shot(page,`7-entry-${lang}-${theme}-${width}`);
 await card(page,'ACTIVITIES');
 for(const view of ['dashboard','activities','activity-totals','activity-setup','administration']){await go(page,view);await page.evaluate(()=>document.querySelectorAll('#data-fields section:not(.view-hidden) details').forEach(d=>d.open=true));await axe(page,`${lang} ${theme} ${width} ${view}`);
  if(view==='activities'||view==='activity-totals')await shot(page,`8-${view}-${lang}-${theme}-${width}`);
  if(view==='administration'){const roles=await column(page,'portal-directory-body',2);ok(roles.some(t=>t.includes(lang==='pt'?'Professor':'教師')),lang+' roles translated');
   eq(roles.filter(t=>/Teacher|Administrator|Person in charge|Education staff|School Education|Vocational Training/.test(t)),[],lang+' no English roles in People in Education');}
  const english=await page.evaluate(()=>{const out=[],walk=document.createTreeWalker(document.getElementById('workspace'),NodeFilter.SHOW_TEXT);while(walk.nextNode()){const n=walk.currentNode,p=n.parentElement;if(!p.checkVisibility()||p.closest('tbody,option,#identity,.segmented'))continue;const t=n.textContent.trim();if(/[A-Za-z]{3}/.test(t)&&/\b(the|and|of|this|your|Save|people|program|activity|visit|Record|Choose|hours|Name|Date|Action|Status)\b/.test(t))out.push(t);}return out;});
  eq(english,[],lang+' '+view+' translated');}
 clean(page);await page.context().close();}
console.log('PASS '+checks+' submodule screen checks');
}finally{await browser.close();server.close();await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
