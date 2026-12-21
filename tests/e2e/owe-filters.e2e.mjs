// Browser test: the filters on the balance Details sheet — start from the last
// time the person was square or from their latest settlement, and show
// everything, only what they owe, or only what they're owed.
// Run: node tests/e2e/owe-filters.e2e.mjs
import assert from 'node:assert/strict';
import { setup, runner } from './harness.mjs';

const T = await setup();
const { t, done } = runner();
const ppl = ['Alex', 'Sam', 'Jo'];
T.ok(T.api('setPeople', { people: ppl }));
T.ok(T.api('updateProject', { id: 'p_general', name: 'Household', members: ppl, currencies: ['AUD'], cities: [] }));
const E = (id, date, desc, paid_by, aud, who) => T.ok(T.api('addExpense', { id, project_id: 'p_general', date, description: desc,
  paid_by, city: '', currency: 'AUD', amount_local: aud, amount_aud: aud, split_type: 'equal', split_detail: { participants: who } }));
const P = (id, date, from, to, aud) => T.ok(T.api('addSettlement', { id, project_id: 'p_general', date, from, to, amount_aud: aud }));
// Alex: owed 60, paid back in full on 2 Jul (square). Then −30, +15, pays Sam 10 on 5 Jul, then −20.
E('e1', '2026-07-01', 'Groceries', 'Alex', 90, ppl);
P('s1', '2026-07-02', 'Sam', 'Alex', 30);
P('s2', '2026-07-02', 'Jo', 'Alex', 30);
E('e2', '2026-07-03', 'Concert', 'Sam', 60, ['Alex', 'Sam']);
E('e3', '2026-07-04', 'Taxi', 'Alex', 30, ['Alex', 'Jo']);
P('s3', '2026-07-05', 'Alex', 'Sam', 10);
E('e5', '2026-07-06', 'Dinner', 'Jo', 60, ppl);

const A = await T.phone();
await A.evaluate(() => { PREFS.me = 'Alex'; save(K_PREFS, PREFS); setActiveProject('p_general'); });
const text = sel => A.evaluate(s => document.querySelector(s).innerText.replace(/\s+/g, ' ').trim(), sel);
const titles = () => A.evaluate(() => [...document.querySelectorAll('#oweList .ex .t1')].map(r => r.innerText.trim()));
const pick = async (key, value) => { await A.selectOption(`[data-osel="${key}"]`, value); };

await t('by default: everything since you were last square', async () => {
  await A.click('#balances [data-who="Alex"]');
  await A.waitForSelector('#oweSheet.on');
  assert.match(await text('#owePills'), /Since last square .*Everything/);
  assert.deepEqual(await titles(), ['Concert', 'Taxi', 'Alex paid Sam', 'Dinner']);
  assert.match(await text('#oweBody .sub'), /^4 transactions since you were last square on 2 Jul/);
  assert.match(await text('#oweList .owe-total'), /Outstanding −A\$25\.00/);
});

await t('since your last settlement', async () => {
  await pick('from', 'settle');
  assert.deepEqual(await titles(), ['Dinner']);
  assert.match(await text('#oweBody .sub'), /^1 transaction since your last settlement on 5 Jul/);
  assert.match(await text('#oweList .owe-total'), /Total shown −A\$20\.00/);
  assert.equal(await A.locator('#oweAll').count(), 0, 'no earlier-history button in this view');
  assert.equal(await A.locator('#owePills .fpill.on').count(), 1);
});

await t('only what you owe', async () => {
  await pick('from', '');
  await pick('show', 'owe');
  assert.deepEqual(await titles(), ['Concert', 'Dinner']);
  assert.match(await text('#oweBody .sub'), /^2 transactions where you owe, since you were last square on 2 Jul/);
  assert.match(await text('#oweList .owe-total'), /Total shown −A\$50\.00/);
  assert.match(await text('#oweBody .owe-head'), /You owe A\$25\.00/, 'the headline is still the whole balance');
});

await t('only what you\'re owed', async () => {
  await pick('show', 'owed');
  assert.deepEqual(await titles(), ['Taxi', 'Alex paid Sam']);
  assert.match(await text('#oweBody .sub'), /^2 transactions where you’re owed, since you were last square/);
  assert.match(await text('#oweList .owe-total'), /Total shown \+A\$25\.00/);
});

await t('nothing to show says so', async () => {
  await pick('from', 'settle');
  assert.equal(await A.locator('#oweList').count(), 0);
  assert.match(await text('#oweBody .sub'), /^Nothing owed to you since your last settlement on 5 Jul\.$/);
});

await t('filters stay for the same person, and reset for someone else', async () => {
  await A.evaluate(() => closeSheet('oweSheet'));
  await A.click('#balances [data-who="Alex"]');
  assert.equal(await A.locator('#owePills .fpill.on').count(), 2);
  await A.evaluate(() => closeSheet('oweSheet'));
  await A.click('#balances [data-who="Sam"]');
  assert.equal(await A.locator('#owePills .fpill.on').count(), 0);
  assert.match(await text('#owePills'), /What Sam owes|Everything/);
});

await T.close();
done();
