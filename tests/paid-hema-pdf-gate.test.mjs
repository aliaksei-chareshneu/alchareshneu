import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handleCart} from '../supabase/functions/imperion-register/cart.mjs';
import {validatePaymentPdfStructure,inspectPaymentPdf} from '../supabase/functions/imperion-register/payment-pdf-review.mjs';

const ID='12345678-1234-4234-8234-123456789abc';
const CODE='A'.repeat(43);
const base={action:'cart_submit',eventIds:['HEMA-QA'],firstName:'Synthetic',lastName:'Test',
 email:'fixture@example.test',phone:'+420123456789',ageGroup:'adult',rsvp:'YES',safety:true,language:'en'};
const req={headers:new Headers({origin:'https://aliaksei-chareshneu.github.io'})};
const fixture=()=>new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<< /Type /Page >>\nendobj\n% SYNTHETIC TEST ONLY - NOT A BANK RECEIPT\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');
const cart={id:ID,controller:'Aliaksei Chareshneu (OSVČ)',payment_evidence_status:'NOT_REQUIRED',
 quote_total_czk:240,quote_iban:'CZ0000000000000000000000',quote_recipient:'TEST ONLY',
 quote_lines:[{}],payment_variable_symbol:'1234567890',retention_until:'2030-01-01T00:00:00Z'};
function deps({rowStatus='PAYMENT_DRAFT',duplicate=false,storageError=false,recordError=false}={}){
 const writes=[];
 const api={
  rpc:async(name,body)=>{
   writes.push(name);
   if(name==='imperion_rsvp_cart_create')return {data:{cartId:ID,controller:cart.controller,
    references:[{eventId:'HEMA-QA',reference:ID,registrationStatus:rowStatus}]}};
   if(name==='imperion_rsvp_cart_record_proof')return {data:!recordError};
   throw Error(name);
  },
  from:()=>({select:()=>{const chain={
   eq:()=>chain,gt:()=>chain,maybeSingle:async()=>({data:cart,error:null}),
   limit:async()=>({data:duplicate?[{id:'existing'}]:[],error:null})};return chain;}}),
  storage:{from:()=>({
   upload:async()=>{writes.push('storage_upload');return {error:storageError?{}:null};},
   remove:async()=>{writes.push('storage_remove');return {error:null};}
  })}
 };
 return {writes,d:{api,reply:(body,status)=>({body,status}),safeName:x=>x,safeEmail:x=>x,safePhone:x=>x,
 safeEnum:(x,values)=>{if(!values.includes(x))throw Error('enum');return x;},
 campaignCode:()=>null,discoveryCode:()=>null,allow:async()=>true,tokenHash:async()=> 'a'.repeat(64),
 generateResumeToken:()=>CODE,generateVariableSymbol:()=> '1234567890',
 pdfInfo:async file=>{validatePaymentPdfStructure(file);return {bytes:file,hash:'b'.repeat(64)};},
 inspectPaymentPdf,OSVC_PROOF_BUCKET:'private',EVENT_COLS:'*'}};
}
const proofBody={...base,action:'cart_proof',cartId:ID,cartToken:CODE,quotedTotalCzk:240};
test('paid event without PDF is explicitly a draft, not a registration or booking',async()=>{
 const {d,writes}=deps();const x=await handleCart(base,null,req,d);
 assert.equal(x.status,200);assert.equal(x.body.status,'PAYMENT_DRAFT');
 assert.equal(x.body.registrationCompleted,false);assert.equal(x.body.proofRequired,true);
 assert.equal(x.body.confirmed,false);assert.equal(x.body.bankVerified,false);
 assert.deepEqual(writes,['imperion_rsvp_cart_create']);
});
test('free event registrations remain unchanged',async()=>{
 const {d}=deps({rowStatus:'RECEIVED_UNCONFIRMED'});const x=await handleCart(base,null,req,d);
 assert.equal(x.body.status,'RECEIVED_UNCONFIRMED');assert.equal(x.body.registrationCompleted,true);
});
test('direct final cart request without PDF does not write or promote',async()=>{
 const {d,writes}=deps();const x=await handleCart(proofBody,null,req,d);
 assert.equal(x.status,409);assert.deepEqual(writes,[]);
});
test('synthetic valid PDF is stored before atomic registration completion, never bank verified',async()=>{
 const {d,writes}=deps();const x=await handleCart(proofBody,fixture(),req,d);
 assert.equal(x.status,200);assert.equal(x.body.registrationCompleted,true);
 assert.equal(x.body.paymentEvidenceStatus,'PROOF_RECEIVED');assert.equal(x.body.bankVerified,false);
 assert.equal(x.body.confirmed,false);assert.deepEqual(writes,['storage_upload','imperion_rsvp_cart_record_proof']);
});
test('malformed, truncated and active PDF rejected before storage',async()=>{
 for(const bad of [new Uint8Array(150),fixture().slice(0,-8),
  new TextEncoder().encode(new TextDecoder().decode(fixture()).replace('/Type /Page','/OpenAction 1 0 R'))]){
  const {d,writes}=deps();const x=await handleCart(proofBody,bad,req,d);
  assert.equal(x.status,400);assert.deepEqual(writes,[]);
 }
});
test('same receipt hash cannot be reused',async()=>{
 const {d,writes}=deps({duplicate:true});const x=await handleCart(proofBody,fixture(),req,d);
 assert.equal(x.status,409);assert.equal(x.body.error,'duplicate_payment_pdf');assert.deepEqual(writes,[]);
});
test('failed storage does not create final registration',async()=>{
 const {d,writes}=deps({storageError:true});const x=await handleCart(proofBody,fixture(),req,d);
 assert.equal(x.status,503);assert.deepEqual(writes,['storage_upload']);
});
test('failed database update removes the orphan storage object',async()=>{
 const {d,writes}=deps({recordError:true});const x=await handleCart(proofBody,fixture(),req,d);
 assert.equal(x.status,503);assert.deepEqual(writes,['storage_upload','imperion_rsvp_cart_record_proof','storage_remove']);
});
test('server and both CRM protocols keep drafts outside final registration',()=>{
 const edge=readFileSync('supabase/functions/imperion-register/index.ts','utf8');
 const bridge=readFileSync('supabase/functions/imperion-intake-bridge/index.ts','utf8');
 assert.ok(edge.includes("status:paidEventDraft?'PAYMENT_DRAFT':'RECEIVED_UNCONFIRMED'"));
 assert.ok(edge.includes("status:'PAYMENT_DRAFT',registrationCompleted:false"));
 assert.ok(edge.includes('validatePaymentPdfStructure(bytes)'));
 assert.ok(edge.includes("if(!writeError&&v.future&&!paidEventDraft)"));
 assert.equal((bridge.match(/\.neq\("status","PAYMENT_DRAFT"\)/g)||[]).length,2);
 for(const p of ['register/index.html','register/en/index.html','register/ru/index.html','register/uk/index.html']){
  const src=readFileSync(p,'utf8');
  assert.ok(src.includes("payload.status==='PAYMENT_DRAFT'"));
  assert.ok(src.includes('if(!draft)receiptContacts'));
 }
});

test('universal policy checks trusted price and manual-only events, not HEMA naming',()=>{
 const edge=readFileSync('supabase/functions/imperion-register/index.ts','utf8');
 const sql=readFileSync('ops/paid-hema-pdf-gate.sql','utf8');
 const ui=readFileSync('register/training-payment.js','utf8');
 assert.ok(edge.includes('const paidEvent=requiresPaymentPdf(event)'));
 assert.ok(edge.includes("const paidEventDraft=!resumeToken && v.rsvp==='YES' && paidEvent"));
 assert.ok(edge.includes('publicTrainingQuote(e)||publicOsVcQuote(e)||manualProofPolicy(e)'));
 assert.ok(edge.includes('paymentProofRequired:requiresPaymentPdf(e)'));
 assert.ok(edge.includes('proofRecipient!==expectedRecipient'));
 assert.ok(sql.includes('SELECT (e.price_czk > 0)'));
 assert.ok(!sql.includes("e.category = 'HEMA Training'"));
 assert.ok(ui.includes('const manual=requiresPdf(event)&&isGoing'));
 assert.ok(ui.includes('if(!requiresPdf(event))throw Error'));
 const portal=readFileSync('RegistrationPortal.gs','utf8');
 const legacy=readFileSync('Code.gs','utf8');
 assert.ok(portal.includes("status:'CANONICAL_FORM_REQUIRED'"));
 assert.ok(legacy.indexOf('if (!legacyEventExplicitlyFree_(ss, eventId))')<legacy.indexOf('sheet.appendRow(newRow)'));
});
