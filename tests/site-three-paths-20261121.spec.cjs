'use strict';
const {test,expect}=require('@playwright/test');
const API='https://cmrknyhnnehyjpreehcf.supabase.co/functions/v1/imperion-register';
async function offlineCatalog(page){
  await page.route(API,r=>r.fulfill({status:200,contentType:'application/json',
    headers:{'Access-Control-Allow-Origin':'*'},body:'{"events":[]}'}));
}
for(const lang of ['cs','en','ru','uk']){
 test('site triage: exactly three visible directions, no lost secondary routes '+lang,async({page})=>{
  await offlineCatalog(page);
  await page.goto('/?lang='+lang);
  await expect(page.locator('#fdVisualGrid > a.fd-visual-tile')).toHaveCount(3);
  await expect(page.locator('#fdNav > a')).toHaveCount(3);
  await expect(page.locator('#fdNav .fd-more')).toBeVisible();
  await expect(page.locator('#fdNav .fd-more')).not.toHaveAttribute('open','');
  for(const [id,dest,fragment] of [['Walkers','walkers','#brnowalkers'],['Druzina','druzina','#druzina-moravy'],['Academy','academy','#akademie']]){
    const link=page.locator('#fdVisual'+id);
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href',fragment);
    await expect(page.locator(fragment+' #fdVisual'+id+'Action')).toHaveAttribute('href',dest+'/?lang='+lang);
  }
  await expect(page.locator('#fdFooterCorporate')).toHaveAttribute('href','corporate/?lang='+lang);
  await page.locator('#fdNav .fd-more > summary').click();
  await expect(page.locator('#fdNavAbout')).toBeVisible();
  await expect(page.locator('#fdNavEvents')).toBeVisible();
  await expect(page.locator('#fdNavCorporate')).toBeVisible();
  await expect(page.locator('#fdNavCorporate')).toHaveAttribute('href','corporate/?lang='+lang);
  // Four-language links keep the user's choice.
  await expect(page.locator('#fdNavAbout')).toHaveAttribute('href','about/?lang='+lang);
 });
 test('club: three choices, written confirmation, discoverable rules '+lang,async({page})=>{
  await offlineCatalog(page);
  await page.goto('/druzina/?lang='+lang);
  const hub=page.locator('#dm-visitor-hub [data-hub-lang="'+lang+'"]');
  await expect(hub).toBeVisible();
  await expect(hub.locator('.dm-hub-grid > article.dm-hub-card')).toHaveCount(3);
  await expect(hub.locator('.dm-hub-grid > article.dm-hub-card').first().locator('a')).toHaveAttribute('href','../register/?lang='+lang);
  await expect(hub.locator('.dm-hub-grid > article.dm-hub-card').nth(1).locator('a')).toHaveAttribute('href','cesty/?lang='+lang);
  await expect(hub.locator('.dm-hub-grid > article.dm-hub-card').nth(2).locator('a')).toHaveAttribute('href','permanentky/?lang='+lang);
  await expect(hub.locator('.imp-hub-safety-more')).not.toHaveAttribute('open','');
  await hub.locator('.imp-hub-safety-more > summary').click();
  await expect(hub.locator('.imp-hub-safety-more a[href="rules/?lang='+lang+'"]')).toBeVisible();
  await expect(page.locator('#imp-club-essentials .imp-first-visit')).not.toHaveAttribute('open','');
  await expect(page.locator('#imp-club-next .imp-quick-links a')).toHaveCount(2);
 });
 test('walkers: proposals are optional, not an invented booking '+lang,async({page})=>{
  await offlineCatalog(page);
  await page.goto('/walkers/?lang='+lang);
  await expect(page.locator('#imp-walkers-next')).toBeVisible();
  const proposal=page.locator('#bw-december-proposals');
  await expect(proposal).toHaveJSProperty('open',false);
  await expect(proposal.locator('summary')).toBeVisible();
  await expect(proposal).toContainText('NOT confirmed bookings');
  await proposal.locator('summary').click();
  await expect(proposal.locator('section')).toBeVisible();
  await expect(page.locator('#bw-mysteries-20261129')).toBeVisible();
 });
}
for(const width of [320,390,768]){
 test('three-way navigation remains reachable on narrow screens '+width,async({page})=>{
   await offlineCatalog(page);
   await page.setViewportSize({width,height:900});
   await page.goto('/?lang=ru');
   await expect(page.locator('#fdVisualGrid > a:visible')).toHaveCount(3);
   await page.locator('#fdNav .fd-more > summary').click();
   await expect(page.locator('#fdNavCorporate')).toBeVisible();
   const bounds=await page.locator('#fdNavCorporate').evaluate(el=>{const b=el.getBoundingClientRect();return {left:b.left,right:b.right}});
   expect(bounds.left).toBeGreaterThanOrEqual(-1);
   expect(bounds.right).toBeLessThanOrEqual(width+1);
 });
}

for(const width of [320,390,768]){
 test('secondary navigation remains in bounds on subpages '+width,async({page})=>{
  await offlineCatalog(page);
  await page.setViewportSize({width,height:900});
  await page.goto('/academy/?lang=ru');
  await page.locator('#imp-shell-links .imp-shell-more > summary').click();
  const corporate=page.locator('#imp-shell-links [data-imp-link="corporate"]');
  await expect(corporate).toBeVisible();
  const rect=await corporate.evaluate(el=>{const x=el.getBoundingClientRect();return {left:x.left,right:x.right}});
  expect(rect.left).toBeGreaterThanOrEqual(-1);
  expect(rect.right).toBeLessThanOrEqual(width+1);
 });
}

for(const [width,lang] of [[320,'ru'],[390,'cs'],[768,'uk'],[1280,'en']]){
 test('illustrated journeys keep the next action on the same page '+width,async({page})=>{
   await offlineCatalog(page);
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.setViewportSize({width,height:840});
   await page.goto('/?lang='+lang);
   const links=page.locator('#fdVisualGrid a');
   const boxes=await links.evaluateAll(xs=>xs.map(x=>{const b=x.getBoundingClientRect();return [b.x,b.y]}));
   for(let i=1;i<boxes.length;i++) expect(boxes[i][width<768?1:0]).toBeGreaterThan(boxes[i-1][width<768?1:0]);
   for(const [id,dest,fragment] of [['Walkers','walkers','#brnowalkers'],['Druzina','druzina','#druzina-moravy'],['Academy','academy','#akademie']]){
     await page.locator('#fdVisual'+id).press('Enter');
     await expect.poll(()=>new URL(page.url()).hash).toBe(fragment);
     const story=page.locator(fragment);
     await expect(story.locator('h2')).not.toBeEmpty();
     const action=story.locator('#fdVisual'+id+'Action');
     await expect(action).toBeVisible();
     await expect(action).toHaveAttribute('href',dest+'/?lang='+lang);
     const b=await action.boundingBox();
     expect(b.height).toBeGreaterThanOrEqual(44);
     expect(b.x).toBeGreaterThanOrEqual(0);
     expect(b.x+b.width).toBeLessThanOrEqual(width+1);
     const img=story.locator('picture img');
     await img.scrollIntoViewIfNeeded();
     await expect.poll(()=>img.evaluate(x=>x.naturalWidth)).toBeGreaterThan(0);
     expect(await img.evaluate(x=>x.currentSrc.includes('-phone.webp'))).toBe(width<768);
   }
   await expect(page.locator('#fdDruzinaOperator')).toContainText('Družina Moravy, z. s.');
 });
}
