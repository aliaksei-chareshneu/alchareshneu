/** Scoped Družina training account. Browser claims and unverified email are never ownership. */
const EVENT=/^[A-Za-z0-9-]{2,100}$/;
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const CODE=/^[A-Za-z0-9_-]{43}$/;
const JWT=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const D='Družina Moravy, z. s.', O='Aliaksei Chareshneu (OSVČ)';
const PAYMENT=new Set(['NOT_REQUIRED','PROOF_RECEIVED','BANK_VERIFIED','REJECTED']);
const RSVP=new Set(['YES','MAYBE','NO']);
export const MEMBER_SAFETY_VERSION='2026-10-25-v1';
const safetyAccepted=(account)=>account?.safetyVersion===MEMBER_SAFETY_VERSION;
export const isMemberTraining=(e)=>e?.community==='Družina Moravy'&&e?.category==='HEMA Training';
export const normTrainingAccountEmail=(email)=> typeof email==='string' && email.length<=254 &&
  EMAIL.test(email.trim().toLowerCase()) ? email.trim().toLowerCase() : null;

export async function resolveTrainingAccount(auth, header) {
  const match=typeof header==='string'&&header.length<=4096?header.match(/^Bearer (.+)$/i):null;
  if(!match||!JWT.test(match[1]))return null;
  try {
    const {data,error}=await auth.getUser(match[1]);
    const user=data?.user,email=normTrainingAccountEmail(user?.email);
    if(error||!user||!UUID.test(String(user.id))||!email||!user.email_confirmed_at||user.is_anonymous===true)return null;
    return Object.freeze({id:user.id,email,...(user.app_metadata?.druzina_safety_version===MEMBER_SAFETY_VERSION &&
      typeof user.app_metadata?.druzina_safety_at==='string' &&
      Number.isFinite(Date.parse(user.app_metadata.druzina_safety_at))?{safetyVersion:MEMBER_SAFETY_VERSION}:{})});
  } catch {return null;}
}

export function trainingAccountError(account, email, ownerId=null,requireSafety=true) {
  if(!account)return 'training_account_required';
  if(account.email!==normTrainingAccountEmail(email))return 'training_account_email_mismatch';
  if(ownerId&&ownerId!==account.id)return 'training_account_required';
  if(requireSafety&&!safetyAccepted(account))return 'training_account_safety_required';
  return null;
}

function safeRow(row) {
  const event=row.imperion_rsvp_events;
  if(!isMemberTraining(event)||!UUID.test(String(row.id))||!EVENT.test(String(row.event_id))||
    ![D,O].includes(row.data_controller))return null;
  return {
    reference: row.id,eventId: row.event_id,
    title: typeof event.title==='string'?event.title.slice(0,180):'',
    beginsAt:typeof event.begins_at==='string'?event.begins_at:null,
    controller:row.data_controller===D?'DRUZINA':'OSVC',
    rsvp:RSVP.has(row.rsvp_status)?row.rsvp_status:null,
    payment:PAYMENT.has(row.payment_evidence_status)?row.payment_evidence_status:null,
    attendedAt:typeof row.member_attended_at==='string'?row.member_attended_at:null,
  };
}

export async function handleTrainingAccount(body,d) {
  const {api,allow,resolve,reply,publicAuth,redirectTo,enabled,tokenHash,safeName}=d;
  const action=String(body.action||'');
  if(!enabled)return reply({error:'training_account_unavailable'},503);
  if(['training_account_login','training_account_signup'].includes(action)){
    const email=normTrainingAccountEmail(body.email);
    const password=typeof body.password==='string'?body.password:'';
    const signup=action==='training_account_signup';
    // Match GoTrue bcrypt bounds and never normalize a person's password.
    const bytes=new TextEncoder().encode(password).length;
    if(!email||bytes<1||bytes>72||(signup&&[...password].length<12))
      return reply({error:'please_check_required_fields'},400);
    if(!publicAuth)return reply({error:'training_account_unavailable'},503);
    const prefix=signup?'hema_signup':'hema_login';
    if((d.ip&&!(await allow(prefix+'_ip',d.ip,15)))||!(await allow(prefix+'_email',email,6)))
      return reply({error:'too_many_requests'},429);
    try{
      if(signup){
        const {data,error}=await publicAuth.signUp({email,password,options:{emailRedirectTo:redirectTo}});
        if(error?.status===429)return reply({error:'too_many_requests'},429);
        if(data?.session||(error&&(!error.status||error.status>=500)))return reply({error:'training_account_unavailable'},503);
        // Same answer for existing and new addresses; never return a signup session.
        return reply({ok:true,status:'CHECK_EMAIL'},200);
      }
      const {data,error}=await publicAuth.signInWithPassword({email,password});
      if(error?.status===429)return reply({error:'too_many_requests'},429);
      if(error&&(!error.status||error.status>=500))return reply({error:'training_account_unavailable'},503);
      const user=data?.user, session=data?.session, access=session?.access_token, ttl=Number(session?.expires_in);
      if(error||!user?.email_confirmed_at||user.is_anonymous===true||!UUID.test(String(user.id))||
         normTrainingAccountEmail(user.email)!==email||typeof access!=='string'||access.length>4096||
         !JWT.test(access)||!Number.isFinite(ttl)||ttl<=0)
        return reply({error:'invalid_credentials'},401);
      // A single short-lived tab session. Refresh tokens and provider payload never leave this server.
      return reply({ok:true,status:'SIGNED_IN',accessToken:access,expiresIn:Math.min(ttl,3600)},200);
    }catch{return reply({error:'training_account_unavailable'},503);}
  }
  if(action==='training_account_recovery_start'||action==='training_account_recovery_finish'){
    if(!d.authRequest)return reply({error:'training_account_unavailable'},503);
    if(d.ip&&!(await allow('hema_recovery_ip',d.ip,10)))return reply({error:'too_many_requests'},429);
    try{
      if(action==='training_account_recovery_start'){
        const email=normTrainingAccountEmail(body.email),challenge=body.challenge;
        if(!email||typeof challenge!=='string'||!CODE.test(challenge))
          return reply({error:'please_check_required_fields'},400);
        if(!(await allow('hema_recovery_email',email,4)))return reply({error:'too_many_requests'},429);
        const result=await d.authRequest('recover?redirect_to='+encodeURIComponent(redirectTo),'POST',
          {email,code_challenge:challenge,code_challenge_method:'s256'});
        if(result.status===429)return reply({error:'too_many_requests'},429);
        if(result.status>=500)return reply({error:'training_account_unavailable'},503);
        return reply({ok:true,status:'CHECK_EMAIL'},200);
      }
      const code=body.code,verifier=body.verifier,password=body.password;
      if(typeof code!=='string'||!/^[A-Za-z0-9_-]{20,128}$/.test(code)||typeof verifier!=='string'||!CODE.test(verifier)||
         typeof password!=='string'||[...password].length<12||new TextEncoder().encode(password).length>72)
        return reply({error:'please_check_required_fields'},400);
      // A one-use authorization code bound to the browser’s verifier. Never take a bearer from the caller here.
      const exchange=await d.authRequest('token?grant_type=pkce','POST',{auth_code:code,code_verifier:verifier});
      if(exchange.status===429)return reply({error:'too_many_requests'},429);
      if(exchange.status>=500)return reply({error:'training_account_unavailable'},503);
      const data=await exchange.json().catch(()=>({})),access=data?.access_token;
      if(!exchange.ok||typeof access!=='string'||access.length>4096||!JWT.test(access)||!data?.user?.email_confirmed_at||
        data?.user?.is_anonymous===true)return reply({error:'invalid_recovery'},400);
      // Ordinary authenticated GoTrue endpoint under this identity, not service/admin password reset.
      const update=await d.authRequest('user','PUT',{password},access);
      if(update.status===429)return reply({error:'too_many_requests'},429);
      if(update.status>=500)return reply({error:'training_account_unavailable'},503);
      if(!update.ok)return reply({error:'invalid_recovery'},400);
      return reply({ok:true,status:'PASSWORD_UPDATED'},200);
    }catch{return reply({error:'training_account_unavailable'},503);}
  }
  const account=await resolve();
  if(!account)return reply({error:'training_account_required'},401);
  const now=new Date().toISOString();
  if(action==='training_account_accept_safety'){
    if(body.accepted!==true||body.version!==MEMBER_SAFETY_VERSION)return reply({error:'please_check_required_fields'},400);
    if(!(await allow('hema_safety_uid',account.id,8)))return reply({error:'too_many_requests'},429);
    if(!safetyAccepted(account)){
      const {error}=await api.auth.admin.updateUserById(account.id,{
        app_metadata:{druzina_safety_version:MEMBER_SAFETY_VERSION,druzina_safety_at:now},
      });
      if(error)return reply({error:'temporarily_unavailable'},503);
    }
    return reply({ok:true,safetyAccepted:true,safetyVersion:MEMBER_SAFETY_VERSION},200);
  }
  if(action==='training_account_history'){
    if(!(await allow('hema_history_uid',account.id,30)))return reply({error:'too_many_requests'},429);
    const {data,error}=await api.from('imperion_rsvp_submissions')
      .select('id,event_id,rsvp_status,payment_evidence_status,member_attended_at,data_controller,imperion_rsvp_events!inner(title,begins_at,community,category)')
      .eq('member_user_id',account.id).eq('email',account.email)
      .eq('imperion_rsvp_events.community','Družina Moravy').eq('imperion_rsvp_events.category','HEMA Training')
      .in('data_controller',[D,O]).gt('retention_until',now).order('created_at',{ascending:false}).limit(150);
    if(error)return reply({error:'temporarily_unavailable'},503);
    return reply({ok:true,email:account.email,safetyAccepted:safetyAccepted(account),safetyVersion:MEMBER_SAFETY_VERSION,registrations:(data||[]).map(safeRow).filter(Boolean)},200);
  }
  if(action==='training_account_claim'){
    let first,last;
    const eventId=String(body.eventId||'').trim(), code=String(body.code||'').trim();
    try{first=safeName(body.firstName);last=safeName(body.lastName);}catch{return reply({error:'invalid_payment_code'},400);}
    if(!EVENT.test(eventId)||!CODE.test(code))return reply({error:'invalid_payment_code'},400);
    if(!(await allow('hema_claim_uid',account.id,8)))return reply({error:'too_many_requests'},429);
    const event=await api.from('imperion_rsvp_events').select('event_id,category,community').eq('event_id',eventId).maybeSingle();
    if(event.error)return reply({error:'temporarily_unavailable'},503);
    if(!isMemberTraining(event.data))return reply({error:'invalid_payment_code'},400);
    // Both verified mailbox AND original status code are required; claim is
    // atomic and never reassigns an existing record, even on parallel requests.
    const {data,error}=await api.from('imperion_rsvp_submissions').update({member_user_id:account.id})
      .eq('event_id',eventId).eq('email',account.email).eq('first_name',first).eq('last_name',last)
      .eq('payment_status_token_hash',await tokenHash(code)).is('member_user_id',null)
      .in('data_controller',[D,O]).gt('retention_until',now).select('id').maybeSingle();
    if(error)return reply({error:'temporarily_unavailable'},503);
    if(!data)return reply({error:'invalid_payment_code'},400);
    return reply({ok:true,status:'LINKED'},200);
  }
  return reply({error:'invalid_request'},400);
}
