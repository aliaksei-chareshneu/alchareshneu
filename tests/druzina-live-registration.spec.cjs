'use strict';
const {test,expect}=require('@playwright/test');

for (const viewport of [{width:1280,height:900},{width:390,height:844}]){
 test('live paid HEMA registration requires private PDF without writes at '+viewport.width+'px',async({page})=>{
 await page.setViewportSize(viewport);
 test.setTimeout(70000);
 const endpoint='https://cmrknyhnnehyjpreehcf.supabase.co/functions/v1/imperion-register';
 const errors=[],api=[];
 page.on('requestfailed',req=>{if(req.url().startsWith(endpoint))errors.push(req.failure()?.errorText||'network failed');});
 page.on('response',res=>{if(res.url().startsWith(endpoint))api.push({status:res.status(),method:res.request().method()});});
 await page.goto('https://aliaksei-chareshneu.github.io/alchareshneu/register/?lang=en&live_qa=required-pdf',
 {waitUntil:'domcontentloaded'});
 await expect(page.locator('#loading')).toBeHidden({timeout:30000});
 await expect(page.locator('#fallback')).toBeHidden();
 await expect(page.locator('#rsvpForm')).toBeVisible();
 const choice=await page.evaluate(()=>{
  const now=Date.now();
  const pool=typeof events==='undefined'?[]:events;
  return pool.filter(e=>e.category==='HEMA Training' && e.community==='Družina Moravy' && e.is_open && Number(e.price_czk)>0 &&
    e.registration_mode==='FORM' && Date.parse(e.begins_at)>now)
   .sort((a,b)=>Date.parse(a.begins_at)-Date.parse(b.begins_at))
   .map(e=>({id:e.event_id,proofRequired:e.trainingPayment?.proofRequired}))[0]||null;
 });
 test.skip(!choice,'No future active HEMA training exists for live smoke test');
 await page.evaluate(id=>chooseEvent(id),choice.id);
 await expect(page.locator('#eventId')).toHaveValue(choice.id);
 // This live smoke may precede deploy; exact venue privacy is checked on candidate source.
 await expect(page.locator('#eventInfo')).toBeVisible();
 expect(choice.proofRequired).toBe(true);
 const panel=page.locator('#checkoutPaymentDetails');
 await expect(panel).toHaveAttribute('open','');
 await expect(page.locator('#trainingPayment')).toBeVisible();
 await expect(page.locator('#paymentProofField')).toBeVisible();
 await expect(page.locator('#paymentProof')).toHaveAttribute('required','');
 await expect(page.locator('#paymentProofRecipientField')).toBeHidden();
 await expect(page.locator('#paymentProofRecipient')).toHaveValue('OSVC');
 await expect(page.locator('#osvcHemaSellerConsent')).toBeVisible();
 await expect(page.locator('#osvcHemaSellerConsent')).toHaveAttribute('required','');
 await expect(page.locator('#firstEverTraining')).toBeVisible();
 await expect(page.locator('#paymentQrArea')).toBeHidden();
 expect(errors).toEqual([]);
 expect(api.some(x=>x.method==='GET'&&x.status===200)).toBe(true);
 expect(api.every(x=>x.method==='GET')).toBe(true);
});
}
