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
  let required=false, userEmail='', validation=null, catalogueLoaded=false, existingReceiptFor='';
  const read=(key)=>{try{return sessionStorage.getItem(key);}catch{return null;}};
  const write=(key,value)=>{try{if(value==null)sessionStorage.removeItem(key);else sessionStorage.setItem(key,value);return true;}catch{return false;}};
  function token(){
    try{
      const data=JSON.parse(read(KEY));
      if(data?.value?.length<=4096&&JWT.test(data.value)&&Date.now()<data.expiresAt)return data.value;
    }catch{}
    write(KEY,null);return '';
  }
  function consumeCallback(){
    if(!location.hash)return '';
    const params=new URLSearchParams(location.hash.slice(1));
    if(!['access_token','error','error_code','error_description','refresh_token'].some(k=>params.has(k)))return '';
    // Never let an auth fragment remain in address/history or be saved as a return route.
    history.replaceState(null,'',location.pathname+location.search);
    const value=params.get('access_token')||'', ttl=Number(params.get('expires_in'));
    if(params.get('token_type')!=='bearer'||!JWT.test(value)||value.length>4096||!Number.isFinite(ttl)||ttl<=0)return 'invalid_link';
    return write(KEY,JSON.stringify({value,expiresAt:Date.now()+Math.min(ttl,3600)*1000}))?'':'storage_unavailable';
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
      if(auth&&response.status===401){write(KEY,null);userEmail='';}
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
  function buttonText(lang,code){return (copy[lang]||copy.cs)[code==='training_account_email_mismatch'?4:1];}
  function blocked(events,email,legacy=false){
    if(!required||legacy||!events.some(isTraining))return '';
    if(!token()||!userEmail)return 'training_account_required';
    return userEmail===String(email||'').trim().toLowerCase()?'':'training_account_email_mismatch';
  }
  async function validate(){
    if(!token())return '';
    if(!validation){validation=send('training_account_history').then(v=>{userEmail=v.email;return userEmail;}).catch(()=>'').finally(()=>{validation=null;});}
    return validation;
  }
  // Existing RSVP form is reused, not duplicated. No booking URL carries a token.
  function showGate(event,lang,mode){
    const form=document.getElementById('rsvpForm'), details=document.getElementById('rsvpDetails');
    if(!form||!details)return;
    const field=document.getElementById('email');
    let note=document.getElementById('memberTrainingGate');
    if(!note){note=document.createElement('aside');note.id='memberTrainingGate';note.className='state';note.hidden=true;details.before(note);}
    const show=required&&mode==='FORM'&&isTraining(event);
    note.hidden=!show;note.replaceChildren();
    if(!show){existingReceiptFor='';if(field?.dataset.memberEmail){field.readOnly=false;delete field.dataset.memberEmail;}return;}
    const t=copy[lang]||copy.cs, link=document.createElement('a'), prompt=document.createElement('p');
    link.href=accountLink(lang,event.event_id);link.textContent=userEmail?t[0]:t[2];
    prompt.textContent=userEmail?t[3]:t[1];note.append(prompt,link);
    if(userEmail){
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
  window.ImperionTrainingAccount={API,isTraining,configure,authorizeOptions,blocked,buttonText,showGate,
    validate,send,consumeCallback,rememberNext,lastNext,resumeParams,hasSession:()=>!!token(),
    get configured(){return catalogueLoaded;},logout(){write(KEY,null);write(NEXT,null);userEmail='';}};
})();
