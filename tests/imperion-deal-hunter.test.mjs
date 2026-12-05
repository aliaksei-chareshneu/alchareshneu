import test from 'node:test';
import assert from 'node:assert/strict';
import {QUERY_GROUPS, tedRequest, parseTedResponse, normalizeNotice, moneyGate,pragueSlot,deadlineBackfillCandidates} from '../supabase/functions/imperion-deal-hunter/core.mjs';
const example={'publication-number':'760875-2026','notice-title':{ces:['Česko – Vývoj programového vybavení na zakázku – ZAJIŠTĚNÍ SERVISU A ROZVOJE MMS 2026']},'buyer-name':{ces:['ČEPS, a.s.']},'publication-date':'2026-11-03+01:00','classification-cpv':['72230000','72230000'],'notice-type':'cn-standard'};
test('3 stable official Czech tender queries; no key required',()=>{assert.equal(QUERY_GROUPS.length,3);for(const group of QUERY_GROUPS) {const q=tedRequest(group.cpv);assert.match(q.query,/buyer-country=CZE/);assert.equal(q.scope,'ACTIVE');assert.ok(!JSON.stringify(q).includes('api_key'));} assert.throws(()=>tedRequest('99999999'));});
test('parse original-type TED eForms multilingual payload; no invented budget/closing date',()=>{const p=parseTedResponse({notices:[example,example]},'IT',new Date('2026-11-03T15:00:00Z'));assert.equal(p.received,2);assert.equal(p.items.length,1);const n=p.items[0];assert.equal(n.buyer,'ČEPS, a.s.');assert.match(n.source_url,/760875-2026$/);assert.equal(n.deadline_on,null);assert.equal(n.status,'REVIEW_UNCOSTED');assert.equal(n.notice_value_raw,null);});
test('reject hostile IDs, empty titles, stale actual deadline, malformed responses',()=>{assert.equal(normalizeNotice({...example,'publication-number':'../../evil'},'IT'),null);assert.equal(normalizeNotice({...example,'notice-title':'x'},'IT'),null);assert.equal(normalizeNotice({...example,'deadline-receipt-tender-date-lot':['2026-11-01']},'IT',new Date('2026-11-03')),null);assert.throws(()=>parseTedResponse({notices:'invalid'},'IT'));});
test('economic hard gate uses actual owner quote and ALL hours, never TED contract total',()=>{assert.equal(moneyGate(undefined,10,0).gate,'REVIEW_UNCOSTED');assert.deepEqual(moneyGate(6000,4,1000),{gate:'PASS_ESTIMATE',net_czk_per_full_hour:1250});assert.equal(moneyGate(6000,7,1000).gate,'REJECT_UNDER_1000');assert.equal(moneyGate(9000,0).gate,'REVIEW_UNCOSTED');});
test('Prague DST produces exactly two local daily slots on all seven days',()=>{
  for(const [start,h1,h2] of [['2026-11-30',6,12],['2026-07-06',5,11]]){
    for(let d=0;d<7;d++){
      const base=new Date(start+'T00:00:00Z');base.setUTCDate(base.getUTCDate()+d);
      for(const [h,m,expected] of [[h1,20,true],[h2,20,true],[h1,19,false],[h2,21,false],[h1+1,20,false],[h2+1,20,false]]){
        const t=new Date(base);t.setUTCHours(h,m,0,0);
        assert.equal(pragueSlot(t).allowed,expected,t.toISOString());
      }
    }
  }
});

test('TED request includes actual eForms lot submission dates, not generic-only deadline',()=>{
  const q=tedRequest('72000000');
  assert.ok(q.fields.includes('deadline-receipt-tender-date-lot'));
  assert.ok(q.fields.includes('deadline-receipt-request-date-lot'));
  assert.ok(q.fields.includes('deadline'));
});
test('future still-open lot survives older expired lot and is marked only as unverified review',()=>{
  const n=normalizeNotice({...example,'deadline-receipt-tender-date-lot':{
    LOT1:['2026-11-01T12:00:00+01:00'],LOT2:['2026-12-01T12:00:00+01:00']
  }},'IT',new Date('2026-11-03T15:00:00Z'));
  assert.equal(n.deadline_on,'2026-12-01');
  assert.match(n.evidence_classification,/DEADLINE_FIELD=TENDER_LOT/);
  assert.equal(n.status,'REVIEW_UNCOSTED');
});
test('do not convert generic information deadline into verified tender closing date',()=>{
  const n=normalizeNotice({...example,deadline:['2026-12-31']},'IT',new Date('2026-11-03T15:00:00Z'));
  assert.equal(n.deadline_on,null);
  assert.match(n.evidence_classification,/DEADLINE_FIELD=NOT_VERIFIED/);
});
test('reject already expired receipt request; prefer tender deadline when both exist',()=>{
  const at=new Date('2026-11-03T15:00:00Z');
  assert.equal(normalizeNotice({...example,'deadline-receipt-request-date-lot':['2026-11-01']},'IT',at),null);
  const n=normalizeNotice({...example,
    'deadline-receipt-tender-date-lot':['2026-12-05'],
    'deadline-receipt-request-date-lot':['2026-11-20']
  },'IT',at);
  assert.equal(n.deadline_on,'2026-12-05');
  assert.match(n.evidence_classification,/DEADLINE_FIELD=TENDER_LOT/);
});

test('backfill selector is idempotent and never overwrites owner-confirmed dates',()=>{
  const items=[
    {source_key:'TED:00000001-2026',deadline_on:'2026-12-20'},
    {source_key:'TED:00000002-2026',deadline_on:'2026-12-21'},
    {source_key:'TED:00000003-2026',deadline_on:null},
    {source_key:'TED:00000004-2026',deadline_on:'2026-12-25'}
  ];
  const prior=[
    {source_key:'TED:00000001-2026',deadline_on:null,owner_note:'preserve'},
    {source_key:'TED:00000002-2026',deadline_on:'2026-12-30'},
    {source_key:'TED:00000003-2026',deadline_on:null}
  ];
  assert.deepEqual(deadlineBackfillCandidates(items,prior).map(x=>x.source_key),
    ['TED:00000001-2026']);
  assert.deepEqual(deadlineBackfillCandidates(items,[{source_key:'TED:00000001-2026',deadline_on:'2026-12-20'}]),[]);
  assert.throws(()=>deadlineBackfillCandidates({},prior),/INVALID_BACKFILL_INPUT/);
});

import {tedJobs,parseTedJob,fitService,publicRequests,parsePublic,normalizePublic,allowedNext} from '../supabase/functions/imperion-deal-hunter/public-api.mjs';
const date=new Date('2026-12-02T10:00:00Z');
const uk={id:'114257-2026',ocid:'ocds-h6vhtk-test01',date:'2026-12-01T10:00:00Z',tag:['tender'],buyer:{name:'Example University'},tender:{title:'Independent scientific data quality and Python training',status:'active',mainProcurementCategory:'services',tenderPeriod:{endDate:'2026-12-15T12:00:00Z'},value:{amount:45000,currency:'GBP'}}};
const fr={idweb:'26-116563',objet:'Formation en analyse de données et intelligence artificielle',nomacheteur:'Université Exemple',dateparution:'2026-12-01',datelimitereponse:'2026-12-15T12:00:00+00:00',nature_libelle:'Avis de marché',type_marche_facette:['Services']};
test('TED expands from 3 Czech queries to 9 bounded jobs including EU page two',()=>{
 const jobs=tedJobs();
 assert.equal(jobs.length,9);assert.equal(jobs.filter(x=>x.local).length,3);assert.equal(jobs.filter(x=>!x.local&&x.payload.page===2).length,3);
 assert.ok(jobs.filter(x=>!x.local).every(x=>!x.payload.query.includes('buyer-country=CZE')&&x.payload.limit===40));
 assert.ok(jobs.filter(x=>x.local).every(x=>x.payload.limit===20));
});
test('European TED actual subject matters; no generic translated category inflation',()=>{
 const job=tedJobs().find(x=>!x.local&&x.group==='IT');
 const tender={...example,'deadline-receipt-tender-date-lot':['2026-12-15']};
 const body={notices:[{...tender,'notice-title':{ces:'Francie – IT služby – Dodávka serverů'}},{...tender,'publication-number':'760876-2026','notice-title':{eng:'France – IT services – Scientific data analysis and Python training'}}]};
 const result=parseTedJob(body,job,date);assert.equal(result.received,2);assert.equal(result.items.length,1);assert.equal(result.items[0].source_key,'TED:760876-2026');
 assert.equal(fitService('Computer equipment'),0);assert.equal(fitService('Microsoft licenses'),0);assert.equal(fitService('Analyse de données'),75);
 assert.throws(()=>parseTedJob({timedOut:true,notices:[]},job,date));
});
test('fixed source URLs and bounded query dates; safe FTS cursor only',()=>{
 const req=publicRequests(date);assert.equal(req.length,3);assert.match(req[2].url,/boamp-datadila\.opendatasoft\.com/);
 assert.equal(allowedNext('https://evil.example/api/1.0/ocdsReleasePackages?cursor=a','UK_FTS'),null);
 assert.equal(allowedNext('https://www.find-tender.service.gov.uk/Notice/123','UK_FTS'),null);
 assert.equal(allowedNext('https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages?cursor=a','UK_CF'),null);
 assert.ok(allowedNext('https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages?cursor=a','UK_FTS'));
});
test('national notices use existing WEB_PUBLIC staging, no budget inference or auto-qualification',async()=>{
 const x=await normalizePublic('UK_FTS',uk,date);
 assert.match(x.source_key,/^WEB:[a-f0-9]{64}$/);assert.equal(x.source,'WEB_PUBLIC');assert.equal(x.publication_number,null);
 assert.equal(x.status,'REVIEW_UNCOSTED');assert.equal(x.deadline_on,'2026-12-15');assert.equal(x.notice_value_raw,'45000');
 assert.equal(x.notice_currency,'GBP');assert.equal(x.owner_quote_czk,undefined);assert.equal(x.web_source_host,'www.find-tender.service.gov.uk');
 assert.equal(x.source_url,'https://www.find-tender.service.gov.uk/Notice/114257-2026');
 assert.match(x.web_research.attribution,/Open Government Licence/);assert.match(x.evidence_classification,/UNVERIFIED/);
 assert.equal((await parsePublic({releases:[uk,uk]},'UK_FTS',date)).items.length,1);
});
test('Contracts Finder amendment versions deduplicate at original official notice ID',async()=>{
 const id='3a7e224e-6913-40a9-9652-244e216b5f4f';
 const p=await parsePublic({releases:[{...uk,id:id+'-100'},{...uk,id:id+'-101',tag:['tenderAmendment']}]},'UK_CF',date);
 assert.equal(p.received,2);assert.equal(p.items.length,1);assert.equal(p.items[0].source_url,'https://www.contractsfinder.service.gov.uk/Notice/'+id);
});
test('BOAMP official record and publisher attribution; reject award, goods, expiry, malformed URL ID',async()=>{
 const x=await normalizePublic('FR_BOAMP',fr,date);assert.equal(x.deadline_on,'2026-12-15');assert.equal(x.web_research.provider,'FR_BOAMP');assert.match(x.web_research.attribution,/DILA/);
 assert.equal(await normalizePublic('FR_BOAMP',{...fr,nature_libelle:'Résultat de marché'},date),null);
 assert.equal(await normalizePublic('FR_BOAMP',{...fr,type_marche_facette:['Fournitures']},date),null);
 assert.equal(await normalizePublic('FR_BOAMP',{...fr,datelimitereponse:'2026-12-02T08:00:00Z'},date),null);
 assert.equal(await normalizePublic('FR_BOAMP',{...fr,idweb:'../../private'},date),null);
});
test('fail closed for wrong stage, missing deadline, personal contact and malformed national response',async()=>{
 assert.equal(await normalizePublic('UK_FTS',{...uk,tag:['award']},date),null);
 assert.equal(await normalizePublic('UK_FTS',{...uk,buyer:{name:'person@example.org'}},date),null);
 assert.equal(await normalizePublic('UK_FTS',{...uk,tender:{...uk.tender,tenderPeriod:{}}},date),null);
 assert.equal(await normalizePublic('UK_FTS',{...uk,tender:{...uk.tender,mainProcurementCategory:'goods'}},date),null);
 await assert.rejects(parsePublic({releases:'invalid'},'UK_FTS',date));
});
