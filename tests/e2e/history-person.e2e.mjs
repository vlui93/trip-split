// Browser test: filtering History to one person shows what each expense does to
// their balance — + owed back to them, − their share of what someone else paid —
// and the header and month totals add those up.
// Run: node tests/e2e/history-person.e2e.mjs
import assert from 'node:assert/strict';
import { setup, runner } from './harness.mjs';

const T = await setup();
const { t, done } = runner();
const ppl = ['Alex', 'Sam', 'Jo'];
T.ok(T.api('setPeople', { people: ppl }));
T.ok(T.api('updateProject', { id: 'p_general', name: 'Household', members: ppl, currencies: ['AUD'], cities: [] }));
const E = (id, date, desc, paid_by, aud, who) => T.ok(T.api('addExpense', { id, project_id: 'p_general', date, description: desc,
  paid_by, city: '', currency: 'AUD', amount_local: aud, amount_aud: aud, split_type: 'equal', split_detail: { participants: who } }));
E('e1', '2026-07-01', 'Groceries', 'Alex', 90, ppl);           // Alex +60, Sam −30, Jo −30
E('e2', '2026-07-03', 'Concert', 'Sam', 60, ['Alex', 'Sam']);  // Alex −30, Sam +30
E('e3', '2026-07-04', 'Taxi', 'Alex', 30, ['Alex', 'Jo']);     // Alex +15, Jo −15
E('e4', '2026-07-05', 'Lunch', 'Sam', 20, ['Sam']);            // Sam paid for only themself

const A = await T.phone();
await A.evaluate(() => { PREFS.me = 'Alex'; save(K_PREFS, PREFS); setActiveProject('p_general'); });
await A.click('nav [data-go="history"]');
const rows = () => A.evaluate(() => [...document.querySelectorAll('#histList .ex')].map(r => {
  const a = r.querySelector('.r1');
  return [r.querySelector('.t1').innerText.trim(), a.innerText.trim(), a.className.includes('pos') ? 'pos' : a.className.includes('neg') ? 'neg' : '',
    r.querySelector('.eff') ? r.querySelector('.eff').innerText.trim() : ''];
}));

await t('with no person picked, rows show the full amount', async () => {
  assert.match(await A.textContent('#histCount'), /^4 · A\$200\.00$/);
  assert.equal(await A.locator('#histSign').count(), 0);
  assert.equal(await A.locator('#histList .ex .eff').count(), 0);
});

await t('picking yourself: + is owed to you, − is what you owe', async () => {
  await A.selectOption('[data-fsel="person"]', 'Alex');
  assert.match(await A.textContent('#histCount'), /^3 · \+A\$45\.00$/);
  assert.deepEqual(await rows(), [
    ['Taxi', '+A$15.00', 'pos', 'to get back'],
    ['Concert', '−A$30.00', 'neg', 'you owe'],
    ['Groceries', '+A$60.00', 'pos', 'to get back'],
  ]);
  assert.match(await A.textContent('#histSign'), /is money owed back to you/);
  assert.match(await A.textContent('#histList .ex[data-ex="e2"] .t2'), /Sam paid A\$60\.00/);
});

await t('picking someone else uses their name', async () => {
  await A.selectOption('[data-fsel="person"]', 'Jo');
  assert.match(await A.textContent('#histCount'), /^2 · −A\$45\.00$/);
  assert.deepEqual(await rows(), [
    ['Taxi', '−A$15.00', 'neg', 'Jo owes'],
    ['Groceries', '−A$30.00', 'neg', 'Jo owes'],
  ]);
  assert.match(await A.textContent('#histSign'), /owed back to Jo/);
});

await t('paying for only yourself changes nothing', async () => {
  await A.selectOption('[data-fsel="person"]', 'Sam');
  assert.match(await A.textContent('#histCount'), /^3 · A\$0\.00$/);
  assert.deepEqual((await rows())[0], ['Lunch', 'A$0.00', '', 'no change']);
});

await t('the home list still shows full amounts', async () => {
  await A.click('nav [data-go="home"]');
  assert.equal(await A.locator('#s-home .ex .eff').count(), 0);
});

await T.close();
done();
