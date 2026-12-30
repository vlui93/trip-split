// Browser test for the iOS 27 look: the glass strength slider, the solid look
// under Increase Contrast and Reduce Transparency, and the colour-scheme hint
// for Safari's Adaptive Dark Mode. Run: node tests/e2e/glass.e2e.mjs
import assert from 'node:assert/strict';
import { setup, runner } from './harness.mjs';

const T = await setup();
const { t, done } = runner();
T.ok(T.api('setPeople', { people: ['Alex', 'Sam'] }));
const P = await T.phone({});
const tabBar = () => P.evaluate(() => {
  const cs = getComputedStyle(document.querySelector('.nav .tabs'));
  return { bg: cs.backgroundColor, blur: cs.backdropFilter || cs.webkitBackdropFilter };
});
const alpha = c => { const m = c.match(/[\d.]+(?=\)$)/); return c.startsWith('color(') || c.startsWith('rgba') ? Number(m && m[0]) : 1; };
const blurPx = f => Number((f.match(/blur\(([\d.]+)px\)/) || [])[1]);

await t('the default sits in the middle, frosted', async () => {
  assert.equal(await P.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--gs').trim()), '0.5');
  const b = await tabBar();
  assert.equal(blurPx(b.blur), 27);
  assert.ok(alpha(b.bg) > 0.6 && alpha(b.bg) < 0.8, b.bg);
});

await t('the slider runs from more clear to more tinted, live, and is kept on the phone', async () => {
  await P.click('nav [data-go="more"]');
  const slider = P.locator('#glassSlider');
  assert.equal(await slider.inputValue(), '50');
  await slider.fill('0');
  const clear = await tabBar();
  await slider.fill('100');
  const tinted = await tabBar();
  assert.ok(alpha(clear.bg) < 0.5 && alpha(tinted.bg) > 0.9, `${clear.bg} → ${tinted.bg}`);
  assert.ok(blurPx(clear.blur) < blurPx(tinted.blur));
  await slider.dispatchEvent('change');
  await P.reload(); await P.waitForSelector('#s-home.on');
  assert.equal(await P.evaluate(() => PREFS.glass), 100);
  assert.ok(alpha((await tabBar()).bg) > 0.9, 'still tinted after reopening');
});

await t('Increase Contrast: solid glass, a solid selected tab, and the slider explains why it is off', async () => {
  await P.emulateMedia({ contrast: 'more' });
  await P.evaluate(() => renderAppearance());
  const b = await tabBar();
  assert.equal(alpha(b.bg), 1, b.bg);
  assert.equal(b.blur, 'none');
  await P.waitForTimeout(400);                       // the tab's colour animates
  const sel = await P.evaluate(() => { const cs = getComputedStyle(document.querySelector('.nav .tabs button.on')); return [cs.backgroundColor, cs.color]; });
  assert.equal(sel[1], 'rgb(255, 255, 255)', 'white on the accent');
  assert.equal(await P.locator('#glassSlider').isDisabled(), true);
  assert.match(await P.textContent('#glassNote'), /Increase Contrast/);
  await P.emulateMedia({ contrast: 'no-preference' });
  await P.evaluate(() => renderAppearance());
  assert.equal(await P.locator('#glassSlider').isDisabled(), false);
});

await t('Safari is told the app has its own dark look', async () => {
  assert.equal(await P.getAttribute('meta[name="color-scheme"]', 'content'), 'light dark');
  await P.emulateMedia({ colorScheme: 'dark' });
  assert.equal(await P.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(11, 16, 32)');
});

await T.close();
done();
