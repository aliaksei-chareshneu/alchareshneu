'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {stripTypeScriptTypes}=require('node:module');
const vm=require('node:vm');

const source=fs.readFileSync('supabase/functions/imperion-register/index.ts','utf8');
const candidate=source.replace(/^import .+;$/gm,'');
const baseline=source
  .replace(/\/\/ The public catalogue must not serialize the exact regular HEMA meeting point\.[\s\S]*?(?=Deno\.serve)/,'')
  .replace('...publicHemaMeetingFields(e),','')
  .replace(/^import .+;$/gm,'');
const publicNotice='Místo srazu sdělíme po potvrzení registrace.';
const numericMarker=String.fromCharCode(49,53,55,47,52,52);
const streetMarker=['Duk','elsk','á'].join('');
const event={
 event_id:'PUB-HEMA-20991207',title:'Družina training',community:'Družina Moravy',
 category:'HEMA Training',data_controller:'Družina Moravy, z. s.',price_czk:240,
 begins_at:'2099-12-07T17:00:00Z',ends_at:'2099-12-07T19:00:00Z',
 price_verified:true,end_time_verified:true,source_active:true,is_open:true,
 registration_mode:'FORM',training_price_scheme:'INDIVIDUAL',
 training_quote_locked_at:'2099-12-01T10:00:00Z',training_operational_go_at:'2099-12-01T10:00:00Z',
 training_payment_open:true,training_payment_recipient:'TEST PRIVATE RECIPIENT',
 training_payment_account:'TEST PRIVATE ACCOUNT',osvc_payment_open:false,
 osvc_payment_recipient:'TEST PRIVATE SOLE TRADER',osvc_payment_account:'TEST PRIVATE OSVC ACCOUNT',
 venue:streetMarker,public_note:'Organiser note: '+numericMarker,
};
function handler(source, rows, calls){
 const query={
  select(cols){calls.push(['select',cols]);return this;},
  eq(...args){calls.push(['eq',...args]);return this;},
  gt(){return this;}, order(){return this;}, async limit(){return {data:rows,error:null};},
 };
 let callback;
 const globals={Request,Response,TextEncoder,createClient:()=>({from(name){calls.push(['from',name]);return query;}}),
  Deno:{env:{get:()=> 'synthetic-only'},serve:fn=>{callback=fn;}}};
 vm.runInNewContext(stripTypeScriptTypes(source),globals,{timeout:1000});
 return callback;
}
async function request(source, rows, calls=[]){
 const response=await handler(source,rows,calls)(new Request('https://rsvp.test/'));
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'no-store, max-age=0');
 return response.json();
}
test('real anonymous GET redacts both fields but does not mutate organizer events', async()=>{
 const rows=Object.freeze([
  Object.freeze({...event}),
  Object.freeze({...event,event_id:'PUB-HEMA-20991209',registration_mode:'PLANNED',is_open:false,public_note:'HOLD: termín není potvrzen'}),
  Object.freeze({...event,event_id:'PUB-HEMA-20991210',public_note:'Organiser note: '+streetMarker}),
  Object.freeze({...event,event_id:'PUB-HEMA-20991211',public_note:numericMarker.replace('/','%2F')}),
 ]);
 const calls=[];
 const res=await request(candidate,rows,calls);
 assert.deepEqual(res.events.map(x=>x.venue),rows.map(()=>publicNotice));
 assert.deepEqual(res.events.map(x=>x.public_note),[publicNotice,rows[1].public_note,publicNotice,publicNotice]);
 assert.equal(res.events[1].registration_mode,'PLANNED');
 assert.equal(res.events[1].is_open,false);
 assert.equal(rows[0].venue,streetMarker);
 assert.equal(rows[0].public_note,'Organiser note: '+numericMarker);
 assert.deepEqual(calls.map(x=>x[0]),['from','select','eq','eq']);
});
test('real GET preserves quote and send/payment gates for both sellers; never exposes bank details', async()=>{
 const rows=[event,{...event,event_id:'PUB-HEMA-20991212',data_controller:'Aliaksei Chareshneu (OSVČ)',
 osvc_payment_open:true,osvc_quote_locked_at:'2099-12-01T10:00:00Z',osvc_operational_go_at:'2099-12-01T10:00:00Z'}];
 const old=await request(baseline,rows);
 const res=await request(candidate,rows);
 assert.equal(res.bookingConfirmed,false);
 assert.equal(res.version,old.version);
 assert.ok(res.events[0].trainingPayment);
 assert.equal(res.events[1].trainingPayment?.kind,'OSVC_EVENT');
 assert.equal(res.events[1].trainingPayment?.proofRequired,true);
 assert.equal(res.events[1].trainingPayment?.sessionPaymentOpen,false);
 for(let i=0;i<rows.length;i++){
  const {venue,public_note,...rest}=res.events[i];
  const {venue:_oldVenue,public_note:_oldNote,...oldRest}=old.events[i];
  assert.deepEqual(rest,oldRest);
  for(const key of ['training_payment_account','training_payment_recipient','osvc_payment_account','osvc_payment_recipient'])
   assert.equal(Object.hasOwn(rest,key),false);
 }
});
test('unrelated event data and original closure checks are unchanged', async()=>{
 const rows=[
  {...event,event_id:'PUB-HIKE-20991207',community:'BrnoWalkers',category:'Hiking',venue:'Public railway station',public_note:'Bring water'},
  {...event,event_id:'PUB-OREL-20261114'},
 ];
 assert.deepEqual(await request(candidate,rows),await request(baseline,rows));
 const res=await request(candidate,rows);
 assert.deepEqual(res.events.map(x=>x.event_id),[rows[0].event_id]);
});
