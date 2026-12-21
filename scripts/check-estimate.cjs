// Offline integration test. Only local fixtures are served, no real leads or ad events.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
 for(const [host,ok] of [['videoroastery.com',true],['www.videoroastery.com',false],['localhost',true]]) {
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
 let posted=0, tags=0;
 await page.route('**/*',async r=>{
 const u=new URL(r.request().url());
 if (u.hostname==='api.web3forms.com'&&u.pathname==='/submit'){
  assert.ok(decodeURIComponent(r.request().postData()).includes('기업 홍보영상'));posted++;await new Promise(done=>setTimeout(done,150));
  return r.fulfill({status:ok?200:503,json:{success:ok},headers:{'access-control-allow-origin':'*'}});
 }
 if (u.hostname==='www.googletagmanager.com') {tags++; assert.equal(u.searchParams.get('id'),'AW-17291250142');return r.fulfill({body:'',contentType:'application/javascript'})}
 if(u.hostname===host && ['/estimate/','/ai-video/','/brand-film/','/','/app.js','/style.css'].includes(u.pathname)){
 const file=path.join(root,u.pathname,u.pathname.endsWith('/')?'index.html':'');
 return r.fulfill({path:file});}
 return r.abort();
 });
 page.on('pageerror',e=>console.log('pageerror',e.message.slice(0,120)));
 const records=()=>page.evaluate(()=>Array.from(window.dataLayer||[],a=>Array.from(a)).filter(a=>a[1]==='conversion'));
 await page.goto('https://'+host+'/estimate/?utm_source=google&utm_medium=cpc&utm_content=ai-agency',{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#quote-form',{timeout:5000});
 assert.equal((await records()).length,0);
 await page.locator('#quote-form button[type=submit]').click({timeout:3500});
 assert.equal(posted,0);
 assert.equal((await records()).length,0);
 for(const v of ['AI 제품영상','숏폼 시리즈','영상 후반작업','기업 홍보영상']){
  await page.selectOption('#vr-project',v);
  assert.equal(await page.inputValue('#qn_service'),v);
  assert.ok(await page.locator('#vr-scope').innerText());
 }
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.fill('#qn_service','맞춤 요청');
 await page.selectOption('#vr-project','숏폼 시리즈');
 assert.equal(await page.inputValue('#qn_service'),'맞춤 요청');
 await page.selectOption('#vr-project','기업 홍보영상');
 await page.locator('#quote-form').evaluate(f=>{
 for(const el of f.querySelectorAll('[required]')){
 if(el.type==='checkbox'){el.checked=true;continue}
 el.value=el.type==='tel'?'01000000000':el.type==='email'?'check@example.invalid':'테스트';
 }
 if(!f.checkValidity())throw Error('test fixture failed validation');
 f.requestSubmit();f.requestSubmit();
 });
 await page.waitForFunction(ok=>ok?!!document.querySelector('.consult-sent'):!document.querySelector('#quote-form button[type=submit]:disabled'),ok,{timeout:4500});
 assert.equal(posted,1);
 const ev=await records();
 assert.equal(tags,host==='localhost'?0:1);
 assert.equal(ev.length,ok&&host!=='localhost'?1:0);
 if(ev.length)assert.deepEqual(ev[0],['event','conversion',{send_to:'AW-17291250142/T0IZCP6ZxdEdEN6TjrVA',event_category:'inquiry_quote_sent'}]);
 console.log('PASS',host,'success='+ok,'posts='+posted,'conversions='+ev.length);
 await page.close();
 }
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
