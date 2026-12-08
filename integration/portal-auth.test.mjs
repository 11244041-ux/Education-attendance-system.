import test from 'node:test';
import assert from 'node:assert/strict';
import {createPortalAuth} from './portal-auth.mjs';
const callback = 'https://11244041-ux.github.io/Education-attendance-system./portal-callback.html';
function fixture() {
  const store = new Map(), calls = [];
  const env = {crypto:globalThis.crypto,btoa:globalThis.btoa,
    sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    history:{replaceState(){}}, fetch:async (url,options)=>{
      calls.push({url,options});
      return {ok:true,json:async()=>url.endsWith('/oauth/token') ? {access_token:'fictional',token_type:'bearer',expires_in:60} : {data:{allowed:true,roles:['teacher']}}};
    }};
  const config={enabled:true,clientId:'test-client',callback,gateway:'https://stzxapveaocuzbidpfng.supabase.co/functions/v1/portal-gateway'};
  return {env,config,store,calls,auth:createPortalAuth(config,env)};
}
test('disabled configuration cannot start login',async()=>{
  const f=fixture(); f.config.enabled=false; await assert.rejects(f.auth.begin(),/not activated/); assert.equal(f.calls.length,0);
});
test('PKCE challenge matches verifier; token remains out of browser storage',async()=>{
  const f=fixture(), start=new URL(await f.auth.begin()), transaction=JSON.parse([...f.store.values()][0]);
  assert.equal(start.searchParams.get('code_challenge_method'),'S256');
  const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(transaction.verifier))).toString('base64url');
  assert.equal(start.searchParams.get('code_challenge'),digest);
  const access=await f.auth.complete(callback+'?code=test&state='+transaction.state);
  assert.deepEqual(access,{allowed:true,roles:['teacher']}); assert.equal(f.store.size,0);
  assert.equal(f.calls[0].options.body.get('code_verifier'),transaction.verifier);
  assert.equal(f.calls[1].url,f.config.gateway);
  assert.equal(f.calls[1].options.headers.Authorization,'Bearer fictional');
  await assert.rejects(f.auth.complete(callback+'?code=test&state='+transaction.state),/expired|match/);
});
test('mismatched state rejects before exchanging code',async()=>{
  const f=fixture();await f.auth.begin();await assert.rejects(f.auth.complete(callback+'?code=test&state=wrong'),/match/);assert.equal(f.calls.length,0);
});
test('unapproved callback is rejected',async()=>{
  const f=fixture();await f.auth.begin();await assert.rejects(f.auth.complete('https://example.org/?code=test'),/callback/);assert.equal(f.calls.length,0);
});
test('expired transaction rejects',async()=>{
  const f=fixture(), start=new URL(await f.auth.begin());const key=[...f.store.keys()][0], tx=JSON.parse(f.store.get(key));tx.created-=360000;f.store.set(key,JSON.stringify(tx));
  await assert.rejects(f.auth.complete(callback+'?code=test&state='+start.searchParams.get('state')),/expired/);
});
test('module refusal clears local authorization',async()=>{
  const f=fixture(), url=new URL(await f.auth.begin());await f.auth.complete(callback+'?code=test&state='+url.searchParams.get('state'));
  f.env.fetch=async()=>({ok:false,status:403});await assert.rejects(f.auth.request('education_domain_list'),/403/);
  await assert.rejects(f.auth.request('education_get_access'),/Reopen/);
});
test('clear during exchange cannot revive a session',async()=>{
  const f=fixture(), url=new URL(await f.auth.begin());let release;f.env.fetch=()=>new Promise(resolve=>{release=resolve;});
  const completing=f.auth.complete(callback+'?code=test&state='+url.searchParams.get('state'));f.auth.clear();
  release({ok:true,json:async()=>({access_token:'late',expires_in:60,token_type:'bearer'})});
  await assert.rejects(completing,/changed/);await assert.rejects(f.auth.request('education_get_access'),/Reopen/);
});
