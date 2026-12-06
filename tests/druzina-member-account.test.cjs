'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const owner='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222';
const origin='https://aliaksei-chareshneu.github.io', testEmail='test@example.test';
const association='Družina Moravy, z. s.', personal='Aliaksei Chareshneu (OSVČ)';
const path='supabase/functions/imperion-register';
const edge=fs.readFileSync(path+'/index.ts','utf8');
const code=stripTypeScriptTypes(edge.replace(/^import .+;$/gm,''),{mode:'strip'});
const getAccount=()=>import('../'+path+'/training-account.mjs');
const getCart=()=>import('../'+path+'/cart.mjs');
const id='DEV-HEMA-20990115', free='DEV-HEMA-FREE-20990116', walk='DEV-WALK-20990117';
const nearFuture='2099-01-15T17:00:00Z', nearEnd='2099-01-15T19:00:00Z';
const legacy='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const token='a'.repeat(43), verified='valid.member.mock', anyone='valid.other.mock';
const fixture={
 event_id:id,community:'Družina Moravy',category:'HEMA Training',title:'Fixture only',
 data_controller:personal,price_czk:240,begins_at:nearFuture,ends_at:nearEnd,is_open:true,
 price_verified:true,end_time_verified:true,public_listing:true,source_active:true,registration_mode:'FORM',
 contact_activity:false,
};
const payload={
 eventId:id,firstName:'Tester',lastName:'Example',email:testEmail,phone:'123456789',ageGroup:'adult',
 rsvp:'YES',photo:'NO',language:'en',safety:true,proofRecipient:'OSVC',osvcSellerConsent:true,
};
function authUser(id,email,verified=true){
 return {id,email,email_confirmed_at:verified?'2026-01-02T03:04:05Z':null,is_anonymous:false};
}
function receipt(i,tag){
 return {id:i,event_id:id,first_name:'Tester',last_name:'Example',email:testEmail,rsvp_status:'YES',
  member_user_id:tag,payment_evidence_status:'PROOF_RECEIVED',data_controller:personal,
  created_at:'2010-01-02',retention_until:'2099-04-15T00:00:00Z',payment_pdf_path:'private',guardian_phone:'private',photo_choice:'NO'};
}
async function harness(gate=true) {
 const A=await getAccount(), C=await getCart();
 const rows={}, uploads=new Set(), sent=[], entries=[];
 rows.imperion_rsvp_events=[fixture,{...fixture,event_id:free,price_czk:0,data_controller:association},
   {...fixture,event_id:walk,category:'Walk',community:'BrnoWalkers',price_czk:0}];
 rows.imperion_rsvp_submissions=[];
 async function hash(t){return Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t))).toString('hex');}
 function query(table){
  const conditions=[];let action, values,take=Infinity,withEvent=false;
  const rel=row=>rows.imperion_rsvp_events.find(event=>event.event_id===row.event_id);
  const read=(row,key)=>key.startsWith('imperion_rsvp_events.')?rel(row)?.[key.split('.')[1]]:row[key];
  async function done(single){
   const store=rows[table]||[];
   if(action==='insert'){
    const existing=store.some(r=>r.payment_pdf_sha256&&r.payment_pdf_sha256===values.payment_pdf_sha256||
     r.event_id&&r.event_id===values.event_id&&r.email===values.email&&r.first_name===values.first_name&&r.last_name===values.last_name);
    if(existing)return {error:{code:'23505'}};
    const row={...values,id:crypto.randomUUID()};store.push(row);return {data:single?row:[row]};
   }
   const matched=store.filter(row=>conditions.every(cond=>cond(row))).slice(0,take);
   if(action==='update')matched.forEach(row=>Object.assign(row,values));
   const flat=withEvent?matched.map(row=>({...row,imperion_rsvp_events:rel(row)})):matched;
   return {data:single?flat[0]||null:flat};
  }
  return {
   select(columns){withEvent=columns.includes('!inner');return this;},
   eq(key,value){if(key==='discovery_source')return this;conditions.push(row=>read(row,key)===value);return this;},
   neq(key,value){conditions.push(row=>read(row,key)!==value);return this;},
   not(key,_op,value){conditions.push(row=>read(row,key)!=value);return this;},
   gt(key,value){conditions.push(row=>read(row,key)>value);return this;},
   is(key,value){conditions.push(row=>read(row,key)==value);return this;},
   in(key,values){conditions.push(row=>values.includes(read(row,key)));return this;},
   limit(n){take=n;return this;}, order(){return this;},
   insert(value){action='insert';values=value;return this;},
   update(value){action='update';values=value;return this;},
   single(){return done(true);},maybeSingle(){return done(true);},
   then(resolve,reject){return done(false).then(resolve,reject);},
  };
 }
 const api={
  from:query,
  auth:{getUser:async token=>({
   data:{user:token===verified?authUser(owner,testEmail):token===anyone?authUser(other,'other@example.test'):null},
   error:null})},
  rpc:async (name,args)=>{
   if(name==='imperion_rsvp_allow')return {data:true};
   if(name!=='imperion_rsvp_cart_create')return {data:true};
   entries.push(args);
   return {data:{cartId:owner,controller:'MIXED',references:[]}};
  },
  storage:{from(){return {async upload(path){uploads.add(path);return {};},async remove(paths){paths.forEach(p=>uploads.delete(p));}};}},
 };
 let serve;
 const env={SUPABASE_URL:'https://example.test',SUPABASE_SERVICE_ROLE_KEY:'fixture-only',SUPABASE_ANON_KEY:'fixture-only-public',DRUZINA_ACCOUNTS_REQUIRED_ENABLED:gate?'YES':'NO'};
 const globals={
  ...A,...C,verifiedBankIban:()=>null,createTrainingSpd:()=>null,inspectPaymentPdf:()=>null,crypto,btoa,TextEncoder,TextDecoder,File,Response,Request,Headers,Date,JSON,Uint8Array,
  createClient:(_url,key)=>key===env.SUPABASE_ANON_KEY?{auth:{signInWithOtp:async request=>{sent.push(request);return {error:null};}}}:api,
  Deno:{env:{get:k=>env[k]},serve:f=>{serve=f;}},
 };
 vm.runInNewContext(code,globals);
 async function post(data,bearer,document){
  const headers={origin};
  if(bearer)headers.Authorization='Bearer '+bearer;
  let body;
  if(document){
   body=new FormData();body.append('payload',JSON.stringify(data));body.append('paymentProof',document);
  }else{headers['Content-Type']='application/json';body=JSON.stringify(data);}
  const res=await serve(new Request(origin+'/fixture',{method:'POST',headers,body}));
  return {...await res.json(),status:res.status};
 }
 return {post,rows,uploads,sent,entries,hash,serve};
}
function pdf(marker){return new File(['%PDF-1.4\n'+marker.repeat(200)+'\n%%EOF'],'fixture.pdf',{type:'application/pdf'});}
test('strict authenticated user lookup, confirmed email, never trust a bearer payload alone',async()=>{
 const A=await getAccount();let queried=0;
 const auth={getUser:async input=>{queried++;assert.equal(input,verified);
  return {data:{user:authUser(owner,' TEST@EXAMPLE.TEST ')}};}};
 assert.equal(await A.resolveTrainingAccount(auth,'Bearer raw'),null);
 assert.equal(queried,0);
 assert.deepEqual(await A.resolveTrainingAccount(auth,'Bearer '+verified),{id:owner,email:testEmail});
 assert.equal(A.trainingAccountError({id:owner,email:testEmail},'other@example.test'),'training_account_email_mismatch');
 assert.equal(A.trainingAccountError({id:owner,email:testEmail},testEmail,other),'training_account_required');
 assert.equal(await A.resolveTrainingAccount({getUser:async()=>({data:{user:authUser(owner,testEmail,false)}})},'Bearer '+verified),null);
});
test('direct API blocks unauthenticated first and subsequent dates, including free HEMA and bypass attempts',async()=>{
 const h=await harness();
 for(const request of [payload,{...payload,eventId:free},{...payload,action:'new_hema_proof'}]){
  assert.deepEqual(await h.post({...request,memberUserId:owner}),{status:401,error:'training_account_required'});
 }
 assert.equal((await h.post({...payload,eventId:free},anyone)).status,403);
 assert.equal((await h.post({...payload,action:'new_hema_proof',paymentResumeToken:token},undefined,pdf('a'))).status,400);
 assert.equal(h.rows.imperion_rsvp_submissions.length,0);
 assert.equal(h.uploads.size,0);
});
test('paid and repeating training preserve PDF requirement, no false settlement, and duplicate protection',async()=>{
 const h=await harness();
 for (const date of [id,'DEV-HEMA-20990118']){
  if(date!==id)h.rows.imperion_rsvp_events.push({...fixture,event_id:date});
  const p={...payload,eventId:date,action:'new_hema_proof'};
  assert.deepEqual(await h.post(p,verified),{status:400,error:'payment_pdf_required'});
  const both=await Promise.all([h.post(p,verified,pdf(date)),h.post(p,verified,pdf(date))]);
  const accepted=both.find(r=>r.status===200),dedup=both.find(r=>r.status===409);
  assert.ok(dedup);assert.equal(accepted.paymentEvidenceStatus,'PROOF_RECEIVED');
  assert.equal(accepted.bankVerified,false);assert.equal(accepted.confirmed,false);
 }
 assert.equal(h.uploads.size,2);
 assert.equal(h.rows.imperion_rsvp_submissions.length,2);
 assert.ok(h.rows.imperion_rsvp_submissions.every(r=>r.member_user_id===owner&&r.data_controller===personal));
});
test('alternative cart path refuses anonymous HEMA and paid no-PDF creation; non-training remains public',async()=>{
 const h=await harness();
 const b={...payload,action:'cart_submit',memberUserId:other};
 assert.deepEqual(await h.post({...b,eventIds:[walk,free]}),{status:401,error:'training_account_required'});
 assert.deepEqual(await h.post({...b,eventIds:[walk,id]},verified),{status:400,error:'payment_pdf_required'});
 assert.equal(h.entries.length,0);
 assert.equal((await h.post({...b,eventIds:[walk,free]},verified)).status,200);
 assert.equal(h.entries.at(-1).p_cart.memberUserId,owner);
 assert.equal(h.entries.at(-1).p_cart.memberGate,true);
 assert.equal((await h.post({...b,eventIds:[walk]})).status,200);
 assert.equal(h.entries.at(-1).p_cart.memberUserId,undefined);
 assert.ok([200,201].includes((await h.post({...payload,eventId:walk})).status));
 assert.equal(h.rows.imperion_rsvp_submissions.at(-1).member_user_id,undefined);
});
test('history follows verified UID + email and scoped retention without exposing raw sensitive fields',async()=>{
 const h=await harness();
 h.rows.imperion_rsvp_submissions.push(
   {...receipt(crypto.randomUUID(),owner),member_attended_at:'2099-01-18T18:00:00Z'},
   {...receipt(crypto.randomUUID(),owner),data_controller:association,member_attended_at:null},
   {...receipt(crypto.randomUUID(),other),member_attended_at:'2099-01-18T18:00:00Z'},
   {...receipt(crypto.randomUUID(),owner),event_id:walk},
   {...receipt(crypto.randomUUID(),owner),email:'another@example.test'},
   {...receipt(crypto.randomUUID(),owner),retention_until:'2000-01-01T00:00:00Z'});
 assert.equal((await h.post({action:'training_account_history'})).status,401);
 const h1=await h.post({action:'training_account_history',email:'another@example.test'},verified);
 assert.equal(h1.status,200);assert.equal(h1.email,testEmail);assert.equal(h1.registrations.length,2);
 assert.deepEqual(h1.registrations.map(r=>r.controller),['OSVC','DRUZINA']);
 assert.deepEqual(h1.registrations.map(r=>Boolean(r.attendedAt)),[true,false]);
 assert.deepEqual(Object.keys(h1.registrations[0]).sort(),['attendedAt','beginsAt','controller','eventId','payment','reference','rsvp','title'].sort());
 const h2=await h.post({action:'training_account_history',email:testEmail},anyone);
 assert.equal(h2.registrations.length,0);
});
test('legacy records are not auto-claimed; matching email plus event, names and original code links exactly once',async()=>{
 const h=await harness();
 h.rows.imperion_rsvp_submissions.push({...receipt(legacy,null),payment_status_token_hash:await h.hash(token)});
 const claim={...payload,action:'training_account_claim',code:token};
 assert.equal((await h.post({action:'training_account_history'},verified)).registrations.length,0);
 assert.equal((await h.post(claim,anyone)).status,400);
 assert.equal((await h.post({...claim,code:'b'.repeat(43)},verified)).status,400);
 assert.equal((await h.post(claim,verified)).status,200);
 assert.equal((await h.post(claim,verified)).status,400);
 const rows=(await h.post({action:'training_account_history'},verified)).registrations;
 assert.equal(rows[0].reference,legacy);
 assert.equal(rows[0].payment,'PROOF_RECEIVED');
});
test('fixed callback and reversible rollout are not configurable through browser request',async()=>{
 const h=await harness();
 assert.equal((await h.post({action:'training_account_link',email:testEmail,redirectTo:'https://example.com/'})).status,200);
 assert.equal(h.sent[0].options.emailRedirectTo,origin+'/alchareshneu/druzina/ucet/');
 const get=await h.serve(new Request(origin+'/fixture'));
 assert.equal((await get.json()).trainingAccountRequired,true);
 const off=await harness(false);
 assert.equal((await off.post({action:'training_account_link',email:testEmail})).status,503);
 assert.equal((await off.post({...payload,eventId:free})).status,200);
 assert.equal(off.rows.imperion_rsvp_submissions[0].member_user_id,undefined);
});
test('frontend localizations use one canonical protected form; staged SQL is additive and server-only',()=>{
 for(const page of ['register/index.html','register/en/index.html','register/ru/index.html','register/uk/index.html']){
  const html=fs.readFileSync(page,'utf8');
  assert.match(html,/member-account\.js/);
  assert.match(html,/account\?\.blocked\(\[currentEvent\]/);
  assert.match(html,/configure\(payload\.trainingAccountRequired/);
  new Function(html.match(/<script>\s*('use strict';[\s\S]*?)\s*<\/script>/)[1]);
 }
 const sql=fs.readFileSync('supabase/migrations/20261206083000_druzina_member_account.sql','utf8');
 assert.match(sql,/REFERENCES auth\.users\(id\) ON DELETE SET NULL/);
 assert.match(sql,/REVOKE ALL ON public\.imperion_rsvp_submissions FROM PUBLIC, anon, authenticated/);
 assert.match(sql,/TRAINING|training_account_required/);
 assert.match(sql,/payment_pdf_required/);
 assert.match(sql,/TO service_role/);
 assert.doesNotMatch(sql,/UPDATE public\.imperion_rsvp_submissions|TRUNCATE|DROP TABLE/i);
});
