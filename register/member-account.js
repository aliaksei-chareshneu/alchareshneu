(() => {
  'use strict';
  const API='https://cmrknyhnnehyjpreehcf.supabase.co/functions/v1/imperion-register';
  const KEY='druzina-member-account-v1', NEXT=KEY+'-next';
  const JWT=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
  const EVENT=/^[A-Za-z0-9-]{2,100}$/;
  const copy={
    cs:['Osobní účet','Pro první i další trénink se přihlaste přes ověřený e-mail.','Otevřít účet','Pokračujete v osobním účtu.','Použijte ověřený e-mail osobního účtu.'],
    en:['Member account','Sign in with a verified email for your first and later training sessions.','Open your account','You are continuing in your member account.','Use your verified account email.'],
    ru:['Личный кабинет','Войдите по подтверждённой почте для первой и следующих тренировок.','Открыть личный кабинет','Вы продолжаете запись из личного кабинета.','Укажите подтверждённый адрес личного кабинета.'],
    uk:['Особистий кабінет','Увійдіть за підтвердженою поштою для першого й наступних тренувань.','Відкрити особистий кабінет','Ви продовжуєте запис з особистого кабінету.','Вкажіть підтверджену адресу особистого кабінету.'],
  };
  let required=false, userEmail='', safetyAccepted=false, validation=null, catalogueLoaded=false, existingReceiptFor='';
  const read=(key)=>{try{return sessionStorage.getItem(key);}catch{return null;}};
  const write=(key,value)=>{try{if(value==null)sessionStorage.removeItem(key);else sessionStorage.setItem(key,value);return true;}catch{return false;}};
  function token(){
    try{
      const data=JSON.parse(read(KEY));
      if(data?.value?.length<=4096&&JWT.test(data.value)&&Date.now()<data.expiresAt)return data.value;
    }catch{}
    write(KEY,null);return '';
  }
  function clearAuthFragment(){
    if(!location.hash)return '';
    const p=new URLSearchParams(location.hash.slice(1));
    if(!['access_token','error','error_code','error_description','refresh_token'].some(k=>p.has(k)))return '';
    // Confirmation proves the mailbox only. No bearer from an email URL creates a cabinet session.
    history.replaceState(null,'',location.pathname+location.search);
    return p.has('error')||p.has('error_code')?'invalid_link':'confirmed';
  }
  async function signIn(email,password){
    const data=await send('training_account_login',{email,password},false);
    const value=data.accessToken,ttl=Number(data.expiresIn);
    if(typeof value!=='string'||!JWT.test(value)||value.length>4096||!Number.isFinite(ttl)||ttl<=0)
      throw Error('temporarily_unavailable');
    if(!write(KEY,JSON.stringify({value,expiresAt:Date.now()+Math.min(ttl,3600)*1000})))
      throw Error('storage_unavailable');
  }
  const RECOVERY=KEY+'-pending-recovery', RECOVERY_CODE=/^[A-Za-z0-9_-]{20,128}$/;
  let recovery=null;
  const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
  async function startRecovery(email){
    const verifier=base64url(crypto.getRandomValues(new Uint8Array(32)));
    const challenge=base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
    if(!write(RECOVERY,JSON.stringify({verifier,expiresAt:Date.now()+3600000})))throw Error('storage_unavailable');
    try{await send('training_account_recovery_start',{email,challenge},false);}
    catch(e){write(RECOVERY,null);throw e;}
  }
  function consumeRecovery(){
    const url=new URL(location.href),code=url.searchParams.get('code');
    if(!code)return '';
    url.searchParams.delete('code');history.replaceState(null,'',url.pathname+url.search);
    let state;
    try{state=JSON.parse(read(RECOVERY));}catch{}
    write(RECOVERY,null);
    if(!RECOVERY_CODE.test(code)||!state?.verifier||Date.now()>=state.expiresAt)return 'invalid';
    recovery={code,verifier:state.verifier};
    write(KEY,null);userEmail='';safetyAccepted=false;
    return 'ready';
  }
  async function finishRecovery(password){
    if(!recovery)throw Error('invalid_recovery');
    const data=recovery;recovery=null;
    return send('training_account_recovery_finish',{...data,password},false);
  }
  const isTraining=(event)=>event?.category==='HEMA Training'&&event?.community==='Družina Moravy';
  function authorizeOptions(options,enabled=true){
    const value=enabled?token():'';
    if(!value)return options;
    const headers=new Headers(options.headers||{});
    headers.set('Authorization','Bearer '+value);
    return {...options,headers};
  }
  async function send(action,body={},auth=true){
    const response=await fetch(API,authorizeOptions({method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action,...body}),cache:'no-store',signal:AbortSignal.timeout(20000)},auth));
    const data=await response.json().catch(()=>({}));
    if(!response.ok||data.ok!==true){
      if(auth&&response.status===401){write(KEY,null);userEmail='';safetyAccepted=false;}
      throw Error(data.error||'temporarily_unavailable');
    }
    return data;
  }
  function configure(flag){required=flag===true;catalogueLoaded=true;}
  function resumeParams(lang,eventId){
    const query=new URLSearchParams({lang:copy[lang]?lang:'cs'});
    if(EVENT.test(eventId||'')){query.set('event',eventId);}
    return query;
  }
  function accountLink(lang,eventId){
    const localized=/\/register\/(?:en|ru|uk)\/(?:index\.html)?$/.test(location.pathname);
    return (localized?'../../':'../')+'druzina/ucet/?'+resumeParams(lang,eventId);
  }
  function rememberNext(lang,eventId){return write(NEXT,JSON.stringify({lang:copy[lang]?lang:'cs',eventId:EVENT.test(eventId||'')?eventId:''}));}
  function lastNext(){
    try{return JSON.parse(read(NEXT))||{};}catch{return {};}
  }
  function buttonText(lang,code){return code==='training_account_safety_required'?hasSafetyCopy(lang,true,copy.cs[1]):(copy[lang]||copy.cs)[code==='training_account_email_mismatch'?4:1];}
  function blocked(events,email,legacy=false){
    if(!required||legacy||!events.some(isTraining))return '';
    if(!token()||!userEmail)return 'training_account_required';
    if(userEmail!==String(email||'').trim().toLowerCase())return 'training_account_email_mismatch';
    return safetyAccepted?'':'training_account_safety_required';
  }
  async function validate(){
    if(!token())return '';
    if(!validation){validation=send('training_account_history').then(v=>{userEmail=v.email;safetyAccepted=v.safetyAccepted===true;return userEmail;}).catch(()=>'').finally(()=>{validation=null;});}
    return validation;
  }
  function syncSafety(events){
    const checkbox=document.getElementById('safety');
    const age=document.querySelector('input[name=age]:checked')?.value;
    const legacy=document.getElementById('paymentResumeToken')?.value?.trim();
    if(!checkbox)return;
    const reuse=!!(required&&userEmail&&safetyAccepted&&token()&&age==='adult'&&!legacy&&
      events.length&&events.every(isTraining));
    const box=checkbox.closest('.check');
    if(box)box.hidden=reuse;
    checkbox.disabled=reuse;
    checkbox.required=!reuse;
    if(reuse)checkbox.checked=false;
  }
  // Existing RSVP form is reused, not duplicated. No booking URL carries a token.
  function showGate(event,lang,mode){
    const form=document.getElementById('rsvpForm'), details=document.getElementById('rsvpDetails');
    if(!form||!details)return;
    syncSafety(event?[event]:[]);
    const field=document.getElementById('email');
    let note=document.getElementById('memberTrainingGate');
    if(!note){note=document.createElement('aside');note.id='memberTrainingGate';note.className='state';note.hidden=true;details.before(note);}
    const show=required&&mode==='FORM'&&isTraining(event);
    note.hidden=!show;note.replaceChildren();
    if(!show){existingReceiptFor='';if(field?.dataset.memberEmail){field.readOnly=false;delete field.dataset.memberEmail;}return;}
    const t=copy[lang]||copy.cs, link=document.createElement('a'), prompt=document.createElement('p');
    link.href=accountLink(lang,event.event_id);link.textContent=userEmail?t[0]:t[2];
    prompt.textContent=userEmail&&safetyAccepted?t[3]:hasSafetyCopy(lang,userEmail,t[1]);note.append(prompt,link);
    if(userEmail&&safetyAccepted){
      details.hidden=false;
      if(field){field.value=userEmail;field.readOnly=true;field.dataset.memberEmail='true';}
    }else{
      // A guest can see dates, not start a new registration. Keep old receipt
      // continuation accessible explicitly; the API validates its exact code.
      details.hidden=existingReceiptFor!==event.event_id;
      if(field?.dataset.memberEmail){field.readOnly=false;delete field.dataset.memberEmail;}
      if(Number(event.price_czk)>0&&details.hidden){
        const legacy=document.createElement('button');
        const literal={cs:'Mám kód starší přihlášky',en:'I have an existing application code',ru:'У меня есть код старой заявки',uk:'У мене є код попередньої заявки'};
        legacy.type='button';legacy.textContent=literal[lang]||literal.cs;
        legacy.addEventListener('click',()=>{
          existingReceiptFor=event.event_id;details.hidden=false;legacy.hidden=true;
          const payment=document.getElementById('checkoutPaymentDetails');
          if(payment)payment.open=true;
          document.getElementById('paymentResumeToken')?.focus();
        });
        note.append(' ',legacy);
      }
    }
  }
  function hasSafetyCopy(lang,email,fallback){
    return email?({cs:'Nejprve v účtu potvrďte pravidla bezpečnosti.',
      en:'First accept the safety rules in your account.',
      ru:'Сначала подтвердите правила безопасности в кабинете.',
      uk:'Спочатку підтвердьте правила безпеки в кабінеті.'})[lang]||fallback:fallback;
  }
  window.ImperionTrainingAccount={API,isTraining,configure,authorizeOptions,blocked,buttonText,showGate,
    validate,syncSafety,send,signIn,startRecovery,consumeRecovery,finishRecovery,clearAuthFragment,rememberNext,lastNext,resumeParams,hasSession:()=>!!token(),
    get configured(){return catalogueLoaded;},logout(){write(KEY,null);write(NEXT,null);userEmail='';safetyAccepted=false;}};
})();
