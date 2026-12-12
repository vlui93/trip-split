// Runs Code.gs against an in-memory fake of Google Sheets and checks what an
// invite link can and can't see or change. Run: node tests/backend-access.test.mjs
import assert from 'node:assert/strict';

import { loadBackend } from './fake-gas.mjs';

const { ctx, book, owner } = loadBackend();
const api = (token, action, payload, extra) =>
  JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ token, action, payload }, extra || {})) } }).s);
const ok = r => { assert.equal(r.ok, true, r.error); return r; };
const refused = (r, re) => { assert.equal(r.ok, false, 'expected a refusal'); if (re) assert.match(r.error, re); };

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

/* ---------- the owner sets up two projects and five people ---------- */
ok(api(owner, 'setPeople', { people: ['Alex', 'Sam', 'Jo', 'Riley', 'Morgan', 'Mum'] }));
ok(api(owner, 'addProject', { id: 'p_away', name: 'Big Trip', members: ['Alex', 'Sam', 'Jo', 'Riley', 'Morgan'], currencies: ['SGD', 'AUD'] }));
const home = ok(api(owner, 'bootstrap', {})).projects.find(p => p.id === 'p_general');
ok(api(owner, 'updateProject', Object.assign({}, home, { members: ['Alex', 'Sam', 'Jo', 'Mum'] })));
// MYR has no live rate offline, so add the rate row directly the way the sheet would hold it.
book.sheets.ExchangeRates.appendRow(['MYR', 0.3333, '2026-07-10T00:00:00', true]);

const E = (id, project_id, paid_by, participants) => ({
  id, project_id, paid_by, date: '2026-07-20', currency: 'SGD', amount_local: 500, amount_aud: 100,
  split_type: 'equal', split_detail: { participants }, items: null
});
ok(api(owner, 'addExpense', E('e_dinner5', 'p_away', 'Alex', ['Alex', 'Sam', 'Jo', 'Riley', 'Morgan'])));
ok(api(owner, 'addExpense', E('e_trio', 'p_away', 'Sam', ['Alex', 'Sam', 'Jo'])));
ok(api(owner, 'addExpense', E('e_morganonly', 'p_away', 'Morgan', ['Morgan', 'Alex'])));
ok(api(owner, 'addExpense', E('e_rent', 'p_general', 'Alex', ['Alex', 'Mum'])));
ok(api(owner, 'addExpense', Object.assign(E('e_items', 'p_away', 'Jo', []), {
  split_type: 'itemized', items: { items: [{ name: 'Tea', amount: 50, people: ['Riley'] }, { name: 'Beer', amount: 450, people: ['Jo', 'Sam'] }], extra: 0 }
})));
ok(api(owner, 'addSettlement', { id: 's_trio', project_id: 'p_away', from: 'Jo', to: 'Sam', amount_aud: 10 }));

const RILEY = 'a'.repeat(32);
t('owner can set a settle currency and create an invite', () => {
  const r = ok(api(owner, 'setPersonCurrency', { name: 'Riley', currency: 'MYR' }));
  assert.deepEqual(r.personCur, { Riley: 'MYR' });
  ok(api(owner, 'createInvite', { token: RILEY, person: 'Riley', project_ids: ['p_away'] }));
  const b = ok(api(owner, 'bootstrap', {}));
  assert.equal(b.invites.length, 1);
  assert.equal(b.expenses.length, 5);
});

t('an unknown currency is refused', () => {
  refused(api(owner, 'setPersonCurrency', { name: 'Morgan', currency: 'JPY' }), /Add JPY/);
});

t('a guest sees only their project, and only expenses they are in', () => {
  const b = ok(api(RILEY, 'bootstrap', {}));
  assert.deepEqual(b.guest, { person: 'Riley', project_ids: ['p_away'] });
  assert.deepEqual(b.projects.map(p => p.id), ['p_away']);
  assert.deepEqual(b.expenses.map(e => e.id).sort(), ['e_dinner5', 'e_items']);
  assert.deepEqual(b.settlements, []);
  assert.deepEqual(b.recurring, []);
  assert.equal(b.invites, undefined);
  assert.ok(!b.people.includes('Mum'), 'people outside their projects stay hidden');
  assert.deepEqual(b.personCur, { Riley: 'MYR' });
});

t('a guest can add, edit and delete an expense they are part of', () => {
  ok(api(RILEY, 'addExpense', E('e_riley1', 'p_away', 'Riley', ['Riley', 'Alex'])));
  ok(api(RILEY, 'updateExpense', Object.assign(E('e_riley1', 'p_away', 'Alex', ['Riley', 'Alex']), { amount_aud: 120 })));
  ok(api(RILEY, 'deleteExpense', { id: 'e_riley1' }));
  assert.ok(!ok(api(owner, 'bootstrap', {})).expenses.some(e => e.id === 'e_riley1'));
});

t('a guest cannot add an expense they are not in', () => {
  refused(api(RILEY, 'addExpense', E('e_sneaky', 'p_away', 'Alex', ['Alex', 'Sam'])), /part of/);
});

t('a guest cannot overwrite, edit themselves into, or delete someone else’s expense', () => {
  refused(api(RILEY, 'updateExpense', E('e_trio', 'p_away', 'Riley', ['Riley', 'Sam'])), /part of/);
  refused(api(RILEY, 'addExpense', E('e_trio', 'p_away', 'Riley', ['Riley'])), /part of/);
  refused(api(RILEY, 'deleteExpense', { id: 'e_trio' }), /part of/);
  refused(api(RILEY, 'deleteExpense', { id: 'e_morganonly' }), /part of/);
  const trio = ok(api(owner, 'bootstrap', {})).expenses.find(e => e.id === 'e_trio');
  assert.equal(trio.paid_by, 'Sam');
});

t('a guest cannot write into a project they were not invited to', () => {
  refused(api(RILEY, 'addExpense', E('e_x', 'p_general', 'Riley', ['Riley', 'Mum'])), /haven.t been invited/);
  refused(api(RILEY, 'deleteExpense', { id: 'e_rent' }), /haven.t been invited/);
});

t('a guest can log and undo only their own settlements', () => {
  ok(api(RILEY, 'addSettlement', { id: 's_u', project_id: 'p_away', from: 'Riley', to: 'Alex', currency: 'MYR', amount_local: 60, amount_aud: 20 }));
  const s = ok(api(RILEY, 'bootstrap', {})).settlements;
  assert.deepEqual(s.map(x => [x.id, x.currency, x.amount_local]), [['s_u', 'MYR', 60]]);
  refused(api(RILEY, 'addSettlement', { id: 's_x', project_id: 'p_away', from: 'Jo', to: 'Alex', amount_aud: 5 }), /part of/);
  refused(api(RILEY, 'deleteSettlement', { id: 's_trio' }), /part of/);
  ok(api(RILEY, 'deleteSettlement', { id: 's_u' }));
});

t('a guest cannot touch people, rates, projects, recurring or invites', () => {
  const nope = /organiser/;
  refused(api(RILEY, 'setPeople', { people: ['Riley'] }), nope);
  refused(api(RILEY, 'setRate', { currency: 'SGD', rate_to_aud: 1 }), nope);
  refused(api(RILEY, 'refreshRates', {}), nope);
  refused(api(RILEY, 'updateProject', { id: 'p_away', name: 'Mine' }), nope);
  refused(api(RILEY, 'deleteProject', { id: 'p_general' }), nope);
  refused(api(RILEY, 'addRecurring', { id: 'r1' }), nope);
  refused(api(RILEY, 'createInvite', { token: 'b'.repeat(32), person: 'Riley', project_ids: ['p_general'] }), nope);
  refused(api(RILEY, 'setPersonCurrency', { name: 'Riley', currency: 'AUD' }), nope);
  assert.equal(ok(api(owner, 'bootstrap', {})).people.length, 6);
});

t('a rename carries the settle currency and the invite across', () => {
  ok(api(owner, 'setPeople', { people: ['Alex', 'Sam', 'Jo', 'Riley Lim', 'Morgan', 'Mum'], renames: { Riley: 'Riley Lim' } }));
  ok(api(owner, 'updateProject', { id: 'p_away', name: 'Big Trip', members: ['Alex', 'Sam', 'Jo', 'Riley Lim', 'Morgan'], currencies: ['SGD', 'AUD'] }));
  const b = ok(api(owner, 'bootstrap', {}));
  assert.deepEqual(b.personCur, { 'Riley Lim': 'MYR' });
  assert.equal(b.invites[0].person, 'Riley Lim');
  assert.equal(ok(api(RILEY, 'bootstrap', {})).guest.person, 'Riley Lim');
});

t('an unknown token is refused, and a turned-off invite says so', () => {
  refused(api('f'.repeat(32), 'bootstrap', {}), /Bad token/);
  ok(api(owner, 'revokeInvite', { token: RILEY }));
  refused(api(RILEY, 'bootstrap', {}), /turned off/);
  refused(api(RILEY, 'addExpense', E('e_late', 'p_away', 'Riley Lim', ['Riley Lim'])), /turned off/);
});

t('anyone can ask which version is live, and learns nothing else', () => {
  const r = JSON.parse(ctx.doGet({ parameter: { action: 'version' } }).s);
  assert.deepEqual(Object.keys(r).sort(), ['apiVersion', 'ok', 'shared']);
  assert.equal(r.apiVersion, ok(api(owner, 'bootstrap', {})).apiVersion);
  refused(JSON.parse(ctx.doGet({ parameter: { action: 'bootstrap' } }).s), /Bad token/);
});

t('older settlement rows read back as AUD', () => {
  const s = ok(api(owner, 'bootstrap', {})).settlements.find(x => x.id === 's_trio');
  assert.equal(s.currency, 'AUD');
  assert.equal(s.amount_local, 10);
});

t('categories are saved, read back, and junk is dropped', () => {
  ok(api(owner, 'addExpense', Object.assign(E('e_cat', 'p_away', 'Alex', ['Alex', 'Sam']), { category: 'food' })));
  ok(api(owner, 'addExpense', Object.assign(E('e_bad', 'p_away', 'Alex', ['Alex', 'Sam']), { category: '<script>' })));
  const ex = ok(api(owner, 'bootstrap', {})).expenses;
  assert.equal(ex.find(e => e.id === 'e_cat').category, 'food');
  assert.equal(ex.find(e => e.id === 'e_bad').category, '');
  assert.equal(ex.find(e => e.id === 'e_trio').category, '');
});

console.log(`\n${n} passed`);
