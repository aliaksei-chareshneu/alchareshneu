/**
 * Anonymous public event RSVP endpoint. No Supabase privileged key is sent to
 * the browser. All writes are server-side and RLS denies public DB access.
 * POST is request-for-contact, NOT an approved booking or sports waiver.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.112.3';
import { verifiedBankIban, createTrainingSpd } from './training-qr.mjs';
import { inspectPaymentPdf } from './payment-pdf-review.mjs';
import { handleCart } from './cart.mjs';
import { handleTrainingAccount, isMemberTraining, resolveTrainingAccount, trainingAccountError } from './training-account.mjs';

const ALLOWED_ORIGIN = 'https://aliaksei-chareshneu.github.io';
const SERVICE_URL = Deno.env.get('SUPABASE_URL') || '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const PUBLIC_KEY = Deno.env.get('SUPABASE_ANON_KEY') || '';
// Stage the controller, migration and verified email/password flow before turning this on.
const MEMBER_GATE = Deno.env.get('DRUZINA_ACCOUNTS_REQUIRED_ENABLED') === 'YES';
const MEMBER_PREVIEW = Deno.env.get('DRUZINA_ACCOUNTS_PREVIEW_ENABLED') === 'YES';
const MEMBER_REDIRECT = ALLOWED_ORIGIN + '/alchareshneu/druzina/ucet/';
const createPublicAuth = () => SERVICE_URL && PUBLIC_KEY ? createClient(SERVICE_URL, PUBLIC_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: 'implicit' },
}).auth : null;
async function accountAuthRequest(path:string,method:string,body:object,bearer?:string){
  const headers:Record<string,string>={apikey:PUBLIC_KEY,'Content-Type':'application/json'};
  if(bearer)headers.Authorization='Bearer '+bearer;
  return fetch(SERVICE_URL+'/auth/v1/'+path,{method,headers,body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
}
const controller = new TextEncoder();
const api = SERVICE_URL && SERVICE_KEY ? createClient(SERVICE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
}) : null;

function headers(origin: string | null): Record<string,string> {
  const common: Record<string,string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    'Vary': 'Origin',
  };
  if (origin === ALLOWED_ORIGIN) {
    common['Access-Control-Allow-Origin'] = ALLOWED_ORIGIN;
    common['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    common['Access-Control-Allow-Headers'] = 'content-type, authorization';
    common['Access-Control-Max-Age'] = '600';
  }
  return common;
}
function reply(json: object, status: number, origin: string | null) {
  return new Response(JSON.stringify(json), {status, headers:headers(origin)});
}
function text(v: unknown, max: number): string {
  return String(v ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0,max);
}
function safeName(v: unknown): string {
  const s=text(v,80);
  if (s.length<2 || /^[=+@-]/.test(s)) throw new Error('name');
  return s;
}
function safeEmail(v: unknown): string {
  const s=text(v,254).toLowerCase();
  if (s.length<5 || /^[=+@-]/.test(s) || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) throw new Error('email');
  return s;
}
function safePhone(v: unknown): string {
  const s=text(v,35),d=s.replace(/\D/g,'');
  if (d.length<7 || d.length>15 || !/^\+?[\d\s().-]+$/.test(s)) throw new Error('phone');
  return s;
}
function safeEnum(v: unknown, allowed: readonly string[]): string {
  const s=String(v??'');
  if (!allowed.includes(s)) throw new Error('option');
  return s;
}
// Participant-reported first discovery is optional and never a marketing opt-in.
// Campaign codes are short ASCII tokens: no URLs, IP addresses, emails or click IDs.
const DISCOVERY_CHOICES=['FACEBOOK','INSTAGRAM','WHATSAPP','TELEGRAM','FRIEND',
  'GOTOBRNO','IS_MUNI','SPOLEK_MUNI','OTHER_SITE','OTHER'] as const;
function discoveryCode(v:unknown):string|null {
  const s=text(v,30).toUpperCase();
  return DISCOVERY_CHOICES.includes(s as typeof DISCOVERY_CHOICES[number])?s:null;
}
function campaignCode(v:unknown,max:number):string|null {
  const s=text(v,max+1);
  return s.length>0&&s.length<=max&&/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(s)?s:null;
}
async function hashedBucket(label: string, value: string): Promise<string> {
  // HMAC prevents later dictionary lookup of identifiable IP/email values.
  // Inputs are NOT written to request logs or the rate-limit table.
  const key = await crypto.subtle.importKey('raw',controller.encode(SERVICE_KEY),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  const d = await crypto.subtle.sign('HMAC',key,
    controller.encode(`${new Date().toISOString().slice(0,10)}|${label}|${value}`));
  return Array.from(new Uint8Array(d)).map(n=>n.toString(16).padStart(2,'0')).join('');
}
async function allow(label: string, raw: string, max: number): Promise<boolean> {
  if (!api) return false;
  const key=await hashedBucket(label,raw);
  const {data,error}=await api.rpc('imperion_rsvp_allow_request',{p_key:key,p_limit:max});
  if (error) return false;
  return data === true;
}
const INVITE_LINK = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{22}$/;

// Canonical community announcement links (Drive 00 READ FIRST, checked 2026-11-01).
// Chat invitation links are NEVER returned by an anonymous registration endpoint.
const COMMUNITY_UPDATES = {
  druzina: {
    whatsapp: 'https://chat.whatsapp.com/DuTpgF22mxMFy6L1Cfrcvu',
    telegram: 'https://t.me/druzinamoravy_news',
  },
  brnowalkers: {
    whatsapp: 'https://chat.whatsapp.com/BSlQetCjMoL8IO45c6VnH0',
    telegram: 'https://t.me/pochody_brno_news',
  },
} as const;
const TG_PUBLIC_LINK = /^https:\/\/t\.me\/[A-Za-z0-9_]{5,32}$/;
function communityChannels(community: string, locale: string, age: string, rsvp: string) {
  // A submitted RSVP is NOT attendance/booking confirmation or marketing opt-in.
  if (age !== 'adult' || rsvp === 'NO') return null;
  const name = community.normalize('NFKC').trim().toLowerCase();
  const key = name === 'družina moravy' || name === 'druzina moravy'
    ? 'druzina'
    : name === 'brnowalkers' || name === 'brnowalkers / osvč'
      ? 'brnowalkers' : null;
  if (!key) return null; // Never mix organizers or guess from an event category.
  const platform = locale === 'cs' || locale === 'en' ? 'whatsapp'
    : locale === 'ru' || locale === 'uk' ? 'telegram' : null;
  if (!platform) return null;
  return {
    platform,
    informationUrl: COMMUNITY_UPDATES[key][platform],
    chatAccess: key === 'druzina' ? 'AFTER_ATTENDANCE_AND_NEXT_TRAINING_PAYMENT' : 'AFTER_ATTENDANCE',
  };
}

const EVENT_COLS='event_id,title,community,category,begins_at,ends_at,venue,price_czk,data_controller,rules_url,contact_activity,is_open,registration_mode,action_url,public_note,price_verified,end_time_verified,source_active,training_price_scheme,training_confirmed_count,training_quote_locked_at,training_operational_go_at,training_payment_open,training_payment_recipient,training_payment_account,osvc_payment_open,osvc_payment_recipient,osvc_payment_account,osvc_quote_locked_at,osvc_operational_go_at';
const PROOF_BUCKET='imperion-training-payment-proofs';
const OSVC_PROOF_BUCKET='imperion-academy-payment-proofs'; // existing private OSVC storage
const MAX_PDF_BYTES=5*1024*1024;
const MAX_MULTIPART_BYTES=MAX_PDF_BYTES+15000;
const LATE_WINDOW_MS=48*60*60*1000;
type TrainingTier='STANDARD'|'SENIOR'|'STARTER4';
type TrainingEvent={event_id:string;community:string;category:string;data_controller:string;price_czk:number;begins_at:string;ends_at:string;price_verified:boolean;end_time_verified:boolean;source_active:boolean;is_open:boolean;registration_mode:string;training_price_scheme:string;training_quote_locked_at:string|null;training_operational_go_at:string|null;training_payment_open:boolean;training_payment_recipient:string|null;training_payment_account:string|null};
const TRAINING_TIER_PRICE_CZK:Record<TrainingTier,number>={STANDARD:240,SENIOR:120,STARTER4:800};
function trainingQuote(e:TrainingEvent,tier:TrainingTier='STANDARD',now=Date.now(),privateBank=false){
  // 9 Nov 2026 approved owner tariffs. The 7 Nov group-size formula is withdrawn.
  // Free Orel and legacy individual commitments are never repriced.
  if(e.data_controller!=='Družina Moravy, z. s.'||e.community!=='Družina Moravy'||e.category!=='HEMA Training'||
    e.training_price_scheme!=='INDIVIDUAL'||Number(e.price_czk)<=0||
    e.event_id==='PUB-OREL-20261114')return null;
  const ready=!!(e.training_quote_locked_at&&e.training_operational_go_at&&
    e.training_payment_open&&e.is_open&&e.registration_mode==='FORM'&&
    e.source_active&&e.price_verified&&e.end_time_verified&&
    String(e.training_payment_recipient||'').trim().length>=3&&
    String(e.training_payment_account||'').trim().length>=8);
  const base=TRAINING_TIER_PRICE_CZK[tier];
  const late=Date.parse(e.begins_at)-now<LATE_WINDOW_MS;
  const surcharge=late?Math.ceil(base*0.25):0;
  return {status:ready?'AWAITING_PERSONAL_APPROVAL':'AWAITING_ORGANIZER_GO',
    tier,baseCzk:base,surchargeCzk:surcharge,totalCzk:base+surcharge,
    late48h:late,proofRequired:false,quoteLockedAt:ready?e.training_quote_locked_at:null,
    recipient:ready&&privateBank?e.training_payment_recipient:null,
    account:ready&&privateBank?e.training_payment_account:null,
    sessionPaymentOpen:ready,starterUpgradeAfterPaidAttendedFirstCzk:560};
}
function publicTrainingQuote(e:TrainingEvent){
  const q=trainingQuote(e);if(!q)return null;
  return {status:'AWAITING_ORGANIZER_GO',late48h:q.late48h,sessionPaymentOpen:false,
    tiers:(['STANDARD','SENIOR','STARTER4'] as TrainingTier[]).map(t=>{
      const price=trainingQuote(e,t)!;
      return {tier:t,baseCzk:price.baseCzk,surchargeCzk:price.surchargeCzk,totalCzk:price.totalCzk};
    }),starterUpgradeAfterPaidAttendedFirstCzk:560,proofRequired:true,
    requiresPersonalConfirmation:true};
}
async function readSmallMultipart(req:Request,contentType:string){
  if(!req.body)throw new Error('empty');
  const reader=req.body.getReader();const chunks:Uint8Array[]=[];let length=0;
  while(true){const item=await reader.read();if(item.done)break;
    length+=item.value.byteLength;if(length>MAX_MULTIPART_BYTES){await reader.cancel();throw new Error('size');}
    chunks.push(item.value);
  }
  const bytes=new Uint8Array(length);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return new Request('https://upload.invalid/',{method:'POST',headers:{'content-type':contentType},body:bytes}).formData();
}
// Personal HEMA teaching uses the sole trader as the legal seller. The
// nonprofit's attendance/membership and historic payments remain separate.
function osvcQuote(e:any,now=Date.now(),privateBank=false,tier:TrainingTier='STANDARD'){
  const hema=e.community==='Družina Moravy'&&e.category==='HEMA Training';
  if(e.data_controller!=='Aliaksei Chareshneu (OSVČ)' ||
    !(['Guided Walk','Hike','Tour','Workshop'].includes(e.category)||hema) ||
    !Number.isSafeInteger(Number(e.price_czk)) ||
    Number(e.price_czk)<1||Number(e.price_czk)>9999999 ||
    (hema&&tier==='STARTER4'))return null;
  const ready=!!(e.osvc_payment_open&&e.osvc_quote_locked_at&&e.osvc_operational_go_at&&
    e.is_open&&e.source_active&&e.registration_mode==='FORM'&&
    e.price_verified&&e.end_time_verified&&
    String(e.osvc_payment_recipient||'').trim()==='Aliaksei Chareshneu'&&
    String(e.osvc_payment_account||'').replace(/\s/g,'')==='CZ9755000000007804336003');
  const base=hema?TRAINING_TIER_PRICE_CZK[tier]:Number(e.price_czk);
  const late=hema&&Date.parse(e.begins_at)-now<LATE_WINDOW_MS;
  const surcharge=late?Math.ceil(base*0.25):0;
  return {status:ready?'AWAITING_PERSONAL_APPROVAL':'AWAITING_ORGANIZER_GO',
    tier:hema?tier:'STANDARD',baseCzk:base,surchargeCzk:surcharge,
    totalCzk:base+surcharge,late48h:late,proofRequired:false,
    quoteLockedAt:ready?e.osvc_quote_locked_at:null,
    recipient:ready&&privateBank?e.osvc_payment_recipient:null,
    account:ready&&privateBank?e.osvc_payment_account:null,
    sessionPaymentOpen:ready};
}
function publicOsVcQuote(e:any){
  const q=osvcQuote(e);if(!q)return null;
  const hema=e.category==='HEMA Training'&&e.community==='Družina Moravy';
  const tiers=hema?(['STANDARD','SENIOR'] as TrainingTier[]).map(t=>{
    const tierQuote=osvcQuote(e,Date.now(),false,t)!;
    return {tier:t,baseCzk:tierQuote.baseCzk,
      surchargeCzk:tierQuote.surchargeCzk,totalCzk:tierQuote.totalCzk};
  }):[{tier:'STANDARD',baseCzk:q.baseCzk,surchargeCzk:0,totalCzk:q.totalCzk}];
  return {kind:'OSVC_EVENT',status:q.status,late48h:q.late48h,
    sessionPaymentOpen:q.sessionPaymentOpen,tiers,proofRequired:hema,
    requiresPersonalConfirmation:!hema,personalSellerConsentRequired:hema};
}
function generateVariableSymbol(){
 const parts=crypto.getRandomValues(new Uint32Array(2));
 const random=(BigInt(parts[0])<<32n)|BigInt(parts[1]);
 return String(1000000000n+(random%9000000000n));
}
function generateResumeToken(){
 const bytes=crypto.getRandomValues(new Uint8Array(32));
 return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
}
async function tokenHash(value:string){
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',controller.encode(value)));
 return Array.from(bytes).map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function pdfInfo(file:File){
  if(file.size<100||file.size>MAX_PDF_BYTES||!file.name.toLowerCase().endsWith('.pdf')
    ||(file.type&&file.type!=='application/pdf'))throw new Error('invalid_pdf');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw new Error('invalid_pdf');
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return {hash:Array.from(digest).map(x=>x.toString(16).padStart(2,'0')).join(''),bytes};
}

// 02 Nov 2026 decision: the minimum attendance threshold is met.
// Orel 14 Nov workshop accepts preliminary RSVPs until the event begins,
// 14 Nov 2026 12:00 Europe/Prague; acceptance is NOT a confirmed place.
// Keep this cutoff aligned with begins_at and do not change unrelated events.
const REGISTRATION_CLOSES_AT = Object.freeze({
  'PUB-OREL-20261114': Date.parse('2026-11-14T12:00:00+01:00'),
});
function registrationStillOpen(eventId: string, atMs: number = Date.now()): boolean {
  const cutoff = REGISTRATION_CLOSES_AT[eventId as keyof typeof REGISTRATION_CLOSES_AT];
  return cutoff === undefined || (Number.isFinite(cutoff) && atMs < cutoff);
}

// The public catalogue must not serialize the exact regular HEMA meeting point.
// Keep the original event untouched for private organizer workflows and quotes.
const PUBLIC_HEMA_MEETING = 'Místo srazu sdělíme po potvrzení registrace.';
function publicHemaMeetingFields(event:{event_id:string;venue:string|null;public_note:string|null}){
  if (!/^PUB-HEMA-\d{8}$/.test(event.event_id)) return {};
  const note=event.public_note;
  const folded=String(note??'').normalize('NFKD').replace(/\p{M}|\p{Cf}/gu,'').toLowerCase();
  // Notes are unstructured. Replace a sensitive note in full instead of trying
  // to extract an address or map link; preserve unrelated verified notes.
  const sensitive=/dukelsk|(?:^|[^\d])157\s*(?:[\s\/-]|%2f|[–—])+\s*44(?:$|[^\d])/u.test(folded);
  return {venue:PUBLIC_HEMA_MEETING,public_note:sensitive?PUBLIC_HEMA_MEETING:note};
}

Deno.serve(async (req:Request):Promise<Response>=>{
  const origin=req.headers.get('origin');
  if (req.method === 'OPTIONS') return origin===ALLOWED_ORIGIN
    ? new Response(null,{status:204,headers:headers(origin)})
    : reply({error:'forbidden_origin'},403,origin);
  if (origin && origin!==ALLOWED_ORIGIN) return reply({error:'forbidden_origin'},403,null);
  if (req.method!=='GET' && req.method!=='POST') return reply({error:'method_not_allowed'},405,origin);
  if (!api) return reply({error:'service_not_configured'},503,origin);
  if (req.method==='GET') {
    const {data,error}=await api.from('imperion_rsvp_events').select(EVENT_COLS)
      .eq('public_listing',true).eq('source_active',true)
      .gt('begins_at',new Date().toISOString()).order('begins_at',{ascending:true}).limit(120);
    if (error) return reply({error:'temporarily_unavailable'},503,origin);
    return reply({events:(data||[]).filter(e=>registrationStillOpen(e.event_id)).map(e=>{
      const {training_payment_recipient,training_payment_account,
        osvc_payment_recipient,osvc_payment_account,...safe}=e;
      return {...safe,...publicHemaMeetingFields(e),trainingPayment:publicTrainingQuote(e)||publicOsVcQuote(e)};
    }),trainingAccountRequired:MEMBER_GATE,version:'2026-11-19-event-checkout-v2',bookingConfirmed:false},200,origin);
  }
  // POST requires a real browser origin. A non-browser script can forge it,
  // so we also validate strictly and rate-limit server-side.
  if (origin!==ALLOWED_ORIGIN) return reply({error:'forbidden_origin'},403,origin);
  const len=Number(req.headers.get('content-length')||'0');
  const contentType=(req.headers.get('content-type')||'').toLowerCase();
  if(len>MAX_MULTIPART_BYTES)return reply({error:'payload_too_large'},413,origin);
  let body:Record<string,unknown>;let proof:File|null=null;
  try{
    if(contentType.startsWith('multipart/form-data;')){
      const fields=await readSmallMultipart(req,req.headers.get('content-type')||'');
      const raw=fields.get('payload'),file=fields.get('paymentProof');
      if(typeof raw!=='string'||raw.length>8192)throw new Error('payload');
      body=JSON.parse(raw);
      if(file instanceof File)proof=file;
      if(fields.get('paymentProof')&&!proof)throw new Error('file');
    }else if(contentType.startsWith('application/json')){
      const raw=await req.text();if(raw.length>8192)throw new Error('size');
      body=JSON.parse(raw);
    }else throw new Error('type');
    if(!body||typeof body!=='object'||Array.isArray(body))throw new Error('type');
  }catch{return reply({error:'invalid_request'},400,origin);}
  let account: ReturnType<typeof resolveTrainingAccount> | undefined;
  const resolveMember = () => account ??= resolveTrainingAccount(api!.auth,req.headers.get('authorization'));
  if (['training_account_login','training_account_signup','training_account_history','training_account_claim','training_account_accept_safety','training_account_recovery_start','training_account_recovery_finish'].includes(String(body.action||''))) {
    const ip=String(req.headers.get('cf-connecting-ip')||req.headers.get('x-real-ip')||
      req.headers.get('x-forwarded-for')||'').split(',')[0].trim().slice(0,100);
    return await handleTrainingAccount(body,{
      api,allow,resolve:resolveMember,reply:(json:object,status:number)=>reply(json,status,origin),
      publicAuth:body.action==='training_account_login'||body.action==='training_account_signup'?createPublicAuth():null,redirectTo:MEMBER_REDIRECT,authRequest:SERVICE_URL&&PUBLIC_KEY?accountAuthRequest:null,enabled:MEMBER_GATE||MEMBER_PREVIEW,ip,tokenHash,safeName});
  }
  if (body.website) return reply({ok:true,status:'RECEIVED'},200,origin); // anti-bot honeypot
  // Multi-event carts reuse the same private RSVP endpoint and service-role security envelope.
  if (['cart_submit','cart_quote','cart_proof','cart_status'].includes(String(body.action||''))) {
    return await handleCart(body,proof,req,{api,reply,safeName,safeEmail,safePhone,
      safeEnum,text,campaignCode,discoveryCode,allow,tokenHash,
      generateResumeToken,generateVariableSymbol,osvcQuote,
      verifiedBankIban,createTrainingSpd,pdfInfo,inspectPaymentPdf,
      OSVC_PROOF_BUCKET,EVENT_COLS,memberGate:MEMBER_GATE,resolveMember});
  }
  // Reusable read-only status credential. Distinct from the one-use upload code.
  // Never return names, account details, proof content or bank movements.
  if(body.action==='status'){
    let eid:string,first:string,last:string,email:string,code:string;
    try{
      eid=text(body.eventId,100);first=safeName(body.firstName);
      last=safeName(body.lastName);email=safeEmail(body.email);
      code=String(body.paymentResumeToken||'').trim();
      if(!/^[A-Za-z0-9-]{2,100}$/.test(eid)||
         !/^[A-Za-z0-9_-]{43}$/.test(code))throw Error('invalid');
    }catch{return reply({error:'invalid_payment_code'},400,origin);}
    if(!(await allow('status',eid+'|'+email,12)))
      return reply({error:'too_many_requests'},429,origin);
    const h=await tokenHash(code);
    const {data,error}=await api.from('imperion_rsvp_submissions')
      .select('payment_evidence_status,bank_verified_at'+(MEMBER_GATE?',member_user_id':''))
      .eq('event_id',eid).eq('email',email).eq('first_name',first)
      .eq('last_name',last).eq('payment_status_token_hash',h)
      .gt('retention_until',new Date().toISOString()).maybeSingle();
    if(error)return reply({error:'temporarily_unavailable'},503,origin);
    if(!data)return reply({error:'invalid_payment_code'},400,origin);
    if(MEMBER_GATE&&(data as any).member_user_id){
      const error=trainingAccountError(await resolveMember(),email,(data as any).member_user_id,false);
      if(error)return reply({error},error==='training_account_required'?401:403,origin);
    }
    return reply({ok:true,paymentEvidenceStatus:data.payment_evidence_status,
      bankVerified:!!data.bank_verified_at,
      confirmed:false},200,origin); // PDF is not bank proof or a seat confirmation
  }

  // A short, genuine contact REQUEST for adult Druzina participants.
  // This is deliberately NOT a reservation and cannot bypass is_open gates
  // for actual events. Uses the existing RSVP security/rate-limit envelope.
  if (body.intent==='DRUZINA_ENQUIRY') {
    let entry: {
      first:string;last:string;contact:string;kind:'email'|'phone';
      type:string;day:string;date:string|null;lang:string;
    };
    try {
      const type=safeEnum(body.visitType,['FIRST','RETURNING']);
      const day=safeEnum(body.preferredDay,['NEXT','MON','SAT','DATE']);
      const lang=safeEnum(body.language||'cs',['cs','en','ru','uk']);
      const rawContact=text(body.contact,254);
      const kind: 'email'|'phone'=rawContact.includes('@')?'email':'phone';
      const contact=kind==='email'?safeEmail(rawContact):safePhone(rawContact);
      if (body.adultConfirmed!==true || body.safety!==true) throw new Error('consent');
      let date:string|null=null;
      if (day==='DATE') {
        date=text(body.preferredDate,10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('date');
        const valid=new Date(date+'T12:00:00.000Z');
        if (!Number.isFinite(valid.getTime()) || valid.toISOString().slice(0,10)!==date ||
          valid.getTime()<Date.now()-86400000 ||
          valid.getTime()>Date.now()+366*86400000) throw new Error('date');
      } else if (body.preferredDate) {
        throw new Error('date');
      }
      entry={first:safeName(body.firstName),last:safeName(body.lastName),
        contact,kind,type,day,date,lang};
    } catch {
      return reply({error:'please_check_required_fields'},400,origin);
    }
    const ip=String(req.headers.get('cf-connecting-ip')||req.headers.get('x-real-ip')||
      req.headers.get('x-forwarded-for')||'').split(',')[0].trim().slice(0,100);
    if (ip && !(await allow('druzina_ip',ip,10)))
      return reply({error:'too_many_requests'},429,origin);
    if (!(await allow('druzina_contact',entry.contact,5)))
      return reply({error:'too_many_requests'},429,origin);
    const {data, error}=await api.from('imperion_rsvp_enquiries').insert({
      first_name:entry.first,last_name:entry.last,contact:entry.contact,
      contact_kind:entry.kind,visit_type:entry.type,preferred_day:entry.day,
      preferred_date:entry.date,adult_confirmed:true,safety_acknowledged:true,
      safety_version:'2026-10-25-v2',language:entry.lang,
      data_controller:'Družina Moravy, z. s.',
      source:'site-druzina-first-visit',status:'RECEIVED_UNCONFIRMED',
    }).select('id').single();
    if (error || !data?.id) return reply({error:'temporarily_unavailable'},503,origin);
    return reply({
      ok:true,status:'RECEIVED_UNCONFIRMED',confirmed:false,reference:data.id,
      message:'Enquiry received, not a confirmed training place or payment request.'
    },200,origin);
  }
  let v: {
    eventId:string;first:string;last:string;email:string;phone:string;age:string;
    guardianName:string|null;guardianPhone:string|null;photo:string;
    future:boolean;rsvp:string;locale:string;
    discovery:string|null;utmSource:string|null;utmMedium:string|null;utmCampaign:string|null;
  };
  try {
    const age=safeEnum(body.ageGroup,['adult','under18']);
    v={
      eventId:text(body.eventId,100),
      first:safeName(body.firstName),last:safeName(body.lastName),
      email:safeEmail(body.email),phone:safePhone(body.phone),age,
      guardianName:age==='under18'?safeName(body.guardianName):null,
      guardianPhone:age==='under18'?safePhone(body.guardianPhone):null,
      photo:safeEnum(body.photo||'NO',['YES','NO']),
      future:age==='adult'&&body.futureUpdates===true,
      rsvp:safeEnum(body.rsvp,['YES','MAYBE','NO']),
      locale:safeEnum(body.language||'en',['en','cs','ru','uk']),
      discovery:discoveryCode(body.discoverySource),
      utmSource:campaignCode(body.utmSource,48),
      utmMedium:campaignCode(body.utmMedium,24),
      utmCampaign:campaignCode(body.utmCampaign,64),
    };
    v.eventId=text(body.eventId,100);
    if (!/^[A-Za-z0-9-]{2,100}$/.test(v.eventId)) throw new Error('event');
    if (age==='under18' && (v.guardianName||'').length<3) throw new Error('guardian');
    if (age==='under18') v.photo='NO';
  } catch {return reply({error:'please_check_required_fields'},400,origin);}
  if (!registrationStillOpen(v.eventId)) return reply({error:'event_not_available'},400,origin);
  const {data:event,error:eventError}=await api.from('imperion_rsvp_events')
    .select(EVENT_COLS+',updates_group_url').eq('event_id',v.eventId).eq('is_open',true)
    .eq('registration_mode','FORM').eq('source_active',true)
    .eq('price_verified',true).eq('end_time_verified',true)
    .eq('public_listing',true)
    .gt('begins_at',new Date().toISOString()).maybeSingle();
  if (eventError) return reply({error:'temporarily_unavailable'},503,origin);
  if (!event) return reply({error:'event_not_available'},400,origin);
  if (event.contact_activity && !/\/druzina\/(safety|rules)\//.test(String(event.rules_url)))
    return reply({error:'event_not_available'},400,origin);
  const resumeToken=String(body.paymentResumeToken||'').trim();
  const action=String(body.action||'submit');
  if(!['submit','quote','manual_proof','new_hema_proof'].includes(action))return reply({error:'invalid_request'},400,origin);
  let memberId:string|null=null;
  if(MEMBER_GATE&&isMemberTraining(event)&&!resumeToken&&['submit','new_hema_proof'].includes(action)){
    const member=await resolveMember();
    const error=trainingAccountError(member,v.email);
    if(error)return reply({error},error==='training_account_required'?401:403,origin);
    memberId=member!.id;
  }
  if(body.safety!==true&&!(memberId&&v.age==='adult'))
    return reply({error:'please_check_required_fields'},400,origin);
  const ip=String(req.headers.get('cf-connecting-ip')||req.headers.get('x-real-ip')||
    req.headers.get('x-forwarded-for')||'').split(',')[0].trim().slice(0,100);
  if (ip && !(await allow('ip',ip,12))) return reply({error:'too_many_requests'},429,origin);
  if (!(await allow('email',v.email,8))) return reply({error:'too_many_requests'},429,origin);
  // A direct POST must not bypass the calendar registration cutoff even when
  // the sheet feed still says is_open=true. Recheck after database read.
  if (!registrationStillOpen(v.eventId)) return reply({error:'event_not_available'},400,origin);
  const training=trainingQuote(event);
  const osvc=osvcQuote(event);
  const payment=training||osvc,isOsVc=!!osvc;
  const paidHema=event.category==='HEMA Training'&&event.community==='Družina Moravy'&&Number(event.price_czk)>0;
  const isOsVcHema=isOsVc&&event.category==='HEMA Training'&&event.community==='Družina Moravy';
  if(payment&&Date.now()>=Date.parse(event.begins_at))
    return reply({error:'event_not_available'},409,origin);
  let trainingTier:TrainingTier='STANDARD';
  if(payment){
    try{trainingTier=safeEnum(body.trainingTier||'STANDARD',
      isOsVc?(isOsVcHema?['STANDARD','SENIOR']:['STANDARD']):['STANDARD','SENIOR','STARTER4']) as TrainingTier;}
    catch{return reply({error:'invalid_training_tier'},400,origin);}
  }
  if(resumeToken&&!/^[A-Za-z0-9_-]{43}$/.test(resumeToken))
    return reply({error:'invalid_payment_code'},400,origin);
  if((action==='quote'||action==='manual_proof')&&!resumeToken)
    return reply({error:'payment_code_required'},400,origin);
  if(action==='manual_proof'&&!proof)return reply({error:'payment_pdf_required'},400,origin);
  // Paid HEMA: private PDF must exist before any new participation RSVP.
  if(paidHema&&!resumeToken&&v.rsvp!=='NO'&&action!=='new_hema_proof')
    return reply({error:'payment_pdf_required'},400,origin);
  if(action==='new_hema_proof'){
    if(!paidHema||resumeToken||v.rsvp!=='YES')return reply({error:'invalid_request'},400,origin);
    if(!proof)return reply({error:'payment_pdf_required'},400,origin);
    if(body.osvcSellerConsent!==true||body.proofRecipient!=='OSVC')
      return reply({error:'personal_seller_consent_required'},409,origin);
    if(!['STANDARD','SENIOR','STARTER4'].includes(String(body.trainingTier||'STANDARD')))
      return reply({error:'invalid_training_tier'},400,origin);
    let bytes:Uint8Array,hash:string;
    try{const parsed=await pdfInfo(proof);bytes=parsed.bytes;hash=parsed.hash;
      if(!/%%EOF\s*$/.test(new TextDecoder().decode(bytes.slice(-2048))))throw Error('invalid_pdf');
    }catch{return reply({error:'invalid_payment_pdf'},400,origin);}
    const existing=await api.from('imperion_rsvp_submissions').select('id')
      .eq('event_id',v.eventId).eq('email',v.email).eq('first_name',v.first).eq('last_name',v.last).limit(1);
    if(existing.error)return reply({error:'temporarily_unavailable'},503,origin);
    if(existing.data?.length)return reply({error:'already_registered_use_existing_code'},409,origin);
    const reused=await api.from('imperion_rsvp_submissions').select('id').eq('payment_pdf_sha256',hash).limit(1);
    if(reused.error)return reply({error:'temporarily_unavailable'},503,origin);
    if(reused.data?.length)return reply({error:'duplicate_payment_pdf'},409,origin);
    const expires=new Date(Date.parse(event.ends_at)+90*86400000).toISOString();
    const pdfPath=expires.slice(0,10)+'/'+crypto.randomUUID()+'.pdf';
    const uploaded=await api.storage.from(OSVC_PROOF_BUCKET).upload(pdfPath,bytes,{
      contentType:'application/pdf',upsert:false,cacheControl:'0'});
    if(uploaded.error)return reply({error:'proof_storage_unavailable'},503,origin);
    const now=new Date().toISOString();
    // An existing transfer is evidence only; never authorize payment or a seat.
    const saved=await api.from('imperion_rsvp_submissions').insert({
      event_id:v.eventId,first_name:v.first,last_name:v.last,email:v.email,phone:v.phone,
      age_group:v.age,guardian_name:v.guardianName,guardian_phone:v.guardianPhone,
      rsvp_status:'YES',safety_acknowledged:true,safety_version:'2026-10-25-v1',
      photo_choice:v.photo,marketing_requested:false,data_controller:'Aliaksei Chareshneu (OSVČ)',
      osvc_personal_consent_at:now,language:v.locale,retention_until:expires,
      ...(memberId?{member_user_id:memberId}:{}),
      discovery_source:v.discovery,utm_source:v.utmSource,utm_medium:v.utmMedium,utm_campaign:v.utmCampaign,
      training_requested_tier:String(body.trainingTier||'STANDARD'),
      payment_pdf_path:pdfPath,payment_pdf_sha256:hash,payment_evidence_status:'PROOF_RECEIVED',
      payment_pdf_review_status:'NEEDS_MANUAL_REVIEW',
      payment_pdf_review_flags:['NO_APPROVED_PAYMENT_QUOTE','RECIPIENT_SELF_REPORTED_OSVC',
        body.firstEverTraining===true?'FIRST_VISIT_CLAIM_UNVERIFIED':'FIRST_VISIT_NOT_DECLARED'],
      payment_evidence_received_at:now,payment_bank_check_after:null
    }).select('id').single();
    if(saved.error||!saved.data?.id){
      await api.storage.from(OSVC_PROOF_BUCKET).remove([pdfPath]);
      return reply({error:saved.error?.code==='23505'?'duplicate_registration_or_payment_pdf':'proof_storage_unavailable'},saved.error?.code==='23505'?409:503,origin);
    }
    return reply({ok:true,status:'RECEIVED',confirmed:false,reference:saved.data.id,
      paymentEvidenceStatus:'PROOF_RECEIVED',pdfReviewStatus:'NEEDS_MANUAL_REVIEW',bankVerified:false,
      message:'PDF received for manual review. No bank or place confirmation.'},200,origin);
  }
  if(proof&&(!resumeToken||!payment))return reply({error:'payment_not_open'},400,origin);
  const expiry=new Date(new Date(event.ends_at).getTime()+90*86400000);
  let receiptId:string|null=null,issuedToken:string|null=null;
  let proofReceived=false,verifiedQuote:null|NonNullable<ReturnType<typeof trainingQuote>>|NonNullable<ReturnType<typeof osvcQuote>>=null;
  if(resumeToken){
    // Direct owner decision: no client-visible association bank details, even
    // if a legacy event or individual authorization mistakenly remains open.
    // Existing-transfer PDFs are still accepted for private manual review.
    if(!isOsVc && action!=='manual_proof')
      return reply({error:'nonprofit_checkout_disabled'},409,origin);
    if(!payment||(action!=='manual_proof'&&!payment.sessionPaymentOpen)||v.rsvp!=='YES')
      return reply({error:'payment_not_open'},409,origin);
    const hashed=await tokenHash(resumeToken);
    const lookup=await api.from('imperion_rsvp_submissions')
      .select('id,created_at,data_controller,training_requested_tier,training_authorized_tier,training_authorized_at,osvc_authorized_at,osvc_personal_consent_at,payment_variable_symbol'+(MEMBER_GATE?',member_user_id':''))
      .eq('event_id',v.eventId).eq('email',v.email).eq('first_name',v.first)
      .eq('last_name',v.last).eq('payment_resume_token_hash',hashed)
      .eq('rsvp_status','YES').eq('payment_evidence_status','NOT_REQUIRED')
      .is('payment_pdf_path',null).maybeSingle();
    if(lookup.error)return reply({error:'temporarily_unavailable'},503,origin);
    if(!lookup.data?.id)return reply({error:'invalid_payment_code'},400,origin);
    if(MEMBER_GATE&&(lookup.data as any).member_user_id){
      const error=trainingAccountError(await resolveMember(),v.email,(lookup.data as any).member_user_id,false);
      if(error)return reply({error},error==='training_account_required'?401:403,origin);
    }
    const vs=String(lookup.data.payment_variable_symbol||'');
    // Legacy UUID-message-only quotes cannot safely auto-match a Fio VS.
    // Never silently change a previously issued payment reference.
    if(!/^[1-9][0-9]{9}$/.test(vs))return reply({error:'numeric_vs_not_issued'},409,origin);
    const savedTier=lookup.data.training_requested_tier as TrainingTier;
    if(savedTier!==trainingTier)return reply({error:'training_tier_changed'},409,origin);
    // A customer who ALREADY made a transfer may attach its PDF without an
    // approved quote. Do not advertise payment instructions or auto-match funds.
    // Restricted to Druzina HEMA, valid one-use code + exact original identity.
    // This is document intake for human review, NOT checkout or bank settlement.
    if(action==='manual_proof'){
      if((isOsVc&&!isOsVcHema)||(!training&&!isOsVcHema)||!proof ||
        (isOsVcHema&&lookup.data.data_controller!=='Družina Moravy, z. s.'))
        return reply({error:'payment_not_open'},409,origin);
      // The public Druzina page states OSVC as the current paid-training
      // provider. Some older individually agreed transfers may be to the z.s.
      // Never merge their private PDF evidence or infer the payee from club name.
      let proofRecipient:'OSVC'|'DRUZINA';
      try{proofRecipient=safeEnum(body.proofRecipient,['OSVC','DRUZINA']) as 'OSVC'|'DRUZINA';}
      catch{return reply({error:'proof_recipient_required'},400,origin);}
      const manualBucket=proofRecipient==='OSVC'?OSVC_PROOF_BUCKET:PROOF_BUCKET;
      let bytes:Uint8Array,hash:string;
      try{const parsed=await pdfInfo(proof);bytes=parsed.bytes;hash=parsed.hash;}
      catch{return reply({error:'invalid_payment_pdf'},400,origin);}
      const reused=await api.from('imperion_rsvp_submissions').select('id')
        .eq('payment_pdf_sha256',hash).neq('id',lookup.data.id).limit(1);
      if(reused.error)return reply({error:'temporarily_unavailable'},503,origin);
      if(reused.data?.length)return reply({error:'duplicate_payment_pdf'},409,origin);
      const pdfPath=expiry.toISOString().slice(0,10)+'/'+crypto.randomUUID()+'.pdf';
      const uploaded=await api.storage.from(manualBucket).upload(pdfPath,bytes,{
        contentType:'application/pdf',upsert:false,cacheControl:'0'});
      if(uploaded.error)return reply({error:'proof_storage_unavailable'},503,origin);
      const saved=await api.from('imperion_rsvp_submissions').update({
        payment_pdf_path:pdfPath,payment_pdf_sha256:hash,
        payment_evidence_status:'PROOF_RECEIVED',
        payment_pdf_review_status:'NEEDS_MANUAL_REVIEW',
        payment_pdf_review_flags:['NO_APPROVED_PAYMENT_QUOTE','RECIPIENT_SELF_REPORTED_'+proofRecipient],
        payment_evidence_received_at:new Date().toISOString(),
        // Explicitly EXCLUDE from Fio automation; owner must review legal
        // seller, actual recipient, terms and transfer before any bank check.
        payment_bank_check_after:null,
        payment_resume_token_hash:null,payment_crm_synced_at:null
      }).eq('id',lookup.data.id).eq('payment_resume_token_hash',hashed)
        .eq('payment_evidence_status','NOT_REQUIRED').is('payment_pdf_path',null)
        .select('id').maybeSingle();
      if(saved.error||!saved.data){
        await api.storage.from(manualBucket).remove([pdfPath]);
        return reply({error:saved.error?.code==='23505'?'duplicate_payment_pdf':'proof_storage_unavailable'},
          saved.error?.code==='23505'?409:503,origin);
      }
      return reply({ok:true,status:'RECEIVED',reference:saved.data.id,confirmed:false,
        paymentEvidenceStatus:'PROOF_RECEIVED',pdfReviewStatus:'NEEDS_MANUAL_REVIEW',
        paymentNotApproved:true,bankVerified:false,
        message:'PDF received for manual review only. No bank or seat confirmation.'},200,origin);
    }
    // Re-offer for personal HEMA: a buyer with an existing private code
    // explicitly agrees to the sole-trader provider and the published tariff.
    // Keep the original association provider in a separate audit column.
    // Opting in does not confirm a seat, payment or an old association debt.
    if(isOsVcHema){
      if(body.osvcSellerConsent!==true)
        return reply({error:'personal_seller_consent_required'},409,origin);
      // A person cannot self-select the verified Senior discount. Reuse an
      // already approved SENIOR tier or a separate owner OSVC authorization.
      // Reject package checkout BEFORE changing the legal seller.
      if(savedTier==='STARTER4')
        return reply({error:'package_checkout_requires_plan_authorization'},409,origin);
      if(savedTier==='SENIOR' &&
         !(lookup.data.osvc_authorized_at ||
           (lookup.data.training_authorized_at && lookup.data.training_authorized_tier==='SENIOR')))
        return reply({error:'senior_status_not_verified'},409,origin);
      if(!['Družina Moravy, z. s.','Aliaksei Chareshneu (OSVČ)'].includes(String(lookup.data.data_controller||'')))
        return reply({error:'provider_mismatch'},409,origin);
      if(!lookup.data.osvc_personal_consent_at){
        const switched=await api.from('imperion_rsvp_submissions').update({
          data_controller:'Aliaksei Chareshneu (OSVČ)',
          osvc_personal_consent_at:new Date().toISOString(),
          osvc_previous_controller:lookup.data.data_controller==='Družina Moravy, z. s.'
            ? 'Družina Moravy, z. s.':null,
          payment_crm_synced_at:null
        }).eq('id',lookup.data.id).eq('payment_resume_token_hash',hashed)
          .eq('payment_evidence_status','NOT_REQUIRED')
          .is('osvc_personal_consent_at',null)
          .select('id').maybeSingle();
        if(switched.error||!switched.data)return reply({error:'consent_record_unavailable'},503,origin);
      }
    }
    const approved=isOsVc
      ?(isOsVcHema||!!lookup.data.osvc_authorized_at)
      :(!!lookup.data.training_authorized_at &&
        (savedTier==='STANDARD'||lookup.data.training_authorized_tier===savedTier));
    if(!approved)return reply({error:'personal_confirmation_pending'},409,origin);
    // Starter4 requires a verified four-session package ledger and seat gates.
    // An approved single-event RSVP cannot sell four attendances.
    if(savedTier==='STARTER4')return reply({error:'package_checkout_requires_plan_authorization'},409,origin);
    // Late fee belongs to the original registration timestamp, not to a later PDF upload.
    const registrationMs=Date.parse(lookup.data.created_at||'');
    if(!Number.isFinite(registrationMs)||registrationMs>Date.now())
      return reply({error:'invalid_registration_timestamp'},409,origin);
    verifiedQuote=isOsVc?osvcQuote(event,registrationMs,true,savedTier):trainingQuote(event,savedTier,registrationMs,true);
    if(!verifiedQuote||!verifiedQuote.sessionPaymentOpen||!verifiedQuote.account)
      return reply({error:'payment_not_open'},409,origin);
    // Personal commercial services use ONLY the independently verified
    // Raiffeisenbank owned by Aliaksei Chareshneu (OSVC).
    // The nonprofit association bank never enters a public response or QR.
    // No receipt or registration is marked bank-verified by this check.
    const approvedIban=verifiedBankIban(verifiedQuote.account,verifiedQuote.recipient,
      Deno.env.get('OSVC_APPROVED_IBAN') || 'CZ9755000000007804336003',
      Deno.env.get('OSVC_APPROVED_PAYEE') || 'Aliaksei Chareshneu');
    const spd=approvedIban ? createTrainingSpd(approvedIban,verifiedQuote.totalCzk,lookup.data.id,vs,isOsVcHema?'HEMA-OSVC':isOsVc?'BW':'DM') : null;
    if(!spd)return reply({error:'approved_bank_not_configured'},409,origin);
    if(action==='quote'){
      if(proof)return reply({error:'invalid_request'},400,origin);
      return reply({ok:true,confirmed:false,trainingPayment:{
        tier:savedTier,baseCzk:verifiedQuote.baseCzk,
        surchargeCzk:verifiedQuote.surchargeCzk,totalCzk:verifiedQuote.totalCzk,
        late48h:verifiedQuote.late48h,quoteLockedAt:verifiedQuote.quoteLockedAt,
        recipient:verifiedQuote.recipient,account:verifiedQuote.account,
        iban:approvedIban,paymentReference:lookup.data.id,variableSymbol:vs,spd,
        proofRequired:true,bankVerified:false}},200,origin);
    }
    if(!proof)return reply({error:'payment_pdf_required'},400,origin);
    let bytes:Uint8Array,hash:string;
    try{const parsed=await pdfInfo(proof);bytes=parsed.bytes;hash=parsed.hash;}
    catch{return reply({error:'invalid_payment_pdf'},400,origin);}
    if(body.quotedTotalCzk!==verifiedQuote.totalCzk||
       body.quoteLockedAt!==verifiedQuote.quoteLockedAt||
       body.quotedTier!==savedTier)
      return reply({error:'quote_changed'},409,origin);
    // Prevent reuse across RSVPs. The partial unique index closes concurrent races.
    const reused=await api.from('imperion_rsvp_submissions').select('id')
      .eq('payment_pdf_sha256',hash).neq('id',lookup.data.id).limit(1);
    if(reused.error)return reply({error:'temporarily_unavailable'},503,origin);
    if(reused.data?.length)return reply({error:'duplicate_payment_pdf'},409,origin);
    // Automated comparison is an untrusted document review, NEVER bank settlement.
    let review;
    try{review=await inspectPaymentPdf(bytes,{
      amountCzk:verifiedQuote.totalCzk,iban:approvedIban,
      recipient:verifiedQuote.recipient,reference:lookup.data.id,variableSymbol:vs
    });}catch{return reply({error:'invalid_payment_pdf'},400,origin);}
    const pdfPath=expiry.toISOString().slice(0,10)+'/'+crypto.randomUUID()+'.pdf';
    const upload=await api.storage.from(isOsVc?OSVC_PROOF_BUCKET:PROOF_BUCKET).upload(pdfPath,bytes,{
      contentType:'application/pdf',upsert:false,cacheControl:'0'});
    if(upload.error)return reply({error:'proof_storage_unavailable'},503,origin);
    const save=await api.from('imperion_rsvp_submissions').update({
      quoted_base_czk:verifiedQuote.baseCzk,
      quoted_late_fee_czk:verifiedQuote.surchargeCzk,
      quoted_total_czk:verifiedQuote.totalCzk,
      quoted_confirmed_count:null,quoted_late_48h:verifiedQuote.late48h,
      quoted_tier:savedTier,payment_pdf_path:pdfPath,payment_pdf_sha256:hash,
      payment_evidence_status:'PROOF_RECEIVED',
      payment_pdf_review_status:review.status,payment_pdf_review_flags:review.flags,
      payment_evidence_received_at:new Date().toISOString(),
      // No bank checks before the documented T-48 payment due date;
      // new late applicants are due immediately after uploading proof.
      payment_bank_check_after:isOsVc?null:new Date(Math.max(Date.now(),
        Date.parse(event.begins_at)-LATE_WINDOW_MS)).toISOString(),
      payment_resume_token_hash:null,payment_crm_synced_at:null
    }).eq('id',lookup.data.id).eq('payment_resume_token_hash',hashed)
      .eq('payment_evidence_status','NOT_REQUIRED').is('payment_pdf_path',null)
      .select('id').maybeSingle();
    if(save.error||!save.data){
      await api.storage.from(isOsVc?OSVC_PROOF_BUCKET:PROOF_BUCKET).remove([pdfPath]);
      const duplicate=save.error?.code==='23505';
      return reply({error:duplicate?'duplicate_payment_pdf':'proof_storage_unavailable'},duplicate?409:503,origin);
    }
    receiptId=save.data.id;proofReceived=true;
  }else{
    // Registration creates a request, never a paid booking. A secret continuation
    // code is revealed only for a genuinely new RSVP; duplicate contacts get none.
    issuedToken=payment&&v.rsvp==='YES'?generateResumeToken():null;
    const created=await api.from('imperion_rsvp_submissions').insert({
      event_id:v.eventId,first_name:v.first,last_name:v.last,email:v.email,phone:v.phone,
      age_group:v.age,guardian_name:v.guardianName,guardian_phone:v.guardianPhone,
      rsvp_status:v.rsvp,safety_acknowledged:true,safety_version:'2026-10-25-v1',
      photo_choice:v.photo,marketing_requested:v.future,data_controller:event.data_controller,
      language:v.locale,retention_until:expiry.toISOString(),
      ...(memberId?{member_user_id:memberId}:{}),
      discovery_source:v.discovery,utm_source:v.utmSource,
      utm_medium:v.utmMedium,utm_campaign:v.utmCampaign,
      ...((training||isOsVcHema)?{training_requested_tier:trainingTier}:{}),
       ...(issuedToken?{payment_variable_symbol:generateVariableSymbol(),
        payment_resume_token_hash:await tokenHash(issuedToken),
        payment_status_token_hash:await tokenHash(issuedToken),
        payment_resume_token_issued_at:new Date().toISOString()}:{}),
    }).select('id').single();
    const writeError=created.error;
    if(writeError&&writeError.code!=='23505')
      return reply({error:'temporarily_unavailable'},503,origin);
    receiptId=writeError?null:created.data?.id||null;
    if(!writeError&&v.future){
      const {error:inviteError}=await api.from('imperion_rsvp_invite_requests').insert({
        data_controller:event.data_controller,email:v.email,first_name:v.first,
        confirmation_status:'PENDING_CONFIRMATION',
      });
      if(inviteError&&inviteError.code!=='23505')console.error('Invitation request storage unavailable');
    }
  }
  // Event-specific logistics only, never marketing; intentionally excluded from
  // the anonymous GET catalog. Minors do not receive a public group invite.
  const channels = communityChannels(String(event.community||''), v.locale, v.age, v.rsvp);
  const rawEventGroup = typeof event.updates_group_url === 'string' ? event.updates_group_url : '';
  // Event-specific logistics invitations remain POST-only and must match locale.
  const invite = channels && (
    (channels.platform === 'whatsapp' && INVITE_LINK.test(rawEventGroup)) ||
    (channels.platform === 'telegram' && TG_PUBLIC_LINK.test(rawEventGroup))
  ) ? rawEventGroup : null;
  return reply({ok:true,status:'RECEIVED',confirmed:false,
    ...(proofReceived&&receiptId?{paymentEvidenceStatus:'PROOF_RECEIVED',bankVerified:false,
      quotedTotalCzk:verifiedQuote?.totalCzk,quotedTier:verifiedQuote?.tier}:{}),
    ...(issuedToken&&receiptId?{reference:receiptId,resumeToken:issuedToken}:{}),
    ...(channels ? {communityChannels:channels} : {}),
    ...(invite ? {updatesGroupUrl:invite} : {}),
    message:'Your RSVP request was received; the organizer must confirm participation separately.'},200,origin);
});

