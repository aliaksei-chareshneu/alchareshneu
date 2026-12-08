import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {createClient} from 'npm:@supabase/supabase-js@2.112.3';
import {pragueSlot,deadlineBackfillCandidates} from './core.mjs';
import {tedJobs,parseTedJob,publicRequests,parsePublic} from './public-api.mjs';

/** Same private collector and Vault authentication as v3. Public procurement only.
 * No contact harvesting, CRM direct write, submission, external message or payment.
 * No new schema/grants. TED and official national API runs have separate receipts.
 */
const S_URL=Deno.env.get('SUPABASE_URL')||'';
const S_KEY=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const HEADERS={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'};
const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:HEADERS});
async function fetchJSON(url,options={},timeoutMs=14000){
 const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),timeoutMs);
 try{
  const response=await fetch(url,{...options,signal:abort.signal,redirect:'error'});
  if(!response.ok||response.redirected)throw Error('HTTP_'+response.status);
  const bytes=await response.arrayBuffer();
  if(bytes.byteLength>2200000)throw Error('RESPONSE_OVERSIZE');
  return JSON.parse(new TextDecoder().decode(bytes));
 }finally{clearTimeout(timeout);}
}
async function searchTed(job,now){
 const body=await fetchJSON('https://api.ted.europa.eu/v3/notices/search',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(job.payload)});
 return parseTedJob(body,job,now);
}
async function searchNational(job,now){
 const headers={Accept:'application/json'};
 const first=await parsePublic(await fetchJSON(job.url,{headers}),job.id,now);
 if(!first.next)return {...first,warning:null};
 // Only one bounded additional official cursor page in initial rollout.
 try{
  const more=await parsePublic(await fetchJSON(first.next,{headers},11000),job.id,now);
  return {received:first.received+more.received,items:[...first.items,...more.items],warning:null};
 }catch{return {...first,warning:'SECOND_PAGE_UNAVAILABLE'};}
}
async function collect(api,source,slot,mode,jobs,reader,now){
 const started=await api.from('imperion_deal_hunter_runs').insert({run_slot:slot,source,status:'RUNNING',mode}).select('id').single();
 if(started.error){
  if(started.error.code==='23505')return {source,status:'ALREADY_RAN',slot};
  return {source,status:'PERSISTENCE_FAILED',errors:['RUN_RECEIPT_UNAVAILABLE']};
 }
 const runId=started.data.id;
 // Bounded sources; no AI calls. Sources are isolated; retain good pages if another fails.
 const fetched=await Promise.allSettled(jobs.map(x=>reader(x,now)));
 const errors=[],all=new Map();let received=0,sourcesOk=0;
 fetched.forEach((result,i)=>{
  if(result.status==='rejected'){
   const message=String(result.reason?.message||'');
   const code=/^(HTTP_\d{3}|RESPONSE_OVERSIZE|BAD_PUBLIC_API_RESPONSE|TED_SEARCH_TIMED_OUT)$/.test(message)?message:'SOURCE_UNAVAILABLE';
   errors.push(jobs[i].id+':'+code);return;
  }
  sourcesOk++;received+=result.value.received;
  if(result.value.warning)errors.push(jobs[i].id+':'+result.value.warning);
  for(const item of result.value.items){
   const prev=all.get(item.source_key);
   if(!prev||prev.fit_score<item.fit_score)all.set(item.source_key,item);
  }
 });
 const items=[...all.values()];
 let inserted=0,persisted=0,deadlineBackfilled=0;
 let status=sourcesOk===0?'SOURCE_FAILED':errors.length?'SOURCE_PARTIAL':'SOURCE_OK';
 try{
  // Chunk PostgREST key lookups and writes, preserving all previously reviewed columns.
  for(let offset=0;offset<items.length;offset+=25){
   const chunk=items.slice(offset,offset+25),keys=chunk.map(x=>x.source_key);
   const existing=await api.from('imperion_deal_hunter_candidates').select('source_key,deadline_on').in('source_key',keys);
   if(existing.error)throw Error('CANDIDATE_READ_FAILED');
   const known=new Map((existing.data||[]).map(x=>[x.source_key,x]));
   const fresh=chunk.filter(x=>!known.has(x.source_key));
   if(fresh.length){
    const result=await api.from('imperion_deal_hunter_candidates').upsert(fresh,{onConflict:'source_key',ignoreDuplicates:true}).select('source_key');
    if(result.error)throw Error('CANDIDATE_INSERT_FAILED');
    inserted+=result.data?.length||0;
   }
   if(source==='TED_OFFICIAL'){
    for(const item of deadlineBackfillCandidates(chunk,existing.data||[])){
     const result=await api.from('imperion_deal_hunter_candidates').update({deadline_on:item.deadline_on}).eq('source_key',item.source_key).is('deadline_on',null).select('source_key');
     if(result.error)throw Error('DEADLINE_BACKFILL_FAILED');
     deadlineBackfilled+=result.data?.length||0;
    }
   }
   const read=await api.from('imperion_deal_hunter_candidates').select('source_key,deadline_on').in('source_key',keys);
   if(read.error||(read.data||[]).length!==keys.length)throw Error('PERSISTED_READBACK_FAILED');
   if(source==='TED_OFFICIAL'){
    const byKey=new Map(read.data.map(x=>[x.source_key,x]));
    if(chunk.some(x=>x.deadline_on&&!byKey.get(x.source_key)?.deadline_on))throw Error('DEADLINE_READBACK_FAILED');
   }
   persisted+=read.data.length;
  }
 }catch(e){status='PERSISTENCE_FAILED';errors.push(String(e.message||'DB_FAILED').slice(0,60));}
 const report=items.slice().sort((a,b)=>b.fit_score-a.fit_score).slice(0,12).map(x=>({source_key:x.source_key,title:x.title,buyer:x.buyer,url:x.source_url,fit_score:x.fit_score,economics:'REVIEW_UNCOSTED'}));
 const finished=await api.from('imperion_deal_hunter_runs').update({finished_at:new Date().toISOString(),status,received,screened:items.length,inserted,persisted,source_successes:sourcesOk,source_errors:errors,report}).eq('id',runId).select('id,status,received,screened,inserted,persisted').single();
 if(finished.error)return {source,status:'PERSISTENCE_FAILED',run_id:runId,errors:['RUN_RECEIPT_WRITEBACK_FAILED']};
 return {source,run_id:runId,status:finished.data.status,received:finished.data.received,screened:finished.data.screened,inserted:finished.data.inserted,persisted:finished.data.persisted,deadline_backfilled:deadlineBackfilled,sources_ok:sourcesOk,errors,owner_report:report};
}
Deno.serve(async(req)=>{
 if(req.method!=='POST')return reply({ok:false,error:'method_not_allowed'},405);
 if(!S_URL||!S_KEY)return reply({ok:false,error:'backend_unavailable'},503);
 const token=req.headers.get('x-deal-hunter-token')||'';
 if(!/^[a-f0-9]{64}$/i.test(token))return reply({ok:false,error:'unauthorized'},401);
 const api=createClient(S_URL,S_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 const auth=await api.rpc('imperion_deal_hunter_verify_token',{p_token:token});
 if(auth.error||auth.data!==true)return reply({ok:false,error:'forbidden'},403);
 const request=await req.json().catch(()=>({}));
 if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).some(k=>!['mode'].includes(k)))return reply({ok:false,error:'unknown_request_fields'},400);
 // Retain original mode contract and allow the explicitly documented cron mode.
 const mode=request.mode==='manual'?'manual':request.mode===undefined||request.mode==='cron'?'cron':null;
 if(!mode)return reply({ok:false,error:'invalid_mode'},400);
 const now=new Date(),slot=pragueSlot(now);
 if(mode==='cron'&&!slot.allowed)return reply({ok:true,status:'SKIPPED_OUTSIDE_PRAGUE_SLOTS',slot:slot.id,external_messages:0,charges:0});
 const runSlot=mode==='manual'?'MANUAL:'+now.toISOString()+':'+crypto.randomUUID():slot.id;
 const results=await Promise.allSettled([
  collect(api,'TED_OFFICIAL',runSlot,mode,tedJobs(),searchTed,now),
  collect(api,'WEB_PUBLIC','WEB:'+runSlot,mode,publicRequests(now),searchNational,now)
 ]);
 const runs=results.map((r,i)=>r.status==='fulfilled'?r.value:{source:i===0?'TED_OFFICIAL':'WEB_PUBLIC',status:'PERSISTENCE_FAILED',errors:['COLLECTOR_FAILED']});
 const ted=runs[0],ok=runs.every(r=>['SOURCE_OK','ALREADY_RAN'].includes(r.status));
 return reply({...ted,ok,version:'multisource-v1',runs,crm_sync:'OWNER_REVIEW',external_messages:0,submissions:0,charges:0,owner_approval_required:true},ok?200:207);
});
