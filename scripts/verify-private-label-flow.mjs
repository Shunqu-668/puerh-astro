// Project integration testing only: fresh headless contexts, every request
// fulfilled from local dist or a mock. Never uses a user profile or live service.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(site, 'dist');
const out = path.resolve(process.argv[2] || path.join(site, '../research/com-sync-20261207/builder/integration.json'));
const onlyCase = process.env.PL_BUILDER_ONLY_CASE || '';
const BRIEF = 'puerhdirect.privateLabelBrief.v1';
const DRAFT = 'puerhdirect.privateLabelDraft.v1';
const ORIGIN = 'https://puerhdirect.ru';
const TARGET = '/contact/?topic=private-label#inquiry-form';
const TTL = 1800000;
const canaries = ['PLB_TEA_PRIVATE_20261207', 'PLB_BUYER_PRIVATE_20261207', 'PLB_PACKAGE_PRIVATE_20261207', 'PLB_MATERIALS_PRIVATE_20261207', 'PLB_DESTINATION_PRIVATE_20261207', '843729.41'];
const checks = [], failures = [], metrics = [], requests = [], pageErrors = [];
let mockedPosts = 0, apiPosts = 0;
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const brief = (summary, overrides = {}) => {
  const now = Date.now();
  return { version: 1, createdAt: new Date(now).toISOString(), expiresAt: new Date(now + TTL).toISOString(), sourcePath: '/private-label/', summary, ...overrides };
};
const escapeHtml = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
assert.ok(fs.readFileSync(path.join(dist, 'private-label/index.html'), 'utf8').includes('data-private-label-builder'), 'Build the candidate with the builder before this test');
assert.ok(fs.readFileSync(path.join(dist, 'contact/index.html'), 'utf8').includes('data-private-label-brief'), 'Build the parent contact integration before this test');
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });

async function fixture(label, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block', javaScriptEnabled: options.javaScriptEnabled !== false });
  await context.exposeBinding('__plbMetric', (_source, args) => metrics.push({ label, args }));
  await context.addInitScript(({ key, seed, denied, copyDenied }) => {
    window.ym = (...args) => window.__plbMetric(args);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { if (copyDenied) throw new Error('mock clipboard denied'); window.__plbCopied = text; } } });
    if (denied) {
      for (const method of ['getItem', 'setItem', 'removeItem']) Object.defineProperty(Storage.prototype, method, { configurable: true, value: () => { throw new DOMException('mock storage denied', 'SecurityError'); } });
    } else if (seed !== undefined && location.hostname === 'puerhdirect.ru' && !sessionStorage.getItem('__plbFixtureSeeded')) {
      sessionStorage.setItem(key, typeof seed === 'string' ? seed : JSON.stringify(seed));
      sessionStorage.setItem('__plbFixtureSeeded', '1');
    }
  }, { key: BRIEF, seed: options.seed, denied: options.storageDenied === true, copyDenied: options.clipboardDenied === true });
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    requests.push({ label, url: request.url(), method: request.method(), mocked: true });
    if (request.method() !== 'GET' && request.method() !== 'HEAD') {
      mockedPosts += 1;
      if (url.hostname === 'api.web3forms.com') apiPosts += 1;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, testOnly: true }) });
    }
    if (url.hostname === 'puerhdirect.ru') {
      let file = path.resolve(dist, '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(dist + path.sep)) return route.fulfill({ status: 400, body: 'Invalid local path' });
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: 'Local fixture missing' });
      let body = fs.readFileSync(file);
      // Simulate restored/autofilled existing message before deferred page code.
      if (url.pathname === '/contact/' && options.existingMessage !== undefined) {
        const html = body.toString('utf8');
        assert.match(html, /<textarea\b[^>]*\bid="contact-message"/);
        body = Buffer.from(html.replace(/(<textarea\b[^>]*\bid="contact-message"[^>]*>)[\s\S]*?(<\/textarea>)/, (_, open, close) => open + escapeHtml(options.existingMessage) + close));
      }
      return route.fulfill({ status: 200, contentType: types[path.extname(file)] || 'application/octet-stream', body });
    }
    // Includes analytics tags and any third-party assets: no route.continue/fetch.
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
  });
  const page = await context.newPage();
  page.on('pageerror', error => pageErrors.push({ label, error: error.message }));
  if (options.clock) await page.clock.install({ time: new Date(options.clock) });
  return { context, page };
}

async function run(label, options, action) {
  if (onlyCase && label !== onlyCase) return;
  const env = await fixture(label, options);
  try {
    const evidence = await action(env.page);
    checks.push({ name: label, status: 'PASS', evidence });
  } catch (error) {
    failures.push({ name: label, error: error.message, stack: error.stack });
    checks.push({ name: label, status: 'FAIL' });
  } finally { await env.context.close(); }
}
const ready = page => page.locator('[data-private-label-builder][data-plb-ready=true]').waitFor();
const field = (page, name) => page.locator(`[data-plb-field="${name}"]`);
const currentStep = page => page.locator('[data-plb-step]:visible').getAttribute('data-plb-step');
const storage = (page, key) => page.evaluate(key => sessionStorage.getItem(key), key);
const clickNext = async page => { await page.locator('[data-plb-next]').click(); };
const mask = async (page, selector) => {
  const values = await page.locator(selector).evaluateAll(elements => elements.map(element => ({ masked: element.classList.contains('ym-hide-content'), keys: element.classList.contains('ym-disable-keys'), override: Boolean(element.closest('.ym-show-content,.ym-record-keys')) })));
  assert.ok(values.length > 0 && values.every(value => value.masked && value.keys && !value.override));
  return values.length;
};

try {
  await run('Five steps, validation, back/edit/restore, private handoff and SPA once', {}, async page => {
    await page.goto(ORIGIN + '/private-label/'); await ready(page);
    const builderMasks = await mask(page, '[data-private-label-builder] input,[data-private-label-builder] select,[data-private-label-builder] textarea');
    assert.equal(builderMasks, 16);
    await field(page, 'format').selectOption('loose');
    await field(page, 'quantity').fill('0');
    await field(page, 'quantityUnit').selectOption('packs');
    await clickNext(page);
    assert.equal(await currentStep(page), '1');
    assert.ok(await page.locator('[data-plb-error]').isVisible());
    await field(page, 'quantity').fill('120'); await clickNext(page);
    assert.equal(await currentStep(page), '2');
    await field(page, 'tea').fill(canaries[0]); await field(page, 'buyer').fill(canaries[1]);
    await field(page, 'budget').fill(canaries[5]); await clickNext(page);
    assert.equal(await currentStep(page), '2');
    await field(page, 'currency').selectOption('CNY'); await field(page, 'budgetUnit').selectOption('kg'); await clickNext(page);
    await field(page, 'packaging').selectOption('print'); await field(page, 'packWeight').fill('100'); await field(page, 'packagingNote').fill(canaries[2]); await clickNext(page);
    await field(page, 'design').selectOption('logo'); await field(page, 'materials').fill(canaries[3]); await field(page, 'destination').fill(canaries[4]); await clickNext(page);
    assert.equal(await currentStep(page), '5');
    let expected = await page.locator('[data-plb-summary]').inputValue();
    for (const value of canaries) assert.ok(expected.includes(value));
    assert.ok(expected.length <= 1800);
    expected = 'Моя правка запроса.\n' + expected;
    await page.locator('[data-plb-summary]').fill(expected);
    await page.locator('[data-plb-prev]').click();
    await field(page, 'materials').fill(canaries[3] + '_CHANGED'); await clickNext(page);
    assert.ok(await page.locator('[data-plb-summary-stale]').isVisible());
    assert.ok(await page.locator('[data-plb-send]').isDisabled());
    assert.equal(await page.locator('[data-plb-summary]').inputValue(), expected);
    await page.locator('[data-plb-keep-summary]').click();
    await page.locator('[data-plb-go="2"]').click();
    await page.reload(); await ready(page);
    assert.equal(await currentStep(page), '2');
    assert.equal(await field(page, 'tea').inputValue(), canaries[0]);
    assert.equal(await field(page, 'budget').inputValue(), canaries[5]);
    await page.locator('[data-plb-go="5"]').click();
    assert.equal(await page.locator('[data-plb-summary]').inputValue(), expected);
    await page.locator('[data-plb-copy]').click();
    assert.equal(await page.evaluate(() => window.__plbCopied), expected);
    await page.locator('[data-plb-send]').click();
    await page.waitForURL(ORIGIN + TARGET);
    await page.waitForFunction(expected => document.querySelector('[name="message"]')?.value === expected, expected);
    assert.equal(await page.locator('[name="message"]').inputValue(), expected);
    assert.equal(await page.locator('[name="message"]').getAttribute('maxlength'), '2000');
    assert.equal(await storage(page, BRIEF), null);
    const contactMasks = await mask(page, 'form[data-inquiry-form] input,form[data-inquiry-form] textarea');
    await page.evaluate(() => { for (let i = 0; i < 3; i++) document.dispatchEvent(new Event('astro:page-load')); });
    assert.equal(await page.locator('[name="message"]').inputValue(), expected);
    assert.equal(new URL(page.url()).search, '?topic=private-label');
    assert.ok((await page.locator('[data-brief-status]').textContent()).includes('ещё не отправлен'));
    return { builderMasks, contactMasks, importedCharacters: expected.length, readyKeyConsumed: true, duplicateImports: 0, formPOST: 0 };
  });

  await run('Reset removes both keys and answers', {}, async page => {
    await page.goto(ORIGIN + '/private-label/'); await ready(page);
    await field(page, 'tea').evaluate((element, text) => { element.value = text; element.dispatchEvent(new Event('input', { bubbles: true })); }, canaries[0]);
    assert.ok(await storage(page, DRAFT));
    await page.evaluate(({ key, payload }) => sessionStorage.setItem(key, JSON.stringify(payload)), { key: BRIEF, payload: brief('reset fixture') });
    await page.locator('[data-plb-reset]').click(); await page.locator('[data-plb-reset-confirm-yes]').click();
    assert.equal(await storage(page, DRAFT), null); assert.equal(await storage(page, BRIEF), null);
    assert.equal(await field(page, 'tea').inputValue(), ''); assert.equal(await currentStep(page), '1');
    return { keysCleared: 2, fieldsCleared: true };
  });

  await run('Active thirty-minute expiry clears draft and brief', { clock: Date.now() }, async page => {
    await page.goto(ORIGIN + '/private-label/'); await ready(page);
    await field(page, 'quantity').fill('120');
    const draft = JSON.parse(await storage(page, DRAFT));
    assert.equal(Date.parse(draft.expiresAt) - Date.parse(draft.createdAt), TTL);
    await page.evaluate(({ key, draft }) => sessionStorage.setItem(key, JSON.stringify({ version: 1, createdAt: draft.createdAt, expiresAt: draft.expiresAt, sourcePath: '/private-label/', summary: 'expiry fixture' })), { key: BRIEF, draft });
    await page.clock.fastForward(TTL + 100);
    assert.equal(await storage(page, DRAFT), null); assert.equal(await storage(page, BRIEF), null);
    assert.equal(await field(page, 'quantity').inputValue(), '120');
    assert.ok((await page.locator('[data-plb-status]').textContent()).includes('истёк'));
    return { expiresAfterMinutes: 30, storedValuesRemoved: true, currentlyVisibleAnswersNotDestroyed: true };
  });

  await run('Storage and clipboard denied preserve copyable full fallback', { storageDenied: true, clipboardDenied: true }, async page => {
    await page.goto(ORIGIN + '/private-label/'); await ready(page);
    await page.locator('[data-plb-go="5"]').click();
    const text = await page.locator('[data-plb-summary]').inputValue();
    assert.ok(text.length > 0);
    await page.locator('[data-plb-send]').click();
    assert.ok(await page.locator('[data-plb-transfer-error]').isVisible());
    assert.equal(new URL(page.url()).pathname, '/private-label/');
    assert.equal(await page.locator('[data-plb-summary]').inputValue(), text);
    assert.equal(await page.locator('[data-plb-transfer-error] a').getAttribute('href'), TARGET);
    await page.locator('[data-plb-copy]').click();
    const selected = await page.locator('[data-plb-summary]').evaluate(element => element.selectionEnd - element.selectionStart);
    assert.equal(selected, text.length);
    return { fallbackCharacters: text.length, automaticNavigation: false, copySelected: true, successClaim: false };
  });

  await run('No-JavaScript retains original contact and an explicit fallback', { javaScriptEnabled: false }, async page => {
    await page.goto(ORIGIN + '/private-label/');
    assert.ok(await page.locator('.private-hero-action .site-cta').isVisible());
    assert.equal(await page.locator('.private-hero-action .site-cta').getAttribute('href'), TARGET);
    assert.ok(await page.locator('#constructor noscript p').isVisible());
    assert.equal(await page.locator('[data-plb-app]').isVisible(), false);
    return { originalContactWorks: true, unavailableConstructorExplained: true };
  });

  for (const length of [1800]) await run(`Contact imports ${length} characters intact within2000`, { seed: brief('Б'.repeat(length)) }, async page => {
    await page.goto(ORIGIN + TARGET);
    await page.waitForFunction(length => document.querySelector('[name="message"]')?.value.length === length, length);
    assert.equal(await page.locator('[name="message"]').inputValue(), 'Б'.repeat(length));
    assert.equal(await storage(page, BRIEF), null);
    return { length, intact: true, consumed: true };
  });

  await run('Existing message untouched until explicit append; exact2000 boundary once', { seed: brief('Б'.repeat(1800)), existingMessage: 'А'.repeat(198) }, async page => {
    await page.goto(ORIGIN + TARGET);
    await page.locator('[data-brief-pending]').waitFor({ state: 'visible' });
    assert.equal(await page.locator('[name="message"]').inputValue(), 'А'.repeat(198));
    await page.evaluate(() => { for (let i = 0; i < 3; i++) document.dispatchEvent(new Event('astro:page-load')); });
    await page.locator('[data-brief-append]').click();
    assert.equal(await page.locator('[name="message"]').inputValue(), 'А'.repeat(198) + '\n\n' + 'Б'.repeat(1800));
    assert.equal((await page.locator('[name="message"]').inputValue()).length, 2000);
    assert.equal(await storage(page, BRIEF), null);
    return { originalCharacters: 198, appended: 1800, separator: 2, final: 2000, duplicates: 0 };
  });

  await run('Overlimit append rejects without truncation; editable recovery works', { seed: brief('Б'.repeat(1800)), existingMessage: 'А'.repeat(199) }, async page => {
    await page.goto(ORIGIN + TARGET);
    await page.locator('[data-brief-pending]').waitFor({ state: 'visible' });
    await page.locator('[data-brief-append]').click();
    assert.ok(await page.locator('[data-brief-error]').isVisible());
    assert.equal(await page.locator('[name="message"]').inputValue(), 'А'.repeat(199));
    assert.equal(await page.locator('[data-brief-preview]').inputValue(), 'Б'.repeat(1800));
    assert.ok(await storage(page, BRIEF));
    await page.locator('[name="message"]').fill('А'.repeat(100));
    await page.locator('[data-brief-append]').click();
    assert.equal(await page.locator('[name="message"]').inputValue(), 'А'.repeat(100) + '\n\n' + 'Б'.repeat(1800));
    assert.equal(await storage(page, BRIEF), null);
    return { rejectedLength: 2001, originalAndFullPreviewPreserved: true, recoveredLength: 1902 };
  });

  const invalid = [
    ['expired', brief('ignored', { createdAt: new Date(Date.now() - TTL - 1000).toISOString(), expiresAt: new Date(Date.now() - 1000).toISOString() })],
    ['overTTL', brief('ignored', { expiresAt: new Date(Date.now() + TTL + 60000).toISOString() })],
    ['futureCreated', brief('ignored', { createdAt: new Date(Date.now() + 60000).toISOString(), expiresAt: new Date(Date.now() + TTL).toISOString() })],
    ['wrongVersion', brief('ignored', { version: 2 })],
    ['wrongSource', brief('ignored', { sourcePath: '/blog/' })],
    ['over1800', brief('Б'.repeat(1801))],
    ['controlCharacter', brief('ignored\u0001')],
    ['empty', brief('  ')],
    ['malformedJSON', '{bad-json'],
  ];
  for (const [label, seed] of invalid) await run(`Reject ${label} handoff`, { seed }, async page => {
    await page.goto(ORIGIN + TARGET); await page.waitForTimeout(120);
    assert.equal(await page.locator('[name="message"]').inputValue(), '');
    assert.equal(await page.locator('[data-private-label-brief]').isVisible(), false);
    assert.equal(await storage(page, BRIEF), null);
    return { invalidBriefImported: false, invalidKeyRemoved: true };
  });

  for (const [label, url] of [
    ['other topic', '/contact/?topic=green-tea#inquiry-form'],
    ['missing topic', '/contact/#inquiry-form'],
    ['product request', '/contact/?topic=private-label&product=2018-raw-puerh-cake-yiwu#inquiry-form'],
    ['invalid product request', '/contact/?topic=private-label&product=not-a-real-product#inquiry-form'],
    ['sample form', '/sample/?topic=private-label#inquiry-form'],
  ]) await run(`No import into ${label}`, { seed: brief('WRONG_DESTINATION_CANARY') }, async page => {
    await page.goto(ORIGIN + url); await page.waitForTimeout(120);
    assert.ok(!(await page.locator('[name="message"]').inputValue()).includes('WRONG_DESTINATION_CANARY'));
    assert.ok(await storage(page, BRIEF));
    return { imported: false, briefNotConsumedByWrongDestination: true };
  });

  for (const canary of canaries) {
    assert.ok(!JSON.stringify(metrics).includes(canary), 'A private builder value entered analytics: ' + canary);
    assert.ok(!JSON.stringify(requests.map(request => request.url)).includes(canary), 'A private builder value entered a request URL: ' + canary);
  }
  assert.equal(apiPosts, 0, 'Preparing/importing a brief must never submit an inquiry');
  assert.equal(mockedPosts, 0, 'No POST needed for this pre-submission integration check');
  assert.deepEqual(pageErrors, []);
} catch (error) { failures.push({ name: 'Global isolation/privacy invariant', error: error.message, stack: error.stack }); }
finally {
  await browser.close();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (onlyCase && checks.length !== 1) failures.push({ name: 'Selected test case', error: 'Expected exactly one selected case' });
  const result = { checkedAtUTC: new Date().toISOString(), status: failures.length ? 'FAIL' : 'PASS', caseFilter: onlyCase || null, fullSuite: !onlyCase, testingMode: 'Existing Playwright project-isolated mode;fresh temporary browser contexts,local dist/mock only;not official live Browser acceptance', checks, failures, metricsCalls: metrics.length, mockedRequests: requests.length, requestMethods: requests.reduce((counts, request) => ({ ...counts, [request.method]: (counts[request.method] || 0) + 1 }), {}), mockedPosts, formApiPosts: apiPosts, realOutboundRequests: 0, userProfilesUsed: 0, pageErrors, privacyCanariesAbsentFromAnalyticsAndURLs: !failures.some(failure => failure.name === 'Global isolation/privacy invariant'), distEvidence: ['private-label/index.html', 'contact/index.html'].map(file => ({ file, bytes: fs.statSync(path.join(dist, file)).size })) };
  fs.writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
  fs.writeFileSync(out.replace(/\.json$/, '-events.json'), JSON.stringify({ metrics, requests }, null, 2) + '\n');
  console.log(JSON.stringify({ status: result.status, checks: checks.length, failed: failures.length, metricsCalls: metrics.length, mockedRequests: requests.length, formApiPosts: apiPosts, realOutboundRequests: 0, output: out, failures: failures.map(({ name, error }) => ({ name, error })) }));
  if (failures.length) process.exitCode = 1;
}
