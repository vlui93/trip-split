// Browser test: Settings lists only the currencies in use (current projects,
// anyone's settle currency, and what current expenses were paid in). The rest
// fold under "Show other currencies", so archiving a project tidies its away.
// Run: node tests/e2e/currencies-in-use.e2e.mjs
import assert from 'node:assert/strict';
import { setup, runner } from './harness.mjs';

const T = await setup();
const { t, done } = runner();
const ppl = ['Alex', 'Sam', 'Jo'];
for (const c of ['SGD', 'THB', 'MYR', 'NZD', 'JPY']) T.book.sheets.ExchangeRates.appendRow([c, 0.5, '2026-07-01T00:00:00', true]);
T.ok(T.api('setPeople', { people: ppl }));
T.ok(T.api('updateProject', { id: 'p_general', name: 'Household', members: ppl, currencies: ['AUD'], cities: [] }));
T.ok(T.api('addProject', { id: 'p_away', name: 'Big Trip', start_date: '2026-06-01', end_date: '2026-06-09', members: ppl, currencies: ['AUD', 'SGD'], cities: [] }));
T.ok(T.api('addProject', { id: 'p_old', name: 'Weekend away', start_date: '2026-03-01', end_date: '2026-03-03', members: ppl, currencies: ['AUD', 'THB'], cities: [] }));
T.ok(T.api('updateProject', { id: 'p_old', archived: true }));
T.ok(T.api('setPersonCurrency', { name: 'Jo', currency: 'MYR' }));
// Paid in a currency the household project doesn't list: still in use.
T.ok(T.api('addExpense', { id: 'e1', project_id: 'p_general', date: '2026-07-01', description: 'Online order', paid_by: 'Alex',
  city: '', currency: 'NZD', amount_local: 20, amount_aud: 18, split_type: 'equal', split_detail: { participants: ['Alex', 'Sam'] } }));

const A = await T.phone();
const listed = () => A.evaluate(() => [...document.querySelectorAll('#ratesBox .bal .grow > div:first-child')].map(d => d.textContent));
await A.evaluate(() => {
  PREFS.me = 'Alex'; save(K_PREFS, PREFS); setActiveProject('p_general'); go('more');
});

await t('only currencies in use are listed', async () => {
  assert.deepEqual(await listed(), ['AUD', 'SGD', 'MYR', 'NZD']);
  assert.equal((await A.textContent('#ratesOther')).trim(), 'Show other currencies (2)');
});

await t('the rest are one tap away, and fold back', async () => {
  await A.click('#ratesOther');
  assert.deepEqual(await listed(), ['AUD', 'SGD', 'THB', 'MYR', 'NZD', 'JPY']);
  assert.equal((await A.textContent('#ratesOther')).trim(), 'Hide currencies not in use');
  await A.click('#ratesOther');
  assert.deepEqual(await listed(), ['AUD', 'SGD', 'MYR', 'NZD']);
});

await t('archiving a project tidies its currencies away', async () => {
  await A.evaluate(() => { S.projects = S.projects.map(p => p.id === 'p_away' ? Object.assign({}, p, { archived: true }) : p); renderMore(); });
  assert.deepEqual(await listed(), ['AUD', 'MYR', 'NZD']);
  assert.equal((await A.textContent('#ratesOther')).trim(), 'Show other currencies (3)');
});

await t('with every currency in use there is no toggle', async () => {
  await A.evaluate(() => { S.rates = S.rates.filter(r => ['AUD', 'MYR', 'NZD'].includes(r.currency)); renderMore(); });
  assert.equal(await A.locator('#ratesOther').count(), 0);
});

await T.close();
done();
