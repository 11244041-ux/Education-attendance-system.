// A browser holding an older page reloads once from a new address; never loops.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const path=require('node:path');
const {startStaticServer}=require('./static-server.cjs');
(async()=>{
 execFileSync(process.execPath,[path.join(__dirname,'../../scripts/stamp-release.cjs'),'--check'],{stdio:'inherit'});
 const {server,baseURL}=await startStaticServer();let browser,checks=1;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
  const page=await browser.newPage(),loads=[];
  page.on('framenavigated',f=>{if(f===page.mainFrame())loads.push(f.url());});
  // Same release: no reload.
  await page.goto(baseURL+'/?lang=pt');await page.waitForTimeout(500);
  assert.equal(loads.length,1);checks++;
  // A newer release is published: one reload that keeps the launch parameters.
  await page.route('**/version.json',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({release:'newer000000'})}));
  loads.length=0;await page.goto(baseURL+'/?lang=pt&theme=dark');await page.waitForTimeout(1000);
  assert.equal(loads.length,2);checks++;
  const url=new URL(loads[1]);
  assert.deepEqual([url.searchParams.get('release'),url.searchParams.get('lang'),url.searchParams.get('theme')],['newer000000','pt','dark']);checks++;
  // version.json missing or broken: the page simply stays.
  await page.route('**/version.json',route=>route.fulfill({status:404,body:''}));
  loads.length=0;await page.goto(baseURL+'/');await page.waitForTimeout(500);
  assert.equal(loads.length,1);checks++;
  console.log(checks+' release refresh checks passed.');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
