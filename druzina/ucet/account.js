(() => {
 'use strict';
 const A=window.ImperionTrainingAccount,$=id=>document.getElementById(id);
 const Q=new URLSearchParams(location.search);
 const lang=['cs','en','ru','uk'].includes(Q.get('lang'))?Q.get('lang'):(A.lastNext().lang||'cs');
 const words={
  cs:['Osobní účet','Přihlášky na první i další trénink a přehled vašeho postupu.','Přihlášení e-mailem','Použijte ověřený e-mail a heslo.','E-mail','Přihlásit se','Po zavření této karty se znovu přihlaste.','Odhlásit se z této karty','Váš další trénink','Vyberte termín. U placeného tréninku přiložte bankovní PDF. Přijetí PDF není potvrzení platby ani místa.','Vybrat termín','Moje přihlášky a účast','Účast se započítá teprve po potvrzení trenérem.','Připojit starší přihlášku','Použijte stejné jméno a e-mail jako v původní přihlášce a soukromý kód jejího stavu. Pokud kód chybí, obraťte se na pořadatele.','ID termínu','Jméno','Příjmení','Soukromý kód stavu','Připojit','Soukromí','Bezpečnost','Zpět na web','Zkontrolujte poštu, včetně spamu.','Odkaz je neplatný nebo vypršel. Vyžádejte nový.','Účet je dočasně nedostupný. Zkuste to později.','Zatím žádné připojené přihlášky.','Potvrzené návštěvy','Kód nebo původní údaje neodpovídají žádné dostupné přihlášce.','Přihláška připojena.','Příliš mnoho pokusů. Počkejte a zkuste znovu.','Stav žádosti','Ano','Možná','Ne','Bez platby','PDF přijato, platba se ověřuje','Platba ověřena','Doklad odmítnut','Účast ověřena','Účast zatím nepotvrzena','Obnovte přihlášení.'],
  en:['Member account','Book your first or later training and follow your progress.','Sign in by email','Use your verified email and password.','Email','Sign in','Sign in again after closing this tab.','Sign out of this tab','Your next training','Choose a date. For paid sessions, attach your bank PDF. Receiving the PDF does not confirm payment or a place.','Choose a date','My applications and attendance','A visit counts only after an instructor confirms it.','Link an older application','Use the original name and email and its private status code. If you have no code, contact the organiser.','Event ID','First name','Last name','Private status code','Link application','Privacy','Safety','Back to site','Check your inbox, including spam.','The link is invalid or expired. Request a new one.','The account is temporarily unavailable. Try again later.','No linked applications yet.','Confirmed visits','The code or original details do not match an available application.','Application linked.','Too many attempts. Wait and try again.','Application status','Yes','Maybe','No','No payment needed','PDF received, payment being checked','Payment verified','Proof rejected','Attendance verified','Attendance not yet confirmed','Please sign in again.'],
  ru:['Личный кабинет','Первая и следующие тренировки, ваши заявки и прогресс.','Вход по электронной почте','Введите подтверждённый адрес и пароль.','Почта','Войти','После закрытия вкладки потребуется войти снова.','Выйти из этой вкладки','Ваша следующая тренировка','Выберите дату. Для платной тренировки приложите банковский PDF. Получение PDF не подтверждает оплату или место.','Выбрать дату','Мои заявки и посещения','Посещение засчитывается только после подтверждения тренером.','Подключить старую заявку','Используйте имя, почту и приватный код статуса из исходной заявки. Если кода нет, обратитесь к организатору.','ID события','Имя','Фамилия','Приватный код статуса','Подключить','Конфиденциальность','Безопасность','Вернуться на сайт','Проверьте почту, включая спам.','Ссылка недействительна или истекла. Запросите новую.','Кабинет временно недоступен. Попробуйте позже.','Пока нет подключённых заявок.','Подтверждённые посещения','Код или исходные данные не совпадают с доступной заявкой.','Заявка подключена.','Слишком много попыток. Попробуйте позже.','Ответ на заявку','Да','Возможно','Нет','Оплата не нужна','PDF получен, идёт проверка оплаты','Оплата подтверждена','Документ отклонён','Посещение подтверждено','Посещение пока не подтверждено','Войдите снова.'],
  uk:['Особистий кабінет','Перше й наступні тренування, ваші заявки та поступ.','Вхід електронною поштою','Введіть підтверджену адресу й пароль.','Пошта','Увійти','Після закриття вкладки ввійдіть знову.','Вийти з цієї вкладки','Ваше наступне тренування','Оберіть дату. Для платного тренування додайте банківський PDF. Отримання PDF не підтверджує оплату чи місце.','Обрати дату','Мої заявки та відвідування','Відвідування зараховується лише після підтвердження тренером.','Підключити стару заявку','Використайте ім’я, пошту й приватний код статусу з початкової заявки. Якщо коду немає, зверніться до організатора.','ID події','Ім’я','Прізвище','Приватний код статусу','Підключити','Приватність','Безпека','Повернутися на сайт','Перевірте пошту, включно зі спамом.','Посилання недійсне або застаріле. Запитайте нове.','Кабінет тимчасово недоступний. Спробуйте пізніше.','Поки немає підключених заявок.','Підтверджені відвідування','Код або початкові дані не збігаються з доступною заявкою.','Заявку підключено.','Забагато спроб. Спробуйте пізніше.','Відповідь у заявці','Так','Можливо','Ні','Оплата не потрібна','PDF отримано, оплата перевіряється','Оплату підтверджено','Документ відхилено','Відвідування підтверджено','Відвідування ще не підтверджено','Увійдіть знову.'],
 };
 const keys='title intro login emailHelp email send tab logout nextHeading how book history verifiedOnly claim claimHelp event first last code link privacy rules home sent invalid unavailable empty attendance badCode linked rate rsvp yes maybe no free proof paid rejected present pending session'.split(' ');
 const t=Object.fromEntries(keys.map((k,i)=>[k,(words[lang]||words.cs)[i]]));
 const authWords={
  cs:['Přihlášení e-mailem a heslem','Použijte ověřený e-mail a heslo.','Přihlásit se','Po zavření této karty se znovu přihlaste.','Heslo','Vytvořit účet','Heslo (minimálně 12 znaků)','E-mail nebo heslo není správné, nebo e-mail ještě není potvrzený.','Ověřovací odkaz byl zpracován. Nyní se přihlaste heslem.','Zkontrolujte zadané údaje; některé znaky zabírají více místa.'],
  en:['Sign in with email and password','Use your verified email and password.','Sign in','Sign in again after closing this tab.','Password','Create account','Password (at least 12 characters)','Email or password is wrong, or the email is not confirmed.','Verification link processed. Now sign in with your password.','Check the entered details; some characters take up more space.'],
  ru:['Вход по почте и паролю','Введите подтверждённый адрес и пароль.','Войти','После закрытия вкладки потребуется войти снова.','Пароль','Создать аккаунт','Пароль (не менее 12 знаков)','Неверная почта или пароль либо почта ещё не подтверждена.','Ссылка проверки обработана. Теперь войдите по паролю.','Проверьте введённые данные: некоторые символы занимают больше места.'],
  uk:['Вхід за поштою і паролем','Введіть підтверджену адресу й пароль.','Увійти','Після закриття вкладки ввійдіть знову.','Пароль','Створити обліковий запис','Пароль (щонайменше 12 знаків)','Хибна пошта чи пароль або адресу ще не підтверджено.','Посилання перевірки оброблено. Тепер увійдіть із паролем.','Перевірте введені дані: деякі символи займають більше місця.'],
 };
 ['login','emailHelp','send','tab','password','newAccount','newPassword','badLogin','verifiedEmail','checkInput'].forEach((key,i)=>t[key]=authWords[lang][i]);
 const safetyCopy={
  cs:['Než poprvé přijdete','Souhlasím s uvedenými pravidly bezpečnosti.','Potvrdit jednou'],
  en:['Before your first visit','I accept the linked safety rules.','Accept once'],
  ru:['Перед первым посещением','Я принимаю правила безопасности по ссылке.','Подтвердить один раз'],
  uk:['Перед першим відвідуванням','Я приймаю правила безпеки за посиланням.','Підтвердити один раз'],
 };
 ['safetyTitle','safetyConsent','safetySave'].forEach((key,i)=>t[key]=safetyCopy[lang][i]);
 const recoveryCopy={
  cs:['Zapomenuté heslo','Odkaz ze zprávy otevřete v této kartě.','Poslat odkaz pro obnovu','Nastavit nové heslo','Heslo bylo změněno. Přihlaste se novým heslem.','Odkaz je neplatný nebo již použitý. Vyžádejte nový.'],
  en:['Forgot password','Open the email link in this tab.','Send reset link','Set new password','Password changed. Sign in with your new password.','This link is invalid or used. Request a new one.'],
  ru:['Забыли пароль','Откройте ссылку из письма в этой вкладке.','Прислать ссылку восстановления','Установить новый пароль','Пароль изменён. Войдите с новым паролем.','Ссылка недействительна или уже использована. Запросите новую.'],
  uk:['Забули пароль','Відкрийте посилання з листа у цій вкладці.','Надіслати посилання відновлення','Встановити новий пароль','Пароль змінено. Увійдіть з новим паролем.','Посилання недійсне або вже використане. Запитайте нове.'],
 };
 ['forgot','sameTab','resetRequest','resetConfirm','resetDone','resetInvalid'].forEach((key,i)=>t[key]=recoveryCopy[lang][i]);
 document.querySelectorAll('[data-auth-text]').forEach(n=>{n.textContent=t[n.dataset.authText];});
 document.documentElement.lang=lang;
 document.querySelectorAll('[data-account-rules]').forEach(node=>{node.href='../rules/#'+lang;});
 document.querySelectorAll('[data-account-privacy]').forEach(node=>{node.href='../../register/privacy/?lang='+lang;});
 document.title=t.title+' · Družina Moravy';
 document.querySelectorAll('[data-text]').forEach(node=>{node.textContent=t[node.dataset.text];});
 document.querySelectorAll('[data-lang]').forEach(node=>{
  node.href='?'+A.resumeParams(node.dataset.lang,Q.get('event')||A.lastNext().eventId);
  if(node.dataset.lang===lang)node.setAttribute('aria-current','page');
 });
 function message(s){$('message').textContent=s||'';}
 let safetyVersion='';
 function hideAccount(){safetyVersion='';$('memberSafetyForm').reset();$('dashboard').hidden=true;$('identity').textContent='';$('progress').textContent='';$('myRegistrations').replaceChildren();$('claimForm').reset();}
 function showLogin(){hideAccount();$('login').hidden=false;}
 const translations={YES:'yes',MAYBE:'maybe',NO:'no',NOT_REQUIRED:'free',PROOF_RECEIVED:'proof',BANK_VERIFIED:'paid',REJECTED:'rejected'};
 const date=(iso)=>{try{return new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Prague'}).format(new Date(iso));}catch{return '';}};
 function draw(data){
  $('login').hidden=true;$('dashboard').hidden=false;
  $('identity').textContent=data.email;
  safetyVersion=data.safetyVersion||'';
  $('memberSafety').hidden=data.safetyAccepted===true;
  $('memberNext').hidden=data.safetyAccepted!==true;
  const next=Q.get('event')||A.lastNext().eventId;
  const booking=A.resumeParams(lang,next);booking.set('training','1');
  $('book').href='../../register/?'+booking;
  const rows=Array.isArray(data.registrations)?data.registrations:[];
  $('progress').textContent=t.attendance+': '+rows.filter(row=>row.attendedAt).length;
  const list=$('myRegistrations');list.replaceChildren();
  if(!rows.length){const p=document.createElement('li');p.textContent=t.empty;list.append(p);}
  for(const row of rows){
   const li=document.createElement('li'),title=document.createElement('strong'),meta=document.createElement('span'), status=document.createElement('span');
   title.textContent=row.title||row.eventId;
   meta.textContent=[date(row.beginsAt),row.controller==='OSVC'?'Aliaksei Chareshneu (OSVČ)':'Družina Moravy, z. s.',row.eventId].filter(Boolean).join(' · ');
   status.textContent=[t[translations[row.rsvp]]?t.rsvp+': '+t[translations[row.rsvp]]:'',t[translations[row.payment]],row.attendedAt?t.present:t.pending].filter(Boolean).join(' · ');
   li.append(title,meta,status);list.append(li);
  }
 }
 function error(error){return error.message==='too_many_requests'?t.rate:error.message==='training_account_required'?t.session:error.message==='invalid_payment_code'?t.badCode:t.unavailable;}
 async function refresh(){
  try{draw(await A.send('training_account_history'));}
  catch(e){showLogin();message(error(e));}
 }
 function recoveryUI(enabled){
  $('memberLogin').hidden=enabled;$('signupBox').hidden=enabled;$('recoveryRequest').hidden=enabled;
  $('recoverFinish').hidden=!enabled;
 }
 function consumeLogin(){
  const recover=A.consumeRecovery();
  if(recover){showLogin();recoveryUI(recover==='ready');message(recover==='invalid'?t.resetInvalid:'');return;}
  const confirmation=A.clearAuthFragment();
  message(confirmation==='invalid_link'?t.invalid:confirmation==='confirmed'?t.verifiedEmail:'');
  if(A.hasSession())void refresh();else showLogin();
 }
 if(Q.get('event')||Q.get('lang'))A.rememberNext(lang,Q.get('event')||A.lastNext().eventId);
 consumeLogin();
 window.addEventListener('hashchange',()=>{if(location.hash)consumeLogin();});
 async function authSubmit(e,signup){
  e.preventDefault();const button=e.submitter||e.currentTarget.querySelector('button');button.disabled=true;message('');
  const email=$(signup?'newEmail':'memberEmail'),password=$(signup?'newPassword':'memberPassword');
  A.rememberNext(lang,Q.get('event')||A.lastNext().eventId);
  try{
   if(signup){await A.send('training_account_signup',{email:email.value,password:password.value},false);message(t.sent);}
   else{await A.signIn(email.value,password.value);await refresh();}
  }catch(e){message(e.message==='invalid_credentials'?t.badLogin:e.message==='please_check_required_fields'?t.checkInput:error(e));}
  finally{password.value='';button.disabled=false;}
 }
 $('memberLogin').addEventListener('submit',e=>authSubmit(e,false));
 $('memberSignup').addEventListener('submit',e=>authSubmit(e,true));
 $('memberSafetyForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter||e.currentTarget.querySelector('button');button.disabled=true;message('');
  try{await A.send('training_account_accept_safety',{accepted:$('memberAcceptSafety').checked,version:safetyVersion});await refresh();}
  catch(e){message(error(e));}
  finally{button.disabled=false;}
 });
 $('recoverStart').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;message('');
  try{await A.startRecovery($('recoverEmail').value);message(t.sent);}
  catch(e){message(error(e));}
  finally{button.disabled=false;}
 });
 $('recoverFinish').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;message('');
  try{await A.finishRecovery($('resetPassword').value);message(t.resetDone);}
  catch(e){message(e.message==='invalid_recovery'?t.resetInvalid:error(e));}
  finally{$('resetPassword').value='';recoveryUI(false);button.disabled=false;}
 });
 $('claimForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter||$('claimForm').querySelector('button');button.disabled=true;message('');
  const fields=Object.fromEntries(new FormData(e.currentTarget));
  try{await A.send('training_account_claim',fields);e.target.reset();message(t.linked);await refresh();}
  catch(errorValue){if(!A.hasSession())showLogin();message(error(errorValue));}
  finally{button.disabled=false;}
 });
 $('logout').addEventListener('click',()=>{A.logout();showLogin();message('');});
 // Avoid displaying an expired/bfcached private view after returning to this tab.
 window.addEventListener('pageshow', e=>{if(e.persisted&&!A.hasSession())showLogin();});
})();
