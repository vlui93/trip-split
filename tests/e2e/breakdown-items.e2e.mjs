// Browser test for the expenses behind a Breakdown row: tapping a category lists
// them, each opens to show how it was split, and Open goes to the expense.
// Run: node tests/e2e/breakdown-items.e2e.mjs
import assert from 'node:assert/strict';
import { setup, runner } from './harness.mjs';

const T = await setup();
const { t, done } = runner();
const ppl = ['Alex', 'Sam', 'Jo'];
T.ok(T.api('setPeople', { people: ppl }));
T.ok(T.api('updateProject', { id: 'p_general', name: 'Trip', members: ppl, currencies: ['AUD'], cities: [] }));
const E = (id, date, desc, paid_by, aud, who, category) => T.ok(T.api('addExpense', { id, project_id: 'p_general', date, description: desc,
  paid_by, city: '', currency: 'AUD', amount_local: aud, amount_aud: aud, split_type: 'equal', split_detail: { participants: who }, category }));
E('e1', '2026-07-01', 'Dinner', 'Alex', 90, ppl, 'food');
E('e2', '2026-07-03', 'Coffee', 'Sam', 12, ['Sam', 'Jo'], '');          // no category: guessed food
E('e3', '2026-07-04', 'Taxi', 'Jo', 30, ppl, 'transport');

const A = await T.phone();
await A.evaluate(() => { setActiveProject('p_general'); PREFS.histView = 'breakdown'; PREFS.bd = { by: 'category', who: '', when: '' }; });
await A.click('nav [data-go="history"]');
const items = () => A.$$eval('#bdChart .bd-ex', els => els.map(e => e.querySelector('summary').innerText.replace(/\s+/g, ' ').trim()));

await t('nothing is listed until a row is tapped', async () => {
  assert.equal(await A.locator('#bdChart .bd-ex').count(), 0);
});

await t('tapping a category lists the expenses behind it, newest first', async () => {
  await A.click('#bdChart .bd-row[data-bdhl="food"]');
  const got = await items();
  assert.equal(got.length, 2);
  assert.match(got[0], /^Coffee .*Sam paid.*category guessed.*A\$12\.00/);
  assert.match(got[1], /^Dinner .*Alex paid.*A\$90\.00/);
});

await t('each one opens to show its split', async () => {
  await A.click('#bdChart .bd-ex:nth-child(2) summary');
  const lines = await A.$$eval('#bdChart .bd-ex[open] .split-line', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(lines.slice(0, 3), ['Alex paid A$30.00', 'Sam A$30.00', 'Jo A$30.00']);
});

await t('one person\u2019s share counts only their part', async () => {
  await A.click('#bdWho [data-bdwho="Jo"]');
  await A.click('#bdChart .bd-row[data-bdhl="food"]');
  const got = await items();
  assert.match(got[0], /^Coffee .*of A\$12\.00.*A\$6\.00/);
  assert.match(got[1], /^Dinner .*of A\$90\.00.*A\$30\.00/);
});

await t('tapping the row again closes it, and Open goes to the expense', async () => {
  await A.click('#bdChart .bd-row[data-bdhl="food"]');
  assert.equal(await A.locator('#bdChart .bd-ex').count(), 0);
  await A.click('#bdChart .bd-row[data-bdhl="transport"]');
  await A.click('#bdChart .bd-ex summary');
  await A.click('#bdChart .bd-ex [data-ex="e3"]');
  const body = await A.textContent('#detBody');
  assert.match(body, /Date\s*2026-07-04/);
  assert.match(body, /Paid by\s*Jo/);
});

await T.close();
done();
