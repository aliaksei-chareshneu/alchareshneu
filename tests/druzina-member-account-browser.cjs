'use strict';
/* Standalone fixture UI test; browser/package path can be injected by the runner. */
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path');
const fs=require('node:fs/promises');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const endpoint='https://cmrknyhnnehyjpreehcf.supabase.co/functions/v1/imperion-register';
const credential='test.member.fixture', email='new-member@example.test';
const id='DEV-HEMA-20990115';
const title='Synthetic HEMA training';
const fixture={
 event_id:id,community:'Družina Moravy',category:'HEMA Training',title,price_czk:240,
 data_controller:'Aliaksei Chareshneu (OSVČ)',begins_at:new Date(Date.now()+14*86400000).toISOString(),
 ends_at:new Date(Date.now()+14*86400000+7200000).toISOString(),is_open:true,source_active:true,
 public_listing:true,price_verified:true,end_time_verified:true,registration_mode:'FORM',contact_activity:false,
 trainingPayment:{kind:'OSVC_EVENT',requiresPersonalConfirmation:true,proofRequired:true,sessionPaymentOpen:false,
 status:'AWAITING_PERSONAL_APPROVAL',totalCzk:240,baseCzk:240},
};
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml'};
(async()=>{
 const root=path.resolve(__dirname,'..');
 const server=http.createServer(async(req,res)=>{
  let p=path.resolve(root,'.'+new URL(req.url,'http://fixture').pathname);
  if(!p.startsWith(root+'/')){res.writeHead(404).end();return;}
  if(p.endsWith('/')||!path.extname(p))p+='/index.html';
  try{res.writeHead(200,{'content-type':types[path.extname(p)]||'application/octet-stream'}).end(await fs.readFile(p));}
  catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 for(const [locale,viewport] of Object.entries({en:{width:1280,height:900},ru:{width:390,height:844},cs:{width:430,height:900},uk:{width:412,height:860}})){
  const c=await browser.newContext({viewport});
  const page=await c.newPage(), requests=[], errors=[];
  page.setDefaultTimeout(8500);
  page.on('pageerror',err=>errors.push(err.message));
  // No network access to production, including when a fixture request is malformed.
  let acceptedSafety=false;
  await c.route('**/*',async r=>{
   const request=r.request();
   if(request.url().startsWith(origin+'/'))return r.continue();
   if(request.url()!==endpoint)return r.abort();
   const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'content-type, authorization',
     'access-control-allow-methods':'GET, POST, OPTIONS'};
   const respond=(payload,status=200)=>r.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(payload)});
   if(request.method()==='OPTIONS')return r.fulfill({status:204,headers});
   if(request.method()==='GET')return respond({events:[fixture],trainingAccountRequired:true});
   const data=request.postData()||'', auth=request.headers().authorization;
   requests.push({data,auth});
   if(data.includes('training_account_signup'))return respond({ok:true,status:'CHECK_EMAIL'});
   if(data.includes('training_account_recovery_start'))return respond({ok:true,status:'CHECK_EMAIL'});
   if(data.includes('training_account_recovery_finish'))return respond({ok:true,status:'PASSWORD_UPDATED'});
   if(data.includes('training_account_login')){
    return JSON.parse(data).password==='fixture-password'
      ? respond({ok:true,accessToken:credential,expiresIn:500})
      : respond({error:'invalid_credentials'},401);
   }
   if(auth!=='Bearer '+credential)return respond({error:'training_account_required'},401);
   if(data.includes('training_account_accept_safety')){acceptedSafety=true;return respond({ok:true,safetyAccepted:true});}
   if(data.includes('training_account_history'))return respond({ok:true,email,safetyAccepted:acceptedSafety,safetyVersion:'2026-10-25-v1',registrations:[
    {title,controller:'OSVC',eventId:id,rsvp:'YES',payment:'PROOF_RECEIVED',beginsAt:fixture.begins_at},
    {title:'Synthetic transfer received but not attended',controller:'OSVC',eventId:'DEV-HEMA-20990116',rsvp:'YES',payment:'BANK_VERIFIED',beginsAt:fixture.begins_at},
    {title:'Synthetic confirmed visit',controller:'OSVC',eventId:'DEV-HEMA-20990117',rsvp:'YES',payment:'BANK_VERIFIED',beginsAt:fixture.begins_at,attendedAt:fixture.ends_at},
   ]});
   if(data.includes('new_hema_proof')){
    if(data.includes('filename="broken-proof.pdf"'))return respond({error:'invalid_payment_pdf'},400);
    return respond({ok:true,status:'RECEIVED',confirmed:false,paymentEvidenceStatus:'PROOF_RECEIVED',bankVerified:false});
   }
   return respond({error:'invalid_request'},400);
  });
  await page.goto(origin+'/register/'+(locale==='cs'?'':locale+'/')+'?event='+id,{waitUntil:'domcontentloaded'});
  await page.locator('#memberTrainingGate').waitFor();
  assert.match(await page.locator('#memberTrainingGate a').getAttribute('href'),/druzina\/ucet/);
  await page.locator('#memberTrainingGate a').click();
  assert.match(page.url(),/druzina\/ucet/);
  await page.goto(origin+'/druzina/ucet/?lang='+locale+'&event='+id+'#access_token='+credential+'&token_type=bearer&expires_in=500&refresh_token=never-store');
  await page.locator('#memberLogin').waitFor();
  assert.equal(new URL(page.url()).hash,'');
  assert.equal(requests.length,0);
  assert.equal(await page.locator('html').getAttribute('lang'),locale);
  assert.equal(await page.locator('[data-account-privacy]').getAttribute('href'),'../../register/privacy/?lang='+locale);
  assert.deepEqual(await page.locator('[data-account-rules]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href'))),['../rules/#'+locale,'../rules/#'+locale]);
  await page.locator('#signupBox summary').click();
  await page.locator('#newEmail').fill(email);
  await page.locator('#newPassword').fill('fixture-password');
  await page.locator('#memberSignup button').click();
  await page.waitForFunction(()=>document.querySelector('#message')?.textContent.length>5);
  assert.equal(JSON.parse(requests[0].data).action,'training_account_signup');
  assert.equal(requests[0].auth,undefined);
  assert.equal(await page.locator('#dashboard').isVisible(),false);
  await page.locator('#memberEmail').fill(email);
  await page.locator('#memberPassword').fill('invalid-password');
  await page.locator('#memberLogin button').click();
  await page.waitForFunction(()=>document.querySelector('#message')?.textContent.length>5);
  assert.equal(await page.locator('#dashboard').isVisible(),false);
  assert.equal(await page.locator('#memberPassword').inputValue(),'');
  await page.locator('#memberEmail').fill(email);
  await page.locator('#memberPassword').fill('fixture-password');
  await page.locator('#memberLogin button').click();
  await page.locator('#dashboard').waitFor();
  assert.equal(requests.filter(v=>v.data.includes('training_account_login')).length,2);
  assert.equal(requests.find(v=>v.data.includes('training_account_login')).auth,undefined);
  assert.equal(await page.locator('#book').isVisible(),false);
  await page.locator('#memberAcceptSafety').check();
  await page.locator('#memberSafetyForm button').click();
  await page.locator('#book').waitFor();
  assert.equal(await page.locator('#memberSafety').isVisible(),false);
  assert.equal(await page.locator('#identity').textContent(),email);
  assert.equal(await page.locator('#myRegistrations li').count(),3);
  assert.match(await page.locator('#progress').textContent(),/: 1$/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await page.evaluate(()=>Object.values(sessionStorage).some(v=>v.includes('never-store'))),false);
  if(process.env.ACCOUNT_TEST_SCREEN_DIR)await page.screenshot({path:process.env.ACCOUNT_TEST_SCREEN_DIR+'/druzina-account-'+locale+'-'+viewport.width+'.png',fullPage:true});
  await page.locator('#book').click();
  await page.waitForURL(/\/register\//);
  await page.waitForFunction(expected=>document.querySelector('#email')?.value===expected,email);
  assert.equal(await page.locator('#email').getAttribute('readonly'),'');
  assert.equal(await page.locator('#paymentProof').getAttribute('required'),'');
  assert.equal(await page.locator('#osvcHemaSellerConsent').getAttribute('required'),'');
  assert.equal(await page.locator('#eventId').inputValue(),id);
  await page.locator('#firstName').fill('Test');
  await page.locator('#lastName').fill('Fixture');
  await page.locator('#phone').fill('+420 777 123 456');
  assert.equal(await page.locator('#safety').isVisible(),false);
  await page.locator('#osvcHemaSellerConsent').check();
  await page.locator('#submit').click();
  assert.equal(requests.some(r=>r.data.includes('new_hema_proof')),false);
  await page.locator('#paymentProof').setInputFiles({name:'broken-proof.pdf',mimeType:'application/pdf',buffer:Buffer.from('not actually a PDF '.repeat(15))});
  await page.locator('#submit').click();
  await page.locator('#result').waitFor();
  assert.equal(await page.locator('#result').getAttribute('class'),'state error');
  const errorCopy={cs:/platné bankovní PDF/,en:/valid bank PDF/,ru:/действительный банковский PDF/,uk:/дійсний банківський PDF/};
  assert.match(await page.locator('#result').textContent(),errorCopy[locale]);
  assert.equal(await page.locator('#rsvpForm').isVisible(),true);
  assert.equal(requests.filter(r=>r.data.includes('new_hema_proof')).length,1);
  await page.locator('#paymentProof').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n'+'F'.repeat(200)+'\n%%EOF')});
  await page.locator('#submit').click();
  await page.locator('#result').waitFor();
  assert.equal(await page.locator('#result').getAttribute('class'),'state success');
  const booking=requests.filter(r=>r.data.includes('new_hema_proof'));
  assert.equal(booking.length,2);
  assert.equal(booking[1].auth,'Bearer '+credential);
  assert.match(booking[1].data,/filename="fixture\.pdf"/);
  assert(!errors.length,errors.join('; '));
  await page.goto(origin+'/druzina/ucet/?lang='+locale);
  await page.locator('#logout').click();
  assert.equal(await page.locator('#dashboard').isVisible(),false);
  assert.equal(await page.locator('#myRegistrations li').count(),0);
  await page.locator('#recoveryRequest summary').click();
  await page.locator('#recoverEmail').fill(email);
  await page.locator('#recoverStart button').click();
  await page.waitForFunction(()=>document.querySelector('#message').textContent.length>5);
  const challenge=JSON.parse(requests.at(-1).data).challenge;
  assert.match(challenge,/^[A-Za-z0-9_-]{43}$/);
  await page.goto(origin+'/druzina/ucet/?lang='+locale+'&code='+'x'.repeat(36));
  await page.locator('#recoverFinish').waitFor();
  assert.equal(new URL(page.url()).searchParams.has('code'),false);
  await page.locator('#resetPassword').fill('fixture-new-password');
  await page.locator('#recoverFinish button').click();
  await page.locator('#memberLogin').waitFor();
  const recovered=JSON.parse(requests.at(-1).data);
  assert.equal(recovered.action,'training_account_recovery_finish');
  assert.match(recovered.verifier,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(requests.at(-1).auth,undefined);
  await c.close();
  process.stdout.write('PASS '+locale+' '+viewport.width+' px: signup, bad password, consent, own attendance, missing/invalid/valid PDF, logout, recovery\n');
 }
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{process.stderr.write(String(err.stack||err)+'\n');process.exitCode=1;});
