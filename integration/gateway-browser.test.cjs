// Uses fictional responses only; no hosted Education database writes.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {startStaticServer}=require('../supabase/tests/static-server.cjs');
(async()=>{
 const {server,baseURL}=await startStaticServer();let browser;
 try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
  const page=await browser.newPage();
  await page.route('https://**/*',route=>route.abort());
  await page.goto(baseURL);
  for(const role of ['teacher','administrator','staff']) {
   await page.evaluate(async role=>{
    window.gatewayClears=0;window.gatewayCalls=[];window.rejectGateway=false;
    await window.educationPortal.setGateway({clear(){window.gatewayClears++;},async request(name,args){
     window.gatewayCalls.push(name);
     if(window.rejectGateway){const error=Error('Revoked');error.status=403;throw error;}
     if(name==='education_get_access')return {allowed:true,employee:{id:'fictional',display_name:'Fictional user'},roles:[role]};
     return [];
    }});
   },role);
   assert.equal(await page.locator('#workspace').isVisible(),true);
   assert.equal(await page.locator('#student-attendance-section').evaluate(e=>!e.hidden),role==='teacher');
   assert.equal(await page.locator('[data-editor-for="staff-attendance-form"]').evaluate(e=>!e.hidden),role==='administrator');
   assert.equal(await page.evaluate(()=>window.gatewayCalls.includes('education_get_access')),true);
   await page.evaluate(()=>{window.rejectGateway=true;});
   await page.evaluate(()=>window.educationPortal.getAccess().catch(()=>{}));
   assert.equal(await page.locator('#workspace').isVisible(),false);
   assert.equal(await page.evaluate(()=>window.gatewayClears),1);
  }
  console.log('18 gateway browser checks passed: original role views, transport routing and revocation cleanup.');
 } finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
