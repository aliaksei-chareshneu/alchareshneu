/* Current 9 November 2026 Druzina individual tariffs.
 * Sole registration form: intake -> individually approved private quote -> PDF.
 * No cash is marked paid until a separate bank readback.
 */
(function(){
  'use strict';
  const API='https://cmrknyhnnehyjpreehcf.supabase.co/functions/v1/imperion-register';
  const PRICE_NAMES={STANDARD:{cs:'První / standardní',en:'First / standard',ru:'Первое / обычное',uk:'Перше / звичайне'},SENIOR:{cs:'Senior (po ověření)',en:'Senior (verified only)',ru:'Senior (после проверки)',uk:'Senior (після перевірки)'},STARTER4:{cs:'Starter 4 (4 tréninky)',en:'Starter 4 (4 sessions)',ru:'Starter 4 (4 занятия)',uk:'Starter 4 (4 заняття)'}};
  const T={
    cs:{heading:'Cena a doklad o platbě tréninku',choose:'Požadovaný tarif',intro:'Základní cena za 2 h: první návštěva 240 Kč, ověřený Senior 120 Kč; Starter 4 = 800 Kč za čtyři tréninky / 30 dnů. Po prvním zaplaceném a absolvovaném tréninku lze do 48 hodin doplatit 560 Kč na Starter 4. Toto navýšení balíčku vyžaduje zvláštní ověření.',late:'Standardně je nutné odeslat platbu a nahrát PDF nejpozději 48 hodin před tréninkem. Pozdější přihlášku lze přijmout jen po individuálním písemném schválení a s příplatkem 25 %.',notReady:'Platba zatím není otevřena. Odešlete přihlášku; po osobním písemném schválení částky a účtu a bankovním převodu nahrajete PDF potvrzení (max. 5 MB) sem do stejného formuláře. PDF není bankovní potvrzení připsání. Neplaťte ani necestujte před schválením.',ready:'Příjemce a účet zobrazíme až po potvrzení účasti a kontrole vašeho osobního kódu.',codeLabel:'Osobní kód předchozí žádosti (jen pro již podané žádosti)',codeHelp:'Noví zájemci ponechají prázdné a odešlou první žádost. Uschovejte si jednorázový kód, který získáte.',check:'Ověřit schválenou částku a účet',checking:'Ověřuji…',checkFirst:'Nejdříve ověřte svou cenu a platební údaje.',approved:'Individuálně schválený tarif: {tier}. Základ {base} Kč + příplatek {fee} Kč = CELKEM {total} Kč. Příjemce: {recipient}. Účet: {account}. Peníze odešlete pouze po písemném potvrzení organizátorem.',pdf:'PDF potvrzení bankovního převodu (max. 5 MB) *',pdfHelp:'JEDINÝM přijímaným potvrzením o odeslání platby je PDF z banky nahrané do tohoto formuláře (max. 5 MB). Zpráva, že jste zaplatili, screenshot ani samotná přihláška nestačí. Skryjte nesouvisející údaje. PDF samo neprokazuje připsání: peníze musí dorazit před začátkem tréninku a pořadatel je ověří.',pending:'Neplatný kód, nezaúčtovaná osobní nabídka nebo uzavřený termín; organizátor musí nejprve potvrdit účast.',changed:'Cena či 48hodinová hranice se změnila. Ověřte částku znovu.',receipt:'PDF přijato ke kontrole. Platba ani účast zatím nejsou potvrzeny.',codeReceipt:'Uložte tento soukromý jednorázový kód. Po písemném potvrzení organizátorem jej zadejte do stejného formuláře a ověřte nabídku. Kód není potvrzení místa.'},
    en:{heading:'Training price and bank transfer PDF',choose:'Requested training tariff',intro:'Two-hour base prices: first visit CZK 240, verified Senior CZK 120; Starter 4 is CZK 800 for four sessions within 30 days. After your first paid and attended session, a verified upgrade within 48 hours costs another CZK 560.',late:'For a standard booking, send the bank transfer and upload its PDF at least 48 hours before training. Late requests need individual written approval and carry a 25% surcharge.',notReady:'Payments are not open yet. Submit an enquiry; after personal written approval of the payee and amount and a bank transfer, upload a PDF receipt (max 5 MB) here in the same form. The PDF is not proof of cleared funds. Do not pay or travel before approval.',ready:'Recipient and bank account appear only after individual approval and private-code verification.',codeLabel:'Private code from an earlier request (existing applicants only)',codeHelp:'New applicants leave this blank and submit the form first. Save the one-time code you receive.',check:'Check approved total and bank account',checking:'Checking…',checkFirst:'Check your approved quote and bank account first.',approved:'Individually approved rate: {tier}. Base CZK {base} + surcharge CZK {fee} = TOTAL CZK {total}. Recipient: {recipient}. Account: {account}. Transfer only after written organiser confirmation.',pdf:'Bank transfer proof (PDF, max. 5 MB) *',pdfHelp:'The ONLY accepted notice that you have sent a payment is a bank-issued PDF uploaded through this form (max 5 MB). A chat message saying you paid, a screenshot or registration alone does not count. Redact unrelated details. A PDF does not prove bank settlement: funds must arrive before training starts and the organiser will check them.',pending:'No approved personal quote for this code or session. Contact the organiser for individual confirmation.',changed:'The price or 48-hour window changed. Check your quote again.',receipt:'PDF received for review. Neither funds nor attendance are verified.',codeReceipt:'Save this private one-time code. Once the organiser confirms in writing, return to the same form, enter it and check your quote. This is not a booked seat.'},
    ru:{heading:'Цена тренировки и PDF подтверждения оплаты',choose:'Запрашиваемый тариф',intro:'За 2 часа: первое занятие 240 Kč, подтверждённый Senior 120 Kč; Starter 4 — 800 Kč за четыре занятия в течение 30 дней. После первого оплаченного и посещённого занятия можно в течение 48 часов перейти на Starter 4, доплатив 560 Kč после проверки.',late:'Для обычной записи необходимо отправить перевод и загрузить PDF не позднее чем за 48 часов до тренировки. Поздняя запись возможна только после индивидуального письменного согласования и с доплатой 25%.',notReady:'Приём платежей пока закрыт. Отправьте заявку; после личного письменного одобрения суммы и получателя и банковского перевода загрузите PDF квитанции (до 5 МБ) сюда же, в ту же форму. PDF не подтверждает зачисление средств. До одобрения не платите и не приезжайте.',ready:'Получатель и банковский счёт доступны только после персонального подтверждения и проверки кода.',codeLabel:'Личный код предыдущей заявки (для повторного входа)',codeHelp:'Если записываетесь впервые, оставьте код пустым и отправьте заявку, затем сохраните полученный одноразовый код.',check:'Проверить утверждённую сумму и банковский счёт',checking:'Проверяем…',checkFirst:'Сначала проверьте лично подтверждённую стоимость и реквизиты.',approved:'Подтверждённый тариф: {tier}. База {base} Kč + доплата {fee} Kč = ИТОГО {total} Kč. Получатель: {recipient}. Счёт: {account}. Переводить только после письменного подтверждения организатора.',pdf:'PDF подтверждения банковского перевода (макс. 5 МБ) *',pdfHelp:'ЕДИНСТВЕННОЕ принимаемое уведомление об отправленной оплате — PDF из банка, загруженный через эту форму (до 5 МБ). Сообщения «я оплатил», скриншота или одной заявки недостаточно. Скройте посторонние данные. PDF не доказывает зачисление: деньги должны поступить до начала тренировки, организатор проверит счёт.',pending:'По этому коду ещё нет персонально утверждённой суммы или занятие не открыто. Требуется подтверждение организатора.',changed:'Сумма или 48-часовая граница изменились. Проверьте расчёт заново.',receipt:'PDF получен на проверку. Деньги и участие пока не подтверждены.',codeReceipt:'Сохраните этот личный одноразовый код. После письменного подтверждения организатора вернитесь в ту же форму, введите код и проверьте сумму. Код не является бронированием.'},
    uk:{heading:'Вартість тренування та PDF підтвердження оплати',choose:'Бажаний тариф',intro:'За 2 години: перше заняття 240 Kč, підтверджений Senior 120 Kč; Starter 4 — 800 Kč за чотири заняття протягом 30 днів. Після першого оплаченого та відвіданого заняття можна протягом 48 годин перейти на Starter 4, доплативши 560 Kč після перевірки.',late:'Для звичайного запису потрібно надіслати переказ і завантажити PDF не пізніше ніж за 48 годин до тренування. Пізня заявка можлива лише після індивідуального письмового погодження та з доплатою 25%.',notReady:'Оплату наразі закрито. Надішліть заявку; після особистого письмового погодження суми й одержувача та банківського переказу завантажте PDF квитанції (до 5 МБ) сюди ж, у ту саму форму. PDF не підтверджує надходження коштів. До погодження не сплачуйте і не приїжджайте.',ready:'Одержувач і рахунок доступні лише після персонального погодження та перевірки коду.',codeLabel:'Особистий код попередньої заявки (для повторного входу)',codeHelp:'Якщо записуєтеся вперше, залиште поле порожнім, надішліть заявку і збережіть одноразовий код.',check:'Перевірити погоджену суму й банківський рахунок',checking:'Перевіряємо…',checkFirst:'Спочатку перевірте персонально підтверджену суму та реквізити.',approved:'Підтверджений тариф: {tier}. База {base} Kč + доплата {fee} Kč = РАЗОМ {total} Kč. Одержувач: {recipient}. Рахунок: {account}. Переказуйте лише після письмового підтвердження організатора.',pdf:'PDF підтвердження банківського переказу (до 5 МБ) *',pdfHelp:'ЄДИНЕ прийнятне повідомлення про відправлену оплату — PDF з банку, завантажений через цю форму (до 5 МБ). Повідомлення «я заплатив», скриншот або сама заявка не підходять. Приховайте сторонні дані. PDF не доводить зарахування: кошти мають надійти до початку тренування, організатор перевірить рахунок.',pending:'Для цього коду ще немає персонально погодженої суми або тренування не відкрите. Потрібне підтвердження організатора.',changed:'Сума або 48-годинна межа змінились. Перевірте розрахунок знову.',receipt:'PDF отримано на перевірку. Кошти та участь ще не підтверджені.',codeReceipt:'Збережіть цей особистий одноразовий код. Після письмового підтвердження організатора поверніться до тієї самої форми, введіть код і перевірте суму. Код не є бронюванням.'}
  };
  const OSVC_TEXT={
    cs:{heading:'Platba za průvodcovskou akci',intro:'Cena je za vybranou akci, bez automatického příplatku a bez klubových tarifů.',notReady:'Platba zatím není otevřena. Odešlete nezávaznou přihlášku. Neplaťte a necestujte bez písemného potvrzení pořadatele.',ready:'Bankovní údaje OSVČ se zobrazí jen po osobním schválení vaší žádosti.',approved:'Schválená cena {total} Kč. Příjemce OSVČ: {recipient}. Účet: {account}. Plaťte až po písemném potvrzení pořadatele.',receipt:'PDF bylo přijato, ale banka ani místo dosud nebyly potvrzeny.',codeReceipt:'Uložte si soukromý kód. Použijte jej k pozdějšímu ověření ceny a stavu účasti. Samotný kód není vstupenka.',statusCheck:'Ověřit stav platby a účasti',statusWaiting:'Kontroluji stav…',statusPending:'Přihláška přijata; platba zatím není ověřena.',statusProof:'PDF přijato; bankovní připsání zatím není ověřeno.',statusPaid:'Banka potvrdila připsání; místo ještě čeká na potvrzení.',statusConfirmed:'Platba připsána a místo na vybrané akci potvrzeno.',statusInvalid:'Kód nebo údaje nebyly ověřeny.'},
    en:{heading:'Guided-event payment',intro:'Fixed price for the selected event. Club plans and training surcharges do not apply.',notReady:'Payment is not open yet. Enquire first. Do not pay or travel until the organiser confirms in writing.',ready:'The OSVC bank details appear only after individual approval.',approved:'Approved amount CZK {total}. OSVC payee: {recipient}. Account: {account}. Transfer only after written organiser approval.',receipt:'PDF received; funds and the place remain unverified.',codeReceipt:'Keep this private code to check your approved quote and booking status later. The code is not a ticket.',statusCheck:'Check payment and booking status',statusWaiting:'Checking…',statusPending:'Request received; no bank credit verified yet.',statusProof:'PDF received; bank settlement not yet verified.',statusPaid:'Bank credit verified; place not yet confirmed.',statusConfirmed:'Funds received and a place confirmed for this event.',statusInvalid:'Unable to verify the code or contact details.'},
    ru:{heading:'Оплата экскурсии',intro:'Стоимость относится к выбранному мероприятию. Клубные тарифы и доплата за позднюю тренировку не применяются.',notReady:'Приём оплаты пока закрыт. Отправьте заявку. Не переводите деньги и не приезжайте без письменного подтверждения организатора.',ready:'Реквизиты OSVČ выдаются только после индивидуального одобрения заявки.',approved:'Согласованная сумма {total} Kč. Получатель OSVČ: {recipient}. Счёт: {account}. Переводить только после письменного подтверждения.',receipt:'PDF получен, поступление денег и место пока не подтверждены.',codeReceipt:'Сохраните личный код для проверки суммы и статуса заявки. Код сам по себе не является билетом.',statusCheck:'Проверить оплату и место',statusWaiting:'Проверяем…',statusPending:'Заявка получена, банк пока не подтвердил поступление.',statusProof:'PDF получен, банковское зачисление ещё не подтверждено.',statusPaid:'Деньги зачислены, место ещё не подтверждено.',statusConfirmed:'Оплата поступила, место на мероприятии подтверждено.',statusInvalid:'Не удалось проверить код или контактные данные.'},
    uk:{heading:'Оплата екскурсії',intro:'Ціна стосується конкретного заходу; клубні тарифи й доплата за тренування не застосовуються.',notReady:'Оплату ще не відкрито. Надішліть заявку. Не сплачуйте та не вирушайте без письмового підтвердження організатора.',ready:'Реквізити OSVČ доступні лише після індивідуального погодження.',approved:'Погоджена сума {total} Kč. Одержувач OSVČ: {recipient}. Рахунок: {account}. Сплачуйте лише після письмового погодження.',receipt:'PDF отримано, але надходження коштів та місце ще не підтверджені.',codeReceipt:'Збережіть приватний код для перевірки суми та статусу. Код сам по собі не є квитком.',statusCheck:'Перевірити оплату й участь',statusWaiting:'Перевіряю…',statusPending:'Заявку отримано, банківський платіж ще не перевірено.',statusProof:'PDF отримано, зарахування коштів ще не перевірено.',statusPaid:'Кошти надійшли, місце ще не підтверджено.',statusConfirmed:'Оплату отримано, місце на заході підтверджено.',statusInvalid:'Не вдалося перевірити код або контактні дані.'}
  };
  // A personal HEMA service is a different purchase from association dues.
  // Require the participant to opt in before revealing the OSVC bank and QR.
  const HEMA_PERSONAL={
    cs:{title:'Platba za osobní lekci HEMA (OSVČ)',intro:'Poskytovatel: Aliaksei Chareshneu (OSVČ), nikoli Družina Moravy, z. s. Ceny: standardní / ověřený Senior, s příplatkem při přihlášení do 48 hodin. Není to platba členství ani klubových poplatků.',ready:'Platba otevřena. Potvrďte osobního poskytovatele, zadejte svůj soukromý kód a zobrazte Raiffeisenbank a QR. Úhrada sama nepotvrzuje místo.',consent:'Souhlasím s touto samostatnou osobní službou Aliakseie Chareshneua (OSVČ) za uvedenou cenu. Rozumím, že nejde o platbu Družina Moravy, z. s., ani o potvrzení rezervace.',missing:'Pro zobrazení účtu potvrďte poskytovatele OSVČ a cenu.'},
    en:{title:'Payment for personal HEMA lessons (sole trader)',intro:'Provider: Aliaksei Chareshneu (OSVČ), not Družina Moravy, z. s. Standard / verified Senior pricing, with surcharge within 48 hours. This is not an association membership payment.',ready:'Payments open. Accept the personal provider, enter your private code and view the Raiffeisenbank QR. A transfer alone does not confirm your place.',consent:'I accept this separate personal service provided by Aliaksei Chareshneu (OSVČ) at the displayed price. This does not pay Družina Moravy, z. s. dues and does not confirm a booking.',missing:'Accept the OSVČ service provider and the stated price to view payment details.'},
    ru:{title:'Оплата личного занятия HEMA (OSVČ)',intro:'Продавец: Aliaksei Chareshneu (OSVČ), а не Družina Moravy z. s. Тарифы: стандартный / подтверждённый Senior, с доплатой при записи менее чем за 48 часов. Это не оплата членства в объединении.',ready:'Приём оплаты открыт. Согласитесь с личным поставщиком услуги, введите свой код и получите QR Raiffeisenbank. Перевод сам по себе не подтверждает место.',consent:'Я согласен приобрести отдельную личную услугу у Aliaksei Chareshneu (OSVČ) по указанной цене. Это не оплата членства Družina Moravy z. s. и не подтверждение бронирования.',missing:'Подтвердите личного продавца OSVČ и указанную стоимость, чтобы увидеть реквизиты.'},
    uk:{title:'Оплата особистого заняття HEMA (OSVČ)',intro:'Постачальник: Aliaksei Chareshneu (OSVČ), не Družina Moravy z. s. Тарифи: звичайний / підтверджений Senior; доплата при записі менш ніж за 48 годин. Це не оплата членства в об’єднанні.',ready:'Оплату відкрито. Погодьте особистого постачальника, введіть свій код і перегляньте QR Raiffeisenbank. Переказ сам по собі не підтверджує участь.',consent:'Я погоджуюся придбати окрему особисту послугу Aliaksei Chareshneu (OSVČ) за вказаною ціною. Це не сплата членства Družina Moravy z. s. і не підтвердження бронювання.',missing:'Погодьте постачальника OSVČ та ціну, щоб переглянути реквізити.'}
  };
  const STATUS_TEXT={
    cs:{statusCheck:'Ověřit stav platby a účasti',statusWaiting:'Kontroluji…',statusPending:'Přihláška přijata; platba zatím není ověřena.',statusProof:'PDF přijato; banka zatím nepotvrdila připsání.',statusPaid:'Platba ověřena bankou, místo zatím není potvrzeno.',statusConfirmed:'Platba i místo na akci jsou potvrzeny.',statusInvalid:'Kód nebo údaje nebyly ověřeny.'},
    en:{statusCheck:'Check payment and booking status',statusWaiting:'Checking…',statusPending:'Enquiry received; bank credit not yet verified.',statusProof:'PDF received; bank credit not yet verified.',statusPaid:'Funds verified; place not yet confirmed.',statusConfirmed:'Payment and a place are confirmed.',statusInvalid:'Unable to verify code or contact details.'},
    ru:{statusCheck:'Проверить оплату и место',statusWaiting:'Проверяем…',statusPending:'Заявка получена; оплата не подтверждена.',statusProof:'PDF принят; зачисление не подтверждено.',statusPaid:'Поступление денег подтверждено, место пока нет.',statusConfirmed:'Оплата и место подтверждены.',statusInvalid:'Неверный код или контактные данные.'},
    uk:{statusCheck:'Перевірити оплату й місце',statusWaiting:'Перевіряю…',statusPending:'Заявку отримано, платіж не перевірено.',statusProof:'PDF отримано, зарахування ще не підтверджено.',statusPaid:'Кошти перевірено, місце ще не підтверджено.',statusConfirmed:'Оплату та місце підтверджено.',statusInvalid:'Не вдалося перевірити код чи дані.'}
  };
  const QR_TEXT={
    cs:{title:'QR platba pro schválenou žádost',reference:'Variabilní symbol (VS): ',copy:'Kopírovat platební údaje',copied:'Údaje zkopírovány',failed:'Kopírování není dostupné',note:'QR obsahuje schválenou částku, účet a VS. Připsání se ověřuje jen podle banky.'},
    en:{title:'QR transfer for this approved request',reference:'Variable symbol (VS): ',copy:'Copy transfer details',copied:'Details copied',failed:'Clipboard unavailable',note:'QR includes the approved amount, account and VS. Settled funds are verified separately with the bank.'},
    ru:{title:'QR для перевода по одобренной заявке',reference:'Вариабильный символ (VS): ',copy:'Скопировать реквизиты',copied:'Скопировано',failed:'Копирование недоступно',note:'QR содержит утверждённые сумму, счёт и VS. Поступление денег проверяется только по банку.'},
    uk:{title:'QR для переказу за погодженою заявкою',reference:'Варіабельний символ (VS): ',copy:'Копіювати реквізити',copied:'Скопійовано',failed:'Копіювання недоступне',note:'QR містить погоджені суму, рахунок та VS. Надходження коштів перевіряється через банк.'}
  };
  const MANUAL={
    cs:{label:'Už jste odeslali platbu? Nahrajte povinné PDF potvrzení (max. 5 MB)',
      help:'Pokud jste již poslali peníze na dříve písemně schválený účet, nahrajte zde PDF z banky. Je to jediný přijímaný způsob oznámení převodu. Z této stránky neposílejte novou platbu bez schválení. PDF nezaručuje připsání peněz ani rezervaci.',
      failed:'PDF se nepodařilo nahrát. Přihláška zůstává uložena. Uchovejte si osobní kód a zkuste PDF přiložit znovu.',
      payee:'Komu jste již peníze odeslali?',payeeHelp:'Vyberte příjemce existující platby; nejde o nabídku další platby.'},
    en:{label:'Already sent a payment? Upload the REQUIRED bank PDF (max 5 MB)',
      help:'If you already transferred to a previously approved account, upload the bank PDF here. This is the only accepted notification of the transfer. Do not make a new payment based on this page without prior approval. The PDF alone does not confirm bank credit or a place.',
      failed:'PDF upload failed, but your RSVP was saved. Keep your private code to retry the document upload.',
      payee:'Who received your existing transfer?',payeeHelp:'Select the actual recipient of the earlier payment. Do not initiate a new transfer.'},
    ru:{label:'Уже отправили перевод? Загрузите ОБЯЗАТЕЛЬНЫЙ PDF из банка (до 5 МБ)',
      help:'Если вы уже перевели деньги на ранее письменно согласованный счёт, загрузите сюда PDF из банка. Только так принимается уведомление о переводе. Не делайте новый перевод по этой странице без согласования. Сам PDF не подтверждает зачисление денег или место.',
      failed:'PDF не удалось загрузить, но заявка сохранена. Сохраните личный код и повторите загрузку документа.',
      payee:'Кому вы уже переводили деньги?',payeeHelp:'Укажите фактического получателя предыдущего перевода. Это не приглашение к новой оплате.'},
    uk:{label:'Уже відправили переказ? Завантажте ОБОВ’ЯЗКОВИЙ PDF з банку (до 5 МБ)',
      help:'Якщо ви вже переказали гроші на раніше письмово погоджений рахунок, завантажте тут PDF з банку. Це єдине прийнятне повідомлення про переказ. Не сплачуйте наново без погодження. PDF сам по собі не підтверджує зарахування або місце.',
      failed:'PDF не завантажено, але заявку збережено. Збережіть приватний код і повторіть завантаження документа.',
      payee:'Кому ви вже переказали кошти?',payeeHelp:'Оберіть фактичного одержувача попереднього переказу. Не виконуйте нової оплати.'}
  };
  const $=id=>document.getElementById(id);
  function renderApprovedQr(p){
    const area=$('paymentQrArea'),canvas=$('paymentQrCode'),ref=$('paymentReference');
    if(!area||!canvas||!ref)return;
    canvas.replaceChildren();area.hidden=true;
    if(!p?.spd||!p?.paymentReference||!p?.iban||!/^[1-9][0-9]{9}$/.test(p.variableSymbol||'')||!window.QRCode)return;
    const t=QR_TEXT[latestLang]||QR_TEXT.cs;
    $('paymentQrLabel').textContent=t.title;
    ref.textContent=t.reference+p.variableSymbol+' · ID '+p.paymentReference;
    $('paymentQrCaution').textContent=t.note;
    $('paymentCopyButton').textContent=t.copy;
    try{new window.QRCode(canvas,{text:p.spd,width:192,height:192,colorDark:'#000',colorLight:'#fff',correctLevel:window.QRCode.CorrectLevel.M});area.hidden=false;}
    catch{canvas.replaceChildren();}
  }
  let latestEvent=null,latestLang='cs',latestMode='PLANNED',privateQuote=null;
  const copy=()=>({...((T[latestLang]||T.cs)),...(latestEvent?.trainingPayment?.kind==='OSVC_EVENT'?(OSVC_TEXT[latestLang]||OSVC_TEXT.cs):{})});
  const fill=(s,d)=>s.replace(/\{(\w+)\}/g,(_,key)=>String(d[key]??''));
  const tier=()=>$('trainingTier')?.value||'STANDARD';
  const token=()=>$('paymentResumeToken')?.value?.trim()||'';
  function clearPrivateQuote(resetProof=false){
    const hadApprovedQuote=!!privateQuote;
    privateQuote=null;
    const file=$('paymentProof');if(file){
      file.required=false;
      if(resetProof||hadApprovedQuote)file.value='';
    }
    const state=$('trainingPaymentPrivate');if(state)state.textContent='';
    renderApprovedQr(null);
  }
  const strictHema=e=>e?.category==='HEMA Training'&&e?.community==='Družina Moravy'&&Number(e.price_czk)>0;
  const STRICT={
    cs:['Povinné PDF úhrady','Přiložte bankovní PDF již dohodnuté úhrady. Méně než 48 hodin před tréninkem: +25 %, kromě úplně prvního tréninku u nás. Balíček neplaťte znovu. Bez dohodnutých podmínek kontaktujte pořadatele. PDF není potvrzení místa ani připsání peněz.','Předávám PDF již dohodnuté placené služby Aliaksei Chareshneu (OSVČ), nikoli spolku.','Je to můj první trénink u vás (ověří pořadatel).'],
    en:['Required payment PDF','Attach a bank PDF of an already agreed transfer. Less than 48 hours before training: +25%, except your first-ever training with us. Do not repay a prepaid pass. Contact the organiser if terms are not agreed. PDF is not bank settlement or seat confirmation.','I submit evidence for the already agreed paid service to Aliaksei Chareshneu (OSVČ), not the association.','This is my first-ever training with you (organiser will verify).'],
    ru:['Обязательный PDF оплаты','Приложите банковский PDF уже согласованного перевода. Менее 48 часов: +25%, кроме самой первой тренировки у нас. Абонемент повторно не оплачивайте. Если условия не согласованы, свяжитесь с организатором. PDF не подтверждает зачисление или место.','Передаю PDF ранее согласованной платной услуги Aliaksei Chareshneu (OSVČ), не объединению.','Это моя самая первая тренировка у вас (организатор проверит).'],
    uk:['Обов’язковий PDF оплати','Додайте банківський PDF погодженого переказу. Менше 48 годин: +25%, крім першого тренування у нас. Абонемент не сплачуйте повторно. Якщо умови не погоджені, зверніться до організатора. PDF не підтверджує зарахування або місце.','Передаю PDF раніше погодженої платної послуги Aliaksei Chareshneu (OSVČ), не спілці.','Це моє перше тренування у вас (організатор перевірить).']
  };
  function render(event,lang,mode){
    const changed=latestEvent?.event_id!==event?.event_id||latestMode!==mode;
    latestEvent=event;latestLang=lang;latestMode=mode;
    const box=$('trainingPayment'),proof=$('paymentProof'),plan=$('trainingTier');
    if(!box||!proof||!plan)return;
    const q=event?.trainingPayment,osvc=q?.kind==='OSVC_EVENT';
    const hemaPersonal=osvc&&event?.category==='HEMA Training';
    const strict=strictHema(event), strictNew=strict&&!token(), strictText=STRICT[lang]||STRICT.cs;
    box.hidden=!q||mode!=='FORM';
    if(changed){
      clearPrivateQuote(true);
      if($('paymentProofRecipient'))$('paymentProofRecipient').value=event?.data_controller==='Družina Moravy, z. s.'?'DRUZINA':'OSVC';
    }
    if(box.hidden){proof.required=false;if($('osvcHemaSellerConsent'))$('osvcHemaSellerConsent').required=false;proof.value='';$('trainingPaymentPrivate').textContent='';renderApprovedQr(null);return;}
    const t=copy();
    if(hemaPersonal){
      const h=HEMA_PERSONAL[lang]||HEMA_PERSONAL.cs;
      t.heading=h.title;t.intro=h.intro;t.ready=h.ready;t.notReady=h.ready;
    }
    const paidWalk=osvc&&event?.event_id==='PUB-WALK-20261129';
    if(paidWalk){
      const rate={
       cs:{intro:'Pouze placená registrace. 190 Kč/os. při připsání celé platby do pátku 27. 11. 15:30, jinak při volných místech 237,50 Kč (+25 %).',note:'Přihláška bez platby není rezervace. Organizátor nejprve individuálně sdělí a odsouhlasí platební a storno podmínky. Místo platí až po připsání celé částky a písemném potvrzení.'},
       en:{intro:'PAID BOOKINGS ONLY. 190 CZK per person if full bank credit arrives by Fri 27 Nov 15:30 CET; later, if space remains, 237.50 CZK (+25%).',note:'An unpaid form is not a booking. The organiser will first approve payment instructions and cancellation terms individually. Only bank-cleared payment plus written confirmation secure a place.'},
       ru:{intro:'ТОЛЬКО ОПЛАЧЕННАЯ РЕГИСТРАЦИЯ. 190 Kč при зачислении до пятницы 27.11 в 15:30; затем при наличии мест 237,50 Kč (+25%).',note:'Заявка без оплаты не является бронью. Сначала организатор согласует реквизиты и условия отмены. Место закрепляется только после банковского зачисления всей суммы и письменного подтверждения.'},
       uk:{intro:'ЛИШЕ ОПЛАЧЕНА РЕЄСТРАЦІЯ. 190 Kč до п’ятниці 27.11, 15:30 за умови зарахування банком; пізніше за наявності місць 237,50 Kč (+25%).',note:'Несплачена заявка не є бронюванням. Спершу організатор погодить реквізити й умови скасування. Місце дійсне лише після надходження всієї суми та письмового підтвердження.'}
      }[lang]||{intro:'Paid bookings only. 190 CZK until 27 Nov 15:30; late 237.50 CZK.',note:'Only cleared full payment and written organiser confirmation secure a place.'};
      t.intro=rate.intro;
      t.notReady=rate.note;
      t.ready=rate.note;
    }
    if(osvc&&!hemaPersonal)plan.value='STANDARD';
    if(hemaPersonal&&plan.value==='STARTER4')plan.value='STANDARD';
    if(plan.closest('.field'))plan.closest('.field').hidden=osvc&&!hemaPersonal;
    for(const option of plan.options)option.hidden=hemaPersonal&&option.value==='STARTER4';
    let consentWrap=$('osvcHemaConsentWrap');
    if(!consentWrap){
      consentWrap=document.createElement('label');consentWrap.id='osvcHemaConsentWrap';
      consentWrap.className='field';consentWrap.hidden=true;
      const choice=document.createElement('input');choice.type='checkbox';
      choice.id='osvcHemaSellerConsent';choice.name='osvcHemaSellerConsent';
      const wording=document.createElement('span');wording.id='osvcHemaConsentText';
      consentWrap.append(choice,wording);
      const after=$('paymentResumeField')||$('paymentQuoteButton');
      after?.parentNode?.insertBefore(consentWrap,after);
    }
    consentWrap.hidden=!hemaPersonal;
    if(changed&&$('osvcHemaSellerConsent'))$('osvcHemaSellerConsent').checked=false;
    if(hemaPersonal&&$('osvcHemaConsentText'))
      $('osvcHemaConsentText').textContent=(HEMA_PERSONAL[lang]||HEMA_PERSONAL.cs).consent;
    $('trainingPaymentHeading').textContent=t.heading;
    $('trainingPlanLabel').textContent=t.choose;
    for(const opt of plan.options)opt.textContent=PRICE_NAMES[opt.value]?.[lang]||opt.value;
    $('trainingPaymentNote').textContent=osvc?t.intro:t.intro+' '+t.late;
    const prices=(q.tiers||[]).map(p=>{
      const tname=PRICE_NAMES[p.tier]?.[lang]||p.tier;
      return tname+': '+p.baseCzk+' + '+p.surchargeCzk+' = '+p.totalCzk+' Kč';
    });
    $('trainingPaymentAmount').textContent=paidWalk?'190 Kč (by 27 Nov 15:30) / 237,50 Kč (late +25%)':osvc?(q.tiers?.[0]?.totalCzk+' Kč'):prices.join(' · ');
    $('trainingPaymentInstructions').textContent=q.sessionPaymentOpen?t.ready:t.notReady;
    $('paymentResumeLabel').textContent=t.codeLabel;
    $('paymentResumeHelp').textContent=t.codeHelp;
    $('paymentQuoteButton').textContent=t.check;
    $('paymentPdfLabel').textContent=t.pdf;
    $('paymentProofHelp').textContent=t.pdfHelp;
    const isGoing=document.querySelector('input[name=rsvp]:checked')?.value==='YES';
    if($('paymentStatusButton')){
      $('paymentStatusButton').hidden=!isGoing||!token();
      $('paymentStatusButton').textContent=(STATUS_TEXT[lang]||STATUS_TEXT.cs).statusCheck;
    }
    $('paymentResumeField').hidden=!isGoing;
    $('paymentQuoteButton').hidden=!isGoing||!token();
    const good=!!privateQuote&&privateQuote.eventId===event.event_id&&
      privateQuote.tier===tier()&&privateQuote.code===token()&&
      privateQuote.email===$('email')?.value.trim();
    // Permit document intake for ALREADY completed transfers even before an
    // approved quote. It cannot open payment collection or confirm a seat.
    const manual=(!osvc||hemaPersonal)&&isGoing;
    $('paymentProofField').hidden=!(good||manual);
    proof.required=good||(strictNew&&isGoing);
    if(strict&&isGoing&&$('checkoutPaymentDetails'))$('checkoutPaymentDetails').open=true;
    $('paymentPdfLabel').textContent=good?t.pdf:(manual?(MANUAL[lang]||MANUAL.cs).label:t.pdf);
    $('paymentProofHelp').textContent=good?t.pdfHelp:(manual?(MANUAL[lang]||MANUAL.cs).help:t.pdfHelp);
    if(!good&&!manual)proof.value='';
    const payeeField=$('paymentProofRecipientField');
    if(payeeField)payeeField.hidden=!(manual&&!good);
    if(manual&&!good){
      $('paymentProofRecipientLabel').textContent=(MANUAL[lang]||MANUAL.cs).payee;
      $('paymentProofRecipientHelp').textContent=(MANUAL[lang]||MANUAL.cs).payeeHelp;
    }
    if(strictNew){
      $('trainingPaymentHeading').textContent=strictText[0];
      $('trainingPaymentNote').textContent=strictText[1];
      $('trainingPaymentInstructions').textContent=strictText[1];
      $('trainingPaymentAmount').textContent='';
      $('paymentProofField').hidden=!isGoing;
      $('paymentPdfLabel').textContent=t.pdf;
      $('paymentProofHelp').textContent=strictText[1];
      consentWrap.hidden=!isGoing;
      $('osvcHemaSellerConsent').required=isGoing;
      $('osvcHemaConsentText').textContent=strictText[2];
      if(payeeField)payeeField.hidden=true;
      if($('paymentProofRecipient'))$('paymentProofRecipient').value='OSVC';
      let first=$('firstEverTrainingWrap');
      if(!first){first=document.createElement('label');first.id='firstEverTrainingWrap';first.className='field';
        const cb=document.createElement('input');cb.type='checkbox';cb.id='firstEverTraining';
        const label=document.createElement('span');label.id='firstEverTrainingText';first.append(cb,label);
        consentWrap.parentNode.insertBefore(first,consentWrap.nextSibling);}
      if(changed)$('firstEverTraining').checked=false;
      first.hidden=!isGoing;
      $('firstEverTrainingText').textContent=strictText[3];
    }else{
      if($('firstEverTrainingWrap'))$('firstEverTrainingWrap').hidden=true;
      if($('osvcHemaSellerConsent'))$('osvcHemaSellerConsent').required=false;
    }
    renderApprovedQr(good?privateQuote.payload:null);
    if(good){
      const p=privateQuote.payload,tname=PRICE_NAMES[p.tier]?.[lang]||p.tier;
      $('trainingPaymentPrivate').textContent=fill(t.approved,{
       tier:tname,base:p.baseCzk,fee:p.surchargeCzk,total:p.totalCzk,
       recipient:p.recipient,account:p.account})+' VS: '+p.variableSymbol;
    }else if(!privateQuote){$('trainingPaymentPrivate').textContent='';}
  }
  const manualDecemberTraining=e=>/^PUB-HEMA-202612(?:09|10|12)$/.test(e?.event_id||'');
  function catalogPrice(event,lang){
    if(manualDecemberTraining(event))return ({cs:'Cena podle předchozí dohody',en:'Price as agreed with the organiser',ru:'Цена по предварительной договорённости',uk:'Ціна за попереднім погодженням'})[lang]||'Price as agreed with the organiser';
    const q=event?.trainingPayment;
    if(!q)return null;
    if(q.kind==='OSVC_EVENT'&&event.category==='HEMA Training')return (q.tiers||[]).map(p=>p.tier+': '+p.totalCzk+' Kč').join(' / ');
    if(q.kind==='OSVC_EVENT')return event.event_id==='PUB-WALK-20261129'?'190 Kč (up to 27 Nov 15:30) / 237,50 Kč (late +25%)':String(q.tiers?.[0]?.totalCzk||event.price_czk)+' Kč';
    const tiers=Array.isArray(q.tiers)?q.tiers:[];
    const values=tiers.map(p=>p.totalCzk).join(' / ');
    if(!values)return null;
    const late=tiers.some(p=>Number(p.surchargeCzk)>0);
    const copy={
      cs:['Orientačně','standardní / ověřený Senior / Starter 4','včetně 25% příplatku za přihlášení méně než 48 hodin předem','bez příplatku'],
      en:['Indicative','standard / verified Senior / Starter 4','including the 25% surcharge for booking less than 48 hours ahead','without a surcharge'],
      ru:['Ориентировочно','обычный / подтверждённый Senior / Starter 4','включая надбавку 25% при записи менее чем за 48 часов','без надбавки'],
      uk:['Орієнтовно','звичайний / підтверджений Senior / Starter 4','із доплатою 25% за запис менш ніж за 48 годин','без доплати']
    }[lang]||['Indicative','standard / verified Senior / Starter 4','including the 25% short-notice surcharge','without a surcharge'];
    return copy[0]+': '+values+' Kč ('+copy[1]+'; '+(late?copy[2]:copy[3])+')';
  }
  function requestOptions(event,body){
    if(strictHema(event)&&!token()&&body.rsvp!=='NO'){
      const f=$('paymentProof')?.files?.[0];
      if(body.rsvp!=='YES'||!f)throw Error('payment_pdf_required');
      if(f.size<100||f.size>5242880||!f.name.toLowerCase().endsWith('.pdf'))throw Error('invalid_payment_pdf');
      if(!$('osvcHemaSellerConsent')?.checked)throw Error('personal_seller_consent_required');
      const data=new FormData();
      data.append('payload',JSON.stringify({...body,action:'new_hema_proof',trainingTier:tier(),
        proofRecipient:'OSVC',osvcSellerConsent:true,firstEverTraining:!!$('firstEverTraining')?.checked}));
      data.append('paymentProof',f,f.name);
      return {body:data};
    }
    if(!event?.trainingPayment)return {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};
    body.trainingTier=tier();
    if(!token())return {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};
    const quote=privateQuote,proof=$('paymentProof')?.files?.[0];
    if(!proof||proof.size<100||proof.size>5242880||!proof.name.toLowerCase().endsWith('.pdf'))throw Error('invalid_pdf');
    if(!quote){
      if(event?.trainingPayment?.kind==='OSVC_EVENT'&&event?.category!=='HEMA Training')throw Error('quote_required');
      const manual=new FormData();
      manual.append('payload',JSON.stringify({...body,action:'manual_proof',
        paymentResumeToken:token(),proofRecipient:$('paymentProofRecipient')?.value||'OSVC'}));
      manual.append('paymentProof',proof,proof.name);
      return {body:manual};
    }
    if(quote.eventId!==event.event_id||quote.tier!==tier()||
       quote.code!==token()||quote.email!==$('email').value.trim())throw Error('quote_required');
    const data=new FormData();
    data.append('payload',JSON.stringify({...body,action:'submit',paymentResumeToken:token(),
      quotedTier:tier(),quotedTotalCzk:quote.payload.totalCzk,
      quoteLockedAt:quote.payload.quoteLockedAt,
      osvcSellerConsent:!!$('osvcHemaSellerConsent')?.checked}));
    data.append('paymentProof',proof,proof.name);
    return {body:data};
  }
  // Same existing RSVP endpoint and private one-use code; no duplicate signup.
  async function uploadManualProof(event,body,privateCode,file,proofRecipient='OSVC'){
    if(!event||(event.trainingPayment?.kind==='OSVC_EVENT'&&event.category!=='HEMA Training')||event.category!=='HEMA Training')
      throw Error('unsupported_event');
    if(!['OSVC','DRUZINA'].includes(proofRecipient))throw Error('invalid_payee');
    if(!/^[A-Za-z0-9_-]{43}$/.test(privateCode||'')||
       !file||file.size<100||file.size>5242880||!file.name.toLowerCase().endsWith('.pdf'))
      throw Error('invalid_pdf');
    const data=new FormData();
    data.append('payload',JSON.stringify({...body,action:'manual_proof',
      paymentResumeToken:privateCode,trainingTier:body.trainingTier||tier(),
      proofRecipient}));
    data.append('paymentProof',file,file.name);
    try{
      const res=await fetch(API,{method:'POST',body:data,cache:'no-store',
        signal:AbortSignal.timeout(30000)});
      if(!res.ok)throw Error('manual_upload_failed');
      const result=await res.json();
      if(result.ok!==true||result.paymentEvidenceStatus!=='PROOF_RECEIVED'||
         result.bankVerified!==false)throw Error('manual_upload_failed');
      return result;
    }catch(error){
      // A dropped response is not proof of a failed upload. Reuse the existing
      // read-only one-use-code status endpoint; never resubmit an RSVP.
      try{
        const status=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action:'status',eventId:event.event_id,
            firstName:body.firstName,lastName:body.lastName,email:body.email,
            paymentResumeToken:privateCode}),cache:'no-store',
          signal:AbortSignal.timeout(10000)});
        if(status.ok){
          const saved=await status.json();
          if(saved.ok===true&&saved.paymentEvidenceStatus==='PROOF_RECEIVED')
            return {ok:true,status:'RECEIVED',confirmed:false,
              paymentEvidenceStatus:'PROOF_RECEIVED',bankVerified:false};
        }
      }catch(_){}
      throw error;
    }
  }
  async function checkQuote(){
    const e=latestEvent,d=copy(),form=$('rsvpForm'),out=$('trainingPaymentPrivate');
    if(!e||!e.trainingPayment||!token()||!form)return;
    if(!form.checkValidity()){form.reportValidity();return;}
    if(document.querySelector('input[name=rsvp]:checked')?.value!=='YES')return;
    const btn=$('paymentQuoteButton');btn.disabled=true;btn.textContent=d.checking;
    clearPrivateQuote();out.textContent=d.checking;
    const hemaPersonal=e.trainingPayment?.kind==='OSVC_EVENT'&&e.category==='HEMA Training';
    if(hemaPersonal&&!$('osvcHemaSellerConsent')?.checked){
      out.textContent=(HEMA_PERSONAL[latestLang]||HEMA_PERSONAL.cs).missing;
      return;
    }
    const body={action:'quote',osvcSellerConsent:hemaPersonal, eventId:e.event_id,firstName:$('firstName').value,
      lastName:$('lastName').value,email:$('email').value,phone:$('phone').value,
      ageGroup:document.querySelector('input[name=age]:checked')?.value||'adult',
      guardianName:$('guardianName').value,guardianPhone:$('guardianPhone').value,
      photo:'NO',futureUpdates:false,rsvp:'YES',safety:$('safety').checked,
      language:latestLang,paymentResumeToken:token(),trainingTier:tier()};
    try{
      const reply=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(20000)});
      if(!reply.ok)throw Error(reply.status===409?'pending':'invalid');
      const payload=await reply.json(),p=payload.trainingPayment;
      if(!payload.ok||!p?.account||!p?.recipient||!p?.quoteLockedAt||
         !/^[1-9][0-9]{9}$/.test(p?.variableSymbol||''))throw Error('invalid');
      privateQuote={eventId:e.event_id,tier:tier(),code:token(),
        email:$('email').value.trim(),payload:p};
      render(e,latestLang,latestMode);
    }catch(err){out.textContent=err?.message==='pending'?d.pending:d.changed;}
    finally{btn.disabled=false;btn.textContent=copy().check;}
  }
  async function checkStatus(){
    const e=latestEvent,output=$('paymentStatusResult'),btn=$('paymentStatusButton');
    if(!e?.trainingPayment||!token()||!output||!btn)return;
    const d=STATUS_TEXT[latestLang]||STATUS_TEXT.cs;
    const first=$('firstName').value.trim(),last=$('lastName').value.trim(),
      email=$('email').value.trim();
    if(first.length<2||last.length<2||!email.includes('@')){
      output.textContent=d.statusInvalid;return;
    }
    btn.disabled=true;output.textContent=d.statusWaiting;
    try{
      const res=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'status',eventId:e.event_id,
          firstName:first,lastName:last,email,paymentResumeToken:token()}),
        cache:'no-store',signal:AbortSignal.timeout(20000)});
      if(!res.ok)throw Error('invalid');
      const status=await res.json();
      output.textContent=status.confirmed?d.statusConfirmed:
        status.bankVerified?d.statusPaid:
        status.paymentEvidenceStatus==='PROOF_RECEIVED'?d.statusProof:d.statusPending;
    }catch{output.textContent=d.statusInvalid;}
    finally{btn.disabled=false;btn.textContent=d.statusCheck;}
  }
  function strictErrorMessage(code,lang){
    const text=({
      payment_pdf_required:['Pro přihlášení zvolte účast a přiložte potvrzení o úhradě v PDF.','To register, select attending and attach your payment PDF.','Для записи выберите участие и приложите PDF оплаты.','Для реєстрації виберіть участь і додайте PDF оплати.'],
      invalid_payment_pdf:['Přiložte platné bankovní PDF do 5 MB.','Attach a valid bank PDF no larger than 5 MB.','Приложите действительный банковский PDF до 5 МБ.','Додайте дійсний банківський PDF до 5 МБ.'],
      personal_seller_consent_required:['Potvrďte, komu předáváte potvrzení o úhradě.','Confirm who receives your proof of payment.','Подтвердите, кому передаёте подтверждение оплаты.','Підтвердьте, кому передаєте підтвердження оплати.'],
      already_registered_use_existing_code:['Přihláška už existuje. Použijte původní soukromý kód nebo kontaktujte pořadatele.','A registration already exists. Use your original private code or contact the organiser.','Заявка уже есть. Используйте первоначальный личный код или свяжитесь с организатором.','Заявка вже є. Скористайтеся початковим особистим кодом або зверніться до організатора.'],
      duplicate_payment_pdf:['Toto PDF už evidujeme. Neplaťte znovu; kontaktujte pořadatele.','We already have this PDF. Do not pay again; contact the organiser.','Этот PDF уже получен. Не платите повторно, свяжитесь с организатором.','Цей PDF уже отримано. Не сплачуйте повторно, зверніться до організатора.']
    })[code==='duplicate_registration_or_payment_pdf'?'already_registered_use_existing_code':code];
    return text?.[({cs:0,en:1,ru:2,uk:3})[lang]??0]||null;
  }
  function changedMessage(lang){return (T[lang]||T.cs).changed;}
  function receiptMessage(lang){return latestEvent?.trainingPayment?.kind==='OSVC_EVENT'?(OSVC_TEXT[lang]||OSVC_TEXT.cs).receipt:(T[lang]||T.cs).receipt;}
  function resumeMessage(lang){return latestEvent?.trainingPayment?.kind==='OSVC_EVENT'?(OSVC_TEXT[lang]||OSVC_TEXT.cs).codeReceipt:(T[lang]||T.cs).codeReceipt;}
  document.querySelectorAll('input[name=rsvp]').forEach(el=>el.addEventListener('change',()=>{
    clearPrivateQuote();render(latestEvent,latestLang,latestMode);
  }));
  ['trainingTier','paymentResumeToken','email','firstName','lastName'].forEach(id=>{
    $(id)?.addEventListener('input',()=>{clearPrivateQuote();render(latestEvent,latestLang,latestMode);});
  });
  $('paymentQuoteButton')?.addEventListener('click',checkQuote);
  $('paymentStatusButton')?.addEventListener('click',checkStatus);
  $('paymentCopyButton')?.addEventListener('click',async()=>{
    const p=privateQuote?.payload;
    if(!p?.spd||!p?.paymentReference||!p?.iban||!p?.variableSymbol)return;
    const t=QR_TEXT[latestLang]||QR_TEXT.cs;
    const details=[p.recipient,p.iban,p.account,p.totalCzk+' CZK',
      'VS '+p.variableSymbol,
      (latestEvent?.trainingPayment?.kind==='OSVC_EVENT'?'BW ':'DM ')+p.paymentReference.replace(/-/g,'').toUpperCase()].join('\n');
    try{
      if(!navigator.clipboard?.writeText)throw Error('unsupported');
      await navigator.clipboard.writeText(details);$('paymentCopyButton').textContent=t.copied;
    }catch{$('paymentCopyButton').textContent=t.failed;}
  });
  window.ImperionTrainingPayment={render,catalogPrice,manualDecemberTraining,requestOptions,changedMessage,strictErrorMessage,
    receiptMessage,resumeMessage,clearPrivateQuote,uploadManualProof,
    manualUi:(language)=>MANUAL[language]||MANUAL.cs};
})();
