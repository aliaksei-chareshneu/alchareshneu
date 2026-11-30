/* First-party customer trust module. Quotes transcribed from the six existing Google review screenshots.
   The owner reports 55 Google reviews on 13 November 2026; no live API count or star average asserted. */
(function(){
'use strict';
var mount=document.getElementById('imperion-frontdoor');
if(!mount)return;
var href='https://maps.app.goo.gl/fEbnJHxiVoAx1v498';
var reviews=[
 {author:{cs:'Jekatěrina Hriňuk',en:'Ekaterina Grinyuk',ru:'Екатерина Гринюк',uk:'Катерина Гринюк'},originalLang:'ru',text:{
  cs:'Díky, Alexeji, za dobrodružnou hru pro teenagery! Bylo to super 👍 Syn strávil dvě skvělé hodiny při pohybových hrách s ostatními, místo aby seděl u počítače 💪',
  en:'Thanks, Aliaksei, for organizing an adventure game for teens! It was awesome 👍 My son had a fantastic two hours away from his computer, playing active games with others 💪',
  ru:'Благодарю Алексея за проведенный квест для тинейджеров! Было круто 👍 сын провел прекрасных 2 часа не за компом, а в компании за активными играми 💪',
  uk:'Дякую, Алексію, за квест для підлітків! Було круто 👍 Син провів дві чудові години без комп’ютера, граючи в рухливі ігри разом з іншими 💪'
 }},
 {author:'elmuSSo M',originalLang:'en',text:{
  cs:'Aliaksei je přesně ten typ průvodce, se kterým je výlet zážitek. Je pohotový, vtipný a má spoustu příběhů, které v žádné knize nenajdete. Zná každé skryté zákoutí a vypráví o něm s opravdovým nadšením. Je dochvilný, přátelský a upřímně mu záleží na tom, abyste si výlet co nejvíc užili. Vřele doporučuji!',
  en:"Aliaksei is the kind of guide who makes a trip cool. Sharp, funny, and full of stories you won't find in any book, he knows every hidden corner and shares it with real passion. Punctual, friendly, and genuinely invested in showing you the best time possible. Highly recommend!",
  ru:'Алексей — из тех гидов, с которыми поездка становится настоящим приключением. Он остроумный, весёлый и знает истории, которых не найти ни в одной книге. Он знает каждый потаённый уголок и рассказывает о них с настоящим увлечением. Пунктуальный, дружелюбный и искренне старается, чтобы вы отлично провели время. Очень рекомендую!',
  uk:'Алексій — із тих гідів, з якими поїздка стає справжньою пригодою. Він дотепний, веселий і знає історії, яких не знайдеш у жодній книжці. Він знає кожен потаємний куточок і розповідає про них зі справжнім захопленням. Пунктуальний, привітний і щиро прагне, щоб ви чудово провели час. Щиро рекомендую!'
 }},
 {author:'Nejc Trnovsek',originalLang:'en',text:{
  cs:'Moc se mi líbily výšlapy, tréninky šermu a prohlídky s Aliakseiem. Doporučuji každému, kdo chce poznat Brno a okolí nebo si tam zašermovat!',
  en:"I very much enjoyed Aliaksei's hikes, fencing trainings and tour guides. Would reccomend for anyone looking to get to know Brno, it's surroundings or do fencing there!",
  ru:'Мне очень понравились походы, тренировки по фехтованию и экскурсии с Алексеем. Рекомендую всем, кто хочет познакомиться с Брно и окрестностями или заняться там фехтованием!',
  uk:'Мені дуже сподобалися походи, тренування з фехтування й екскурсії з Алексієм. Рекомендую всім, хто хоче познайомитися з Брно та околицями або зайнятися там фехтуванням!'
 }},
 {author:{cs:'Olha Onyka',en:'Olga Onika',ru:'Ольга Оника',uk:'Ольга Оника'},text:{
  cs:'Děkujeme, Alexeji, za úžasný výlet do Paříže! S Viktorem jsme z něj pořád nadšení.',
  en:'Thank you, Aliaksei, for an incredible trip to Paris! Viktor and I are still thrilled about it.',
  ru:'Спасибо вам Алексей за невероятное путешествие в Париж, мы с Виктором до сих пор в восторге',
  uk:'Дякуємо, Алексію, за неймовірну подорож до Парижа! Ми з Віктором досі в захваті.'
 }},
 {author:'Samsung Samsung',originalLang:'ru',text:{
  cs:'Skvělý průvodce a úžasný člověk! Trasa byla promyšlená do posledního detailu a výklad byl poutavý a srozumitelný pro dospělé i děti. Ani chvíli jsme se nenudili. Byla skvělá nálada a dozvěděli jsme se spoustu nového. Alexeji, díky za krásně strávený čas!',
  en:'A fantastic guide and a wonderful person! Every detail of the route was planned, and he made everything easy for adults and children to follow. There was never a dull moment. We had a great time and learned so much. Thanks for such a great time, Aliaksei!',
  ru:'Прекрасный гид и замечательный человек! Маршрут продуман до мелочей, подача материала легкая и доступная как для взрослых, так и для детей. Никакой занудной атмосферы — только позитив и масса новых знаний. Алексей, спасибо за отлично проведенное время!',
  uk:'Чудовий гід і прекрасна людина! Маршрут продуманий до дрібниць, а розповідь була легкою й зрозумілою і дорослим, і дітям. Нудьгувати не доводилося. Чудовий настрій і стільки всього нового! Алексію, дякую за чудово проведений час!'
 }},
 {author:{cs:'Viktorie Mychajljuk',en:'Viktoria Mykhailiuk',ru:'Виктория Михайлюк',uk:'Вікторія Михайлюк'},originalLang:'ru',text:{
  cs:'Moc děkuji Alexejovi za skvěle zorganizovanou dovolenou! Myslel na každý detail. Zvlášť děkuji za poutavé vyprávění a za to, jak pozorně se staral o celou skupinu. Určitě se na něj obrátíme znovu!',
  en:'A huge thank you to Aliaksei for organizing such a wonderful holiday for us! He thought of every little detail. A special thanks for the fascinating stories and for taking such good care of everyone in the group. We’ll definitely be in touch again!',
  ru:'Хочу выразить огромную благодарность Алексею за прекрасную организацию нашего отдыха. Все детали всегда были продуманы до мелочей. Отдельное спасибо за увлекательные рассказы и внимательное отношение к группе. Обязательно обратимся снова!',
  uk:'Щиро дякую Алексію за чудово організований відпочинок! Він продумав кожну дрібницю. Окрема подяка за захопливі розповіді та уважне ставлення до всієї групи. Обов’язково звернемося ще!'
 }}
];
var copy={
cs:{badge:'55 recenzí na Googlu',badgeSub:'Stav dle pořadatele 13. 11. 2026 · Otevřít',eyebrow:'ZKUŠENOSTI LIDÍ',title:'Co říkají lidé',lead:'Výběr z recenzí na Googlu. Originály a aktuální hodnocení najdete na Googlu.',cta:'Všechny recenze na Googlu',translated:'Překlad z recenze na Googlu',rating:'Hodnocení: 5 z 5'},
en:{badge:'55 Google reviews',badgeSub:'Owner-reported 13 Nov 2026 · Open',eyebrow:'PEOPLE’S EXPERIENCES',title:'What people say',lead:'A selection of Google reviews. The original posts and current ratings are on Google.',cta:'Read all Google reviews',translated:'Translated from Google',rating:'Rated 5 out of 5'},
ru:{badge:'55 отзывов Google',badgeSub:'Со слов владельца на 13.11.2026 · Читать',eyebrow:'ОПЫТ УЧАСТНИКОВ',title:'Что говорят люди',lead:'Подборка отзывов из Google. Оригиналы и актуальные оценки доступны в Google.',cta:'Читать все отзывы в Google',translated:'Перевод отзыва из Google',rating:'Оценка: 5 из 5'},
uk:{badge:'55 відгуків Google',badgeSub:'За даними власника на 13.11.2026 · Читати',eyebrow:'ДОСВІД УЧАСНИКІВ',title:'Що говорять люди',lead:'Добірка відгуків із Google. Оригінали й актуальні оцінки доступні в Google.',cta:'Читати всі відгуки в Google',translated:'Переклад відгуку з Google',rating:'Оцінка: 5 із 5'}
};
var badge=document.createElement('a');badge.id='imp-google-review-badge';badge.href=href;badge.target='_blank';badge.rel='noopener noreferrer';badge.innerHTML='<span class="imp-review-stars" aria-hidden="true">★</span><strong></strong><small></small>';
var hero=mount.querySelector('.fd-hero');
if(hero){
 var strip=document.createElement('div');strip.className='imp-review-strip';strip.setAttribute('aria-label','Google reviews');
 strip.append(badge);hero.insertAdjacentElement('afterend',strip);
}
var section=document.createElement('section');section.id='imp-home-reviews';section.setAttribute('aria-labelledby','imp-home-reviews-title');
section.innerHTML='<div class="fd-shell"><div class="imp-reviews-head"><p class="imp-reviews-eyebrow"></p><h2 id="imp-home-reviews-title"></h2><p class="imp-reviews-lead"></p></div><div class="imp-review-grid"></div><a class="imp-review-read-all" target="_blank" rel="noopener noreferrer"></a></div>';
var grid=section.querySelector('.imp-review-grid');
var cards=reviews.map(function(){
 var card=document.createElement('figure');
 card.className='imp-review-item';
 card.innerHTML='<figcaption><strong></strong><span class="imp-review-rating" role="img">★★★★★</span></figcaption><blockquote></blockquote><small></small>';
 grid.append(card);
 return card;
});
var partners=document.createElement('a');partners.id='imp-footer-partners';partners.href='partners/?lang=cs';
var footer=mount.querySelector('.fd-footer-links');if(footer)footer.append(partners);
var calendar=mount.querySelector('#impr-calendar');
if(calendar)calendar.insertAdjacentElement('afterend',section);
function update(){
 var lang=document.documentElement.lang,d=copy[lang]||copy.cs;
 badge.querySelector('strong').textContent=d.badge;badge.querySelector('small').textContent=d.badgeSub;
 section.querySelector('.imp-reviews-eyebrow').textContent=d.eyebrow;
 section.querySelector('h2').textContent=d.title;
 section.querySelector('.imp-reviews-lead').textContent=d.lead;
 section.querySelector('.imp-review-read-all').href=href;section.querySelector('.imp-review-read-all').textContent=d.cta+' ↗';
 partners.textContent=({cs:'Partneři',en:'Partners',ru:'Партнёры',uk:'Партнери'})[lang]||'Partneři';
 partners.href='partners/?lang='+lang;
 cards.forEach(function(card,i){
  var review=reviews[i];
  card.querySelector('strong').textContent=typeof review.author==='string'?review.author:review.author[lang]||review.author.cs;
  card.querySelector('.imp-review-rating').setAttribute('aria-label',d.rating);
  card.querySelector('blockquote').textContent=review.text[lang]||review.text.cs;
  var note=card.querySelector('small');
  note.hidden=review.originalLang===lang;
  note.textContent=note.hidden?'':d.translated;
 });
}
new MutationObserver(update).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
update();
})();
