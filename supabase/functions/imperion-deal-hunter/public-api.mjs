/** Public-only procurement adapters. No contact extraction, bidding, email, payments or PII transfer.
 * National sources reuse the existing private WEB_PUBLIC staging schema, not a second registry.
 */
import {QUERY_GROUPS,tedRequest,parseTedResponse,dateOrNull,shortText} from './core.mjs';
export const NATIONAL_SOURCES=Object.freeze(['UK_FTS','UK_CF','FR_BOAMP']);
const HOSTS={UK_FTS:'www.find-tender.service.gov.uk',UK_CF:'www.contractsfinder.service.gov.uk',FR_BOAMP:'www.boamp.fr'};
const API_FTS='https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages';
const API_CF='https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search';
const API_FR='https://boamp-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/boamp/records';
const DAY=86400000;
export function fold(s){return String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();}
export function fitService(title){
 const t=fold(String(title||'').split(' – ').at(-1));
 // Specific expert services beat broad procurement labels. Never treat a generic CPV or
 // the translated TED classification prefix as proof of the actual requested work.
 const direct=/\b(ai|ki|llm|python|bioinformatic\w*|bioinformatik\w*|bioinformat\w*|biostatistic\w*|biostatistik\w*|genomic\w*|genomik\w*)\b|artificial intelligence|intelligence artificielle|kunstliche intelligenz|umela inteligenc|strojove uceni|machine learning|data (analysis|analytics|quality|validation|science|management)|dataanalyse|datenanaly|datenqualitat|analyz[ay] dat|datov[aey] (analy|kvalit)|analyse de donnees|qualite des donnees|reproducib|scientific (evaluation|review|computing|consult)|wissenschaftliche (beratung|evaluation)|evaluation scientifique|kontrola kvality dat|automatizac|automatisation|workflow automation|process automation|automatierung/;
 const adjacent=/\b(training|trainer|tutoring|teaching|workshop|interpretation|interpreting|translation|language course|education|curriculum|research consultancy|evaluation|software development|consulting|consultancy|formation|formations|traduction|interpretariat|schulung|weiterbildung|sprachkurs|ubersetzung|vyuka|skoleni|kurz|preklad|tlumoceni|vzdelavani|vyzkum|analytick[ae])\b/;
 const goods=/\b(hardware|servers?|switches|routers?|laptops?|computers?|licenses?|licences?|licen[cs][ei]|lizenz\w*|equipment|equipement|materiel|servery?|notebook\w*|construction|construction\w*|renovation|refurbishment|asbestos|furniture|cleaning|heating|vehicle|vehicles|ground[s]? maintenance|radioprotection|plumbing)\b|dodavka (techniky|zarizeni)|nakup (techniky|licenci)|fourniture de|achat de|lieferung von|grounds maintenance/;
 if(goods.test(t))return 0;
 return direct.test(t)?75:adjacent.test(t)?48:0;
}
export function tedJobs(){
 return QUERY_GROUPS.flatMap(group=>[
  {id:group.id+'_CZ',group:group.id,payload:tedRequest(group.cpv),local:true},
  ...[1,2].map(page=>{const payload=tedRequest(group.cpv);return {id:group.id+'_EU_'+page,group:group.id,local:false,payload:{...payload,query:payload.query.replace('buyer-country=CZE AND ',''),page,limit:40}};})
 ]);
}
export function parseTedJob(body,job,now=new Date()){
 if(body?.timedOut===true)throw Error('TED_SEARCH_TIMED_OUT');
 const p=parseTedResponse(body,job.group,now);
 // Keep the former Czech source recall except obvious physical procurement; new EU pages
 // require an actual service term in the subject, not merely a translated CPV heading.
 const filtered=p.items.flatMap(x=>{
  const score=fitService(x.title);
  if(!job.local&&!score)return [];
  if(!job.local)return [{...x,fit_score:score}];
  return [x];
 });
 return {received:p.received,items:filtered,total:typeof body.totalNoticeCount==='number'?body.totalNoticeCount:null};
}
function urlWith(base,params){const url=new URL(base);for(const [k,v] of Object.entries(params))url.searchParams.set(k,String(v));return url.href;}
export function publicRequests(now=new Date()){
 const since=new Date(now.getTime()-7*DAY).toISOString();
 const date=since.slice(0,10);
 return [
  {id:'UK_FTS',url:urlWith(API_FTS,{updatedFrom:since,limit:35,stages:'tender'})},
  {id:'UK_CF',url:urlWith(API_CF,{publishedFrom:date,stages:'tender',size:100,page:1})},
  {id:'FR_BOAMP',url:urlWith(API_FR,{limit:50,order_by:'dateparution DESC',where:"dateparution >= date'"+date+"' AND (search(objet,\"formation\") OR search(objet,\"intelligence artificielle\") OR search(objet,\"analyse de données\") OR search(objet,\"bioinformatique\") OR search(objet,\"traduction\"))"})}
 ];
}
export function allowedNext(raw,id){
 if(id!=='UK_FTS'||typeof raw!=='string'||raw.length>2000)return null;
 try{const u=new URL(raw);return u.protocol==='https:'&&u.hostname===HOSTS.UK_FTS&&u.pathname==='/api/1.0/ocdsReleasePackages'&&!u.username&&!u.password&&!u.port&&!u.hash?u.href:null;}catch{return null;}
}
const sha=async(s)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const noContact=s=>typeof s==='string'&&!/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(s);
function openDeadline(raw,now){
 const date=dateOrNull(raw);
 if(!date)return null;
 if(raw.includes('T')){const t=Date.parse(raw);return Number.isFinite(t)&&t>now.getTime()?date:null;}
 // Date-only submissions have unknown time; exclude earlier dates but retain same-day for manual verification.
 return date>=now.toISOString().slice(0,10)?date:null;
}
function noticeUrl(id,r){
 if(id==='UK_FTS'&&/^\d{6,8}-20\d\d$/.test(String(r.id||'')))return 'https://'+HOSTS[id]+'/Notice/'+r.id;
 if(id==='UK_CF'){
  const m=String(r.id||'').match(/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})(?:-\d+)?$/i);
  if(m)return 'https://'+HOSTS[id]+'/Notice/'+m[1].toLowerCase();
 }
 if(id==='FR_BOAMP'&&/^\d{2}-\d{5,8}$/.test(String(r.idweb||'')))return 'https://'+HOSTS[id]+'/pages/avis/?q=idweb:'+r.idweb;
 return null;
}
export async function normalizePublic(id,r,now=new Date()){
 if(!NATIONAL_SOURCES.includes(id)||!r||typeof r!=='object'||Array.isArray(r))return null;
 const fr=id==='FR_BOAMP',t=r.tender||{};
 if(fr){
  if(!fold(r.nature_libelle).includes('avis de marche'))return null;
  if(!Array.isArray(r.type_marche_facette)||!r.type_marche_facette.some(x=>fold(x)==='services'))return null;
 }else{
  if(t.status!=='active'||!Array.isArray(r.tag)||!r.tag.some(x=>['tender','tenderAmendment','tenderUpdate'].includes(x)))return null;
  if(t.mainProcurementCategory!=='services')return null;
 }
 const title=shortText(fr?r.objet:t.title,320),buyer=shortText(fr?r.nomacheteur:r.buyer?.name,200);
 if(title.length<12||buyer.length<3||!noContact(title)||!noContact(buyer))return null;
 const fit=fitService(title);if(!fit)return null;
 const rawDeadline=fr?r.datelimitereponse:t.tenderPeriod?.endDate,deadline=openDeadline(rawDeadline,now);
 if(!deadline)return null;
 const published=dateOrNull(fr?r.dateparution:r.date);
 const url=noticeUrl(id,r);if(!published||!url)return null;
 const rawId=fr?r.idweb:r.id;
 const excerpt=('Official public procurement: '+title+'; buyer: '+buyer+'; published: '+published+'; submission deadline: '+deadline+'.').slice(0,700);
 const value=typeof t.value?.amount==='number'&&Number.isFinite(t.value.amount)&&t.value.amount>=0?String(t.value.amount):null;
 const currency=value&&/^[A-Z]{3}$/.test(String(t.value?.currency||''))?t.value.currency:null;
 const cpv=fr?[]:[...new Set((Array.isArray(t.items)?t.items:[]).slice(0,100).flatMap(x=>[x?.classification,...(Array.isArray(x?.additionalClassifications)?x.additionalClassifications:[])])
 .filter(x=>x?.scheme==='CPV'&&/^\d{8}$/.test(String(x.id||''))).map(x=>x.id))].slice(0,12);
 return {source_key:'WEB:'+await sha(url),source:'WEB_PUBLIC',publication_number:null,source_url:url,title,buyer,cpv_codes:cpv,published_on:published,deadline_on:deadline,notice_value_raw:currency?value:null,notice_currency:currency,fit_score:fit,legal_entity:'OSVC',status:'REVIEW_UNCOSTED',evidence_classification:'OFFICIAL_NATIONAL_API; '+id+'; ACTIVE_NOTICE_DEADLINE_FROM_SOURCE; ELIGIBILITY_SCOPE_BUDGET_AND_OWNER_RATE_UNVERIFIED',web_excerpt:excerpt,web_source_host:HOSTS[id],web_research:{kind:'PUBLIC_PROCUREMENT',provider:id,provider_id:shortText(rawId,100),process_id:shortText(r.ocid,100)||null,publication_date:published,deadline_raw:shortText(rawDeadline,80),attribution:fr?'DILA / BOAMP; dataset boamp; '+published:'UK Crown copyright / Open Government Licence; official OCDS source',api_url:fr?API_FR:id==='UK_FTS'?API_FTS:API_CF,public_source:true,evidence_verified:true,checked_at:now.toISOString()},last_seen_at:now.toISOString()};
}
export async function parsePublic(body,id,now=new Date()){
 const rows=id==='FR_BOAMP'?body?.results:body?.releases;
 if(!NATIONAL_SOURCES.includes(id)||!Array.isArray(rows)||rows.length>300)throw Error('BAD_PUBLIC_API_RESPONSE');
 const result=new Map();
 for(const r of rows){const item=await normalizePublic(id,r,now);if(item&&!result.has(item.source_key))result.set(item.source_key,item);}
 return {received:rows.length,items:[...result.values()],next:allowedNext(body?.links?.next,id)};
}
