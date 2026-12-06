'use strict';
const {test,expect}=require('@playwright/test');
// A failed privacy probe must not retain provider bodies or page captures.
test.use({trace:'off',screenshot:'off',video:'off'});

const privateMeeting=/dukelsk|(?:^|[^\d])157\s*(?:[\s\/-]|%2f|[–—])+\s*44(?:$|[^\d])/iu;
const publicMeeting='Místo srazu sdělíme po potvrzení registrace.';

for (const viewport of [{width:1280,height:900},{width:390,height:844}]){
 test('live paid HEMA registration requires private PDF without writes at '+viewport.width+'px',async({page})=>{
 await page.setViewportSize(viewport);
 test.setTimeout(70000);
 const endpoint='https://cmrknyhnnehyjpreehcf.supabase.co/functions/v1/imperion-register';
 const errors=[],api=[];
 page.on('requestfailed',req=>{if(req.url().startsWith(endpoint))errors.push(req.failure()?.errorText||'network failed');});
 page.on('response',res=>{if(res.url().startsWith(endpoint))api.push({status:res.status(),method:res.request().method()});});
 const [catalogue]=await Promise.all([
  page.waitForResponse(res=>res.url().startsWith(endpoint)&&res.request().method()==='GET'&&res.status()===200),
  page.goto('https://aliaksei-chareshneu.github.io/alchareshneu/register/?lang=en&live_qa=required-pdf',
   {waitUntil:'domcontentloaded'}),
 ]);
 const body=await catalogue.json();
 expect(Array.isArray(body.events)).toBe(true);
 const regular=body.events.filter(event=>/^PUB-HEMA-\d{8}$/.test(event.event_id));
 for(const event of regular){
  expect(event.venue===publicMeeting,'regular event must use the private-confirmation venue notice').toBe(true);
  const fields=(String(event.venue??'')+' '+String(event.public_note??'')).normalize('NFKD').replace(/\p{M}|\p{Cf}/gu,'');
  expect(privateMeeting.test(fields),'public event venue or note exposes the private meeting point').toBe(false);
 }
 await expect(page.locator('#loading')).toBeHidden({timeout:30000});
 await expect(page.locator('#fallback')).toBeHidden();
 await expect(page.locator('#rsvpForm')).toBeVisible();
 const choice=await page.evaluate(()=>{
  const now=Date.now();
  const pool=typeof events==='undefined'?[]:events;
  return pool.filter(e=>e.category==='HEMA Training' && e.community==='Družina Moravy' && e.is_open && Number(e.price_czk)>0 &&
    e.registration_mode==='FORM' && Date.parse(e.begins_at)>now)
   .sort((a,b)=>Date.parse(a.begins_at)-Date.parse(b.begins_at))
   .map(e=>({id:e.event_id,proofRequired:e.trainingPayment?.proofRequired,title:eventTitle(e),date:eventDate(e)}))[0]||null;
 });
 test.skip(!choice,'No future active HEMA training exists for live smoke test');
 await page.evaluate(id=>chooseEvent(id),choice.id);
 await expect(page.locator('#eventId')).toHaveValue(choice.id);
 expect(regular.some(event=>event.event_id===choice.id)).toBe(true);
 // Quick checkout intentionally hides the legacy summary with CSS.
 await expect(page.locator('#eventInfo')).toContainText(choice.title);
 await expect(page.locator('#eventInfo')).toContainText(choice.date);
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
