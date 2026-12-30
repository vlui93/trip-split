// Browser test for search in the tab bar, iOS 27 style: the round button opens a
// field in the bar, typing filters History, the shrunk tab goes back and keeps the
// search, and the close button clears it. Run: node tests/e2e/search.e2e.mjs
import assert from 'node:assert/strict';
import { setup, runner } from './harness.mjs';

const T = await setup();
const { t, done } = runner();
const ppl = ['Alex', 'Sam'];
T.ok(T.api('setPeople', { people: ppl }));
T.ok(T.api('updateProject', { id: 'p_general', name: 'Household', members: ppl, currencies: ['AUD'], cities: [] }));
const E = (id, date, desc, paid_by, aud) => T.ok(T.api('addExpense', { id, project_id: 'p_general', date, description: desc,
  paid_by, city: '', currency: 'AUD', amount_local: aud, amount_aud: aud, split_type: 'equal', split_detail: { participants: ppl } }));
E('e1', '2026-07-01', 'Groceries', 'Alex', 90);
E('e2', '2026-07-03', 'Coffee beans', 'Sam', 24);
E('e3', '2026-07-04', 'Coffee with Jo', 'Alex', 12);

const A = await T.phone();
await A.evaluate(() => setActiveProject('p_general'));
const shown = sel => A.locator(sel).isVisible();
const searching = () => A.evaluate(() => document.body.classList.contains('searching'));

await t('the bar has a round search button beside the +, and History has no field of its own', async () => {
  assert.equal(await shown('#searchBtn'), true);
  assert.equal(await shown('#addBtn'), true);
  assert.equal(await shown('#fSearch'), false);
  assert.equal(await A.locator('#s-history .fsearch, #s-history input[type="search"]').count(), 0);
  const [tabs, btn, add] = await A.evaluate(() => ['.nav .tabs', '#searchBtn', '#addBtn'].map(s => document.querySelector(s).getBoundingClientRect()));
  assert.ok(tabs.right < btn.left && btn.right < add.left, 'tabs, then search, then +');
  assert.equal(Math.round(btn.width), Math.round(btn.height), 'round');
});

await t('tapping it opens a field in the bar, focused, over History\'s list', async () => {
  await A.evaluate(() => { PREFS.histView = 'breakdown'; });
  await A.click('#searchBtn');
  assert.equal(await searching(), true);
  assert.equal(await shown('#fSearch'), true);
  assert.equal(await A.evaluate(() => document.activeElement.id), 'fSearch');
  assert.equal(await shown('#addBtn'), false);
  assert.equal(await shown('#searchClose'), true);
  assert.equal(await A.locator('#s-history.on').count(), 1);
  assert.equal(await shown('#listWrap'), true, 'switched to the list');
  // The tabs shrink to the one you came from.
  const tabs = await A.evaluate(() => [...document.querySelectorAll('.nav .tabs button')].filter(b => b.offsetParent).map(b => b.dataset.go));
  assert.deepEqual(tabs, ['home']);
});

await t('typing filters the list live', async () => {
  await A.fill('#fSearch', 'coffee');
  assert.match(await A.textContent('#histCount'), /^2 · A\$36\.00$/);
  await A.fill('#fSearch', 'coffee 12');
  assert.match(await A.textContent('#histCount'), /^1 · A\$12\.00$/);
  await A.fill('#fSearch', 'coffee');
});

await t('Return hides the keyboard and keeps the results', async () => {
  await A.press('#fSearch', 'Enter');
  assert.notEqual(await A.evaluate(() => document.activeElement.id), 'fSearch');
  assert.equal(await searching(), true);
  assert.match(await A.textContent('#histCount'), /^2 · /);
});

await t('scrolling the results doesn\'t tuck the bar away', async () => {
  await A.evaluate(() => { document.body.style.minHeight = '3000px'; window.scrollTo(0, 800); window.dispatchEvent(new Event('scroll')); });
  await A.waitForTimeout(50);
  assert.equal(await A.evaluate(() => document.body.classList.contains('nav-min')), false);
  await A.evaluate(() => { document.body.style.minHeight = ''; window.scrollTo(0, 0); });
});

await t('the bar sits above the on-screen keyboard', async () => {
  const bottom = () => A.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.nav')).bottom));
  const before = await bottom();
  await A.evaluate(() => document.documentElement.style.setProperty('--kb', '300px'));
  assert.equal(await bottom(), 308);
  await A.evaluate(() => document.documentElement.style.setProperty('--kb', '0px'));
  assert.equal(await bottom(), before);
});

await t('the shrunk tab goes back and keeps the search as a pill in History', async () => {
  await A.click('.nav .tabs button.from');
  assert.equal(await searching(), false);
  assert.equal(await A.locator('#s-home.on').count(), 1);
  assert.equal(await shown('#addBtn'), true);
  await A.click('nav [data-go="history"]');
  assert.match(await A.textContent('#histCount'), /^2 · /);
  assert.match(await A.textContent('#fQuery'), /coffee/);
  await A.click('#fQuery');                                  // the pill reopens the field
  assert.equal(await searching(), true);
  assert.equal(await A.inputValue('#fSearch'), 'coffee');
  assert.deepEqual(await A.evaluate(() => [...document.querySelectorAll('.nav .tabs button.from')].map(b => b.dataset.go)), ['history']);
});

await t('close clears the search and returns to where you were', async () => {
  await A.click('#searchClose');
  assert.equal(await searching(), false);
  assert.equal(await A.locator('#s-history.on').count(), 1);
  assert.match(await A.textContent('#histCount'), /^3 · /);
  assert.equal(await A.locator('#fQuery').count(), 0);
  await A.click('nav [data-go="settle"]');
  await A.click('#searchBtn'); await A.fill('#fSearch', 'groc');
  await A.press('#fSearch', 'Escape');                      // Escape closes too
  assert.equal(await searching(), false);
  assert.equal(await A.locator('#s-settle.on').count(), 1);
  assert.equal(await A.evaluate(() => HF.q), '');
});

await T.close();
done();
