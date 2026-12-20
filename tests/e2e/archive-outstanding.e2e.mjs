// Browser test for two things: the list behind each person's balance (only what
// is still outstanding since they were last square, adding up to the balance),
// and archiving a project out of the switcher and restoring it.
// Run: node tests/e2e/archive-outstanding.e2e.mjs
import assert from 'node:assert/strict';
import { setup, runner } from './harness.mjs';

const T = await setup();
const { t, done } = runner();
const ppl = ['Alex', 'Sam', 'Jo'];
T.ok(T.api('setPeople', { people: ppl }));
T.ok(T.api('updateProject', { id: 'p_general', name: 'Household', members: ppl, currencies: ['AUD'], cities: [] }));
const E = (id, date, desc, paid_by, aud, who, project_id = 'p_general') => T.ok(T.api('addExpense', { id, project_id, date, description: desc,
  paid_by, city: '', currency: 'AUD', amount_local: aud, amount_aud: aud, split_type: 'equal', split_detail: { participants: who } }));
const P = (id, date, from, to, aud) => T.ok(T.api('addSettlement', { id, project_id: 'p_general', date, from, to, amount_aud: aud }));
// Alex is owed 60, then both pay up: square. After that Alex owes 30 and is owed 15.
E('e1', '2026-07-01', 'Groceries', 'Alex', 90, ppl);
P('s1', '2026-07-02', 'Sam', 'Alex', 30);
P('s2', '2026-07-02', 'Jo', 'Alex', 30);
E('e2', '2026-07-03', 'Concert', 'Sam', 60, ['Alex', 'Sam']);
E('e3', '2026-07-04', 'Taxi', 'Alex', 30, ['Alex', 'Jo']);
// A finished project with one debt left in it.
T.ok(T.api('addProject', { id: 'p_old', name: 'Weekend away', start_date: '2026-03-01', end_date: '2026-03-03', members: ppl, currencies: ['AUD'], cities: [] }));
E('o1', '2026-03-02', 'Cabin', 'Jo', 300, ppl, 'p_old');

const A = await T.phone();
await A.evaluate(() => { PREFS.me = 'Alex'; save(K_PREFS, PREFS); setActiveProject('p_general'); });
const text = sel => A.evaluate(s => document.querySelector(s).innerText.replace(/\s+/g, ' ').trim(), sel);

await t('tapping a balance lists only what is outstanding since last square', async () => {
  await A.click('#balances [data-who="Alex"]');
  await A.waitForSelector('#oweSheet.on');
  const body = await text('#oweBody');
  assert.match(body, /^You owe A\$15\.00 2 transactions since you were last square on/);
  const rows = await A.evaluate(() => [...document.querySelectorAll('#oweList .ex')].map(r => r.innerText.replace(/\s+/g, ' ')));
  assert.equal(rows.length, 2);
  assert.match(rows[0], /Concert .*Sam paid A\$60\.00 · equal · your share A\$30\.00 −A\$30\.00 you owe/);
  assert.match(rows[1], /Taxi .*You paid A\$30\.00 · equal · your share A\$15\.00 \+A\$15\.00 to get back/);
  assert.match(await text('#oweList .owe-total'), /Outstanding −A\$15\.00/);
});

await t('earlier, settled history is one tap away', async () => {
  await A.click('#oweAll');
  assert.equal(await A.locator('#oweBody .ex.earlier').count(), 3, 'groceries and both repayments');
  assert.match(await text('#oweBody'), /Sam paid Alex .*settlement/);
  await A.click('#oweAll');
  assert.equal(await A.locator('#oweBody .ex.earlier').count(), 0);
});

await t('every person\'s lines add up to their balance', async () => {
  const bad = await A.evaluate(() => S.people.filter(n => {
    const { total } = balanceItems(n), nets = netsOf(n, ledger());
    return JSON.stringify(Object.keys(total).filter(c => total[c]).map(c => [c, total[c]]))
      !== JSON.stringify(Object.keys(nets).map(c => [c, nets[c]]));
  }));
  assert.deepEqual(bad, []);
});

await t('an expense opens on top of the list, and the list stays', async () => {
  await A.click('#oweList [data-ex="e2"]');
  await A.waitForSelector('#detSheet.on');
  await A.waitForTimeout(500);   // let it finish sliding up
  const onTop = await A.evaluate(() => {
    const r = document.querySelector('#detSheet .panel').getBoundingClientRect();
    return document.querySelector('#detSheet').contains(document.elementFromPoint(r.left + r.width / 2, r.top + 40));
  });
  assert.ok(onTop, 'detail sheet is above the list');
  await A.evaluate(() => closeSheet('detSheet'));
  assert.ok(await A.evaluate(() => document.querySelector('#oweSheet').classList.contains('on')));
  await A.evaluate(() => closeSheet('oweSheet'));
});

await t('someone else: Sam only has the concert outstanding', async () => {
  await A.click('#balances [data-who="Sam"]');
  assert.match(await text('#oweBody'), /^Sam is owed A\$30\.00 1 transaction since they were last square/);
  assert.match(await text('#oweList'), /Concert .*Sam’s share A\$30\.00 \+A\$30\.00 owed to Sam/);
  await A.evaluate(() => closeSheet('oweSheet'));
});

await t('archiving asks first, shows what is unsettled, and moves off the project', async () => {
  await A.evaluate(() => { setActiveProject('p_old'); openProjectEditor('p_old'); });
  assert.equal(await A.textContent('#peArchive'), 'Archive project');
  await A.click('#peArchive');
  assert.match(await text('#ask .box'), /Archive "Weekend away"\? Not settled yet .*→ Jo · A\$100\.00/);
  await A.click('#askNo');
  assert.equal(await A.evaluate(() => projectById('p_old').archived), false);
  await A.click('#peArchive'); await A.click('#askYes');
  assert.deepEqual(await A.evaluate(() => [projectById('p_old').archived, activeProject().id, projects().map(p => p.id)]),
    [true, 'p_general', ['p_general']]);
  await A.settle();
  assert.equal(T.api('bootstrap', {}).projects.find(p => p.id === 'p_old').archived, true, 'saved to the Sheet');
});

await t('archived projects sit under Projects → Archived and restore from there', async () => {
  await A.evaluate(() => { renderProjectList(); openSheet('projSheet'); });
  assert.doesNotMatch(await text('#projList'), /Weekend away/);
  await A.click('#projArchToggle');
  assert.match(await text('#projArchived'), /Weekend away 1 Mar/);
  await A.click('#projArchived [data-pedit="p_old"]');
  await A.waitForSelector('#projEdit.on');
  assert.equal(await A.textContent('#peArchive'), 'Restore project');
  await A.click('#peArchive');
  assert.deepEqual(await A.evaluate(() => [projectById('p_old').archived, activeProject().id]), [false, 'p_old']);
  await A.settle();
  assert.equal(T.api('bootstrap', {}).projects.find(p => p.id === 'p_old').archived, false);
});

await t('editing an archived project keeps it archived', async () => {
  await A.evaluate(() => { openProjectEditor('p_old'); });
  await A.click('#peArchive'); await A.click('#askYes');
  await A.evaluate(() => { openProjectEditor('p_old'); });
  await A.fill('#peName', 'Weekend away (old)'); await A.click('#peSave');
  assert.equal(await A.evaluate(() => projectById('p_old').archived), true);
});

await T.close();
done();
