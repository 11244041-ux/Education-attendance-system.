const {PGlite}=require('./test-runtime/node_modules/@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const db=new PGlite();let checks=0;
try{
 const user='00000000-0000-4000-8000-000000000001',sid='00000000-0000-4000-8000-000000000002';
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
 create table public.test_context(user_id uuid,can_enter boolean);
 insert into test_context values('${user}',true);
 create function public.core_get_my_context() returns jsonb language sql stable security definer as $$select to_jsonb(t) from public.test_context t$$;
 insert into auth.sessions values('${sid}','${user}',null);`);
 await db.exec(fs.readFileSync(path.resolve(__dirname,'../../portal-education-integration/supabase/migrations/20261208171856_education_session_eligibility.sql'),'utf8'));
 const claims={sub:user,session_id:sid,iss:'https://yvrrfedbaugqfgrvnmar.supabase.co/auth/v1',role:'authenticated',exp:Math.floor(Date.now()/1000)+3600};
 async function check(value){await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(value)]);return db.query('select public.core_education_session_context() as data');}
 assert.equal((await check(claims)).rows[0].data.user_id,user);checks++;
 for(const changes of [{iss:null},{role:null},{session_id:null},{exp:1},{sub:null},{session_id:user}]){await assert.rejects(()=>check({...claims,...changes}));checks++;}
 await db.exec('update public.test_context set can_enter=false');await assert.rejects(()=>check(claims));checks++;
 await db.exec('update public.test_context set can_enter=true;update auth.sessions set not_after=now()-interval \'1 second\'');await assert.rejects(()=>check(claims));checks++;
 await db.exec('delete from auth.sessions');await assert.rejects(()=>check(claims));checks++;
 console.log(checks+' Portal eligibility checks passed: identity, expiry, suspension and ended sessions.');
}finally{await db.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
