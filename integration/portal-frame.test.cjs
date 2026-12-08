const {chromium}=require('playwright');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const education=path.resolve(__dirname,'..'),portal=path.resolve(__dirname,'../../portal-education-integration');
(async()=>{let browser;let checks=0;try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
 for(const role of ['teacher','administrator','staff','none']){
  const page=await browser.newPage();let revoked=false,dbCalls=0;
  await page.route('https://**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.hostname==='esm.sh')return route.fulfill({contentType:'text/javascript',body:`export function createClient(){return {auth:{getSession:async()=>({data:{session:{user:{id:'fictional-portal-user'},access_token:'fictional-parent-token'}}}),onAuthStateChange(){},signOut:async()=>({})}}}`});
   if(url.hostname==='stzxapveaocuzbidpfng.supabase.co'){
    dbCalls++;assert.equal(route.request().headers().authorization,'Bearer fictional-parent-token');
    if(revoked)return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({error:'Revoked test session'})});
    const body=route.request().postDataJSON();let data=[];
    if(body.rpc==='education_get_access')data={allowed:role!=='none',identity_id:'fictional-identity',employee:{id:'fictional',display_name:'Original Education user'},roles:role==='none'?[]:[role]};
    return route.fulfill({contentType:'application/json',body:JSON.stringify({data})});
   }
   let root,relative;
   if(url.hostname==='fernandocossa-bot.github.io'){root=portal;relative=url.pathname.replace(/^\/tcms-portal\//,'');}
   else if(url.hostname==='11244041-ux.github.io'){root=education;relative=url.pathname.replace(/^\/Education-attendance-system\.\//,'')||'index.html';}
   else return route.abort();
   const file=path.resolve(root,relative);if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.fulfill({status:404,body:''});
   const contentType=file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream';
   return route.fulfill({contentType,body:fs.readFileSync(file)});
  });
  await page.goto('https://fernandocossa-bot.github.io/tcms-portal/education.html');
  if(role==='none'){
   await page.locator('#education-reference').getByText('Education identity ID: fictional-identity').waitFor();
   assert.equal(await page.locator('#module-frame').isVisible(),false);checks++;
  }else{
   const frame=page.frameLocator('#module-frame');await frame.locator('#workspace').waitFor({state:'visible'});
   try { await frame.getByText('Saved records loaded.',{exact:true}).waitFor({timeout:10000}); }
   catch(error){console.error('Frame status:',await frame.locator('#load-message').textContent(),await page.locator('#launch-status').textContent());throw error;}
   assert.equal(await frame.locator('#student-attendance-section').evaluate(el=>!el.hidden),role==='teacher');checks++;
   assert.equal(await frame.locator('#staff-attendance-section').evaluate(el=>!el.hidden),role==='administrator');checks++;
   if(role==='administrator'){await frame.locator('#portal-requests h3').waitFor({state:'attached'});checks++;}
   const child=page.frames().find(f=>f.url().includes('11244041-ux'));
   assert.equal(await child.evaluate(()=>session?.access_token),undefined);checks++;
   const before=dbCalls;
   await page.evaluate(()=>window.dispatchEvent(new MessageEvent('message',{origin:'https://11244041-ux.github.io',source:window,data:{channel:'tcms-education-v1',id:'forged',method:'rpc',name:'education_get_access',args:{}}})));
   await page.waitForTimeout(50);assert.equal(dbCalls,before);checks++;
   revoked=true;await child.evaluate(()=>{void window.educationPortal.getAccess().catch(()=>{});}).catch(()=>{});
   await page.locator('#module-frame').waitFor({state:'hidden'});checks++;
  }
  await page.close();
 }
 console.log(checks+' Portal/original-Education iframe checks passed with fictional sessions and intercepted APIs.');
}finally{await browser?.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
