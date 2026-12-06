(() => {
 'use strict';
 const A=window.ImperionTrainingAccount,$=id=>document.getElementById(id);
 const Q=new URLSearchParams(location.search);
 const lang=['cs','en','ru','uk'].includes(Q.get('lang'))?Q.get('lang'):(A.lastNext().lang||'cs');
 const words={
  cs:['Osobní účet','Přihlášky na první i další trénink a přehled vašeho postupu.','Přihlášení e-mailem','Jednorázový odkaz dorazí e-mailem. Heslo není potřeba.','E-mail','Poslat přihlašovací odkaz','Odkaz otevřete ve stejném prohlížeči. Po zavření této karty se znovu přihlaste.','Odhlásit se z této karty','Váš další trénink','Vyberte termín. U placeného tréninku přiložte bankovní PDF. Přijetí PDF není potvrzení platby ani místa.','Vybrat termín','Moje přihlášky a účast','Účast se započítá teprve po potvrzení trenérem.','Připojit starší přihlášku','Použijte stejné jméno a e-mail jako v původní přihlášce a soukromý kód jejího stavu. Pokud kód chybí, obraťte se na pořadatele.','ID termínu','Jméno','Příjmení','Soukromý kód stavu','Připojit','Soukromí','Bezpečnost','Zpět na web','Zkontrolujte poštu, včetně spamu.','Odkaz je neplatný nebo vypršel. Vyžádejte nový.','Účet je dočasně nedostupný. Zkuste to později.','Zatím žádné připojené přihlášky.','Potvrzené návštěvy','Kód nebo původní údaje neodpovídají žádné dostupné přihlášce.','Přihláška připojena.','Příliš mnoho pokusů. Počkejte a zkuste znovu.','Stav žádosti','Ano','Možná','Ne','Bez platby','PDF přijato, platba se ověřuje','Platba ověřena','Doklad odmítnut','Účast ověřena','Účast zatím nepotvrzena','Obnovte přihlášení.'],
  en:['Member account','Book your first or later training and follow your progress.','Sign in by email','A one-time link will arrive by email. No password needed.','Email','Send sign-in link','Open the link in the same browser. Sign in again after closing this tab.','Sign out of this tab','Your next training','Choose a date. For paid sessions, attach your bank PDF. Receiving the PDF does not confirm payment or a place.','Choose a date','My applications and attendance','A visit counts only after an instructor confirms it.','Link an older application','Use the original name and email and its private status code. If you have no code, contact the organiser.','Event ID','First name','Last name','Private status code','Link application','Privacy','Safety','Back to site','Check your inbox, including spam.','The link is invalid or expired. Request a new one.','The account is temporarily unavailable. Try again later.','No linked applications yet.','Confirmed visits','The code or original details do not match an available application.','Application linked.','Too many attempts. Wait and try again.','Application status','Yes','Maybe','No','No payment needed','PDF received, payment being checked','Payment verified','Proof rejected','Attendance verified','Attendance not yet confirmed','Please sign in again.'],
  ru:['Личный кабинет','Первая и следующие тренировки, ваши заявки и прогресс.','Вход по электронной почте','Одноразовая ссылка придёт на почту. Пароль не нужен.','Почта','Прислать ссылку для входа','Откройте ссылку в этом же браузере. После закрытия вкладки потребуется войти снова.','Выйти из этой вкладки','Ваша следующая тренировка','Выберите дату. Для платной тренировки приложите банковский PDF. Получение PDF не подтверждает оплату или место.','Выбрать дату','Мои заявки и посещения','Посещение засчитывается только после подтверждения тренером.','Подключить старую заявку','Используйте имя, почту и приватный код статуса из исходной заявки. Если кода нет, обратитесь к организатору.','ID события','Имя','Фамилия','Приватный код статуса','Подключить','Конфиденциальность','Безопасность','Вернуться на сайт','Проверьте почту, включая спам.','Ссылка недействительна или истекла. Запросите новую.','Кабинет временно недоступен. Попробуйте позже.','Пока нет подключённых заявок.','Подтверждённые посещения','Код или исходные данные не совпадают с доступной заявкой.','Заявка подключена.','Слишком много попыток. Попробуйте позже.','Ответ на заявку','Да','Возможно','Нет','Оплата не нужна','PDF получен, идёт проверка оплаты','Оплата подтверждена','Документ отклонён','Посещение подтверждено','Посещение пока не подтверждено','Войдите снова.'],
  uk:['Особистий кабінет','Перше й наступні тренування, ваші заявки та поступ.','Вхід електронною поштою','Одноразове посилання надійде поштою. Пароль не потрібен.','Пошта','Надіслати посилання для входу','Відкрийте посилання в тому самому браузері. Після закриття вкладки ввійдіть знову.','Вийти з цієї вкладки','Ваше наступне тренування','Оберіть дату. Для платного тренування додайте банківський PDF. Отримання PDF не підтверджує оплату чи місце.','Обрати дату','Мої заявки та відвідування','Відвідування зараховується лише після підтвердження тренером.','Підключити стару заявку','Використайте ім’я, пошту й приватний код статусу з початкової заявки. Якщо коду немає, зверніться до організатора.','ID події','Ім’я','Прізвище','Приватний код статусу','Підключити','Приватність','Безпека','Повернутися на сайт','Перевірте пошту, включно зі спамом.','Посилання недійсне або застаріле. Запитайте нове.','Кабінет тимчасово недоступний. Спробуйте пізніше.','Поки немає підключених заявок.','Підтверджені відвідування','Код або початкові дані не збігаються з доступною заявкою.','Заявку підключено.','Забагато спроб. Спробуйте пізніше.','Відповідь у заявці','Так','Можливо','Ні','Оплата не потрібна','PDF отримано, оплата перевіряється','Оплату підтверджено','Документ відхилено','Відвідування підтверджено','Відвідування ще не підтверджено','Увійдіть знову.'],
 };
 const keys='title intro login emailHelp email send tab logout nextHeading how book history verifiedOnly claim claimHelp event first last code link privacy rules home sent invalid unavailable empty attendance badCode linked rate rsvp yes maybe no free proof paid rejected present pending session'.split(' ');
 const t=Object.fromEntries(keys.map((k,i)=>[k,(words[lang]||words.cs)[i]]));
 document.documentElement.lang=lang;
 document.title=t.title+' · Družina Moravy';
 document.querySelectorAll('[data-text]').forEach(node=>{node.textContent=t[node.dataset.text];});
 document.querySelectorAll('[data-lang]').forEach(node=>{
  node.href='?'+A.resumeParams(node.dataset.lang,Q.get('event')||A.lastNext().eventId);
  if(node.dataset.lang===lang)node.setAttribute('aria-current','page');
 });
 function message(s){$('message').textContent=s||'';}
 function hideAccount(){$('dashboard').hidden=true;$('identity').textContent='';$('progress').textContent='';$('myRegistrations').replaceChildren();$('claimForm').reset();}
 function showLogin(){hideAccount();$('login').hidden=false;}
 const translations={YES:'yes',MAYBE:'maybe',NO:'no',NOT_REQUIRED:'free',PROOF_RECEIVED:'proof',BANK_VERIFIED:'paid',REJECTED:'rejected'};
 const date=(iso)=>{try{return new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Prague'}).format(new Date(iso));}catch{return '';}};
 function draw(data){
  $('login').hidden=true;$('dashboard').hidden=false;
  $('identity').textContent=data.email;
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
 function consumeLogin(){
  const problem=A.consumeCallback();
  if(problem){message(problem==='invalid_link'?t.invalid:t.unavailable);}
  else{message('');}
  if(A.hasSession())void refresh();else showLogin();
 }
 if(Q.get('event')||Q.get('lang'))A.rememberNext(lang,Q.get('event')||A.lastNext().eventId);
 consumeLogin();
 // Email clients can reuse this existing tab, resulting in a fragment-only navigation.
 window.addEventListener('hashchange',()=>{if(location.hash)consumeLogin();});
 $('magic').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter||$('magic').querySelector('button');button.disabled=true;message('');
  A.rememberNext(lang,Q.get('event')||A.lastNext().eventId);
  try{await A.send('training_account_link',{email:$('memberEmail').value},false);message(t.sent);}
  catch(errorValue){message(error(errorValue));}
  finally{button.disabled=false;}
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
