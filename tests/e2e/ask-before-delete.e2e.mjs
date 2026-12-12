// Browser test for the delete confirmation: removing an expense, a settlement
// or a recurring series needs a second tap, and every way out of the dialog
// other than that tap leaves the item alone.
// Run: node tests/e2e/ask-before-delete.e2e.mjs
import assert from 'node:assert/strict';
import { setup, runner } from './harness.mjs';

const T = await setup();
const { t, done } = runner();
// Dated today, so the settlement sits in the open month of the log, not a folded one.
const DAY = new Date().toLocaleDateString('en-CA');
T.ok(T.api('setPeople', { people: ['Alex', 'Sam'] }));
T.ok(T.api('addExpense', { id: 'e1', project_id: 'p_general', date: DAY, description: 'Groceries', paid_by: 'Alex', city: '',
  currency: 'AUD', amount_local: 40, amount_aud: 40, split_type: 'equal', split_detail: { participants: ['Alex', 'Sam'] } }));
T.ok(T.api('addSettlement', { id: 's1', project_id: 'p_general', date: DAY, from: 'Sam', to: 'Alex', amount_aud: 20, note: 'cash' }));

const A = await T.phone();
const open = () => A.evaluate(() => getComputedStyle(document.querySelector('#ask')).display !== 'none');
const has = (list, id) => A.evaluate(([l, i]) => S[l].some(x => x.id === i), [list, id]);
const sent = () => A.evaluate(() => QUEUE.map(j => j.action));

await t('Delete expense asks first and names what goes', async () => {
  await A.evaluate(() => openEdit('e1'));
  await A.click('#exDelete');
  assert.ok(await open(), 'the dialog is up');
  const words = await A.evaluate(() => document.querySelector('#ask .box').innerText.replace(/\s+/g, ' '));
  assert.match(words, new RegExp(`Delete this expense\\? Groceries ${DAY} · paid by Alex · A\\$40\\.00`));
  assert.equal(await A.evaluate(() => document.activeElement.id), 'askNo', 'focus starts on Cancel');
});

await t('Cancel, the backdrop and Escape all keep it', async () => {
  await A.click('#askNo');
  assert.ok(!(await open()));
  await A.click('#exDelete'); await A.click('#ask .scrim', { position: { x: 10, y: 10 } });
  assert.ok(!(await open()));
  await A.click('#exDelete'); await A.keyboard.press('Escape');
  assert.ok(!(await open()));
  assert.ok(await has('expenses', 'e1'));
  assert.ok(!(await sent()).includes('deleteExpense'), 'nothing queued');
  assert.ok(await A.evaluate(() => document.querySelector('#exSheet').classList.contains('on')), 'still editing');
});

await t('Delete in the dialog removes it, with Undo still offered', async () => {
  await A.click('#exDelete'); await A.click('#askYes');
  assert.ok(!(await has('expenses', 'e1')));
  assert.ok(await A.isVisible('#toastUndo'));
  await A.settle();
  assert.ok(!T.api('bootstrap', {}).expenses.some(e => e.id === 'e1'), 'gone from the Sheet');
});

await t('Undo on a settlement asks first too', async () => {
  await A.click('nav [data-go="settle"]');
  await A.evaluate(() => renderSettle());
  await A.click('[data-unsettle="s1"]');
  assert.match(await A.evaluate(() => document.querySelector('#askTitle').innerText), /Remove this settlement/);
  await A.click('#askNo');
  assert.ok(await has('settlements', 's1'));
  await A.click('[data-unsettle="s1"]'); await A.click('#askYes');
  assert.ok(!(await has('settlements', 's1')));
});

await t('Stopping a recurring series asks first', async () => {
  await A.settle();   // let the last step's sync finish, so the next one picks the rule up
  // Starts in the future, so nothing is generated and the rule is all there is.
  T.ok(T.api('addRecurring', { id: 'r1', project_id: 'p_general', kind: 'transfer', frequency: 'monthly', start_date: '2099-01-01',
    template: { from: 'Sam', to: 'Alex', amount_aud: 50, note: 'rent' } }));
  await A.evaluate(() => sync()); await A.settle();
  const stop = () => A.evaluate(() => { RULE = S.recurring.find(r => r.id === 'r1'); deleteRule(); });
  await stop();
  assert.match(await A.evaluate(() => document.querySelector('#ask .box').innerText), /Stop this series\?/);
  await A.click('#askNo');
  assert.equal(await A.evaluate(() => S.recurring.length), 1);
  await stop(); await A.click('#askYes');
  assert.equal(await A.evaluate(() => S.recurring.length), 0);
  await A.settle();
  assert.equal(T.api('bootstrap', {}).recurring.length, 0, 'gone from the Sheet');
});

await T.close();
done();
