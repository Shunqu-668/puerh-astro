import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createInquiryHandler } from '../functions/api/inquiry.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const output = path.join(root, 'artifacts');
fs.mkdirSync(output, { recursive: true });
const pages = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(target);
    else if (entry.name.endsWith('.html')) pages.push(target);
  }
}
walk(dist);
const failures = [];
let references = 0;
function resolveAsset(url) {
  const urlPath = decodeURIComponent(new URL(url, 'https://puerhdirect.ru').pathname);
  let candidate = path.resolve(dist, '.' + urlPath);
  if (!candidate.startsWith(dist + path.sep) && candidate !== dist) return null;
  if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) candidate = path.join(candidate, 'index.html');
  else if (!path.extname(candidate)) candidate = path.join(candidate, 'index.html');
  return candidate;
}
for (const file of pages) {
  const html = fs.readFileSync(file, 'utf8');
  const name = path.relative(dist, file);
  const title = html.match(/<title>([^]*?)<\/title>/)?.[1] || '';
  if (!title || (title.match(/PUERH DIRECT/g) || []).length !== 1) failures.push(name + ': title');
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) failures.push(name + ': h1');
  if (!html.includes('rel="canonical"')) failures.push(name + ': canonical');
  const footer = html.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/i)?.[1] || '';
  assert.match(footer, /<!--email_off-->\s*<a\b[^>]*href="mailto:wholesale@puerhdirect\.ru"[^>]*>[^]*?Почта[^]*?<\/a>\s*<!--\/email_off-->/, name + ': preserve protected footer email action');
  const visible = html.replace(/<(script|style)\b[^>]*>[^]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(visible, /@?sqvivi777|137[-\s]*2800[-\s]*5309|WeChat\s*[·:]\s*puerhdirect|vk\.ru\/(?:id|im\/convo)|max\.ru\/u\//i, name + ': no visible messenger accounts or phone');
  assert.ok(footer.includes('data-copy-wechat'), name + ': WeChat action available');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  if (new Set(ids).size !== ids.length) failures.push(name + ': duplicate element IDs');
  if (/MOQ\s*:?\s*20\s*(?:kg|кг)|Бесплатная доставка образцов|Wholesale from 10 pcs/i.test(html)) failures.push(name + ': obsolete terms');
  for (const match of html.matchAll(/\s(href|src|srcset)="([^"]+)"/g)) {
    const values = match[1] === 'srcset' ? match[2].split(',').map(candidate => candidate.trim().split(/\s+/)[0]) : [match[2]];
    for (const value of values) {
    const ref = value.replace(/&(?:amp|#0*38|#x0*26);/ig, '&');
    if (!ref.startsWith('/') || ref.startsWith('//')) continue;
    references++;
    const target = resolveAsset(ref);
    if (!target || !fs.existsSync(target)) failures.push(name + ': missing ' + ref);
    const hash = new URL(ref, 'https://puerhdirect.ru').hash;
    if (hash && target && fs.existsSync(target) && target.endsWith('.html')) {
      const destination = fs.readFileSync(target, 'utf8');
      if (!destination.includes(`id="${decodeURIComponent(hash.slice(1))}"`)) failures.push(name + ': missing anchor ' + ref);
    }
    }
  }
  for (const match of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([^]*?)<\/script>/g)) {
    try { JSON.parse(match[1]); } catch { failures.push(name + ': invalid JSON-LD'); }
  }
}
const blogCount = fs.readdirSync(path.join(root, 'src/content/blog')).filter(name => name.endsWith('.md')).length;
const commercialTeas = JSON.parse(fs.readFileSync(path.join(root, 'src/data/commercial-teas.json'), 'utf8'));
const specs = JSON.parse(fs.readFileSync(path.join(root, 'src/data/catalog-specs.json'), 'utf8'));
const sourceSpecs = JSON.parse(fs.readFileSync(path.join(root, '../research/upstream-20260910/spec-candidates.json'), 'utf8'));
const supplierUpdate = JSON.parse(fs.readFileSync(path.join(root, 'scripts/fixtures/catalogue-20261214.json'), 'utf8'));
const approvedAdditions = JSON.parse(fs.readFileSync(path.join(root, '../research/com-sync-20261207/source/facts-and-media.json'), 'utf8')).products;
const productSource = fs.readFileSync(path.join(root, 'src/data/products.ts'), 'utf8');
const sourceProducts = [...productSource.matchAll(/\{[^{}]*\bslug["']?\s*:\s*["']([^"']+)["'][^{}]*\}/g)].map(match => ({
  slug: match[1],
  type: match[0].match(/\btype["']?\s*:\s*["']([^"']+)["']/)?.[1],
  year: Number(match[0].match(/\byear["']?\s*:\s*(\d+)/)?.[1]) || undefined,
}));
assert.equal(new Set(sourceProducts.map(product => product.slug)).size, sourceProducts.length, 'Unique source product routes');
assert.deepEqual(new Set(sourceProducts.map(product => product.slug)), new Set(specs.items.map(spec => spec.slug)), 'Source products and specification inventory agree');
const sourcePageFiles = fs.readdirSync(path.join(root, 'src/pages'), { recursive: true }).filter(name => name.endsWith('.astro')).map(name => name.replaceAll('\\', '/'));
const dynamicSources = ['catalog/product/[slug].astro', 'catalog/[tea].astro', 'blog/[slug].astro'];
assert.deepEqual(sourcePageFiles.filter(name => name.includes('[')).sort(), [...dynamicSources].sort(), 'Every dynamic route generator needs an explicit source inventory');
const expectedRoutes = new Set(sourcePageFiles.filter(name => !name.includes('[')).map(name => name === '404.astro' ? '/404.html' : '/' + name.replace(/(?:^|\/)index\.astro$/, '/').replace(/\.astro$/, '/').replace(/^\//, '')));
for (const product of sourceProducts) expectedRoutes.add(`/catalog/product/${product.slug}/`);
for (const tea of commercialTeas) expectedRoutes.add(`/catalog/${tea.slug}/`);
for (const name of fs.readdirSync(path.join(root, 'src/content/blog'), { recursive: true }).filter(name => name.endsWith('.md'))) expectedRoutes.add(`/blog/${name.replaceAll('\\', '/').replace(/\.md$/, '')}/`);
assert.deepEqual(new Set(pages.map(file => '/' + path.relative(dist, file).replaceAll('\\', '/').replace(/index\.html$/, ''))), expectedRoutes, 'Built routes must equal independent source page/product/commercial/blog inventory');
assert.deepEqual([...new Set(failures)], [], 'Static site regressions');
const longzhuSlug = '2017-raw-puerh-tuocha-bulanglongzhu';
const longzhuPath = `/catalog/product/${longzhuSlug}/`;
const gabaProducts = sourceProducts.filter(product => product.type === 'gaba');
const gabaSlugs = new Set(gabaProducts.map(product => product.slug));
const sampleSlugsExpected = sourceProducts.map(product => product.slug);
assert.equal(sourceSpecs.products.length, 42, 'Keep the original captured42 supplier records as an unchanged legacy cohort');
assert.equal(approvedAdditions.length, 7, 'Only the seven authorized source products are added');
assert.equal(specs.items.length, sourceSpecs.products.length + approvedAdditions.length + 1);
assert.equal(gabaSlugs.size, 6, 'Five loose-leaf GABA positions and one separately described extract');
assert.equal(sampleSlugsExpected.length, 50, 'The sample picker includes 44 puerhs plus all six GABA products without promising a pack size');
assert.ok(specs.items.some(spec => spec.slug === longzhuSlug), 'Expected the source record with unconfirmed unit weight');
assert.equal(new Set(specs.items.map(s => s.slug)).size, specs.items.length);
for (const spec of specs.items) {
  const source = sourceSpecs.products.find(s => s.slug === spec.slug);
  if (source) {
    assert.deepEqual([spec.grams, spec.cartonUnits, spec.source], [source.unitWeightGrams, source.unitsPerCartonCandidate, source.source], `Original supplier facts must remain exact for ${spec.slug}`);
  } else if (spec.slug === supplierUpdate.newProduct.slug) {
    assert.deepEqual(spec,supplierUpdate.specification);
    const {slug,type,year}=supplierUpdate.newProduct;
    assert.deepEqual(sourceProducts.find(p=>p.slug===spec.slug),{slug,type,year});
  } else {
    const added = approvedAdditions.find(item => item.slug === spec.slug);
    assert.ok(added, `Unreviewed new source record ${spec.slug}`);
    assert.equal(added.semanticContentUnchanged, true, 'Fresh source semantic evidence preserved');
    assert.deepEqual([spec.grams, spec.cartonUnits, spec.source], [added.publishedFacts.unitWeightGrams, added.publishedFacts.sourceCartonQuantity, added.sourceURL]);
    assert.deepEqual(spec.packingOptionsGrams ?? null, added.publishedFacts.sourceOfferedPackSizesGrams);
    assert.deepEqual(spec.gradeOptions ?? null, added.publishedFacts.sourceSeriesVariantsRU);
    for (const photo of [added.primary, ...added.gallery]) {
      const local = path.join(root, 'public', photo.suggestedAssetPath);
      assert.ok(fs.existsSync(local), `Missing approved original ${photo.suggestedAssetPath}`);
      // A byte comparison with the source evidence also protects against a substituted placeholder.
      assert.deepEqual(fs.readFileSync(local), fs.readFileSync(path.join(root, '..', photo.localFile)), `Changed approved source photo ${photo.suggestedAssetPath}`);
    }
    for (const excluded of added.excludedFromPublicGallery) assert.equal(fs.existsSync(path.join(root, 'public', excluded.suggestedAssetPath)), false, 'Do not publish the wrapper containing unverified health claims');
  }
  const html = fs.readFileSync(path.join(dist, 'catalog/product', spec.slug, 'index.html'), 'utf8');
  for (const [route, intent, entries] of [['contact','quote',['header','product','sticky','footer']], ['sample','sample',['header','product','footer']]]) {
    const links = [...html.matchAll(/href="(\/(?:sample|contact)\/\?[^"]+)"/g)].map(match => new URL(match[1].replaceAll('&amp;', '&'), 'https://puerhdirect.ru'));
    for (const entry of entries) {
      const wanted = { product:spec.slug, intent, entry };
      assert.ok(links.some(link => link.pathname === '/' + route + '/' && Object.entries(wanted).every(([k,v]) => link.searchParams.get(k) === v)), 'Missing product context: ' + spec.slug + ' ' + route + ' ' + entry);
    }
  }
  const structured = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([^]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
  const productData = structured.find(item => item['@type'] === 'Product');
  assert.ok(productData, `Missing Product for ${spec.slug}`);
  if (spec.slug === longzhuSlug) {
    assert.equal(Object.hasOwn(productData, 'weight'), false, 'Longzhu has no confirmed single-piece weight');
  } else if (gabaSlugs.has(spec.slug)) {
    assert.equal(spec.grams, null, 'Optional GABA pack sizes do not identify one confirmed unit');
    assert.equal(spec.cartonUnits, null, 'Do not invent a GABA carton count');
    assert.equal(Object.hasOwn(productData, 'weight'), false, 'Unknown GABA unit weight must be omitted from Product');
    assert.equal(Object.hasOwn(productData, 'manufacturer'), false, 'No independently confirmed GABA manufacturer');
    assert.equal((productData.additionalProperty || []).some(value => value.name === 'Год выпуска'), false, 'Do not assign a vintage to an undated GABA tea');
    assert.ok(html.includes('Фасовка') && html.includes('Уточним перед заказом'), 'Show an actionable unknown packing format');
    assert.doesNotMatch(html, /(?:undefined|null)\s*(?:г|шт\.)|NaN/, 'No unknown numeric placeholders');
  } else {
    if (spec.slug === supplierUpdate.newProduct.slug) {
      assert.equal(spec.cartonUnits,80);
      assert.ok(html.includes('200 г') && html.includes('80 шт.') && html.includes('две плитки по 100 г') && html.includes('16 кг'));
    } else assert.ok(html.includes(spec.grams + ' г') && html.includes(spec.cartonUnits + ' шт.'), `Missing verified measures for ${spec.slug}`);
    assert.equal(productData.weight.value, spec.grams, spec.slug);
    assert.equal(productData.weight.unitCode, 'GRM', spec.slug);
  }
  assert.equal(productData.offers, undefined, 'Do not invent price or stock for structured data');
  for (const picture of html.matchAll(/<picture[^>]*>([^]*?)<\/picture>/g)) {
    const image = picture[1].match(/<img\b[^>]*>/)?.[0] || '';
    assert.match(image, /width="[1-9]\d*"/, 'Reserve intrinsic width for catalogue images');
    assert.match(image, /height="[1-9]\d*"/, 'Reserve intrinsic height for catalogue images');
  }
}
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.xml': 'application/xml' };
const chromeCandidates = [
  process.env.BROWSER_EXECUTABLE,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);
const executablePath = chromeCandidates.find(p => fs.existsSync(p));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
let mode = 'success';
const posts = [];
const emailRecipient = 'info@puerhdirect.ru';
let verifiedMails = 0;

// Exercise the exact browser multipart body through the actual handler. The
// only email transport here is an in-process receipt, with no network access.
async function localInquiry(request, delivered) {
  const payload = request.postDataBuffer();
  const headers = await request.allHeaders();
  const req = new Request(request.url(), { method: request.method(), body: payload, headers });
  const fields = await req.clone().formData();
  assert.ok(Number(fields.get('elapsedMs')) >= 1000 && Number(fields.get('elapsedMs')) <= 86_400_000);
  const calls = [];
  const handle = createInquiryHandler({
    // Production duration validation must not depend on a buyer wall clock.
    clock: () => Date.now() + 120_000,
    sendFetch: async (url, init) => {
      calls.push({ url, mail: JSON.parse(init.body) });
      return Response.json({ success: true, errors: [], result: {
        message_id: 'simulated-' + fields.get('Request reference'),
        delivered: delivered ? [emailRecipient] : [],
        queued: delivered ? [] : [emailRecipient],
        permanent_bounces: [],
      } });
    },
  });
  const env = { CF_ACCOUNT_ID: '0'.repeat(32), EMAIL_TO: emailRecipient, EMAIL_API_TOKEN: 'isolated-fixture' };
  const response = await handle({ request: req, env });
  assert.equal(response.status, 200, 'Handler must accept valid browser context on ' + fields.get('Page'));
  assert.equal(calls.length, 1, 'Only one notification per isolated submission');
  const { mail, url } = calls[0];
  assert.equal(url, 'https://api.cloudflare.com/client/v4/accounts/' + env.CF_ACCOUNT_ID + '/email/sending/send');
  assert.equal(mail.to, emailRecipient);
  assert.ok(!mail.cc && !mail.bcc, 'A single server-selected recipient');
  assert.equal(mail.reply_to, fields.get('email') || undefined);
  assert.equal(mail.subject, (fields.has('Selected samples') ? 'Новый запрос образцов с puerhdirect.ru' : 'Новый запрос с puerhdirect.ru') + ' [' + fields.get('Request reference') + ']');
  assert.ok(mail.text.includes('Request reference: ' + fields.get('Request reference')));
  for (const name of ['Page', 'Name', 'Phone', 'email', 'Request entry', 'Inquiry topic', 'Order type', 'Quote for', 'Delivery', 'Destination', 'Postal code', 'Material', 'Article', 'Article channel', 'Message', 'Selected samples', 'Items and quantities']) {
    if (fields.has(name)) {
      for (const line of fields.get(name).split(/\r?\n/)) assert.ok(mail.text.includes(line), 'Email must retain ' + name);
    }
  }
  const receipt = await response.json();
  assert.deepEqual(receipt, { ok: true, requestId: fields.get('Request reference'), status: delivered ? 'delivered' : 'accepted' });
  verifiedMails++;
  return receipt;
}
const errors = [];
const checks = [];
const goals = [];
await context.exposeBinding('__captureGoal', (_source, args) => { if (args[1] === 'reachGoal') goals.push(args); });
await context.addInitScript(() => { window.ym = (...args) => { window.__captureGoal(args); }; });
await context.route('**/*', async route => {
  const url = new URL(route.request().url());
  if (!['GET', 'HEAD'].includes(route.request().method())) {
    assert.equal(url.href, 'https://puerhdirect.ru/api/inquiry', 'Every form uses the same-origin API, without URL parameters');
    assert.match(route.request().headers()['content-type'], /^multipart\/form-data; boundary=/);
    assert.equal(route.request().method(), 'POST');
    const transport = mode;
    posts.push({ mode: transport, body: route.request().postData() || '' });
    const receipt = await localInquiry(route.request(), transport === 'delay');
    if (transport === 'delay') await new Promise(resolve => setTimeout(resolve, 300));
    if (transport === 'network-error') return route.abort();
    if (transport === 'error') return route.fulfill({ status: 503, contentType: 'application/json', body: '{"ok":false}' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(receipt) });
  }
  if (['puerhdirect.ru', 'localhost'].includes(url.hostname)) {
    const file = resolveAsset(url.href);
    if (!file || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'Missing local file' });
    return route.fulfill({ status: 200, contentType: mime[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  }
  // All external network is mocked; tests never send inquiries or analytics.
  return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
});
const page = await context.newPage();
page.on('pageerror', error => errors.push(error.message));
async function screenshot(name, fullPage = true) {
  await page.locator('img').evaluateAll(async images => {
    await Promise.all(images.filter(image => image.hasAttribute('src')).map(async image => {
      image.loading = 'eager';
      await image.decode();
    }));
  });
  await page.evaluate(async () => {
    await Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {})));
    scrollTo({ top: 0, behavior: 'instant' });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.screenshot({ path: path.join(output, name), fullPage, animations: 'disabled' });
}
try {
  await page.goto('https://puerhdirect.ru/');
  await page.locator('h1').waitFor();
  await screenshot('home-desktop.png');
  await screenshot('home-desktop-fold.png', false);
  checks.push('desktop homepage');
  await page.locator('header a[href="/catalog/"]').first().click();
  await page.locator('#tea-search').waitFor();
  assert.equal(await page.locator('[data-catalog-item]:visible').count(), sourceProducts.length);
  await page.locator('#tea-search').fill('чЕРный');
  assert.equal(await page.locator('[data-catalog-item]:visible').count(), 1, 'Search normalizes case and ё');
  await page.locator('#tea-type').selectOption('raw');
  assert.equal(await page.locator('[data-catalog-item]:visible').count(), 0);
  assert.equal(await page.locator('.catalog-empty').isVisible(), true);
  await page.locator('[data-reset-filters]').click();
  await page.locator('#tea-type').selectOption('ripe');
  await page.locator('#tea-shape').selectOption('brick');
  const matches = await page.locator('[data-catalog-item]:visible').evaluateAll(items => items.map(i => [i.dataset.kind, i.dataset.shape]));
  assert.ok(matches.length > 1 && matches.every(([type, shape]) => type === 'ripe' && shape === 'brick'));
  const filteredUrl = page.url();
  await page.reload();
  await page.locator('#tea-search').waitFor();
  assert.equal(await page.locator('[data-catalog-item]:visible').count(), matches.length);
  await page.locator('[data-catalog-item]:visible .product-card').first().click();
  await page.locator('.product-specs').waitFor();
  await page.goBack();
  await page.locator('#tea-search').waitFor();
  assert.equal(page.url(), filteredUrl);
  assert.equal(await page.locator('[data-catalog-item]:visible').count(), matches.length);
  await page.goto('https://puerhdirect.ru/catalog/raw-puerh/?shape=cake&q=2018');
  await page.locator('#tea-search').waitFor();
  assert.equal(await page.locator('#tea-type').count(), 0);
  assert.ok(await page.locator('[data-catalog-item]:visible').count() > 0);
  assert.ok(await page.locator('[data-catalog-item]:visible').evaluateAll(items => items.every(i => i.dataset.kind === 'raw' && i.dataset.shape === 'cake')));
  checks.push('catalogue search, combined filters, empty/reset, reload/back and category controls');
  checks.push('original42 supplier specifications remain exact; seven approved additions and one supplier edition preserve fresh source facts, unknown GABA units and22 original photos');
  await page.goto('https://puerhdirect.ru/catalog/');
  await page.locator('#tea-type').selectOption('gaba');
  const gabaCataloguePaths = await page.locator('[data-catalog-item]:visible a.product-card').evaluateAll(links => links.map(link => link.getAttribute('href')));
  assert.deepEqual(new Set(gabaCataloguePaths), new Set([...gabaSlugs].map(slug => `/catalog/product/${slug}/`)), 'GABA type filter returns precisely its six reviewed products');
  assert.ok(await page.locator('[data-catalog-item]:visible').evaluateAll(items => items.every(item => item.dataset.year === undefined && item.dataset.weight === undefined)), 'Undated GABA products have no invented sorting numbers');
  await page.locator('#tea-shape').selectOption('extract');
  const extractPath = '/catalog/product/other-tea-gaba-gabachagao/';
  assert.deepEqual(await page.locator('[data-catalog-item]:visible a.product-card').evaluateAll(links => links.map(link => link.getAttribute('href'))), [extractPath], 'Extract is a separate form, not loose leaf');
  await page.goto('https://puerhdirect.ru/catalog/gaba-tea/');
  assert.equal(await page.locator('#tea-type').count(), 0, 'GABA category fixes its type instead of offering irrelevant puerh filters');
  assert.equal(await page.locator('[data-catalog-item]:visible').count(), gabaSlugs.size);
  await page.goto('https://puerhdirect.ru' + extractPath);
  assert.equal(await page.locator('[data-gallery-image]').count(), 3, 'Keep the three approved extract photographs');
  await page.getByRole('link', { name: 'Узнать цену образца', exact: true }).click();
  await page.waitForURL('**/sample/**');
  await page.waitForFunction(() => document.querySelector('#count')?.textContent === '1');
  assert.equal(await page.locator('.sample-card input:checked').inputValue(), 'other-tea-gaba-gabachagao');
  assert.match(await page.locator('#selected-samples-input').inputValue(), /other-tea-gaba-gabachagao.*экстракт ГАБА/i);
  assert.match(await page.locator('.sample-card:has(input:checked)').innerText(), /фасовку уточним/i);
  assert.doesNotMatch(await page.locator('#selected-samples-input').inputValue(), /undefined|null|NaN|\b0 г/);
  assert.equal(await page.locator('[name=intent]').inputValue(), 'sample');
  await page.locator('#sample-type').selectOption('gaba');
  assert.equal(await page.locator('.sample-card:visible').count(), 6);
  await page.locator('#sample-search').fill('смола габы');
  assert.equal(await page.locator('.sample-card:visible').count(), 1);
  await page.locator('#sample-form').evaluate(form => form.reset());
  await page.waitForFunction(() => document.querySelector('#count')?.textContent === '0');
  assert.equal(posts.length, 0, 'Browsing a GABA sample inquiry never submits the form');
  checks.push('GABA six-product discovery, loose/extract separation and paid-sample inquiry preserve unknown unit facts without a POST');
  await page.goto('https://puerhdirect.ru/catalog/');
  const catalogLinks = page.locator('[data-catalog-item]:visible a.product-card');
  const readOrder = () => catalogLinks.evaluateAll(links => links.map(a => a.getAttribute('href')));
  const initialOrder = await readOrder();
  const knownWeights = new Map(specs.items.filter(spec => spec.slug !== longzhuSlug && spec.grams !== null)
    .map(spec => [`/catalog/product/${spec.slug}/`, spec.grams]));
  const unknownWeightOrder = initialOrder.filter(href => !knownWeights.has(href));
  const knownYears = new Map(sourceProducts.filter(product => product.year !== undefined).map(product => [`/catalog/product/${product.slug}/`, product.year]));
  assert.deepEqual(new Set(initialOrder), new Set(sourceProducts.map(product => `/catalog/product/${product.slug}/`)));
  assert.deepEqual(new Set(unknownWeightOrder), new Set([longzhuPath, ...[...gabaSlugs].map(slug => `/catalog/product/${slug}/`)]));
  for (const sorting of ['year-desc', 'year-asc', 'weight-asc', 'weight-desc']) {
    await page.locator('#tea-sort').selectOption(sorting);
    const [key, direction] = sorting.split('-');
    const sign = direction === 'desc' ? -1 : 1;
    if (key === 'weight') {
      const knownOrder = initialOrder.filter(href => knownWeights.has(href));
      knownOrder.sort((a, b) => sign * (knownWeights.get(a) - knownWeights.get(b)));
      assert.deepEqual(await readOrder(), [...knownOrder, ...unknownWeightOrder], sorting + ': unknown unit weights stay at the end');
    } else {
      const knownOrder = initialOrder.filter(href => knownYears.has(href));
      knownOrder.sort((a, b) => sign * (knownYears.get(a) - knownYears.get(b)));
      assert.deepEqual(await readOrder(), [...knownOrder, ...initialOrder.filter(href => !knownYears.has(href))], sorting + ': unknown production years stay at the end');
    }
  }
  await page.locator('#tea-type').selectOption('raw');
  await page.reload();
  assert.equal(await page.locator('#tea-sort').inputValue(), 'weight-desc');
  assert.ok(await page.locator('[data-catalog-item]:visible').evaluateAll(items => items.every(i => i.dataset.kind === 'raw')));
  await page.locator('[data-reset-filters]').click();
  assert.deepEqual(await page.locator('[data-catalog-item] a.product-card').evaluateAll(links => links.map(a => a.getAttribute('href'))), initialOrder);
  await page.goto('https://puerhdirect.ru/catalog/?sort=unknown');
  assert.equal(await page.locator('#tea-sort').inputValue(), '');
  checks.push('catalog year/weight ordering, combined filter persistence, original order reset and invalid query');
  await page.goto('https://puerhdirect.ru/catalog/');
  await page.locator('#tea-shape').selectOption('longzhu');
  assert.deepEqual(await readOrder(), [longzhuPath], 'The portioned tea has its own catalogue shape');
  await page.reload();
  assert.equal(await page.locator('#tea-shape').inputValue(), 'longzhu');
  await page.locator('[data-reset-filters]').click();
  await page.locator('#tea-search').fill('500');
  assert.ok(await catalogLinks.count() > 0, 'The catalogue contains confirmed 500 g products');
  assert.ok(!(await readOrder()).includes(longzhuPath), 'Searching by weight must not suggest Longzhu as a 500 g piece');
  await page.locator('#tea-search').fill('медов');
  assert.ok(await page.locator('[data-catalog-item]:visible').count() > 3, 'Taste search returns a useful selection');
  assert.ok(await page.locator('[data-catalog-item]:visible').evaluateAll(items => items.every(i => /медов/i.test(i.dataset.search))));
  await page.locator('#tea-search').fill('Xinwen 2024');
  assert.equal(await page.locator('[data-catalog-item]:visible').count(), 4, 'Factory and year combine');
  const shuCakes = new Set(sourceProducts.filter(p => p.type === 'ripe' && p.slug.includes('-cake-')).map(p => '/catalog/product/' + p.slug + '/'));
  assert.equal(shuCakes.size, 13);
  for (const q of ['блины шу пуэр', 'блин шу пуэра', 'шу пуэр в блинах']) {
    await page.locator('#tea-search').fill(q);
    assert.deepEqual(new Set(await readOrder()), shuCakes, 'Shu cakes only, never matching шу inside Гушу');
  }
  for (const q of ['смола габы', 'ча гао']) {
    await page.locator('#tea-search').fill(q);
    assert.deepEqual(await readOrder(), [extractPath]);
  }
  await page.locator('#tea-search').fill('357г');
  const compactWeights = await readOrder();
  assert.ok(compactWeights.length);
  await page.locator('#tea-search').fill('357 г');
  assert.deepEqual(await readOrder(), compactWeights);
  await page.locator('#tea-search').fill('гайвань');
  assert.equal(await catalogLinks.count(), 0, 'Do not invent teaware SKUs');
  assert.equal(await page.locator('[data-service-page]').getAttribute('href'), '/catalog/teaware/');
  await page.locator('[data-service-quote]').click();
  await page.waitForURL('**/contact/**');
  await page.waitForFunction(() => document.querySelector('form[data-entry="catalog"] [name=inquiry_topic]')?.value === 'Чайная посуда');
  assert.equal(await page.locator('[name="product_sku"]').inputValue(), '');
  checks.push('Russian inflection, extracted tea aliases, adjacent units, teaware assistance and inquiry source');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('https://puerhdirect.ru/catalog/');
  await page.locator('#tea-search').waitFor();
  assert.equal(await page.locator('#tea-shape').isVisible(), false);
  assert.ok((await page.locator('.product-card-photo').first().boundingBox()).y < 650, 'Mobile shows tea before a long wall of controls');
  await page.locator('[data-toggle-filters]').click();
  await page.locator('#tea-shape').selectOption('brick');
  await page.locator('#tea-sort').selectOption('year-desc');
  await page.reload();
  assert.equal(await page.locator('[data-toggle-filters]').getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('#tea-shape').inputValue(), 'brick');
  await page.locator('[data-toggle-filters]').click();
  assert.equal(await page.locator('#tea-shape').isVisible(), false);
  await page.locator('[data-reset-filters]').click();
  assert.equal(await page.locator('[data-catalog-item]:visible').count(), sourceProducts.length);
  await page.setViewportSize({ width: 1440, height: 1000 });
  checks.push('taste/factory search and mobile progressive filters, first product visibility and state restoration');
  const productPath = '/catalog/product/2024-ripe-puerh-brick-black-pearl-xinwen/';
  const galleryRequests = [];
  const collectGalleryRequest = request => { if (request.resourceType() === 'image') galleryRequests.push(request.url()); };
  page.on('request', collectGalleryRequest);
  await page.goto('https://puerhdirect.ru' + productPath);
  const galleryPhotos = page.locator('[data-gallery-image]');
  assert.equal(await galleryPhotos.count(), 6, 'Include the five original detail photos');
  const secondPhoto = await galleryPhotos.nth(1).getAttribute('href');
  await galleryPhotos.last().scrollIntoViewIfNeeded();
  await galleryPhotos.locator('img').evaluateAll(images => Promise.all(images.map(img => img.decode())));
  assert.equal(await page.locator('.image-detail img').getAttribute('src'), null, 'Detail image must not load before zoom opens');
  assert.ok(!galleryRequests.some(url => url.includes('/product-details/') || url.includes('-detail.webp')), 'Thumbnails must not download original/detail photographs');
  const thumbSources = await galleryPhotos.locator('img').evaluateAll(images => images.map(img => img.currentSrc));
  assert.ok(thumbSources.every(src => /-(160|320)\.webp$/.test(src)), 'Thumbnail pixels must match their small display size');
  const gallerySources = JSON.parse(fs.readFileSync(path.join(root, 'src/data/product-gallery.json'), 'utf8'));
  const blackPearlSlug = productPath.split('/').filter(Boolean).at(-1);
  const oldGallerySources = [`/images/images/products/${blackPearlSlug}/${blackPearlSlug}.webp`, ...gallerySources[blackPearlSlug]];
  const assetBytes = urls => [...new Set(urls)].reduce((total, url) => total + fs.statSync(resolveAsset(url)).size, 0);
  const desktopSources = [...thumbSources, await page.locator('.product-image-open img').evaluate(img => img.currentSrc)];
  const mobilePhotoPage = await context.newPage();
  await mobilePhotoPage.setViewportSize({ width: 390, height: 844 });
  await mobilePhotoPage.goto('https://puerhdirect.ru' + productPath);
  await mobilePhotoPage.locator('[data-gallery-image]').last().scrollIntoViewIfNeeded();
  await mobilePhotoPage.locator('.product-image-viewer img[src]').evaluateAll(images => Promise.all(images.map(img => img.decode())));
  const mobileSources = await mobilePhotoPage.locator('.product-image-viewer img[src]').evaluateAll(images => images.map(img => img.currentSrc));
  assert.ok(mobileSources.every(url => !url.endsWith('-detail.webp')), 'Mobile gallery must not preload full detail images');
  const mobileMain = await mobilePhotoPage.locator('.product-image-open img').evaluate(img => ({ width: img.naturalWidth, src: img.currentSrc }));
  assert.match(mobileMain.src, /-(320|640)\.webp$/, 'A 390px 1x viewport should select a smaller main image');
  await mobilePhotoPage.close();
  fs.writeFileSync(path.join(output, 'image-efficiency.json'), JSON.stringify({ date: new Date().toISOString(), scope: 'Black Pearl main photo + all six thumbnails, before opening zoom; file payload only, 1x DPR', beforeBytes: assetBytes(oldGallerySources), desktopAfterBytes: assetBytes(desktopSources), mobileAfterBytes: assetBytes(mobileSources), desktopSources, mobileSources }, null, 2));
  await galleryPhotos.nth(1).click();
  assert.equal(new URL(await page.locator('.product-image-open').getAttribute('href'), page.url()).href, new URL(secondPhoto, page.url()).href);
  await page.locator('.product-image-open img').evaluate(img => img.decode());
  const displayedPhoto = await page.locator('.product-image-open img').evaluate(img => img.currentSrc);
  assert.ok(displayedPhoto.includes('/optimized-products/') && !displayedPhoto.endsWith('-detail.webp'));
  assert.ok(!galleryRequests.includes(new URL(secondPhoto, page.url()).href), 'Selecting a photo must not fetch its zoom version');
  await page.locator('.product-image-open').click();
  await page.getByRole('dialog').waitFor();
  assert.equal(await page.locator('.image-detail img').getAttribute('src'), new URL(secondPhoto, 'https://puerhdirect.ru').href);
  await page.locator('.image-detail img').evaluate(img => img.decode());
  assert.ok(galleryRequests.includes(new URL(secondPhoto, page.url()).href), 'Opening zoom must fetch the detail version');
  page.off('request', collectGalleryRequest);
  checks.push('responsive product images: small thumbnails, size-specific display and zoom download only on demand');
  await page.keyboard.press('ArrowRight');
  assert.equal(await galleryPhotos.nth(2).getAttribute('aria-current'), 'true');
  await page.keyboard.press('Escape');
  await galleryPhotos.first().click();
  checks.push('real product gallery: thumbnail selection, displayed image, enlarged photo and keyboard navigation');
  await page.locator('.product-image-open').click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('dialog').isVisible(), false);
  assert.equal(await page.locator('.product-image-open').evaluate(el => el === document.activeElement), true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.product-image-open').click();
  assert.ok(await page.locator('.image-detail').evaluate(el => el.scrollWidth > el.clientWidth));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.getByRole('button', { name: 'Закрыть фото', exact: true }).click();
  assert.notEqual(await page.locator('body').evaluate(el => getComputedStyle(el).overflow), 'hidden');
  await page.goto('https://puerhdirect.ru/catalog/');
  await page.locator('[data-catalog-item] a').first().click();
  await page.locator('.product-image-open').click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('button', { name: 'Закрыть фото', exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('https://puerhdirect.ru' + productPath);
  checks.push('product image detail viewer, Escape/focus restore, mobile pan/close and client navigation');
  await page.locator('.product-purchase').getByRole('link', { name: 'Запросить цену', exact: true }).click();
  await page.waitForURL('**/contact/**');
  await page.waitForFunction(() => document.querySelector('[name="product_sku"]')?.value);
  const inquiryLabel = 'Чёрный Жемчуг Синьвэнь · 2024 · Шу Пуэр · 250 г';
  assert.equal(await page.locator('[name="product_requested"]').inputValue(), inquiryLabel);
  assert.equal(await page.locator('#selected-product-name').textContent(), inquiryLabel);
  assert.equal(await page.locator('#inquiry-form').getAttribute('data-entry'), 'product');
  assert.equal(await page.locator('[name=intent]').inputValue(), 'quote');
  // Check the same product identity buyers see in a prefilled inquiry.
  const inquiryCatalogue = JSON.parse(await page.locator('#inquiry-form').getAttribute('data-product-catalog'));
  assert.equal(inquiryCatalogue.length, sourceProducts.length);
  for (const spec of specs.items) {
    const choice = inquiryCatalogue.find(item => item.slug === spec.slug);
    assert.ok(choice, `Missing inquiry choice ${spec.slug}`);
    if (spec.slug === longzhuSlug) {
      assert.doesNotMatch(choice.name, /500/, 'Unconfirmed weight in Longzhu inquiry');
    } else if (gabaSlugs.has(spec.slug)) {
      assert.ok(choice.name.endsWith(' · фасовку уточним'), `Unknown GABA unit is actionable, not zero ${spec.slug}`);
      assert.doesNotMatch(choice.name, /undefined|null|NaN|\b0 г|Ш[уэ]/, 'GABA inquiry must not invent a vintage/weight or be renamed puerh');
    } else {
      assert.ok(choice.name.endsWith(` · ${spec.grams} г`), `Wrong inquiry weight ${spec.slug}`);
    }
    assert.ok(choice.name.includes(gabaSlugs.has(spec.slug) ? 'ГАБА' : spec.slug.includes('-raw-') ? 'Шэн Пуэр' : 'Шу Пуэр'), `Wrong inquiry tea type ${spec.slug}`);
  }
  await screenshot('inquiry-context-desktop.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#selected-product').scrollIntoViewIfNeeded();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Inquiry context fits mobile');
  await screenshot('inquiry-context-mobile.png');
  await page.setViewportSize({ width: 320, height: 740 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Inquiry context fits narrow mobile');
  await page.setViewportSize({ width: 1440, height: 1000 });
  assert.equal(await page.locator('[name="product_sku"]').inputValue(), '2024-ripe-puerh-brick-black-pearl-xinwen');
  assert.equal(await page.locator('#inquiry-form [required]').count(), 1, 'Name is required; one of phone/email is validated together');
  await page.locator('#submit-btn').click();
  assert.equal(posts.length, 0, 'Empty contact must not submit');
  await page.locator('[name="contact"]').fill('+7 000 000-00-00');
  await page.locator('#submit-btn').click();
  assert.equal(posts.length, 0, 'Name is required');
  await page.locator('[name="name"]').fill('   ');
  await page.locator('#submit-btn').click();
  assert.equal(posts.length, 0, 'Whitespace name must not submit');
  await page.locator('[name="name"]').fill('LOCAL TEST');
  await page.locator('[name="contact"]').fill('not-a-phone');
  await page.locator('#submit-btn').click();
  assert.equal(posts.length, 0, 'Non-phone contact must not submit');
  await page.locator('[name="contact"]').fill('   ');
  await page.locator('#submit-btn').click();
  assert.equal(posts.length, 0, 'Whitespace contact must not submit');
  await page.locator('[name="contact"]').fill('+7 000 000-00-00');
  await page.locator('[name="email"]').fill('not-an-email');
  await page.getByRole('button', { name: /Отправить запрос/ }).click();
  assert.equal(posts.length, 0, 'Optional email must be valid when supplied');
  assert.equal(goals.filter(g => /success$/.test(g[2])).length, 0, 'Invalid forms never produce successful conversion events');
  assert.equal(goals.filter(g => g[2] === 'pd_inquiry_start').length, 1, 'Only one start event per form attempt');
  await page.locator('[name="email"]').fill('');
  await page.getByRole('button', { name: /Отправить запрос/ }).click();
  await page.locator('#form-success:not(.hidden)').waitFor();
  assert.equal(posts.length, 1);
  assert.match(await page.locator('[data-delivery-state]').innerText(), /приняла запрос к отправке/);
  const contactReceipt = await page.locator('#form-success [data-request-ref]').innerText();
  assert.match(contactReceipt, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(posts[0].body.includes(contactReceipt));
  assert.equal(goals.find(g => g[2] === 'pd_inquiry_success')?.[3]?.request_ref, contactReceipt);
  assert.equal(goals.filter(g => g[2] === 'pd_inquiry_success').length, 1, 'Only acknowledged service success is a conversion');
  assert.ok(posts[0].body.includes('2024-ripe-puerh-brick-black-pearl-xinwen'));
  assert.ok(posts[0].body.includes(inquiryLabel), 'Submitted inquiry must retain the displayed tea type and weight');
  assert.ok(posts[0].body.includes('LOCAL TEST'));
  assert.ok(posts[0].body.includes('+7 000 000-00-00'));
  assert.ok(!posts[0].body.includes('name="email"'), 'Omit blank optional email');
  assert.ok(!posts[0].body.includes('name="Inquiry topic"'), 'Omit absent topic');
  assert.ok(posts[0].body.includes('name="Phone"') && posts[0].body.includes('name="Product"'));
  assert.ok(posts[0].body.includes('name="Page"'));
  checks.push('required name and reachable contact, blank/invalid input rejection, optional message, product context');
  await page.locator('[name="name"]').fill('LOCAL TEST');
  await page.locator('[name="message"]').fill('LOCAL TEST QUESTION');
  await page.locator('[name="email"]').fill('buyer@example.com');
  await page.locator('[name="contact"]').fill('+7 000 000-00-00');
  mode = 'error';
  await page.locator('#submit-btn').click();
  await page.locator('#form-error:not(.hidden)').waitFor();
  assert.equal(await page.locator('[name="message"]').inputValue(), 'LOCAL TEST QUESTION');
  assert.equal(await page.locator('[name="contact"]').inputValue(), '+7 000 000-00-00');
  assert.equal(await page.locator('[name="email"]').inputValue(), 'buyer@example.com');
  assert.ok(posts.at(-1).body.includes('name="email"') && posts.at(-1).body.includes('buyer@example.com'), 'Reserved email enables Reply-To');
  assert.equal(await page.locator('#submit-btn').isEnabled(), true);
  checks.push('server error preserves input and permits retry');
  mode = 'network-error';
  await page.locator('#submit-btn').click();
  await page.locator('#form-error:not(.hidden)').waitFor();
  assert.equal(await page.locator('[name="message"]').inputValue(), 'LOCAL TEST QUESTION');
  assert.equal(await page.locator('#submit-btn').isDisabled(),true);
  const beforeRetry = posts.length;
  await page.locator('#inquiry-form').evaluate(f=>f.requestSubmit());
  assert.equal(posts.length,beforeRetry,'No automatic duplicate after losing the connection');
  await page.locator('[data-unlock]').click();
  assert.equal(posts.length,beforeRetry);
  checks.push('Network failure preserves input and requires confirmation before a manual retry');
  mode = 'delay';
  await page.locator('#submit-btn').click();
  assert.equal(await page.locator('#submit-btn').isDisabled(), true);
  await page.locator('#inquiry-form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await page.locator('#form-success:not(.hidden)').waitFor();
  assert.equal(posts.length, 4);
  assert.match(await page.locator('[data-delivery-state]').innerText(), /сервер PUERH DIRECT принял письмо/);
  checks.push('pending request cannot be submitted twice');
  await page.locator('#clear-product').click();
  assert.equal(await page.locator('[name="product_sku"]').inputValue(), '');
  assert.equal(await page.locator('[name="product_requested"]').inputValue(), '');
  assert.equal(await page.locator('#selected-product').isVisible(), false);
  await page.locator('[name="name"]').fill('LOCAL TEST');
  await page.locator('[name="contact"]').fill('+7 000 000-00-01');
  mode = 'success';
  await page.locator('#submit-btn').click();
  await page.locator('#form-success:not(.hidden)').waitFor();
  assert.ok(!posts.at(-1).body.includes('2024-ripe-puerh-brick-black-pearl-xinwen'));
  for (const label of ['Product', 'SKU', 'Inquiry topic', 'Message']) {
    assert.ok(!posts.at(-1).body.includes(`name="${label}"`), `Do not emit an empty ${label} email row`);
  }
  assert.equal(await page.locator('[name="product_sku"]').inputValue(), '', 'Reset must not restore removed product');
  await page.goto('https://puerhdirect.ru/contact/?product=not-a-real-tea&tea=Injected-name');
  await page.waitForFunction(() => document.querySelector('form[data-inquiry-form]')?.action === location.origin + '/api/inquiry');
  assert.equal(await page.locator('[name="product_sku"]').inputValue(), '');
  assert.equal(await page.locator('#selected-product').isVisible(), false);
  await page.goto('https://puerhdirect.ru/contact/?product=2024-ripe-puerh-brick-black-pearl-xinwen&tea=Injected-name');
  await page.locator('#selected-product:not(.hidden)').waitFor();
  assert.ok(!(await page.locator('[name="product_requested"]').inputValue()).includes('Injected-name'));
  assert.equal(await page.locator('#selected-product-name').textContent(), inquiryLabel, 'URL text cannot override verified product facts');
  await page.locator('header a[href="/catalog/"]').first().click();
  await page.locator('header a[href="/contact/#inquiry-form"]').click();
  await page.waitForURL('**/contact/**');
  assert.equal(await page.locator('#selected-product').isVisible(), false);
  assert.equal(await page.locator('[name="product_sku"]').inputValue(), '');
  checks.push('removable verified product context, invalid query ignored and client navigation reset');
  await page.goto('https://puerhdirect.ru/private-label/');
  await page.locator('.private-hero-action').getByRole('link', { name: 'Рассчитать чай и упаковку', exact: true }).click();
  await page.locator('#selected-product:not(.hidden)').waitFor();
  assert.equal(await page.locator('[name="inquiry_topic"]').inputValue(), 'Чай под своим брендом');
  assert.equal(await page.locator('[name=trade]').inputValue(), 'private-label');
  assert.equal(await page.locator('[name="product_sku"]').inputValue(), '');
  await page.locator('[name="name"]').fill('LOCAL TOPIC TEST');
  await page.locator('[name="contact"]').fill('+7 000 000-00-00');
  await page.locator('#submit-btn').click();
  await page.locator('#form-success:not(.hidden)').waitFor();
  assert.ok(posts.at(-1).body.includes('Чай под своим брендом'));
  await page.locator('#clear-product').click();
  assert.equal(await page.locator('[name="inquiry_topic"]').inputValue(), '');
  await page.goto('https://puerhdirect.ru/contact/?topic=unknown-topic');
  assert.equal(await page.locator('[name="inquiry_topic"]').inputValue(), '');
  assert.equal(await page.locator('#selected-product').isVisible(), false);
  checks.push('service inquiry carries verified removable topic without extra fields');
  await page.goto('https://puerhdirect.ru' + longzhuPath);
  const telegramDraft = new URL(await page.locator('.product-direct-chat').getAttribute('href')).searchParams.get('text');
  assert.ok(telegramDraft.includes('Булан Лунчжу') && telegramDraft.includes(longzhuPath));
  assert.doesNotMatch(telegramDraft, /500/, 'Telegram must ask about the correct SKU without inventing a unit weight');
  await page.getByRole('link', { name: 'Выбрать образец', exact: true }).click();
  await page.waitForURL('**/sample/**');
  await page.waitForFunction(() => document.querySelector('#count')?.textContent === '1');
  const longzhuSample = page.locator('.sample-card').filter({ has: page.locator(`input[value="${longzhuSlug}"]`) });
  assert.ok(await longzhuSample.locator('input').isChecked());
  assert.doesNotMatch(await longzhuSample.innerText(), /500/);
  const sampleRequest = await page.locator('[name="selected_samples"]').inputValue();
  assert.ok(sampleRequest.includes(longzhuSlug) && sampleRequest.includes('Булан Лунчжу'));
  assert.doesNotMatch(sampleRequest, /500/);
  await page.locator('#sample-form').evaluate(form => form.reset());
  await page.waitForFunction(() => document.querySelector('#count')?.textContent === '0');
  await page.goto('https://puerhdirect.ru' + productPath);
  await page.getByRole('link', { name: 'Выбрать образец', exact: true }).click();
  await page.waitForURL('**/sample/**');
  await page.waitForFunction(() => document.querySelector('#count')?.textContent === '1');
  assert.equal(await page.locator('#count').innerText(), '1');
  await page.locator('#sample-search').fill('Чёрный');
  assert.equal(await page.locator('.sample-card:visible').count(), 1);
  await page.locator('#sample-search').fill('missing-unique-tea');
  assert.equal(await page.locator('#sample-empty').isVisible(), true);
  assert.equal(await page.locator('#count').innerText(), '1', 'Filtering preserves selection');
  await page.locator('#sample-search').fill('');
  const boxes = page.locator('.sample-card input');
  assert.equal(await boxes.count(), sampleSlugsExpected.length, 'The sample picker includes all published teas');
  assert.deepEqual(new Set(await boxes.evaluateAll(inputs => inputs.map(input => input.value))), new Set(sampleSlugsExpected));
  for (let i = 0; i < 4; i++) await boxes.nth(i).check();
  assert.equal(await page.locator('#count').innerText(), '5');
  assert.equal(await page.locator('.sample-card input:disabled').count(), sampleSlugsExpected.length - 5);
  await boxes.nth(0).uncheck();
  assert.equal(await page.locator('.sample-card input:disabled').count(), 0);
  await page.locator('[name="name"]').fill('LOCAL SAMPLE TEST');
  await page.locator('[name="contact"]').fill('+7 000 000-00-00');
  assert.equal(await page.locator('[name="email"]').getAttribute('required'), null);
  await page.locator('[name="email"]').fill('samples@example.com');
  await page.locator('[data-delivery-panel] summary').click();
  await page.locator('[name=delivery]').selectOption('arrange');
  await page.locator('[name="destination"]').fill('Local test city');
  mode = 'success';
  await page.locator('#submit-btn').click();
  await page.locator('#form-success:not(.hidden)').waitFor();
  assert.equal(await page.locator('#count').innerText(), '0');
  assert.equal(goals.filter(g => g[2] === 'pd_sample_success').length, 1, 'Sample success is separate from contact success');
  assert.ok(posts.at(-1).body.includes('Прошу рассчитать доставку') && posts.at(-1).body.includes('Local test city'));
  assert.equal(await page.locator('#form-success [data-request-ref]').innerText(), goals.find(g => g[2] === 'pd_sample_success')[3].request_ref);
  assert.ok(goals.some(g => g[2] === 'pd_sample_select'), 'Sample selection is measured');
  assert.ok(goals.some(g => g[2] === 'pd_sample_select' && g[3].selection === 'manual'));
  assert.ok(goals.some(g => g[2] === 'pd_sample_select' && g[3].selection === 'preset' && g[3].sku === 'other-tea-gaba-gabachagao'));
  assert.ok(goals.some(g => g[2] === 'pd_inquiry_click'), 'Consultation entry is measured');
  const contacts = page.locator('footer [data-contacts="footer"]');
  assert.equal(await contacts.locator('a,button').count(), 6);
  assert.doesNotMatch(await contacts.innerText(), /@|\d{5}|puerhdirect|https?:/i);
  const wa = new URL(await contacts.locator('a[href^="https://wa.me/"]').getAttribute('href'));
  assert.equal(wa.pathname, '/8613728005309');
  assert.equal(await contacts.locator('a[href^="mailto:"]').count(), 1);
  assert.equal(await contacts.locator('a[href^="https://vk.ru/im/"]').count(), 1);
  const beforeContact = goals.filter(g => g[2] === 'pd_contact_click').length;
  const contactPopup = page.waitForEvent('popup');
  await page.locator('footer a[href^="https://t.me/"]').first().click();
  await (await contactPopup).close();
  assert.equal(goals.filter(g => g[2] === 'pd_contact_click').length, beforeContact + 1, 'One contact event for one channel click');
  assert.equal(goals.at(-1)[3].channel, 'telegram');

  const maxAnchor = page.locator('footer a[href^="https://max.ru/u/"]');
  const maxTarget = await maxAnchor.getAttribute('href');
  assert.match(maxTarget, /^https:\/\/max\.ru\/u\/[A-Za-z0-9_-]+$/);
  assert.equal(await maxAnchor.getAttribute('rel'), 'noopener noreferrer');
  const openMax = page.waitForEvent('popup');
  await maxAnchor.click();
  await (await openMax).close();
  assert.equal(goals.filter(g => g[2] === 'pd_contact_click').length, beforeContact + 2);
  assert.equal(goals.at(-1)[3].channel, 'max');
  assert.ok(!JSON.stringify(goals.at(-1)).includes(maxTarget.split('/').at(-1)));
  checks.push('Verified MAX profile link with one channel-only event, no personal link in analytics');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: async value => { window.wechatCopyQA = value; } }
  }));
  await contacts.locator('[data-copy-wechat]').click();
  await page.waitForFunction(() => window.wechatCopyQA === 'puerhdirect');
  await page.evaluate(() => Reflect.deleteProperty(navigator, 'clipboard'));
  assert.equal(goals.filter(g => g[2] === 'pd_contact_click').length, beforeContact + 3);
  assert.equal(goals.at(-1)[3].channel, 'wechat');
  assert.doesNotMatch(JSON.stringify(goals.at(-1)[3]), /puerhdirect|sqvivi|13728005309/i);
  assert.doesNotMatch(await contacts.innerText(), /@|\d{5}|puerhdirect|https?:/i);
  checks.push('Six name-only contact actions with isolated WeChat copy and channel-only analytics');
  const expectedGoals = ['pd_inquiry_click','pd_sample_select','pd_inquiry_start','pd_inquiry_success','pd_sample_success','pd_contact_click','pd_article_read','pd_product_view','pd_form_error','pd_navigation','pd_catalog_filter'];
  const sharedGoalKeys = ['page','form','destination','channel','sku','depth_percent','error_type','article_slug','article_channel','article_placement','traffic_type','material','entry','intent','trade','items','tea_codes','tea_count','tea_action'];
  const specificGoalKeys = {
    pd_sample_select: ['selection'],
    pd_navigation: ['action','placement','target_path','target_sku','target_article','stage','tea_changed'],
    pd_catalog_filter: ['search_used','tea_type','shape','sort','result_count','filter_action'],
  };
  for (const event of goals) {
    assert.ok(expectedGoals.includes(event[2]), 'Only declared business-event goals');
    const receiptEligible = ['pd_inquiry_success','pd_sample_success'].includes(event[2]) ||
      (event[2] === 'pd_form_error' && ['server','response','network','timeout'].includes(event[3].error_type));
    const permittedKeys = [...sharedGoalKeys, ...(specificGoalKeys[event[2]] || []), ...(receiptEligible ? ['request_ref'] : []), ...(['pd_inquiry_success','pd_sample_success'].includes(event[2]) ? ['delivery_state'] : [])];
    if (['pd_inquiry_success','pd_sample_success'].includes(event[2])) assert.ok(['accepted','delivered'].includes(event[3].delivery_state));
    if (['pd_inquiry_click','pd_inquiry_start','pd_contact_click','pd_inquiry_success','pd_sample_success','pd_form_error','pd_sample_select'].includes(event[2])) permittedKeys.push('buyer_need');
    if(event[3].buyer_need !== undefined) assert.ok(['price-list','by-taste','repeat-order','mixed-order','loose-puerh','gaba-tea','teaware','packaging','fangcun','private-label'].includes(event[3].buyer_need));
    assert.ok(Object.keys(event[3]).every(k => permittedKeys.includes(k)), 'Only allowlisted non-personal context');
    if (event[3].request_ref !== undefined) assert.match(event[3].request_ref, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, 'Only a request-scoped UUIDv4 may join transport receipts');
    if (event[3].traffic_type !== undefined) assert.equal(event[3].traffic_type, 'qa', 'No inferred visitor-identity labels');
    if (event[3].entry !== undefined) assert.ok(['header','product','sticky','catalog','article','content','footer','service','direct'].includes(event[3].entry));
    if (event[3].trade !== undefined) assert.ok(['wholesale','private-label','personal'].includes(event[3].trade));
    if (event[3].intent !== undefined) assert.ok(['quote','sample','both'].includes(event[3].intent));
    if (event[3].items !== undefined) assert.ok(/^\d+$/.test(event[3].items) && Number(event[3].items) <= sourceProducts.length);
    if (event[3].material !== undefined) assert.ok(['catalog_pdf','telegram','vk','vk_channel'].includes(event[3].material));
    if (event[2] === 'pd_sample_select') assert.ok(['preset','manual'].includes(event[3].selection));
    if (event[2] === 'pd_navigation' && event[3].action === 'tea_picker') {
      assert.equal(event[3].placement, 'supply_options');
      assert.ok(['open','add','remove','intent'].includes(event[3].stage));
      assert.equal(event[3].target_path, undefined);
    } else if (event[2] === 'pd_navigation') {
      assert.ok(['category','service','product','related_article'].includes(event[3].action));
      assert.ok(['header','footer','category_nav','supply_options','product_grid','article_body','related_articles','content'].includes(event[3].placement));
      assert.match(event[3].target_path, /^\/(?:catalog(?:\/[a-z0-9/-]+)?|private-label|blog\/[a-z0-9-]+)\/$/);
      assert.ok(fs.existsSync(path.join(dist, event[3].target_path, 'index.html')), 'Navigation target is an actual published page');
    }
    if (event[2] === 'pd_catalog_filter') {
      assert.ok(['true','false'].includes(event[3].search_used));
      assert.ok(['all','raw','ripe','gaba'].includes(event[3].tea_type));
      assert.ok(['all','cake','brick','tuocha','longzhu','loose','extract'].includes(event[3].shape));
      assert.ok(['default','year-desc','year-asc','weight-asc','weight-desc'].includes(event[3].sort));
      assert.ok(['search','change','reset','submit'].includes(event[3].filter_action));
      assert.match(event[3].result_count, /^\d+$/);
      assert.ok(Number(event[3].result_count) <= specs.items.length);
    }
    assert.ok(!JSON.stringify(event).includes('LOCAL TEST') && !JSON.stringify(event).includes('@') && !JSON.stringify(event).includes('+7 000'), 'No form values in analytics');
    assert.ok(!event[3].page?.includes('?'), 'Query strings are excluded from event context');
  }
  checks.push('Metrica: intent/start/selection/success separated; no invalid-form success or personal form values');
  assert.ok(posts.at(-1).body.includes('name="Selected samples"'));
  assert.ok(posts.at(-1).body.includes('samples@example.com'));
  assert.ok(!/name="sample_\d+"/.test(posts.at(-1).body), 'Selected samples appear once, without raw checkbox duplicates');
  assert.equal(await page.locator('[name="email"]').inputValue(), '', 'Successful submission clears optional email');
  await page.locator('[name="name"]').fill('LOCAL SAMPLE TEST');
  await page.locator('[name="contact"]').fill('+7 000 000-00-00');
  await page.locator('[name="destination"]').fill('Local test city');
  const beforeEmpty = posts.length;
  await page.locator('#submit-btn').click();
  await page.locator('#selection-error:not(.hidden)').waitFor();
  assert.equal(posts.length, beforeEmpty);
  checks.push('sample preselection, cap, reset and empty selection validation');
  // Navigate away and back using ClientRouter, not a full page reload.
  await page.locator('header a[href="/catalog/"]').first().click();
  await page.locator('header a[href="/sample/"]').first().click();
  await boxes.nth(0).check();
  assert.equal(await page.locator('#count').innerText(), '1');
  checks.push('sample controls after repeated client navigation');
  await page.locator('#sample-form').evaluate(form => form.reset());
  await page.waitForFunction(() => document.querySelector('#count')?.textContent === '0');
  await page.goto('https://puerhdirect.ru/sample/');
  assert.equal(await page.locator('.sample-card:visible').count(), 12);
  await page.locator('#sample-show-more').click();
  assert.equal(await page.locator('.sample-card:visible').count(), 24);
  await page.locator('#sample-type').selectOption('raw');
  assert.equal(await page.locator('.sample-card:visible input[data-type="ripe"]').count(), 0);
  await page.locator('.sample-card:visible input').first().check();
  await page.locator('#sample-type').selectOption('ripe');
  await page.locator('.sample-card:visible input').first().check();
  assert.equal(await page.locator('#sample-selected-list li').count(), 2);
  await page.locator('[name="name"]').fill('LOCAL FILTER TEST');
  await page.locator('[name="contact"]').fill('+7 000 000-00-00');
  await page.locator('#sample-only-selected').click();
  assert.equal(await page.locator('.sample-card:visible').count(), 2, 'Review includes both tea types');
  assert.equal(await page.locator('#sample-type').inputValue(), '');
  const remainingSlug = await page.locator('#sample-grid input:checked').last().inputValue();
  await page.locator('#sample-selected-list button').first().click();
  assert.equal(await page.locator('#sample-selected-list li').count(), 1);
  assert.equal(await page.locator('.sample-card:visible').count(), 1);
  assert.equal(await page.locator('[name="name"]').inputValue(), 'LOCAL FILTER TEST');
  assert.equal(await page.locator('#selected-samples-input').inputValue().then(text => text.startsWith(remainingSlug + ' — ')), true);
  mode = 'error';
  await page.locator('#submit-btn').click();
  await page.locator('#form-error:not(.hidden)').waitFor();
  assert.equal(await page.locator('#count').innerText(), '1');
  assert.equal(await page.locator('[name="contact"]').inputValue(), '+7 000 000-00-00');
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined}));
  await page.locator('[data-copy-inquiry]').click();
  const sampleText=await page.locator('[data-summary-text]').inputValue();
  assert.ok(sampleText.includes(remainingSlug) && sampleText.includes('+7 000 000-00-00'));
  await page.evaluate(()=>Reflect.deleteProperty(navigator,'clipboard'));
  mode = 'success';
  await page.locator('#submit-btn').click();
  await page.locator('#form-success:not(.hidden)').waitFor();
  assert.ok(posts.at(-1).body.includes(remainingSlug));
  assert.equal(await page.locator('#sample-selected-list li').count(), 0);
  assert.equal(await page.locator('#sample-only-selected').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('.sample-card:visible').count(), 12);
  await page.locator('#sample-only-selected').click();
  assert.equal(await page.locator('#sample-empty').isVisible(), true);
  await page.locator('#sample-reset-filters').click();
  assert.equal(await page.locator('.sample-card:visible').count(), 12);
  await page.locator('a[href="/contact/?topic=tea-selection&intent=sample&entry=content#inquiry-form"]').click();
  await page.waitForURL('**/contact/**');
  // URL arrival can precede the contact module applying the selected topic.
  await page.locator('#selected-product-name').filter({ hasText: 'Помощь с выбором чая' }).waitFor({ state: 'visible' });
  assert.equal(await page.locator('[name="inquiry_topic"]').inputValue(), 'Помощь с выбором чая');
  assert.equal(await page.locator('[name=intent]').inputValue(), 'sample');
  checks.push('sample batches, type filters, cross-filter review/removal, retry preservation and selection help');
  await page.goto('https://puerhdirect.ru' + extractPath);
  await page.locator('header .nav-quote').click();
  await page.waitForURL('**/contact/**');
  await page.locator('#selected-product-name').waitFor();
  assert.equal(await page.locator('#inquiry-form').getAttribute('data-entry'), 'header');
  assert.equal(await page.locator('[name=product_sku]').inputValue(), 'other-tea-gaba-gabachagao');
  assert.match(await page.locator('[name=product_requested]').inputValue(), /экстракт ГАБА.*фасовку уточним/i);
  assert.doesNotMatch(await page.locator('[name=product_requested]').inputValue(), /undefined|null|NaN|\b0 г/);
  await page.goto('https://puerhdirect.ru/catalog/');
  const mixedSlugs = ['2024-ripe-puerh-cake-pandabing', 'other-tea-gaba-lvbaoshigaba', 'other-tea-gaba-hongbaoshigaba', 'other-tea-gaba-gabachagao'];
  for (const id of mixedSlugs) {
    const toggle = page.locator('button[data-quote-sku="' + id + '"]');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  }
  await page.reload();
  await page.locator('[data-quote-open]:visible').first().waitFor();
  assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem('pdQuoteList'))), mixedSlugs);
  await page.locator('[data-quote-open]:visible').first().click();
  await page.waitForURL('**/contact/**');
  await page.locator('[data-quote-item]').nth(2).waitFor();
  assert.equal(await page.locator('[data-quote-item]').count(), 4);
  assert.equal(await page.locator('#inquiry-form').getAttribute('data-entry'), 'catalog');
  await page.locator('[data-quote-quantity]').first().fill('8 блинов');
  await page.locator('[data-quote-details] summary').click();
  await page.locator('#quote-search').fill('смола ГАБА');
  assert.equal(await page.locator('[data-choice]:visible').count(), 1);
  const choice = page.locator('button[data-choice="' + mixedSlugs[3] + '"]');
  await choice.click();
  assert.equal(await page.locator('[data-quote-item]').count(), 3);
  await choice.click();
  await page.locator('[data-quote-done]').click();
  assert.equal(await page.locator('[data-quote-quantity]').first().inputValue(), '8 блинов', 'Keep entered amount across list changes');
  await page.locator('[name=intent]').selectOption('both');
  await page.locator('[name=trade]').selectOption('private-label');
  await page.locator('[data-delivery-panel] summary').click();
  await page.locator('[name=delivery]').selectOption('forwarder');
  await page.locator('[name=destination]').fill('QA_PRIVATE_CITY');
  await page.locator('[name=postal_code]').fill('QA_PRIVATE_INDEX');
  await page.locator('[name=name]').fill('QA_PRIVATE_NAME');
  await page.locator('[name=email]').fill('qa-mixed@example.invalid');
  await page.locator('[name=message]').fill('QA_PRIVATE_MESSAGE');
  const draftUrl = new URL(await page.locator('#inquiry-form [data-draft-link]').getAttribute('href'));
  assert.equal(draftUrl.origin + draftUrl.pathname, 'https://t.me/sqvivi777');
  const draftText = draftUrl.searchParams.get('text');
  for (const match of [/образцов/, /маркой/, /перевозчик/, /Изумруд/, /Рубин/, /экстракт ГАБА/i, /2024/]) assert.match(draftText, match);
  const sensitiveData = /QA_PRIVATE_|8 блинов|qa-mixed@|example\.invalid/;
  assert.doesNotMatch(draftText, sensitiveData);
  assert.doesNotMatch(decodeURIComponent(page.url()), sensitiveData);
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify([sessionStorage,localStorage])), sensitiveData);
  assert.ok(await page.locator('#inquiry-form input, #inquiry-form select, #inquiry-form textarea').evaluateAll(inputs => inputs.every(i => i.matches('.ym-hide-content.ym-disable-keys'))));
  await page.setViewportSize({ width:320, height:740 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Mixed inquiry at 320px');
  assert.equal(await page.locator('[data-quote-item] [data-quote-title]:visible').count(), mixedSlugs.length, 'On a narrow screen every amount must have a visible product label');
  assert.equal(await page.locator('[data-quote-item] [data-quote-remove]:visible').count(), mixedSlugs.length);
  await screenshot('mixed-quote-mobile.png');
  const beforeMixed = posts.length;
  mode = 'error';
  await page.locator('#submit-btn').click();
  await page.locator('#form-error:not(.hidden)').waitFor();
  const failedRef = await page.locator('#form-error [data-request-ref]').innerText();
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>window.copiedQA=v}}));
  await page.locator('[data-copy-inquiry]').click();
  const mixedText=await page.evaluate(()=>window.copiedQA);
  assert.ok([failedRef,'8 блинов','QA_PRIVATE_CITY',...mixedSlugs].every(v=>mixedText.includes(v)));
  assert.ok(!(await page.locator('#form-error a').evaluateAll(links=>links.map(a=>a.href).join(' '))).includes('QA_PRIVATE_CITY'));
  assert.equal(posts.length,beforeMixed+1,'Copy must never dispatch mail');
  await page.evaluate(()=>Reflect.deleteProperty(navigator,'clipboard'));
  await screenshot('recovery-mixed-quote.png');
  assert.ok(failedRef && posts.at(-1).body.includes(failedRef), 'Failure receipt is the actual attempted request reference');
  assert.equal(await page.locator('[name=destination]').inputValue(), 'QA_PRIVATE_CITY');
  assert.equal(await page.locator('[data-quote-quantity]').first().inputValue(), '8 блинов');
  assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem('pdQuoteList'))), mixedSlugs);
  mode = 'success';
  await page.locator('#submit-btn').click();
  await page.locator('#form-success:not(.hidden)').waitFor();
  assert.equal(posts.length, beforeMixed + 2);
  assert.equal(await page.locator('#form-success [data-request-ref]').innerText(), failedRef);
  for (const expected of [...mixedSlugs, failedRef, '8 блинов', 'количество уточню', 'Цена партии и образцы', 'Под своей маркой', 'Передать моему перевозчику', 'QA_PRIVATE_CITY', 'QA_PRIVATE_INDEX', 'Request entry', 'catalog']) {
    assert.ok(posts.at(-1).body.includes(expected), 'Mock mixed inquiry must include ' + expected);
  }
  assert.equal(await page.evaluate(() => sessionStorage.getItem('pdQuoteList')), null);
  const mixedReceipt = goals.find(g => g[2] === 'pd_inquiry_success' && g[3].request_ref === failedRef)?.[3];
  assert.deepEqual([mixedReceipt?.items, mixedReceipt?.entry, mixedReceipt?.trade, mixedReceipt?.intent], ['4','catalog','private-label','both']);
  assert.doesNotMatch(JSON.stringify(goals), /QA_PRIVATE_|8 блинов|qa-mixed@/);
  checks.push('Header and mixed quote paths: SKU list, quantities, optional shipping, nonpersonal Telegram draft, private masked fields and matching failure/retry/accepted service receipts');
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of pages.map(file => '/' + path.relative(dist, file).replaceAll('\\', '/').replace(/index\.html$/, ''))) {
      await page.goto('https://puerhdirect.ru' + route);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal overflow: ' + width + ' ' + route);
    }
  }
  checks.push(`${pages.length * 6} route/viewport overflow checks: all ${pages.length} pages at six widths`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('https://puerhdirect.ru/');
  await screenshot('home-mobile.png');
  await screenshot('home-mobile-fold.png', false);
  assert.equal(await page.locator('.site-nav').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(15, 14, 13)', 'V3 mobile navigation has a solid background above the photo');
  assert.equal(await page.locator('.sl-tile').count(),6);
  assert.ok(await page.locator('.sl-tile').last().evaluate(el=>el.getBoundingClientRect().bottom <= innerHeight), 'All categories fit on the first phone screen');
  assert.ok(await page.locator('.sl-buyers').isVisible(), 'The wholesale audience is named above the fold');
  await page.evaluate(() => window.scrollTo(0, 300));
  await page.waitForFunction(() => document.querySelector('.site-nav')?.dataset.scrolled === 'true');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.site-nav')).opacity === '0');
  assert.equal(await page.locator('.site-nav').evaluate(el => getComputedStyle(el).pointerEvents), 'none');
  // Small reversals must not flash the navigation; deliberate upward movement reveals it.
  await page.evaluate(() => window.scrollTo(0, 297));
  await page.waitForFunction(() => window.scrollY === 297);
  assert.equal(await page.locator('.site-nav').getAttribute('data-scroll-hidden'), 'true');
  await page.evaluate(() => window.scrollTo(0, 260));
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.site-nav')).opacity === '1');
  await page.evaluate(() => window.scrollTo(0, 420));
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.site-nav')).opacity === '0');
  await page.locator('.nav-identity').focus();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.site-nav')).opacity === '1');
  await page.evaluate(() => document.activeElement?.blur());
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => document.querySelector('.site-nav')?.dataset.scrolled === 'false');
  await page.locator('#menu-btn').click();
  assert.equal(await page.locator('#menu-btn').getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('#menu-icon-close').isVisible(), true);
  assert.equal(await page.locator('main').evaluate(el => el.inert), true);
  assert.equal(await page.locator('.site-nav').getAttribute('data-scroll-hidden'), 'false');
  await page.locator('#mobile-menu a').last().focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('.nav-identity').evaluate(el => el === document.activeElement), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#menu-btn').getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('main').evaluate(el => el.inert), false);
  assert.equal(await page.locator('#menu-btn').evaluate(el => el === document.activeElement), true);
  await page.locator('#menu-btn').click();
  await page.locator('#mobile-menu a[href="/sample/"]').click();
  await page.locator('dialog.sl-picker[open]').waitFor();
  assert.equal(await page.locator('main').evaluate(el => el.inert), false);
  await page.locator('.sl-picker .sl-catalog').click();
  await page.waitForURL('**/sample/**');
  await page.locator('#sample-form').waitFor();
  await page.locator('#menu-btn').click();
  assert.equal(await page.locator('#mobile-menu').isVisible(), true);
  checks.push('wholesale photo header, scroll state, mobile menu focus containment, Escape, content unlock and navigation reinitialization');
  // Clicking the logo must not pin the header open on later mouse/touch scrolling.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('https://puerhdirect.ru/');
  // ClientRouter may finish a same-URL navigation after click() returns.
  // Wait for its public lifecycle event before measuring scroll behaviour.
  const logoNavigation = page.evaluate(() => new Promise(resolve => {
    const timer = setTimeout(() => resolve(false), 5000);
    document.addEventListener('astro:page-load', () => {
      clearTimeout(timer);
      resolve(true);
    }, { once: true });
  }));
  await page.locator('.nav-identity').click();
  assert.equal(await logoNavigation, true, 'Logo navigation must finish before the scroll assertion');
  await page.evaluate(() => window.scrollTo(0, 450));
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.site-nav')).opacity === '0');
  await page.evaluate(() => window.scrollTo(0, 400));
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.site-nav')).opacity === '1');
  checks.push('direction-aware header: downward hide, upward reveal, jitter threshold, keyboard recovery, menu protection and pointer focus');
  // Verify the browser handoff through the real form and mail builder, with a mocked transport.
  const pickPanel = page.locator('dialog.sl-picker');
  const chooseTea = id => pickPanel.locator('label:has(input[value="' + id + '"])').click();
  const sampleIntents = { quote: 'Оптовая цена', sample: 'Платные образцы', both: 'Цена партии и образцы' };
  for (const [intent, label] of Object.entries(sampleIntents)) {
    await page.goto('https://puerhdirect.ru/');
    await page.locator('.sl-picker[data-ready="true"]').waitFor({ state:'attached' });
    if (intent === 'sample') {
      await page.locator('.sl-secondary').click();
      await chooseTea('white');
    } else {
      await page.locator('.sl-tile[data-tea-trigger="white"]').click();
    }
    await chooseTea('mudan');
    await chooseTea('oolong');
    if (intent === 'both') await chooseTea('both');
    const go = pickPanel.locator('.sl-request');
    assert.equal(new URL(await go.evaluate(el => el.href)).searchParams.get('pick'), 'oolong.white.mudan');
    await go.click();
    await page.waitForURL('**/contact/**');
    await page.locator('#selected-product:not(.hidden)').waitFor();
    const selection = 'Улун, белый чай (Бай Му Дань)';
    assert.equal(await page.locator('#selected-product-name').innerText(), selection);
    assert.equal(await page.locator('[name=inquiry_topic]').inputValue(), selection);
    assert.equal(await page.locator('[name=intent]').inputValue(), intent);
    assert.equal(await page.locator('[name=message]').inputValue(), '');
    assert.equal(await page.locator('[data-quote-item]').count(),0);
    await page.locator('[name=name]').fill('LOCAL_PICK_QA');
    await page.locator('[name=email]').fill('pick-local@example.invalid');
    await page.locator('[name=message]').fill('QA_PICKER_NOTE');
    if (intent === 'quote') {
      await page.locator('[data-quote-details] summary').click();
      await page.locator('[data-quote-options] button').first().click();
      await page.locator('[data-quote-quantity]').first().fill('QA_PICKER_AMOUNT');
      assert.equal(await page.locator('#selected-product-name').innerText(), selection);
    }
    const beforePicker = posts.length;
    mode = 'success';
    await page.locator('#submit-btn').click();
    await page.locator('#form-success:not(.hidden)').waitFor();
    assert.equal(posts.length,beforePicker + 1);
    const mailBody = posts.at(-1).body;
    for (const value of [selection,label,'QA_PICKER_NOTE']) assert.ok(mailBody.includes(value),value);
    if (intent === 'quote') assert.ok(mailBody.includes('QA_PICKER_AMOUNT'));
    const receiptId = await page.locator('#form-success [data-request-ref]').innerText();
    const event = goals.find(g => g[2] === 'pd_inquiry_success' && g[3].request_ref === receiptId)?.[3];
    assert.deepEqual([event?.tea_codes, event?.tea_count, event?.intent], ['oolong.white.mudan','2',intent]);
    assert.doesNotMatch(JSON.stringify(goals), /LOCAL_PICK_QA|QA_PICKER_|pick-local@/);
  }
  await page.goto('https://puerhdirect.ru/contact/?pick=puer.oolong.red.green.white.gaba.yinzhen.mudan.shoumei&intent=both#inquiry-form');
  await page.locator('#selected-product:not(.hidden)').waitFor();
  assert.match(await page.locator('[name=inquiry_topic]').inputValue(), /Шоу Мэй.*ГАБА/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.locator('[name=message]').fill('Retain this note');
  await page.locator('#clear-product').click();
  assert.equal(await page.locator('[name=inquiry_topic]').inputValue(), '');
  assert.equal(await page.locator('[name=message]').inputValue(), 'Retain this note');
  await page.goto('https://puerhdirect.ru/contact/?pick=white.badvalue&pick=green');
  await page.locator('[data-preferences]:visible').waitFor();
  assert.equal(await page.locator('[name=inquiry_topic]').inputValue(), '');
  checks.push('V3 mixed category + white cultivar: all three intents through actual form and isolated mail, with notes, SKU, receipt analytics, invalid input and clearing');

  const beforeLocal = posts.length;
  await page.goto('http://localhost/contact/');
  await page.locator('[name="name"]').fill('LOCAL TEST');
  await page.locator('[name="contact"]').fill('+7 000 000-00-00');
  await page.locator('#submit-btn').click();
  await page.getByText(/填写校验通过/).waitFor();
  assert.equal(posts.length, beforeLocal);
  checks.push('local preview cannot send external inquiries');
  await page.goto('https://puerhdirect.ru/blog/kak-vybrat-postavshika-puera-v-kitae/');
  assert.ok(await page.locator('.reading-toc').isVisible());
  await page.locator('[data-reading-theme]').click();
  assert.equal(await page.locator('.reading-surface').getAttribute('data-theme'), 'dark');
  await page.locator('[data-reading-size]').click();
  await page.waitForFunction(() => parseFloat(getComputedStyle(document.querySelector('.article-body')).fontSize) >= 21);
  await page.locator('.article-further a').first().click();
  await page.waitForFunction(() => document.querySelector('.reading-surface')?.getAttribute('data-theme') === 'dark');
  await page.locator('[data-reading-theme]').click();
  assert.equal(await page.locator('.reading-surface').getAttribute('data-theme'), 'light');
  await page.setViewportSize({width:390,height:844});
  await page.locator('.article-toc summary').click();
  const tocLinks = await page.locator('.article-toc a').evaluateAll(links => links.map(a => a.hash));
  assert.ok(tocLinks.length > 2);
  for (const hash of tocLinks) assert.ok(await page.evaluate(hash => !!document.getElementById(decodeURIComponent(hash.slice(1))), hash));
  assert.ok(await page.locator('.article-body h2').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize) > 20));
  await page.setViewportSize({width:1440,height:1000});
  checks.push('article light/dark, larger type, preference after client navigation and mobile TOC');
  await page.goto('https://puerhdirect.ru/faq/');
  await page.locator('.faq-list summary').first().click();
  assert.equal(await page.locator('.faq-list details').first().getAttribute('open'), '');
  checks.push('article contents anchors, readable heading styles and FAQ disclosure');
  // The new cross-page paths must retain category and inquiry context.
  for (const route of ['/catalog/', '/catalog/raw-puerh/', '/catalog/ripe-puerh/', '/catalog/teaware/', '/catalog/other-tea/', '/catalog/loose-puerh/']) {
    await page.goto('https://puerhdirect.ru' + route);
    assert.equal(await page.locator('.category-nav [aria-current="page"]').count(), 1);
    assert.equal(await page.locator('.category-nav [aria-current="page"]').getAttribute('href'), route);
  }
  await page.goto('https://puerhdirect.ru/faq/');
  await page.getByRole('link', { name: 'Доставка и документы', exact: true }).click();
  assert.ok(page.url().endsWith('#delivery'));
  await page.locator('#delivery summary').last().click();
  await page.locator('#delivery .faq-answer-link').click();
  await page.waitForURL('**/compliance/');
  await page.locator('.info-action .site-cta').click();
  await page.waitForURL('**/contact/?topic=documents#inquiry-form');
  await page.locator('#selected-product:not(.hidden)').waitFor();
  assert.equal(await page.locator('[name="inquiry_topic"]').inputValue(), 'Документы к заказу');
  assert.equal(await page.locator('#inquiry-form [required]').count(), 1, 'Name plus either phone or email');
  checks.push('category active state and FAQ-to-documents-to-short-inquiry path');
  await page.goto('https://puerhdirect.ru/catalog/loose-puerh/');
  await page.locator('.loose-actions .site-cta').click();
  await page.waitForURL('**/contact/?topic=loose-puerh#inquiry-form');
  await page.locator('#selected-product:not(.hidden)').waitFor();
  assert.equal(await page.locator('[name="inquiry_topic"]').inputValue(), 'Рассыпной пуэр: подбор и цена за кг');
  assert.equal(await page.locator('[name="product_sku"]').inputValue(), '', 'Loose tea request must not pretend to select a catalogue SKU');
  checks.push('loose tea service preserves its inquiry topic without inventing a product');

  // The wholesale entrance must work for buyers whose tea has no catalogue SKU.
  await page.goto('https://puerhdirect.ru/');
  await page.locator('.tea-category-links a[href="/catalog/other-tea/"]').click();
  await page.waitForURL('**/catalog/other-tea/');
  for (const [label, topic, expected] of [
    ['Узнать оптовую цену на чай', 'other-tea', 'Подбор листового китайского чая и оптовая цена'],
    ['Узнать, можно ли заказать тот же чай', 'repeat-order', 'Повторная закупка или замена чая'],
    ['Запросить расчёт для площадки', 'marketplace-tea', 'Фасовка чая для магазина или маркетплейса'],
  ]) {
    await page.getByRole('link', { name: label }).click();
    await page.waitForURL('**/contact/?topic=' + topic + '#inquiry-form');
    await page.locator('#selected-product:not(.hidden)').waitFor();
    assert.equal(await page.locator('[name="inquiry_topic"]').inputValue(), expected);
    assert.equal(await page.locator('[name="product_sku"]').inputValue(), '');
    await page.goBack();
    await page.waitForURL('**/catalog/other-tea/');
  }
  checks.push('Chinese tea wholesale entry preserves leaf, reorder and marketplace inquiry topics');

  // A buyer without a catalogue SKU must keep the selected tea category after navigation.
  for (const tea of commercialTeas) {
    await page.goto('https://puerhdirect.ru/');
    await page.locator('.sl-picker[data-ready="true"]').waitFor({ state:'attached' });
    await page.locator('.sl-tile[href="/catalog/' + tea.slug + '/"]').click();
    await page.locator('.sl-picker .sl-catalog').click();
    await page.waitForURL('**/catalog/' + tea.slug + '/');
    await page.getByRole('link', { name: tea.action, exact: true }).first().click();
    await page.waitForURL('**/contact/?topic=' + tea.topic + '#inquiry-form');
    await page.locator('#selected-product:not(.hidden)').waitFor();
    const topic = await page.locator('[name="inquiry_topic"]').inputValue();
    const expectedTopic = {
      'green-tea': 'Зелёный чай: подбор, оптовая цена и образцы',
      'oolong-tea': 'Улун: подбор, оптовая цена и образцы',
      'red-tea': 'Красный китайский чай: оптовая цена и образцы',
    }[tea.slug];
    assert.equal(topic, expectedTopic, 'Tea category must survive into inquiry');
    assert.equal(await page.locator('[name="product_sku"]').inputValue(), '', 'Category request must not fabricate an SKU');
    for (const name of ['name', 'contact', 'email', 'message']) {
      assert.ok((await page.locator('[name="' + name + '"]').getAttribute('class') || '').includes('ym-disable-keys'), 'Sensitive inquiry field must stay masked: ' + name);
    }
  }
  checks.push('commercial tea pages preserve green, oolong and red inquiry contexts with no SKU or unmasked fields');

  await page.goto('https://puerhdirect.ru/blog/');
  assert.equal(await page.locator('.reading-feature, .reading-card').count(), blogCount);
  const articleUrls = await page.locator('.reading-feature, .reading-card a').evaluateAll(links => links.map(a => a.href));
  for (const url of articleUrls) {
    await page.goto(url);
    assert.equal(await page.locator('meta[property="og:type"]').getAttribute('content'), 'article');
    assert.equal(await page.locator('.article-further a').count(), 2);
    const cta = await page.locator('.article-next .site-cta').getAttribute('href');
    if (new URL(url).pathname === '/blog/kitayskiy-chay-dlya-magazina/') {
      assert.equal(cta, 'https://vk.ru/im/convo/-242419151', 'Supplier introduction opens the verified own VK community');
      await page.locator('.article-body a[href="/contact/?topic=other-tea#inquiry-form"]').click();
      await page.waitForURL('**/contact/?topic=other-tea#inquiry-form');
      await page.locator('#selected-product:not(.hidden)').waitFor();
      assert.equal(await page.locator('[name="inquiry_topic"]').inputValue(), 'Подбор листового китайского чая и оптовая цена');
    } else {
      assert.ok(cta.startsWith('/'), 'Reading continues within the site');
    }
  }
  await page.goto('https://puerhdirect.ru/blog/privatnaya-marka-puera-rukovodstvo/');
  await page.locator('.article-next .site-cta').click();
  await page.waitForURL('**/contact/?topic=private-label#inquiry-form');
  await page.locator('#selected-product:not(.hidden)').waitFor();
  assert.equal(await page.locator('[name="inquiry_topic"]').inputValue(), 'Чай под своим брендом');
  checks.push('all five reading paths, article sharing metadata, related reading and brand inquiry context');
  checks.push('supplier introduction has exact own-community CTA and a working email-inquiry alternative');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('https://puerhdirect.ru/catalog/product/2024-ripe-puerh-brick-black-pearl-xinwen/');
  await page.locator('.product-mobile-action').waitFor({ state: 'visible' });
  await page.locator('#menu-btn').click();
  await page.locator('.product-mobile-action').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.product-mobile-action').isVisible(), false, 'Menu must not compete with the bottom quote bar');
  await page.keyboard.press('Escape');
  await page.locator('.product-mobile-action .site-cta').click();
  await page.waitForURL('**/contact/?product=*#inquiry-form');
  await page.locator('#selected-product:not(.hidden)').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('product'), '2024-ripe-puerh-brick-black-pearl-xinwen');
  assert.equal(await page.locator('#inquiry-form').getAttribute('data-entry'), 'sticky');
  assert.equal(await page.locator('#inquiry-form [required]').count(), 1, 'Name plus either phone or email');
  checks.push('mobile product quote bar preserves selected tea, hides under the menu, and opens the short inquiry');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('https://puerhdirect.ru/catalog/other-tea/');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Политика конфиденциальности' }).click();
  await page.waitForURL('**/privacy/');
  await page.getByRole('link', { name: '← Связаться с нами', exact: true }).click();
  await page.waitForURL('**/contact/#inquiry-form');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Образцы', exact: true }).click();
  await page.waitForURL('**/sample/');
  await page.locator('#sample-search').waitFor({ state: 'visible' });
  checks.push('mobile deep-footer privacy/contact/sample navigation');
  // Theme changes affect text contrast, product discovery and old prop-based CTAs.
  const contrastResults = [];
  for (const [name, route] of [['catalog', '/catalog/'], ['product', productPath], ['contact', '/contact/'], ['sample', '/sample/'], ['blog', '/blog/'], ['article', '/blog/shu-i-shen-puer-raznica/'], ['compliance', '/compliance/'], ['home', '/']]) {
    await page.goto('https://puerhdirect.ru' + route);
    const readings = await page.locator('.action-flame, .action-acid, .site-cta-primary, #submit-btn, .product-card-link, .form-input, .reading-link, .reading-category, .category-nav a, .selection-help a, .buying-steps a').evaluateAll(elements => {
      const rgb = value => (value.match(/[\d.]+/g) || []).map(Number);
      const lum = values => values.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
      return elements.filter(el => el.getClientRects().length).map(el => {
        const color = rgb(getComputedStyle(el).color);
        let parent = el, bg;
        while (parent) {
          bg = rgb(getComputedStyle(parent).backgroundColor);
          if (bg.length === 3 || bg[3] === 1) break;
          parent = parent.parentElement;
        }
        const a = lum(color), b = lum(bg);
        return { text: (el.textContent || el.getAttribute('name') || '').trim().slice(0, 60), contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
      });
    });
    for (const reading of readings) assert.ok(reading.contrast >= 4.5, `${name} contrast: ${JSON.stringify(reading)}`);
    contrastResults.push({ page: name, checked: readings.length, minimum: readings.length ? Math.min(...readings.map(r => r.contrast)) : null });
    if (['blog', 'compliance'].includes(name)) {
      for (const cta of await page.locator('.site-cta').all()) assert.ok((await cta.innerText()).trim(), 'CTA needs visible text');
    }
    if (name === 'product') {
      assert.ok(await page.locator('.product-character').isVisible());
      assert.match(await page.locator('.product-maker').innerText(), /Синьвэнь/);
      const telegram = new URL(await page.locator('.product-direct-chat').getAttribute('href'));
      assert.equal(telegram.pathname, '/sqvivi777');
      assert.match(telegram.searchParams.get('text'), /Чёрный Жемчуг.*2024.*250/);
      assert.ok(telegram.searchParams.get('text').includes(productPath));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    }
    if (['catalog', 'product', 'contact', 'sample'].includes(name)) {
      for (const [size, width, height] of [['mobile', 390, 844], ['desktop', 1440, 1000]]) {
        await page.setViewportSize({ width, height });
        await screenshot(`${name}-${size}-dark.png`, false);
        if (name === 'contact') await screenshot(`contact-${size}-simplified-full.png`);
      }
    }
  }
  checks.push('solid action/input/card text contrast at least 4.5:1');
  checks.push('visible Russian product character, maker and Telegram draft context; prop-based CTA labels');
  for (const route of ['/about/', '/private-label/']) {
    await page.goto('https://puerhdirect.ru' + route);
    for (const [size, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
      await page.setViewportSize({ width, height });
      await screenshot(`${route.replaceAll('/', '')}-${size}-company.png`);
    }
  }
  mode = 'success';
  for (const route of ['contact', 'sample']) {
    await page.goto(`https://puerhdirect.ru/${route}/`);
    if (route === 'sample') await page.locator('.sample-card input').first().check();
    await page.locator('[name="name"]').fill('EMAIL CONTACT TEST');
    await page.locator('#submit-btn').click();
    assert.equal(await page.locator('[name="contact"]').evaluate(input => input.validity.customError), true, 'Missing both contact options must be rejected');
    await page.locator('[name="email"]').fill('email-only@example.invalid');
    assert.equal(await page.locator('[name="contact"]').evaluate(input => input.validity.customError), false, 'Typing email clears prior missing-contact error');
    await page.locator('#submit-btn').click();
    await page.locator('#form-success:not(.hidden)').waitFor();
    assert.ok(posts.at(-1).body.includes('email-only@example.invalid'));
    assert.ok(!posts.at(-1).body.includes('name="Phone"'), 'Blank phone omitted from email-only enquiry');
  }
  checks.push('contact and sample accept email alone, retain phone-only path, and reject missing both');

  await page.goto('https://puerhdirect.ru/sample/');
  const sampleSlugs = await page.locator('.sample-card input').evaluateAll(inputs => inputs.map(input => input.value));
  await page.locator('.sample-card input').nth(0).check();
  await page.locator('.sample-card input').nth(1).check();
  await page.locator('[name="name"]').fill('PRIVATE SAMPLE NAME');
  await page.locator('[name="email"]').fill('private-sample@example.invalid');
  assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem('pdSelectedSamples'))), sampleSlugs.slice(0, 2));
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#count')?.textContent === '2');
  await page.locator('footer a[href="/catalog/"]').click();
  await page.locator('footer a[href="/sample/"]').click();
  await page.waitForFunction(() => document.querySelector('#count')?.textContent === '2');
  await page.goto('https://puerhdirect.ru/sample/?product=' + sampleSlugs[2]);
  await page.waitForFunction(() => document.querySelector('#count')?.textContent === '3');
  await page.evaluate(slugs => sessionStorage.setItem('pdSelectedSamples', JSON.stringify(['invalid-sku', slugs[0], slugs[0], ...slugs])), sampleSlugs.slice(0, 8));
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#count')?.textContent === '5');
  assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem('pdSelectedSamples'))), sampleSlugs.slice(0, 5));
  await page.goto('https://puerhdirect.ru/sample/?product=' + sampleSlugs[7]);
  assert.equal(await page.locator('.sample-card input:checked').count(), 5, 'A sixth URL choice cannot exceed cap or silently discard existing choices');
  await page.locator('[name="name"]').fill('EMAIL CONTACT TEST');
  await page.locator('[name="email"]').fill('email-only@example.invalid');
  await page.locator('#submit-btn').click();
  await page.locator('#form-success:not(.hidden)').waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('pdSelectedSamples')), null, 'Provider-acknowledged success clears saved choices');
  await page.evaluate(() => sessionStorage.setItem('pdSelectedSamples', 'not-json'));
  await page.reload();
  assert.equal(await page.locator('#count').innerText(), '1', 'Malformed storage is ignored; valid product URL still works');
  await page.evaluate(() => sessionStorage.removeItem('pdSelectedSamples'));
  const noStoragePage = await context.newPage();
  await noStoragePage.addInitScript(() => {
    for (const key of ['getItem', 'setItem', 'removeItem']) Storage.prototype[key] = () => { throw new Error('Storage disabled'); };
  });
  await noStoragePage.goto('https://puerhdirect.ru/sample/');
  await noStoragePage.locator('.sample-card input').first().check();
  assert.equal(await noStoragePage.locator('#count').innerText(), '1');
  await noStoragePage.goto('https://puerhdirect.ru/catalog/');
  for (const id of mixedSlugs) await noStoragePage.locator('button[data-quote-sku="' + id + '"]').click();
  await noStoragePage.locator('[data-quote-open]:visible').first().click();
  await noStoragePage.locator('[data-quote-item]').nth(2).waitFor();
  assert.deepEqual(new URL(noStoragePage.url()).searchParams.getAll('item'), mixedSlugs);
  await noStoragePage.close();
  for (const route of ['contact', 'sample']) {
    const source = fs.readFileSync(path.join(dist, route, 'index.html'), 'utf8');
    assert.match(source, /id="form-error"[^]*?<!--email_off--><a href="mailto:info@puerhdirect\.ru" class="underline"(?: data-astro-cid-[a-z0-9]+)?>info@puerhdirect\.ru<\/a><!--\/email_off-->/, 'A failed form must offer direct contact via the role mailbox without putting visitor data in the URL');
    assert.doesNotMatch(source, /web3forms|access_key|name="(?:redirect|subject|from_name)"/i);
    assert.match(source, /<form\b[^>]*action="\/api\/inquiry"[^>]*method="POST"[^>]*enctype="multipart\/form-data"/);
    assert.match(source, /name="botcheck"/);
    assert.match(source, /<textarea\b[^>]*name="message"[^>]*maxlength="2000"/);
    assert.doesNotMatch(source, /<input\b[^>]*type="file"/i);
  }
  const privacy = fs.readFileSync(path.join(dist, 'privacy/index.html'), 'utf8');
  assert.ok(privacy.includes('Cloudflare Pages Functions') && privacy.includes('Cloudflare Email Service'));
  assert.doesNotMatch(privacy, /web3forms/i);
  const noScriptPage = await context.newPage();
  await noScriptPage.route('**/*.js*', route => route.abort());
  const beforeNoScript = posts.length;
  for (const route of ['sample','contact']) {
    await noScriptPage.goto('https://puerhdirect.ru/' + route + '/');
    assert.equal(await noScriptPage.locator('#submit-btn').isDisabled(), true);
    assert.equal(await noScriptPage.locator('form [data-draft-link]').isVisible(), true);
    await noScriptPage.locator('[name=name]').fill('NO_SCRIPT_QA');
    await noScriptPage.locator('[name=email]').fill('no-script@example.invalid');
    await noScriptPage.locator('[name=email]').press('Enter');
    assert.equal(posts.length, beforeNoScript);
  }
  await noScriptPage.close();
  checks.push('Script load failure prevents unvalidated native submissions in both forms; public Telegram remains available');
  checks.push('same-tab sample SKU persistence survives refresh/navigation, merges valid links, caps/deduplicates, excludes personal fields and degrades safely without storage');
  assert.equal(verifiedMails, posts.length);
  checks.push('Actual client payloads through Pages handler with isolated email transport, one recipient and matching body/reference. No email sent.');
  for (const post of posts) {
    const names = [...post.body.matchAll(/name="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(names).size, names.length, 'Form fields cannot repeat');
    assert.ok(!names.some(key => ['access_key', 'subject', 'redirect', 'from_name', 'recipient', 'to', 'from', 'reply_to'].includes(key)));
    assert.match(post.body, /name="elapsedMs"\r?\n\r?\n\d{4,8}\r?\n/);
    assert.ok(names.length > 0 && names.every(name => /^[\x20-\x7E]+$/.test(name)), 'Email field names must be ASCII; Russian customer values remain unchanged');
  }
  checks.push('ASCII email field headings with intact Russian tea names, topics and values');
  assert.deepEqual(errors, []);
  const result = { date: new Date().toISOString(), staticPages: pages.length, localReferences: references, checks, contrastResults, mockedPosts: posts.length, verifiedMails, pageErrors: errors, externalRequestsSent: 0 };
  fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(JSON.stringify({ url: page.url(), pageErrors: errors, message: error.message }));
  await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true });
  throw error;
} finally {
  await browser.close();
}
