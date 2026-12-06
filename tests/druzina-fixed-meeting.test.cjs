'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('public HEMA registration localizes the private-confirmation notice', () => {
  const window = {};
  const js = fs.readFileSync('register/event-i18n.js', 'utf8');
  vm.runInNewContext(js, { window }, { timeout: 2000 });
  const localize = window.ImperionEventI18n;
  const expected = {"cs": "Místo srazu sdělíme po potvrzení registrace.", "en": "Meeting point shared privately after registration is confirmed.", "ru": "Место сбора сообщим после подтверждения записи.", "uk": "Місце збору повідомимо після підтвердження запису."};
  for (const eventId of ['PUB-HEMA-20261123', 'PUB-HEMA-20261128', 'PUB-HEMA-20261130', 'PUB-HEMA-20261207']) {
    for (const lang of ['cs', 'en', 'ru', 'uk']) {
      const place = localize.venue({
        event_id: eventId,
        venue: 'Nová Zbrojovka, Brno (точка не подтверждена)'
      }, lang);
      assert.equal(place, expected[lang]);
      assert.doesNotMatch(place, /Nová Zbrojovka|unconfirmed|nepotvrzeno|не подтверждена/i);
    }
  }
  // A different activity at Nová Zbrojovka must not be silently relocated.
  assert.match(localize.venue({
    event_id: 'PUB-MVP-CALI-20261124',
    venue: 'Nová Zbrojovka, Brno — přesný sraz po potvrzení'
  }, 'en'), /Nová Zbrojovka/);
});

test('public landing pages keep the private meeting point out and retain honest payment gate', () => {
  for (const path of ['druzina/index.html', 'druzina/start/index.html', 'druzina-moravy/index.html', 'calendar/index.html', 'druzina/join/index.html', 'druzina/novinky/index.html', 'druzina/safety/index.html', 'register/event-i18n.js']) {
    const html = fs.readFileSync(path, 'utf8');
    assert.doesNotMatch(html, /dukelsk/i, path);
  }
  for (const lang of ['','en/','ru/','uk/']) {
    const html=fs.readFileSync('register/'+lang+'index.html','utf8');
    assert.match(html, /bez soukromého kódu/);
    assert.match(html, /paymentProofField[^>]*class="field" hidden/);
  }
  const api=fs.readFileSync('supabase/functions/imperion-register/index.ts','utf8');
  assert.match(api, /payment_not_open/);
  assert.match(api, /bankVerified:false/);
});
