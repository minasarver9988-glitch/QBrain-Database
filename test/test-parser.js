const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseSmsRecord } = require('../src/core/sms-parser');
const SmsDatabase = require('../src/core/database');

async function runTests() {
  const panel = { id: 1, name: 'Nexor' };

  // 1. Facebook Lite + 5 Digit (New Account) + US + English (US)
  const fbLite = parseSmsRecord({
    number: '12025550101',
    message: '12345 is your Facebook code H29Q+Fsn4Sr',
    country: 'US'
  }, panel);
  assert.strictEqual(fbLite.service, 'Facebook');
  assert.strictEqual(fbLite.platform, 'Facebook Lite');
  assert.strictEqual(fbLite.otpCode, '12345');
  assert.strictEqual(fbLite.otpDigits, 5);
  assert.strictEqual(fbLite.accountType, 'New Account');
  assert.strictEqual(fbLite.countryIso, 'US');
  assert.strictEqual(fbLite.language, 'English (US)');

  // 2. Facebook Official + 6 Digit (Forget Account) + UK + English (UK)
  const fbOfficial = parseSmsRecord({
    number: '447700900123',
    message: 'Your confirmation code is 654321 LaznxCarLW',
    country: 'UK'
  }, panel);
  assert.strictEqual(fbOfficial.platform, 'Facebook Official');
  assert.strictEqual(fbOfficial.otpDigits, 6);
  assert.strictEqual(fbOfficial.accountType, 'Forget Account');
  assert.strictEqual(fbOfficial.countryIso, 'UK');
  assert.strictEqual(fbOfficial.language, 'English (UK)');

  // 3. Browser (@m.facebook.com)
  const fbBrowser = parseSmsRecord({
    number: '249912345678',
    message: '554433 هو رمز فيسبوك الخاص بك @m.facebook.com'
  }, panel);
  assert.strictEqual(fbBrowser.platform, 'Browser');
  assert.strictEqual(fbBrowser.countryIso, 'SD');
  assert.strictEqual(fbBrowser.language, 'Arabic');
  assert.strictEqual(fbBrowser.accountType, 'Forget Account');

  // 4. Messenger (jMNXnpjFPrL)
  const messenger = parseSmsRecord({
    number: '12025550199',
    message: '98765 is your Messenger code jMNXnpjFPrL',
    country: 'US'
  }, panel);
  assert.strictEqual(messenger.platform, 'Messenger');
  assert.strictEqual(messenger.accountType, 'New Account');

  // 5. Instagram Lite & Official
  const igLite = parseSmsRecord({
    number: '12025550155',
    message: '112233 is your Instagram code GdDGcwrWHVm',
    country: 'US'
  }, panel);
  assert.strictEqual(igLite.service, 'Instagram');
  assert.strictEqual(igLite.platform, 'Instagram Lite');
  assert.strictEqual(igLite.accountType, 'Forget Account');

  const igOfficial = parseSmsRecord({
    number: '447700900999',
    message: '54321 is your Instagram code SIYRxKrru1t',
    country: 'UK'
  }, panel);
  assert.strictEqual(igOfficial.service, 'Instagram');
  assert.strictEqual(igOfficial.platform, 'Instagram Official');
  assert.strictEqual(igOfficial.accountType, 'New Account');

  // 5b. IVA World Live Test Feed X-masked format + BJ / MW countries
  const ivaLiveLite = parseSmsRecord({
    number: '2290194761459',
    message: '<#> XXXXX is your Facebook code HXXQ+FsnXSr',
    sender: 'FACEBOOK',
    country: 'bj',
    range: 'BENIN 611'
  }, { id: null, name: 'IVA Live Feed' });
  assert.strictEqual(ivaLiveLite.countryIso, 'BJ');
  assert.strictEqual(ivaLiveLite.service, 'Facebook');
  assert.strictEqual(ivaLiveLite.platform, 'Facebook Lite');
  assert.strictEqual(ivaLiveLite.otpCode, 'XXXXX');
  assert.strictEqual(ivaLiveLite.otpDigits, 5);
  assert.strictEqual(ivaLiveLite.accountType, 'New Account');

  const ivaLiveOfficial = parseSmsRecord({
    number: '265222573645',
    message: '<#> XXXXXX is your Facebook code Laz+nxCarLW',
    sender: 'Facebook',
    country: 'mw',
    range: 'MALAWI 2313'
  }, { id: null, name: 'IVA Live Feed' });
  assert.strictEqual(ivaLiveOfficial.countryIso, 'MW');
  assert.strictEqual(ivaLiveOfficial.platform, 'Facebook Official');
  assert.strictEqual(ivaLiveOfficial.otpDigits, 6);
  assert.strictEqual(ivaLiveOfficial.accountType, 'Forget Account');

  // 6. SQLite Database + Deduplication + Time-Window test
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sms-db-test-'));
  const db = new SmsDatabase(tmpDir);
  await db.init();

  const now = Date.now();
  const inserted1 = db.insertOtpRecords([
    { ...fbLite, receivedAt: now },
    { ...fbOfficial, receivedAt: now - 120000 } // 2 minutes ago
  ]);
  assert.strictEqual(inserted1.length, 2);

  // Duplicate insert should be ignored
  const insertedDup = db.insertOtpRecords([{ ...fbLite, receivedAt: now }]);
  assert.strictEqual(insertedDup.length, 0);

  const last60s = db.getDashboardData({ timeWindowSeconds: 60 });
  assert.strictEqual(last60s.totalHits, 1);
  assert.strictEqual(last60s.allTimeTotal, 2);
  assert.strictEqual(last60s.topCountries[0].country_iso, 'US');

  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('ALL TESTS PASSED (6/6 assertions)');
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
