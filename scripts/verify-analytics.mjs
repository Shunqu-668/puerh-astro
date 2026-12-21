// Isolated integration checks: all requests are fulfilled locally or mocked.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const calls = [], errors = [], checks = [];
const sentPayloads = [];
const { isRequestReference } = await import(new URL('../src/scripts/request-reference.ts', import.meta.url));
const { pickerParameters, teaLinkParameters, teaSelectionParameters } = await import(new URL('../src/scripts/tea-measurement.ts', import.meta.url));
const teaTokens = ['puer', 'oolong', 'red', 'green', 'white', 'gaba', 'yinzhen', 'mudan', 'shoumei'];
assert.deepEqual(teaSelectionParameters(teaTokens), { tea_codes: teaTokens.join('.'), tea_count: '6' });
assert.deepEqual(teaSelectionParameters([]), { tea_count: '0' });
for (const bad of [['white','white'], ['yinzhen'], ['puer','mudan'], ['white','MASK_TEST'], ['green.red'], ['white', null]]) {
  assert.equal(teaSelectionParameters(bad), undefined);
}
const invalidTea = 'MASK_TEST@unknown.invalid';
assert.equal(pickerParameters({ step: 'open', codes: ['gaba'], intent: invalidTea }), undefined);
assert.equal(pickerParameters({ step: invalidTea, codes: ['gaba'], intent: 'quote' }), undefined);
assert.equal(pickerParameters({ step: 'add', codes: ['gaba'], intent: 'quote', changed: invalidTea }).tea_changed, undefined);
assert.deepEqual(teaLinkParameters({ teaAction: invalidTea, teaIntent: 'both', teaCodes: 'green' }), {});
assert.deepEqual(teaLinkParameters({ teaAction: 'telegram', teaIntent: invalidTea, teaCodes: 'green.' + invalidTea }), { tea_action: 'telegram' });
checks.push('Only declared tea codes, combinations, stages, link actions and intents reach the counter; white varieties do not inflate category counts');
const requestReferencePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const forgedRequestReference = '123e4567-e89b-42d3-a456-426614174000';
assert.equal(isRequestReference(forgedRequestReference), true);
for (const invalid of [undefined, null, 123, {}, '', forgedRequestReference.toUpperCase(), '123e4567-e89b-12d3-a456-426614174000', '123e4567-e89b-42d3-7456-426614174000', forgedRequestReference + '?extra=1', 'MASK_TEST_REFERENCE_20261202@example.invalid']) {
  assert.equal(isRequestReference(invalid), false, 'Request reference rejects non-v4 UUIDs and arbitrary/private values');
}
const payloadRequestReference = body => {
  const values = [...body.matchAll(/name="Request reference"\r?\n\r?\n([^\r\n]+)/g)].map(match => match[1]);
  assert.equal(values.length, 1, 'Each transport attempt carries exactly one ASCII reference field');
  assert.match(values[0], requestReferencePattern);
  return values[0];
};
checks.push('Request-reference validation permits only lowercase UUIDv4, not identities, malformed versions, objects or appended query data');
let mode = 'server', posts = 0;
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
await context.exposeBinding('__metric', (_source, args) => calls.push(args));
await context.addInitScript(() => { window.ym = (...args) => window.__metric(args); });
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
await context.route('**/*', async route => {
  const url = new URL(route.request().url());
  if (!['GET', 'HEAD'].includes(route.request().method())) {
    assert.equal(route.request().method(), 'POST');
    assert.equal(url.href, 'https://puerhdirect.ru/api/inquiry');
    posts++;
    sentPayloads.push(route.request().postDataBuffer()?.toString('utf8') || '');
    if (mode === 'network') return route.abort('failed');
    const requestId = payloadRequestReference(sentPayloads.at(-1));
    const ack = { ok: true, requestId, status: mode === 'delivered' ? 'delivered' : 'accepted' };
    if (mode === 'wrong-reference') ack.requestId = forgedRequestReference;
    if (mode === 'missing-status') delete ack.status;
    if (mode === 'unknown-status') ack.status = 'pending';
    if (mode === 'denied') ack.ok = false;
    const body = mode === 'response' ? 'invalid-json' : JSON.stringify(mode === 'legacy' ? { success: true } : ack);
    return route.fulfill({ status: mode === 'server' ? 500 : mode === 'timeout-response' ? 504 : 200, contentType: 'application/json', body });
  }
  if (['puerhdirect.ru', 'localhost'].includes(url.hostname)) {
    let file = path.resolve(dist, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(dist + path.sep)) file = path.join(dist, 'index.html');
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, contentType: types[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  }
  return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
});
const page = await context.newPage();
page.on('pageerror', e => errors.push(e.message));
const goal = (name) => calls.filter(c => c[1] === 'reachGoal' && c[2] === name);
const waitGoal = async (name, count) => {
  for (let i = 0; i < 20 && goal(name).length < count; i++) await page.waitForTimeout(100);
  assert.equal(goal(name).length, count, name + ' count');
};
const waitHit = async count => {
  for (let i = 0; i < 20 && calls.filter(c => c[1] === 'hit').length < count; i++) await page.waitForTimeout(100);
  assert.equal(calls.filter(c => c[1] === 'hit').length, count, 'Explicit pageview count');
};
async function masked() {
  const fields = await page.locator('form[data-inquiry-form] input, form[data-inquiry-form] textarea').evaluateAll(xs => xs.map(x => ({ mask: x.classList.contains('ym-hide-content'), keys: x.classList.contains('ym-disable-keys'), override: !!x.closest('.ym-record-keys,.ym-show-content') })));
  assert.ok(fields.length >= 4 && fields.every(x => x.mask && x.keys && !x.override));
  assert.equal(await page.locator('form.ym-disable-submit').count(), 1);
}
try {
  const product = '/catalog/product/2024-ripe-puerh-brick-black-pearl-xinwen/';
  await page.goto('https://puerhdirect.ru' + product);
  await waitGoal('pd_product_view', 1);
  assert.equal(goal('pd_product_view')[0][3].sku, '2024-ripe-puerh-brick-black-pearl-xinwen');
  await page.evaluate(() => document.dispatchEvent(new Event('astro:page-load')));
  await page.waitForTimeout(100);
  assert.equal(goal('pd_product_view').length, 1);
  assert.equal(calls.filter(c => c[1] === 'init').length, 1);
  assert.equal(calls.find(c => c[1] === 'init')[2].webvisor, true);
  checks.push('One product view per actual DOM navigation; no duplicate init/page-load view');

  const articleUrl = slug => 'https://puerhdirect.ru/blog/' + slug + '/';
  const taggedArticle = (slug, content) => articleUrl(slug) + '?utm_source=vk&utm_medium=social&utm_campaign=procurement_blog&utm_content=' + content;
  const packaging = 'maket-upakovki-puera-pered-pechatyu';
  await page.goto(taggedArticle(packaging, packaging));
  assert.equal(goal('pd_article_read').length, 0);
  await page.locator('[data-analytics-article]').evaluate(el => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top + el.getBoundingClientRect().height - innerHeight + 2));
  await page.waitForTimeout(2000);
  assert.equal(goal('pd_article_read').length, 0, 'A jump to the bottom alone is not a read');
  await page.waitForTimeout(19500);
  assert.deepEqual(goal('pd_article_read').map(c => c[3].depth_percent), ['25','50','75','100']);
  assert.equal(goal('pd_article_read')[0][3].article_channel, 'vk_wall');
  await page.evaluate(() => document.dispatchEvent(new Event('astro:page-load')));
  await page.waitForTimeout(1100);
  assert.equal(goal('pd_article_read').length, 4);
  await page.locator('.article-next .site-cta').click();
  await page.waitForURL('**/contact/**');
  await masked();
  await page.waitForTimeout(1100);
  assert.equal(goal('pd_article_read').length, 4, 'Article timer stops after SPA navigation');
  checks.push('25/50/75/100 depth after 5/10/15/20 active seconds, once each; SPA cleanup');

  await page.locator('button[type=submit]').click();
  await waitGoal('pd_form_error', 1);
  assert.equal(goal('pd_form_error')[0][3].error_type, 'validation');
  assert.equal(goal('pd_form_error')[0][3].request_ref, undefined, 'Client validation is not a transmitted request');
  assert.equal(posts, 0);
  await page.locator('[name=name]').fill('MASK_TEST_PERSON_20261021');
  await page.locator('[name=contact]').fill('+7 000 000 00 00');
  await page.locator('[name=email]').fill('mask-test-20261021@example.invalid');
  await page.locator('[name=message]').fill('MASK_TEST_INQUIRY_20261021');
  await page.evaluate(forged => {
    for (const [name, value] of [['Request reference', forged], ['request_ref', 'MASK_TEST_FORGED_REFERENCE_20261202@example.invalid']]) {
      const input = document.createElement('input');
      input.type = 'hidden'; input.name = name; input.value = value;
      input.className = 'ym-hide-content ym-disable-keys';
      document.querySelector('form[data-inquiry-form]').append(input);
    }
  }, forgedRequestReference);
  const retryPayloadStart = sentPayloads.length;
  let retryReference;
  const retryModes = ['server', 'timeout-response', 'response', 'network', 'legacy', 'wrong-reference', 'missing-status', 'unknown-status', 'denied'];
  for (const transport of retryModes) {
    mode = transport;
    const error = transport === 'timeout-response' ? 'server' : ['server', 'network'].includes(transport) ? transport : 'response';
    const before = goal('pd_form_error').length;
    await page.locator('button[type=submit]').click();
    await page.locator('#form-error').waitFor({ state: 'visible' });
    await waitGoal('pd_form_error', before + 1);
    if (transport === 'timeout-response') {
      assert.match(await page.locator('[data-failure-state]').innerText(), /Сохраните номер/);
      assert.equal(await page.locator('#form-error [data-request-ref]').innerText(), payloadRequestReference(sentPayloads.at(-1)));
    }
    assert.equal(goal('pd_form_error').at(-1)[3].error_type, error);
    const reference = payloadRequestReference(sentPayloads.at(-1));
    assert.notEqual(reference, forgedRequestReference, 'Visitor-controlled hidden fields cannot override the internal reference');
    assert.ok(!sentPayloads.at(-1).includes('MASK_TEST_FORGED_REFERENCE'), 'Untrusted reference input is not forwarded');
    if (retryReference) assert.equal(reference, retryReference, 'A failed request keeps one reference through retries');
    else retryReference = reference;
    assert.equal(goal('pd_form_error').at(-1)[3].request_ref, reference, 'Transport error correlates with the actual attempted payload');
    assert.equal(goal('pd_inquiry_success').length, 0);
    await masked();
    assert.equal(await page.locator('#submit-btn').isDisabled(),true);
    assert.equal(await page.locator('[data-unconfirmed]').isVisible(),true);
    const beforeUnlock=sentPayloads.length;
    await page.locator('[data-unlock]').click();
    assert.equal(sentPayloads.length,beforeUnlock);
  }
  mode = 'success';
  await page.locator('button[type=submit]').click();
  await page.locator('#form-success').waitFor({ state: 'visible' });
  await waitGoal('pd_inquiry_success', 1);
  assert.equal(payloadRequestReference(sentPayloads.at(-1)), retryReference);
  assert.equal(goal('pd_inquiry_success').at(-1)[3].delivery_state,'accepted');
  assert.equal(goal('pd_inquiry_success').at(-1)[3].request_ref, retryReference, 'Accepted request and earlier failed transports have the same reference');
  assert.deepEqual(sentPayloads.slice(retryPayloadStart).map(payloadRequestReference), Array(retryModes.length + 1).fill(retryReference));
  await masked();
  assert.match(await page.locator('[data-delivery-state]').innerText(), /приняла запрос к отправке/);
  checks.push('Validation, network, non-2xx, malformed, obsolete or mismatched receipts never count as success; only a matching accepted or delivered receipt counts');
  for (const event of ['pd_inquiry_click', 'pd_inquiry_start', 'pd_form_error', 'pd_inquiry_success']) {
    const p = goal(event).at(-1)[3];
    assert.equal(p.article_slug, packaging, event);
    assert.equal(p.article_channel, 'vk_wall', event);
    assert.equal(p.article_placement, 'footer', event);
  }
  assert.ok(sentPayloads.at(-1).includes(articleUrl(packaging)));
  assert.ok(sentPayloads.at(-1).includes('Сообщество VK'));
  assert.match(sentPayloads.at(-1), /name="Material"\r?\n\r?\nvk\r?\n/);
  assert.ok(!sentPayloads.at(-1).includes('utm_'));
  assert.equal(await page.evaluate(() => history.state?.pdArticleSource), undefined, 'Accepted form clears attribution from this entry');
  checks.push('VK wall article read, footer CTA, form started, errors and confirmed success; trusted article in delivered payload');

  const nextInquirySuccesses = goal('pd_inquiry_success').length;
  const nextInquiryPayloads = sentPayloads.length;
  await page.locator('[name=name]').fill('MASK_TEST_NEW_REQUEST_20261202');
  await page.locator('[name=contact]').fill('+7 000 000 00 00');
  await page.locator('button[type=submit]').click();
  await page.locator('#form-success').waitFor({ state: 'visible' });
  await waitGoal('pd_inquiry_success', nextInquirySuccesses + 1);
  assert.equal(sentPayloads.length, nextInquiryPayloads + 1);
  const nextInquiryReference = payloadRequestReference(sentPayloads.at(-1));
  assert.notEqual(nextInquiryReference, retryReference, 'After service acceptance a new request on the same form gets a new reference');
  assert.equal(goal('pd_inquiry_success').at(-1)[3].request_ref, nextInquiryReference);
  checks.push('Mock payload/error/success references reconcile, failed retries keep one reference, accepted forms rotate it for a later request, and visitor-supplied reference fields cannot override it');

  await page.goto('https://puerhdirect.ru/sample/');
  await masked();
  await page.locator('[name=name]').fill('MASK_TEST_PERSON_20261021');
  await page.locator('[name=contact]').fill('+7 000 000 00 00');
  const before = goal('pd_form_error').length;
  await page.locator('button[type=submit]').click();
  await waitGoal('pd_form_error', before + 1);
  assert.equal(goal('pd_form_error').at(-1)[3].error_type, 'selection');
  assert.equal(goal('pd_form_error').at(-1)[3].form, 'sample');
  assert.equal(goal('pd_form_error').at(-1)[3].request_ref, undefined, 'Sample selection rejection has no network request reference');
  assert.equal(goal('pd_form_error').at(-1)[3].article_slug, undefined, 'Direct form has no article attribution');

  const compare = 'kitayskiy-chay-dlya-magazina';
  await page.goto(taggedArticle(compare, compare + '_channel'));
  const sourceCatalogHitsBefore = calls.filter(c => c[1] === 'hit').length;
  await page.locator('.article-body a[href="/catalog/"]').click();
  await page.waitForURL('**/catalog/');
  await page.waitForFunction(() => history.state?.pdArticleSource?.placement === 'body');
  await waitHit(sourceCatalogHitsBefore + 1);
  const catalogHit = calls.findLast(c => c[1] === 'hit' && c[2] === 'https://puerhdirect.ru/catalog/' && c[3]?.params?.article_slug === compare);
  assert.equal(catalogHit?.[3].params.article_channel, 'vk_channel');
  await page.goBack();
  await page.waitForURL('**/blog/' + compare + '/**');
  await page.goForward();
  await page.waitForURL('**/catalog/');
  await page.locator('main a[href^="/catalog/product/"]').first().click();
  await page.waitForURL('**/catalog/product/**');
  await page.waitForFunction(() => history.state?.pdArticleSource?.placement === 'body');
  await page.locator('main a[href^="/sample/?product="]').first().click();
  await page.waitForURL('**/sample/**');
  await page.locator('[name=name]').fill('MASK_TEST_PERSON_20261021');
  await page.locator('[name=contact]').fill('+7 000 000 00 00');
  await page.locator('button[type=submit]').click();
  await page.locator('#form-success').waitFor({ state: 'visible' });
  await waitGoal('pd_sample_success', 1);
  assert.equal(goal('pd_sample_select').at(-1)[3].selection, 'preset');
  assert.equal(goal('pd_sample_success')[0][3].intent, 'sample');
  const sampleReference = payloadRequestReference(sentPayloads.at(-1));
  assert.equal(goal('pd_sample_success')[0][3].request_ref, sampleReference);
  assert.notEqual(sampleReference, retryReference);
  assert.notEqual(sampleReference, nextInquiryReference);
  assert.equal(goal('pd_sample_success')[0][3].article_slug, compare);
  assert.equal(goal('pd_sample_success')[0][3].article_channel, 'vk_channel');
  assert.equal(goal('pd_sample_success')[0][3].article_placement, 'body');
  assert.ok(sentPayloads.at(-1).includes(articleUrl(compare)) && sentPayloads.at(-1).includes('Канал VK'));
  assert.match(sentPayloads.at(-1), /name="Material"\r?\n\r?\nvk_channel\r?\n/);
  checks.push('VK channel body CTA, catalogue, back/forward, product and accepted sample enquiry preserve the first buying click');

  // A different article has its own source. Unknown or forged tags never enter metrics.
  const invalidTag = 'MASK_TEST_UNKNOWN_20261021';
  await page.goto(taggedArticle(packaging, invalidTag));
  const clicksBeforeUnknownTag = goal('pd_inquiry_click').length;
  await page.locator('.article-next a').click();
  await waitGoal('pd_inquiry_click', clicksBeforeUnknownTag + 1);
  await page.waitForURL('**/contact/**');
  assert.equal(goal('pd_inquiry_click').at(-1)[3].article_channel, 'unknown');
  assert.equal(goal('pd_inquiry_click').at(-1)[3].article_slug, packaging);
  await page.reload();
  await page.waitForFunction(() => Boolean(history.state?.pdArticleSource));
  await page.evaluate(() => { const now = Date.now(); Date.now = () => now + 31 * 60 * 1000; });
  const startsBeforeExpiredEntry = goal('pd_inquiry_start').length;
  await page.locator('[name=name]').fill('MASK_TEST_PERSON_20261021');
  await waitGoal('pd_inquiry_start', startsBeforeExpiredEntry + 1);
  assert.equal(goal('pd_inquiry_start').at(-1)[3].article_slug, undefined, 'Expired context on a reloaded entry is not reused');
  await page.goto('https://puerhdirect.ru/contact/?article_slug=MASK_TEST_UNKNOWN_20261021&article_channel=vk_wall&request_ref=' + forgedRequestReference);
  const successesBeforeDirectEntry = goal('pd_inquiry_success').length;
  await page.locator('[name=name]').fill('MASK_TEST_PERSON_20261021');
  await page.locator('[name=contact]').fill('+7 000 000 00 00');
  await page.locator('button[type=submit]').click();
  await page.locator('#form-success').waitFor({ state: 'visible' });
  await waitGoal('pd_inquiry_success', successesBeforeDirectEntry + 1);
  assert.equal(goal('pd_inquiry_success').at(-1)[3].article_slug, undefined);
  const directRequestReference = payloadRequestReference(sentPayloads.at(-1));
  assert.notEqual(directRequestReference, forgedRequestReference, 'Query-supplied references cannot override an internally created reference');
  assert.equal(goal('pd_inquiry_success').at(-1)[3].request_ref, directRequestReference);
  assert.ok(!sentPayloads.at(-1).includes('/blog/') && !sentPayloads.at(-1).includes('article_slug'));
  const successesBeforeChanges = goal('pd_inquiry_success').length;
  await page.locator('[name=name]').fill('MASK_TEST_PERSON_20261021');
  await page.locator('[name=email]').fill('qa-change@example.invalid');
  await page.locator('[name=message]').fill('MASK_TEST_FIRST_MESSAGE');
  mode = 'network';
  await page.locator('#submit-btn').click();
  await page.locator('#form-error').waitFor({ state: 'visible' });
  const previousFailed = payloadRequestReference(sentPayloads.at(-1));
  await page.locator('[data-new-request]').click();
  await page.locator('[name=message]').fill('MASK_TEST_DIFFERENT_MESSAGE');
  mode = 'delivered';
  await page.locator('#submit-btn').click();
  await page.locator('#form-success').waitFor({ state: 'visible' });
  await waitGoal('pd_inquiry_success', successesBeforeChanges + 1);
  const revised = payloadRequestReference(sentPayloads.at(-1));
  assert.notEqual(previousFailed, revised, 'A substantive revision after an unknown attempt must not reuse its id');
  assert.equal(goal('pd_inquiry_success').at(-1)[3].request_ref, revised);
  assert.equal(goal('pd_inquiry_success').at(-1)[3].delivery_state,'delivered');
  assert.match(await page.locator('[data-delivery-state]').innerText(), /сервер PUERH DIRECT принял письмо/);
  checks.push('Edited inquiries use new references; only latest confirmed form gets a conversion');
  checks.push('Expired, unrecognized channel and forged direct-entry parameters cannot transfer a previous article');

  // Interrupted mail stays marked through reload in the same tab, never saving the body.
  await page.goto('https://puerhdirect.ru/contact/');
  await page.setViewportSize({width:320,height:710});
  const startsAtAmount=goal('pd_inquiry_start').length;
  await page.locator('[data-quote-details] summary').click();
  const firstChoices=await page.locator('[data-choice]').evaluateAll(list=>list.slice(0,3).map(x=>x.dataset.choice));
  for(const slug of firstChoices.slice(0,2)) await page.locator('[data-choice="'+slug+'"]').click();
  await page.locator('[data-quote-quantity]').first().fill('2,5 кг');
  await page.locator('[data-quote-quantity]').last().fill('12 шт.');
  await page.locator('[data-quote-item] [data-quote-remove]').first().click();
  await page.locator('[data-choice="'+firstChoices[2]+'"]').click();
  await page.locator('[data-quote-done]').click();
  await waitGoal('pd_inquiry_start',startsAtAmount+1);
  await page.locator('[name=name]').fill('MASK_TEST_RELOAD');
  await page.locator('[name=email]').fill('qa-unconfirmed@example.invalid');
  mode='timeout-response';
  const oldPostCount=posts;
  await page.locator('#submit-btn').click();
  await page.locator('[data-unconfirmed]').waitFor({state:'visible'});
  const interrupted=payloadRequestReference(sentPayloads.at(-1));
  assert.equal(posts,oldPostCount+1);
  assert.equal(await page.locator('#submit-btn').isDisabled(),true);
  assert.equal(await page.locator('.draft-note').isVisible(),false);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.locator('#form-error').screenshot({path:path.join(root,'artifacts/recovery-timeout-mobile.png'),animations:'disabled'});
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined}));
  await page.locator('[data-copy-inquiry]').click();
  const summary=await page.locator('[data-summary-text]').inputValue();
  assert.ok(summary.includes(firstChoices[1]+') — 12 шт.')&&summary.includes(firstChoices[2]+') — количество уточню'));
  assert.ok(summary.includes(interrupted)&&!summary.includes('2,5 кг')&&!summary.includes(firstChoices[0]));
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([sessionStorage,localStorage,location.href])),/MASK_TEST_RELOAD|qa-unconfirmed|12 шт/);
  const marker=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('pdUnconfirmed:contact')));
  assert.deepEqual(Object.keys(marker).sort(),['at','id']);assert.equal(marker.id,interrupted);
  await page.reload();
  await page.locator('[data-unconfirmed]').waitFor({state:'visible'});
  assert.equal(await page.locator('#form-error [data-request-ref]').innerText(),interrupted);
  assert.equal(await page.locator('[data-copy-inquiry]').isVisible(),false);
  assert.equal(await page.locator('#submit-btn').isDisabled(),true);
  await page.locator('[data-new-request]').click();
  assert.equal(posts,oldPostCount+1);
  assert.equal(await page.locator('#submit-btn').isDisabled(),false);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('pdUnconfirmed:contact')),null);
  checks.push('Mobile timeout and reload guard with reference only, mixed quantities stay attached to products through removal and addition, manual copy never sends');
  await page.setViewportSize({width:1366,height:900});
  await page.goto('https://puerhdirect.ru/contact/');
  await page.locator('[name=name]').fill('MASK_TEST_RESET');
  await page.locator('[name=contact]').fill('+7 000 000-00-00');
  await page.evaluate(()=>{
    const clock=Date.now;
    Date.now=()=>clock()+120_000;
    const normal=performance.now.bind(performance);
    Object.defineProperty(performance,'now',{value:()=>normal()+25*3600000,configurable:true});
    window.ym=()=>{throw Error('mocked analytics outage');};
    document.querySelector('#inquiry-form').reset=()=>{throw Error('mocked reset failure');};
  });
  mode='delivered';
  await page.locator('#submit-btn').click();
  await page.locator('#form-success').waitFor({state:'visible'});
  assert.equal(await page.locator('#form-error').isVisible(),false);
  assert.match(sentPayloads.at(-1),/name="elapsedMs"\r?\n\r?\n86400000/);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('pdUnconfirmed:contact')),null);
  assert.equal(posts,oldPostCount+2);
  checks.push('A day-old tab and fast device clock submit correctly, and a confirmed response survives an offline counter and reset exception');
  // Real buying navigation is observable without sending arbitrary URLs or text.
  let navigationBefore = goal('pd_navigation').length;
  await page.goto('https://puerhdirect.ru/');
  const picker = page.locator('dialog.sl-picker');
  const beforeGreen = goal('pd_inquiry_click').length;
  await page.locator('.sl-tile[data-tea-trigger="green"]').click();
  await picker.waitFor({ state: 'visible' });
  await waitGoal('pd_navigation', navigationBefore + 1);
  const openedGreen = goal('pd_navigation').at(-1)[3];
  assert.equal(openedGreen.action, 'tea_picker');
  assert.equal(openedGreen.stage, 'open');
  assert.equal(openedGreen.tea_codes, 'green');
  assert.equal(openedGreen.tea_count, '1');
  assert.equal(openedGreen.target_path, undefined);
  assert.equal(goal('pd_inquiry_click').length, beforeGreen);
  navigationBefore = goal('pd_navigation').length;
  await picker.locator('[data-tea-action="catalog"]').click();
  await page.waitForURL('**/catalog/green-tea/');
  await waitGoal('pd_navigation', navigationBefore + 1);
  assert.equal(goal('pd_navigation').at(-1)[3].action, 'category');
  assert.equal(goal('pd_navigation').at(-1)[3].target_path, '/catalog/green-tea/');
  assert.equal(goal('pd_navigation').at(-1)[3].tea_action, 'catalog');
  assert.equal(goal('pd_navigation').at(-1)[3].tea_codes, 'green');
  assert.equal(goal('pd_navigation').at(-1)[3].placement, 'supply_options');
  assert.equal(goal('pd_navigation').at(-1)[3].traffic_type, undefined);
  navigationBefore = goal('pd_navigation').length;
  await page.locator('header a[href="/private-label/"]').first().click();
  await page.waitForURL('**/private-label/');
  await waitGoal('pd_navigation', navigationBefore + 1);
  assert.equal(goal('pd_navigation').at(-1)[3].action, 'service');
  assert.equal(goal('pd_navigation').at(-1)[3].placement, 'header');
  assert.equal(goal('pd_navigation').at(-1)[3].target_path, '/private-label/');

  await page.goto('https://puerhdirect.ru/catalog/');
  const firstCardPath = await page.locator('.catalog-grid .product-card').first().getAttribute('href');
  const firstCardSku = firstCardPath.split('/').filter(Boolean).at(-1);
  navigationBefore = goal('pd_navigation').length;
  await page.evaluate(() => {
    document.dispatchEvent(new Event('astro:page-load'));
    document.dispatchEvent(new Event('astro:page-load'));
  });
  await page.locator('.catalog-grid .product-card').first().click();
  await page.waitForURL('**' + firstCardPath);
  await waitGoal('pd_navigation', navigationBefore + 1);
  assert.equal(goal('pd_navigation').at(-1)[3].action, 'product');
  assert.equal(goal('pd_navigation').at(-1)[3].placement, 'product_grid');
  assert.equal(goal('pd_navigation').at(-1)[3].target_path, firstCardPath);
  assert.equal(goal('pd_navigation').at(-1)[3].target_sku, firstCardSku);
  assert.equal(goal('pd_navigation').at(-1)[3].target_article, undefined);
  await page.goBack();
  await page.waitForURL('**/catalog/');
  await page.locator('.catalog-grid .product-card').first().click();
  await page.waitForURL('**' + firstCardPath);
  await waitGoal('pd_navigation', navigationBefore + 2);
  checks.push('One navigation event per actual category, service or product-card click; SPA reinitialization does not duplicate and deliberate repeat visits remain visible');

  const milk = 'krasnyy-chay-dlya-kafe-s-molokom';
  const shift = 'rashod-listovogo-chaya-za-smenu';
  await page.goto(articleUrl(milk));
  navigationBefore = goal('pd_navigation').length;
  await page.locator('.article-body a[href="/catalog/red-tea/"]').click();
  await page.waitForURL('**/catalog/red-tea/');
  await waitGoal('pd_navigation', navigationBefore + 1);
  assert.equal(goal('pd_navigation').at(-1)[3].action, 'category');
  assert.equal(goal('pd_navigation').at(-1)[3].placement, 'article_body');
  assert.equal(goal('pd_navigation').at(-1)[3].target_path, '/catalog/red-tea/');
  await page.goto(articleUrl(milk));
  navigationBefore = goal('pd_navigation').length;
  await page.locator('[data-related-articles] a[href="/blog/' + shift + '/"]').click();
  await page.waitForURL('**/blog/' + shift + '/');
  await waitGoal('pd_navigation', navigationBefore + 1);
  assert.equal(goal('pd_navigation').at(-1)[3].action, 'related_article');
  assert.equal(goal('pd_navigation').at(-1)[3].placement, 'related_articles');
  assert.equal(goal('pd_navigation').at(-1)[3].target_article, shift);
  assert.equal(goal('pd_navigation').at(-1)[3].target_path, '/blog/' + shift + '/');
  checks.push('Article-body commercial category and editorial related-reading clicks retain their distinct meaning and placements');

  await page.goto('https://puerhdirect.ru/catalog/');
  navigationBefore = goal('pd_navigation').length;
  await page.evaluate(() => {
    const fake = document.createElement('a');
    fake.id = 'analytics-invalid-product';
    fake.className = 'product-card';
    fake.href = '/catalog/product/mask-test-unknown-product-20261202/';
    fake.textContent = 'Synthetic unknown product';
    fake.addEventListener('click', event => event.preventDefault());
    document.querySelector('.catalog-grid').append(fake);
  });
  await page.locator('#analytics-invalid-product').click();
  await page.waitForTimeout(100);
  assert.equal(goal('pd_navigation').length, navigationBefore, 'An unknown SKU cannot become a navigation target');
  await page.locator('footer a[href="/privacy/"]').first().click();
  await page.waitForURL('**/privacy/');
  assert.equal(goal('pd_navigation').length, navigationBefore, 'Unrelated navigation is not mislabeled as a procurement action');

  let filtersBefore = goal('pd_catalog_filter').length;
  await page.goto('https://puerhdirect.ru/catalog/?q=MASK_TEST_SEARCH_INITIAL_20261202&type=ripe');
  await page.waitForTimeout(1000);
  assert.equal(goal('pd_catalog_filter').length, filtersBefore, 'Restoring a URL is not a deliberate filter action');
  await page.locator('[data-reset-filters]').click();
  await waitGoal('pd_catalog_filter', filtersBefore + 1);
  let filterParams = goal('pd_catalog_filter').at(-1)[3];
  assert.equal(filterParams.filter_action, 'reset');
  assert.equal(filterParams.search_used, 'false');
  assert.equal(filterParams.tea_type, 'all');
  assert.equal(filterParams.shape, 'all');
  assert.equal(filterParams.sort, 'default');
  assert.equal(filterParams.result_count, await page.locator('[data-result-count]').innerText());
  filtersBefore = goal('pd_catalog_filter').length;
  await page.locator('[name=q]').fill('MASK_TEST_SEARCH_A_20261202');
  await page.waitForTimeout(150);
  await page.locator('[name=q]').fill('MASK_TEST_SEARCH_AB_20261202');
  await page.waitForTimeout(150);
  assert.equal(goal('pd_catalog_filter').length, filtersBefore, 'Typing is debounced, not logged once per key');
  await waitGoal('pd_catalog_filter', filtersBefore + 1);
  filterParams = goal('pd_catalog_filter').at(-1)[3];
  assert.equal(filterParams.filter_action, 'search');
  assert.equal(filterParams.search_used, 'true');
  assert.equal(filterParams.result_count, '0');
  await page.locator('[name=q]').dispatchEvent('input');
  await page.locator('[name=q]').press('Enter');
  await page.waitForTimeout(1000);
  assert.equal(goal('pd_catalog_filter').length, filtersBefore + 1, 'Unchanged query and submit cannot duplicate a completed search');
  await page.locator('[name=q]').fill('MASK_TEST_SEARCH_DIFFERENT_20261202');
  await waitGoal('pd_catalog_filter', filtersBefore + 2);
  assert.equal(goal('pd_catalog_filter').at(-1)[3].result_count, '0', 'Different zero-result searches remain different deliberate actions without exposing their text');
  await page.locator('[data-reset-filters]').click();
  await waitGoal('pd_catalog_filter', filtersBefore + 3);
  await page.locator('[name=type]').selectOption('raw');
  await waitGoal('pd_catalog_filter', filtersBefore + 4);
  await page.locator('[name=shape]').selectOption('cake');
  await waitGoal('pd_catalog_filter', filtersBefore + 5);
  await page.locator('[name=sort]').selectOption('year-desc');
  await waitGoal('pd_catalog_filter', filtersBefore + 6);
  filterParams = goal('pd_catalog_filter').at(-1)[3];
  assert.equal(filterParams.filter_action, 'change');
  assert.equal(filterParams.search_used, 'false');
  assert.equal(filterParams.tea_type, 'raw');
  assert.equal(filterParams.shape, 'cake');
  assert.equal(filterParams.sort, 'year-desc');
  assert.equal(filterParams.result_count, await page.locator('[data-result-count]').innerText());
  const filterFields = await page.locator('[data-catalog-browser] [name=q]').evaluate(e => ({ mask: e.classList.contains('ym-hide-content'), keys: e.classList.contains('ym-disable-keys') }));
  assert.ok(filterFields.mask && filterFields.keys, 'Free catalogue search text is masked from replay');
  filtersBefore = goal('pd_catalog_filter').length;
  await page.evaluate(() => {
    const query = document.querySelector('[data-catalog-browser] [name=q]');
    query.value = 'MASK_TEST_SEARCH_LEAVING_20261202';
    query.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('header a[href="/private-label/"]').click();
  });
  await page.waitForURL('**/private-label/');
  await waitGoal('pd_catalog_filter', filtersBefore + 1);
  assert.equal(goal('pd_catalog_filter').at(-1)[3].page, '/catalog/', 'A final search flushed before leaving belongs to the old catalogue');
  assert.equal(goal('pd_catalog_filter').at(-1)[3].filter_action, 'search');
  assert.equal(goal('pd_catalog_filter').at(-1)[3].result_count, '0');
  await page.waitForTimeout(1100);
  assert.equal(goal('pd_catalog_filter').length, filtersBefore + 1, 'After the final pre-navigation flush, stale catalogue timers cannot fire on the new page');
  checks.push('Catalogue filters record final fixed values and visible result counts; URL restore, repeated state and rapid typing do not inflate actions; a final pending search stays on its catalogue and no stale SPA timer duplicates it; search text is masked');

  const fixedSku = 'other-tea-gaba-gabachagao';
  for (const [source,medium] of [['catalog_pdf','document'],['telegram','messenger']]) {
    const url = 'https://puerhdirect.ru/catalog/product/' + fixedSku + '/';
    const tagged = url + '?utm_source=' + source + '&utm_medium=' + medium + '&utm_campaign=tea_selection&utm_content=' + fixedSku;
    await page.goto(tagged + '&buyer=MASK_TEST_BUDGET');
    await page.waitForTimeout(150);
    assert.equal(calls.findLast(c => c[1] === 'hit')[2], tagged);
    assert.equal(goal('pd_product_view').at(-1)[3].material, source);
    await page.locator('main a[href^="/contact/?product="]').first().click();
    await page.waitForURL('**/contact/**');
    await page.waitForTimeout(200);
    assert.equal(calls.findLast(c => c[1] === 'hit')[3].params.material, source);
    await page.goto(tagged + '&utm_content=MASK_TEST_BAD_CONTENT');
    await page.waitForTimeout(150);
    assert.equal(calls.findLast(c => c[1] === 'hit')[2], url);
    assert.equal(goal('pd_product_view').at(-1)[3].material, undefined);
  }
  await page.goto('https://puerhdirect.ru/catalog/gaba-tea/');
  await page.locator('[data-catalog-browser] [name="q"]').fill('смола габы');
  await page.waitForTimeout(1100);
  assert.equal(goal('pd_catalog_filter').at(-1)[3].tea_type, 'gaba');
  assert.equal(goal('pd_catalog_filter').at(-1)[3].result_count, '1');
  checks.push('PDF and Telegram exact landing per SKU with propagated origin, duplicate labels rejected, fixed GABA category and one result');
  const profileTags = '?utm_source=vk&utm_medium=social&utm_campaign=community_profile&utm_content=website';
  let hitsBefore = calls.filter(c => c[1] === 'hit').length;
  await page.goto('https://puerhdirect.ru/' + profileTags + '&opaque=MASK_TEST_PROFILE_QUERY_20261202');
  await waitHit(hitsBefore + 1);
  assert.equal(calls.filter(c => c[1] === 'hit').at(-1)[2], 'https://puerhdirect.ru/' + profileTags, 'An exact known community-profile landing retains only its fixed campaign tags');
  hitsBefore = calls.filter(c => c[1] === 'hit').length;
  await page.goto('https://puerhdirect.ru/catalog/red-tea/' + profileTags + '&opaque=MASK_TEST_WRONG_LANDING_20261202');
  await waitHit(hitsBefore + 1);
  assert.equal(calls.filter(c => c[1] === 'hit').at(-1)[2], 'https://puerhdirect.ru/catalog/red-tea/', 'A real tag combination on the wrong landing path is not accepted as a profile attribution');
  checks.push('Only fixed profile/service campaign and landing combinations survive measurement URL sanitization; arbitrary query values and mismatched paths are dropped');

  const assortmentTuples = [
    ['/catalog/gaba-tea/', 'assortment_update', 'gaba_20261207_wall'],
    ['/catalog/gaba-tea/', 'assortment_update', 'gaba_20261207_channel'],
    ['/catalog/product/2006-ripe-puerh-brick-puerzicha/', 'assortment_update', 'puerzicha_20261207_wall'],
    ['/catalog/product/2006-ripe-puerh-brick-puerzicha/', 'assortment_update', 'puerzicha_20261207_channel'],
    ['/catalog/gaba-tea/', 'community_profile', 'gaba'],
    ['/catalog/gaba-tea/', 'community_service', 'gaba'],
  ];
  const fixedTags = (campaign, content) => '?utm_source=vk&utm_medium=social&utm_campaign=' + campaign + '&utm_content=' + content;
  for (const [landing, campaign, content] of assortmentTuples) {
    const tags = fixedTags(campaign, content);
    hitsBefore = calls.filter(c => c[1] === 'hit').length;
    await page.goto('https://puerhdirect.ru' + landing + tags + '&opaque=MASK_TEST_ASSORTMENT_PRIVATE_20261207');
    await waitHit(hitsBefore + 1);
    assert.equal(calls.filter(c => c[1] === 'hit').at(-1)[2], 'https://puerhdirect.ru' + landing + tags, 'Only the exact current-assortment destination/campaign/content tuple is retained: ' + content);
  }
  const rejectedAssortmentTags = [
    ['/catalog/product/2006-ripe-puerh-brick-puerzicha/', fixedTags('assortment_update', 'gaba_20261207_wall')],
    ['/catalog/gaba-tea/', fixedTags('assortment_update', 'puerzicha_20261207_channel')],
    ['/private-label/', fixedTags('community_service', 'gaba')],
    ['/catalog/gaba-tea/', fixedTags('assortment_update', 'MASK_TEST_ASSORTMENT_CONTENT_20261207')],
    ['/catalog/gaba-tea/', fixedTags('community_profile', 'gaba_20261207_wall')],
    ['/catalog/gaba-tea/', fixedTags('assortment_update', 'gaba_20261207_wall').replace('utm_source=vk', 'utm_source=MASK_TEST_ASSORTMENT_SOURCE_20261207')],
    ['/catalog/gaba-tea/', fixedTags('assortment_update', 'gaba_20261207_wall').replace('utm_medium=social', 'utm_medium=MASK_TEST_ASSORTMENT_MEDIUM_20261207')],
    ['/catalog/gaba-tea/', fixedTags('assortment_update', 'gaba_20261207_wall') + '&utm_content=MASK_TEST_ASSORTMENT_DUPLICATE_20261207'],
  ];
  for (const [landing, tags] of rejectedAssortmentTags) {
    hitsBefore = calls.filter(c => c[1] === 'hit').length;
    await page.goto('https://puerhdirect.ru' + landing + tags);
    await waitHit(hitsBefore + 1);
    assert.equal(calls.filter(c => c[1] === 'hit').at(-1)[2], 'https://puerhdirect.ru' + landing, 'Wrong path, source, medium, campaign, free content or repeated UTM never creates an accepted assortment attribution');
  }
  checks.push('All six exact assortment/profile/service GABA and purple-brick tuples survive; eight wrong-path, mismatched, free-value and duplicate-UTM cases are stripped with no private canaries');

  const visitProduct = async query => {
    const previousCount = goal('pd_product_view').length;
    await page.goto('https://puerhdirect.ru' + product + query);
    await waitGoal('pd_product_view', previousCount + 1);
  };
  assert.ok(calls.filter(c => c[1] === 'reachGoal').every(c => c[3].traffic_type === undefined), 'Normal visitors are not retroactively marked QA');
  await visitProduct('?pd_qa=MASK_TEST_INVALID_QA_20261202');
  assert.equal(goal('pd_product_view').at(-1)[3].traffic_type, undefined);
  await visitProduct('?pd_qa=1&pd_qa=0');
  assert.equal(goal('pd_product_view').at(-1)[3].traffic_type, undefined, 'An ambiguous repeated flag cannot start QA');
  const quietQA = calls.length;
  await page.goto('https://puerhdirect.ru/catalog/gaba-tea/?pd_qa=offsite');
  await page.waitForTimeout(200);
  await page.goto('https://puerhdirect.ru/contact/');
  await page.waitForTimeout(200);
  assert.equal(calls.length, quietQA, 'Explicit smoke tests must make no measurement calls, even after reload');
  const qaCallsStart = calls.length;
  await visitProduct('?pd_qa=1&q=MASK_TEST_QA_INITIAL_QUERY_20261202&_ym_debug=MASK_TEST_DEBUG_20261202');
  assert.equal(goal('pd_product_view').at(-1)[3].traffic_type, 'qa');
  const qaInitialCalls = calls.slice(qaCallsStart);
  const qaInit = qaInitialCalls.find(c => c[1] === 'init');
  const qaHits = qaInitialCalls.filter(c => c[1] === 'hit');
  assert.equal(qaInit[2].defer, true, 'SDK automatic initial full-URL pageview is disabled');
  assert.equal(qaInit[2].params.traffic_type, 'qa');
  assert.equal(qaHits.length, 1, 'Exactly one explicit initial pageview is sent');
  assert.equal(qaHits[0][2], 'https://puerhdirect.ru' + product);
  assert.equal(qaHits[0][3].params.traffic_type, 'qa');
  const qaNavigationBefore = goal('pd_navigation').length;
  const qaCatalogHitsBefore = calls.filter(c => c[1] === 'hit').length;
  await page.locator('.site-nav nav[aria-label="Основная навигация"] a[href="/catalog/"]').click();
  await page.waitForURL('**/catalog/');
  await waitGoal('pd_navigation', qaNavigationBefore + 1);
  await waitHit(qaCatalogHitsBefore + 1);
  assert.equal(goal('pd_navigation').at(-1)[3].traffic_type, 'qa');
  assert.equal(calls.filter(c => c[1] === 'hit').at(-1)[2], 'https://puerhdirect.ru/catalog/');
  assert.equal(calls.filter(c => c[1] === 'hit').at(-1)[3].params.traffic_type, 'qa');
  const qaReloadHitsBefore = calls.filter(c => c[1] === 'hit').length;
  await page.reload();
  await waitHit(qaReloadHitsBefore + 1);
  assert.equal(calls.filter(c => c[1] === 'hit').at(-1)[3].params.traffic_type, 'qa', 'Same-tab reload retains the bounded QA marker');
  const plainPage = await context.newPage();
  plainPage.on('pageerror', e => errors.push(e.message));
  const plainPageViewsBefore = goal('pd_product_view').length;
  await plainPage.goto('https://puerhdirect.ru' + product);
  await waitGoal('pd_product_view', plainPageViewsBefore + 1);
  assert.equal(goal('pd_product_view').at(-1)[3].traffic_type, undefined, 'A new tab cannot inherit QA from another tab');
  await plainPage.close();
  await visitProduct('?pd_qa=0');
  assert.equal(goal('pd_product_view').at(-1)[3].traffic_type, undefined, 'Explicit off removes future QA labels');
  assert.equal(calls.filter(c => c[1] === 'hit').at(-1)[3]?.params?.traffic_type, undefined);
  await visitProduct('?pd_qa=1');
  await page.evaluate(() => { const now = Date.now(); Date.now = () => now + 31 * 60 * 1000; });
  const clicksBeforeQaExpiry = goal('pd_inquiry_click').length;
  const hitsBeforeQaExpiry = calls.filter(c => c[1] === 'hit').length;
  await page.locator('main a[href^="/contact/"]').first().click();
  await page.waitForURL('**/contact/**');
  await waitGoal('pd_inquiry_click', clicksBeforeQaExpiry + 1);
  await waitHit(hitsBeforeQaExpiry + 1);
  assert.equal(goal('pd_inquiry_click').at(-1)[3].traffic_type, undefined, 'Expired QA is not attached to a later buying action');
  assert.equal(calls.filter(c => c[1] === 'hit').at(-1)[2], 'https://puerhdirect.ru/contact/');
  assert.equal(calls.filter(c => c[1] === 'hit').at(-1)[3]?.params?.traffic_type, undefined);
  checks.push('QA needs one explicit flag, survives same-tab navigation/reload for at most30min, has a working off switch and cannot label ordinary or separate-tab traffic');

  // Protected home → picker → form path. All traffic, including Telegram, remains mocked.
  await page.goto('https://puerhdirect.ru/?pd_qa=1');
  const pickerClicks = goal('pd_inquiry_click').length;
  const pickerStarts = goal('pd_inquiry_start').length;
  const pickerContacts = goal('pd_contact_click').length;
  navigationBefore = goal('pd_navigation').length;
  await page.locator('.sl-actions [data-tea-trigger]').first().click();
  await picker.waitFor({ state: 'visible' });
  await waitGoal('pd_navigation', navigationBefore + 1);
  const emptySample = goal('pd_navigation').at(-1)[3];
  assert.equal(emptySample.stage, 'open');
  assert.equal(emptySample.tea_count, '0');
  assert.equal(emptySample.intent, 'sample');
  assert.equal(emptySample.traffic_type, 'qa');
  assert.equal(goal('pd_inquiry_click').length, pickerClicks, 'Opening sample selection is not a visit to /sample/');
  await page.keyboard.press('Escape');
  await picker.waitFor({ state: 'hidden' });
  await page.locator('.sl-tile[data-tea-trigger="white"]').click();
  await picker.waitFor({ state: 'visible' });
  const white = picker.locator('.sl-varieties label:has(input[value="yinzhen"])');
  await white.click();
  await white.click();
  await white.click();
  await picker.locator('.sl-options label:has(input[value="puer"])').click();
  await picker.locator('label:has(input[value="both"])').click();
  await waitGoal('pd_navigation', navigationBefore + 7);
  const stages = goal('pd_navigation').slice(navigationBefore).map(call => call[3]);
  assert.deepEqual(stages.map(p => p.stage), ['open','open','add','remove','add','add','intent']);
  assert.ok(stages.every(p => p.traffic_type === 'qa' && p.action === 'tea_picker'));
  assert.equal(stages[2].tea_changed, 'yinzhen');
  assert.equal(stages[3].tea_changed, 'yinzhen');
  assert.equal(stages[3].tea_codes, 'white');
  assert.equal(stages[5].tea_changed, 'puer');
  const picked = 'puer.white.yinzhen';
  const assertSelection = (params, intent) => {
    assert.equal(params.tea_codes, picked);
    assert.equal(params.tea_count, '2');
    assert.equal(params.intent, intent);
    assert.equal(params.traffic_type, 'qa');
  };
  assertSelection(stages.at(-1), 'both');
  assert.equal(goal('pd_inquiry_click').length, pickerClicks);
  assert.equal(goal('pd_inquiry_start').length, pickerStarts);
  assert.equal(goal('pd_contact_click').length, pickerContacts);
  const popup = page.waitForEvent('popup');
  await picker.locator('[data-tea-action="telegram"]').click();
  await (await popup).close();
  await waitGoal('pd_contact_click', pickerContacts + 1);
  assertSelection(goal('pd_contact_click').at(-1)[3], 'both');
  assert.equal(goal('pd_contact_click').at(-1)[3].tea_action, 'telegram');
  assert.equal(goal('pd_contact_click').at(-1)[3].channel, 'telegram');
  await picker.locator('[data-tea-action="form"]').click();
  await page.waitForURL('**/contact/**');
  await waitGoal('pd_inquiry_click', pickerClicks + 1);
  assertSelection(goal('pd_inquiry_click').at(-1)[3], 'both');
  assert.equal(goal('pd_inquiry_click').at(-1)[3].tea_action, 'form');
  await page.locator('select[name="intent"]').selectOption('quote');
  await waitGoal('pd_inquiry_start', pickerStarts + 1);
  assertSelection(goal('pd_inquiry_start').at(-1)[3], 'quote');
  const pickerErrors = goal('pd_form_error').length;
  await page.locator('#submit-btn').click();
  await waitGoal('pd_form_error', pickerErrors + 1);
  assertSelection(goal('pd_form_error').at(-1)[3], 'quote');
  await page.locator('#clear-product').click();
  await page.locator('#submit-btn').click();
  await waitGoal('pd_form_error', pickerErrors + 2);
  assert.equal(goal('pd_form_error').at(-1)[3].tea_codes, undefined);
  assert.equal(goal('pd_form_error').at(-1)[3].tea_count, undefined);
  checks.push('Picker opens, edits, white subtypes and intent changes are distinct from actual catalogue, Telegram and inquiry clicks; QA and the current selection survive form entry and clear with the tea');

  await page.goto('https://puerhdirect.ru/contact/?topic=gaba-tea&trade=personal&entry=catalog#inquiry-form');
  await page.locator('#selected-product:not(.hidden)').waitFor();
  assert.equal(await page.locator('[name=trade]').inputValue(),'personal');
  assert.equal(await page.locator('select[name=intent] option:checked').innerText(),'Цена для себя');
  const retailText = new URL(await page.locator('[data-draft-link]').first().getAttribute('href')).searchParams.get('text');
  assert.match(retailText,/для себя/);
  assert.doesNotMatch(retailText,/оптов/i);
  await page.locator('[name=trade]').selectOption('wholesale');
  assert.equal(await page.locator('select[name=intent] option:checked').innerText(),'Оптовая цена');
  checks.push('Personal tea route is distinct from wholesale, including the editable Telegram draft');
  // New home paths, through the same intercepted context as other inquiry tests.
  const needs = ['price-list','by-taste','repeat-order'];
  assert.deepEqual(teaLinkParameters({teaAction:'form',buyerNeed:'MASK_TEST_UNKNOWN_20261021'}),{tea_action:'form'});
  for (const [i,need] of needs.entries()) {
    const wide = i === 2;
    await page.setViewportSize({width:wide?1350:390,height:wide?920:844});
    await page.goto('https://puerhdirect.ru/');
    const target = page.locator('.sl-needs a[data-buyer-need="'+need+'"]');
    await target.scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if (i!==1) {
      await page.locator('#tea-range').screenshot({path:path.join(root,'artifacts',wide?'entry-large.png':'entry-small.png')});
    }
    const linkCount=goal('pd_inquiry_click').length, startCount=goal('pd_inquiry_start').length;
    await target.click();
    await waitGoal('pd_inquiry_click', linkCount+1);
    assert.equal(goal('pd_inquiry_click').at(-1)[3].buyer_need,need);
    await page.locator('#selected-product:not(.hidden)').waitFor();
    assert.equal(await page.locator('select[name=intent]').inputValue(), i===2?'quote':'both');
    assert.ok((await page.locator('[name=inquiry_topic]').inputValue()).length>6);
    assert.equal(await page.locator('#contact-message').inputValue(),'');
    await page.locator('#contact-message').fill('MASK_TEST_UNKNOWN_20261021');
    await waitGoal('pd_inquiry_start',startCount+1);
    assert.equal(goal('pd_inquiry_start').at(-1)[3].buyer_need,need);
    await page.locator('#clear-product').click();
    assert.equal(await page.locator('#inquiry-form').getAttribute('data-buyer-need'),'');
  }
  checks.push('Price list, taste and repeat-order paths at 390 and 1350. Only allowlisted intents, no message text. Dismiss resets context.');
  for (const c of calls.filter(x => x[1] === 'reachGoal')) {
    const receiptEligible = ['pd_inquiry_success','pd_sample_success'].includes(c[2]) || (c[2] === 'pd_form_error' && ['server','response','network','timeout'].includes(c[3].error_type));
    const allowed = ['page','form','destination','channel','sku','depth_percent','error_type','article_slug','article_channel','article_placement','action','placement','target_path','target_sku','target_article','search_used','tea_type','shape','sort','result_count','filter_action','traffic_type','items','entry','intent','trade','selection','material', ...(receiptEligible ? ['request_ref'] : []), ...(['pd_inquiry_success','pd_sample_success'].includes(c[2]) ? ['delivery_state'] : [])];
    if (['pd_inquiry_success','pd_sample_success'].includes(c[2])) assert.ok(['accepted','delivered'].includes(c[3].delivery_state));
    if (['pd_navigation','pd_inquiry_click','pd_contact_click','pd_inquiry_start','pd_form_error','pd_inquiry_success','pd_sample_success','pd_sample_select'].includes(c[2])) allowed.push('tea_codes','tea_count');
    if (['pd_navigation','pd_inquiry_click','pd_contact_click'].includes(c[2])) allowed.push('tea_action');
    if (c[2] === 'pd_navigation' && c[3].action === 'tea_picker') allowed.push('stage','tea_changed');
    if (['pd_inquiry_click','pd_inquiry_start','pd_contact_click','pd_inquiry_success','pd_sample_success','pd_form_error','pd_sample_select'].includes(c[2])) allowed.push('buyer_need');
    if(c[3].buyer_need!==undefined) assert.ok(['price-list','by-taste','repeat-order','mixed-order','loose-puerh','gaba-tea','teaware','packaging','fangcun','private-label'].includes(c[3].buyer_need));
    if (c[3].tea_action !== undefined) assert.ok(['form','telegram','catalog','quote','chat'].includes(c[3].tea_action));
    if (c[3].tea_count !== undefined || c[3].tea_codes !== undefined) {
      const codes = c[3].tea_codes?.split('.') ?? [];
      assert.deepEqual(codes, teaTokens.filter(code => codes.includes(code)));
      assert.equal(c[3].tea_count, String(teaTokens.slice(0,6).filter(code => codes.includes(code)).length));
    }
    assert.ok(Object.keys(c[3]).every(k => allowed.includes(k)));
    if (c[3].request_ref !== undefined) assert.match(c[3].request_ref, requestReferencePattern);
    assert.doesNotMatch(JSON.stringify(c), /MASK_TEST|mask-test|@example|\+7 000|\?/);
  }
  for (const call of calls.filter(c => c[1] !== 'reachGoal')) assert.ok(!JSON.stringify(call).includes('request_ref'), 'Pageviews and configuration do not identify form requests');
  for (const call of calls) assert.doesNotMatch(JSON.stringify(call), /MASK_TEST|mask-test|@example|\+7 000/);
  for (const event of goal('pd_navigation')) {
    if (event[3].action === 'tea_picker') {
      assert.equal(event[3].page, '/');
      assert.equal(event[3].placement, 'supply_options');
      assert.equal(event[3].target_path, undefined);
      assert.ok(['open','add','remove','intent'].includes(event[3].stage));
      assert.ok(['quote','sample','both'].includes(event[3].intent));
      if (event[3].tea_changed !== undefined) assert.ok(teaTokens.includes(event[3].tea_changed));
      continue;
    }
    assert.ok(['category','service','product','related_article'].includes(event[3].action));
    assert.ok(['header','footer','category_nav','supply_options','product_grid','article_body','related_articles','content'].includes(event[3].placement));
    assert.match(event[3].target_path, /^\/(?:catalog(?:\/[a-z0-9/-]+)?|private-label|blog\/[a-z0-9-]+)\/$/);
  }
  for (const event of goal('pd_catalog_filter')) {
    assert.ok(['search','change','reset','submit'].includes(event[3].filter_action));
    assert.ok(['true','false'].includes(event[3].search_used));
    assert.ok(['all','raw','ripe','gaba'].includes(event[3].tea_type));
    assert.ok(['all','cake','brick','tuocha','longzhu','loose','extract'].includes(event[3].shape));
    assert.ok(['default','year-desc','year-asc','weight-asc','weight-desc'].includes(event[3].sort));
    assert.match(event[3].result_count, /^\d+$/);
  }
  checks.push('All SSR input/textarea values masked; no record overrides; submission auto-capture disabled; event payloads contain no canaries');
  const beforeLocal = calls.length;
  await page.goto('http://localhost/catalog/product/2024-ripe-puerh-brick-black-pearl-xinwen/');
  assert.equal(calls.length, beforeLocal, 'Local preview does not send analytics');
  assert.deepEqual(errors, []);
  const result = { date: new Date().toISOString(), checks, calls: calls.length, mockedPosts: posts, externalRequests: 0, pageErrors: errors, replayMaskingScope: 'SSR/DOM classes checked; actual Yandex playback requires separate live verification' };
  fs.writeFileSync(path.join(root,'artifacts/analytics-verification.json'), JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
} finally { await browser.close(); }
