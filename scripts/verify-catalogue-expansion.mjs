import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { products } from '../src/data/products.ts';

const root = path.resolve(import.meta.dirname, '..');
const fixture = JSON.parse(fs.readFileSync(path.join(root, 'scripts/fixtures/catalogue-20261207.json'), 'utf8'));
const specs = JSON.parse(fs.readFileSync(path.join(root, 'src/data/catalog-specs.json'), 'utf8')).items;
const galleries = JSON.parse(fs.readFileSync(path.join(root, 'src/data/product-gallery.json'), 'utf8'));
const alts = JSON.parse(fs.readFileSync(path.join(root, 'src/data/product-detail-alts.json'), 'utf8'));
const bySlug = new Map(products.map(product => [product.slug, product]));
const specsBySlug = new Map(specs.map(spec => [spec.slug, spec]));
const legacySlugs = new Set(fixture.baselineProducts.map(product => product.slug));
const newSlugs = new Set(fixture.approvedProducts.map(product => product.slug));
const longzhu = '2017-raw-puerh-tuocha-bulanglongzhu';
assert.equal(fixture.baselineProducts.length, 42, 'Retain the captured original catalogue, not a smaller replacement baseline');
assert.equal(fixture.approvedProducts.length, 7, 'Exactly the approved seven-product addition');
const extra = JSON.parse(fs.readFileSync(path.join(root,'scripts/fixtures/catalogue-20261214.json'),'utf8'));
assert.equal(products.length, legacySlugs.size + newSlugs.size + 1);
assert.deepEqual(bySlug.get(extra.newProduct.slug),extra.newProduct);
assert.deepEqual(specsBySlug.get(extra.newProduct.slug),extra.specification);
assert.equal(extra.specification.grams,200);
assert.equal(extra.specification.cartonUnits,null);
assert.equal(extra.reviewedImages.length,4);
for (const item of extra.reviewedImages) {
  assert.ok(bySlug.has(item.slug) && galleries[item.slug].includes(item.path));
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'public',item.path))).digest('hex'),item.sha256);
  assert.ok(alts[item.path]?.trim());
}
assert.equal(bySlug.size, products.length, 'Unique product identities');
assert.equal(specs.length, products.length, 'Every product has one specification record');
assert.equal(specsBySlug.size, products.length, 'No duplicate specifications');
for (const original of fixture.baselineProducts) assert.deepEqual(bySlug.get(original.slug), original, `Keep original product identity and URL: ${original.slug}`);
for (const original of fixture.baselineSpecs) assert.deepEqual(specsBySlug.get(original.slug), original, `Keep original catalogue measures and provenance: ${original.slug}`);
for (const approved of fixture.approvedProducts) assert.deepEqual(bySlug.get(approved.slug), approved, `Approved product identity: ${approved.slug}`);
for (const approved of fixture.approvedSpecs) assert.deepEqual(specsBySlug.get(approved.slug), approved, `Approved source measures, options and unknowns: ${approved.slug}`);
assert.equal(bySlug.get(longzhu).unitWeightUnconfirmed, true, 'Legacy package-weight uncertainty stays explicit');
assert.deepEqual([specsBySlug.get(longzhu).grams, specsBySlug.get(longzhu).cartonUnits], [500, 20]);
const gaba = products.filter(product => product.type === 'gaba');
assert.equal(gaba.length, 6);
assert.equal(gaba.filter(product => product.shape === 'loose').length, 5);
assert.equal(gaba.filter(product => product.shape === 'extract').length, 1);
for (const product of gaba) {
  assert.equal(product.year, undefined, 'Do not fabricate a GABA production year');
  assert.equal(product.origin, undefined, 'Do not infer origin from series names');
  assert.equal(specsBySlug.get(product.slug).grams, null, 'An offered pack choice is not a fixed unit weight');
  assert.equal(specsBySlug.get(product.slug).cartonUnits, null, 'Unknown carton quantity stays unknown');
}
const purple = bySlug.get('2006-ripe-puerh-brick-puerzicha');
assert.equal(purple.type, 'ripe');
assert.equal(purple.shape, 'brick');
assert.equal(purple.year, 2006);
assert.equal(specsBySlug.get(purple.slug).grams, 250);
assert.equal(specsBySlug.get(purple.slug).cartonUnits, 96);
assert.equal(fixture.installedImages.length, 22);
for (const image of fixture.installedImages) {
  const filename = path.join(root, 'public', image.path);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex'), image.sha256, `Keep source image bytes: ${image.path}`);
  assert.ok(alts[image.path]?.trim(), `Actually reviewed image ALT: ${image.path}`);
}
for (const excluded of fixture.excludedImages) {
  assert.equal(fs.existsSync(path.join(root, 'public', excluded)), false, 'Unverified health-claim label is not published');
  assert.equal(Object.values(galleries).flat().includes(excluded), false);
}

let checkedRenderedProducts = 0;
if (!process.argv.includes('--source-only')) {
  const dist = path.join(root, 'dist');
  const readHtml = pathname => fs.readFileSync(path.join(dist, pathname, 'index.html'), 'utf8');
  const structured = html => [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([^]*?)<\/script>/g)].map(match => JSON.parse(match[1]));
  for (const product of products) {
    const html = readHtml(`catalog/product/${product.slug}`);
    const data = structured(html);
    const productData = data.filter(item => item['@type'] === 'Product');
    assert.equal(productData.length, 1, `One Product entity: ${product.slug}`);
    const schema = productData[0];
    const spec = specsBySlug.get(product.slug);
    assert.equal(schema.url, `https://puerhdirect.ru/catalog/product/${product.slug}/`);
    for (const key of ['offers', 'review', 'aggregateRating', 'availability']) assert.equal(schema[key], undefined, `No invented ${key}: ${product.slug}`);
    const hasKnownUnitWeight = spec.grams !== null && !product.unitWeightUnconfirmed;
    assert.equal(Object.hasOwn(schema, 'weight'), hasKnownUnitWeight, `Only confirmed unit weight in schema: ${product.slug}`);
    if (hasKnownUnitWeight) assert.deepEqual([schema.weight.value, schema.weight.unitCode], [spec.grams, 'GRM']);
    const yearProperty = schema.additionalProperty.filter(property => property.name === 'Год выпуска');
    assert.equal(yearProperty.length, product.year === undefined ? 0 : 1);
    assert.ok(html.includes('Фиксированного минимального заказа нет'), product.slug);
    assert.ok(html.includes(`product=${product.slug}`), 'Existing inquiry receives exact product context');
    if (product.type === 'gaba') {
      assert.equal(schema.category, 'ГАБА');
      assert.equal(schema.manufacturer, undefined);
      assert.equal(/(?:undefined|null|NaN)/.test(schema.name + schema.description), false);
      const breadcrumbs = data.find(item => item['@type'] === 'BreadcrumbList');
      assert.deepEqual(breadcrumbs.itemListElement.map(item => item.item), ['https://puerhdirect.ru/','https://puerhdirect.ru/catalog/','https://puerhdirect.ru/catalog/other-tea/','https://puerhdirect.ru/catalog/gaba-tea/',schema.url]);
      assert.ok(html.includes('Узнать цену образца'));
      assert.equal(html.includes(`/sample/?product=${product.slug}`), true, 'GABA product passes its own SKU into paid sample selection');
    }
    for (const image of galleries[product.slug]) assert.ok(schema.image.includes(`https://puerhdirect.ru${image}`), `Gallery reflected in Product image: ${product.slug}`);
    checkedRenderedProducts++;
  }
  const catalog = readHtml('catalog');
  const mainList = structured(catalog).find(item => item['@type'] === 'ItemList');
  assert.equal(mainList.numberOfItems, products.length);
  assert.equal((catalog.match(/data-kind="gaba"/g) || []).length, gaba.length);
  const category = readHtml('catalog/gaba-tea');
  const categoryList = structured(category).find(item => item['@type'] === 'ItemList');
  assert.equal(categoryList.numberOfItems, gaba.length);
  assert.deepEqual(new Set(categoryList.itemListElement.map(item => item.url)), new Set(gaba.map(product => `https://puerhdirect.ru/catalog/product/${product.slug}/`)));
  const sample = readHtml('sample');
  const sampleSlugs = [...sample.matchAll(/<input[^>]*name="sample_\d+"[^>]*value="([^"]+)"/g)].map(match => match[1]);
  const puerh = products.filter(product => product.type === 'raw' || product.type === 'ripe');
  assert.deepEqual(new Set(sampleSlugs), new Set(products.map(product => product.slug)), 'Paid-sample selector includes all products, subject to confirmation');
}
const result = {atUTC:new Date().toISOString(),status:'PASS',baselinePreserved:legacySlugs.size,added:newSlugs.size,supplierEdition:1,refreshed:3,total:products.length,gaba:gaba.length,knownSpecWeights:specs.filter(spec=>spec.grams!==null).length,knownSchemaUnitWeights:products.filter(product=>specsBySlug.get(product.slug).grams!==null&&!product.unitWeightUnconfirmed).length,originalImages:fixture.installedImages.length,excludedLabelImages:fixture.excludedImages.length,checkedRenderedProducts,sourceOnly:process.argv.includes('--source-only')};
console.log(JSON.stringify(result,null,2));
const outIndex = process.argv.indexOf('--out');
if (outIndex !== -1) {
  const output = path.resolve(process.argv[outIndex + 1]);
  fs.mkdirSync(path.dirname(output), {recursive:true});
  fs.writeFileSync(output, JSON.stringify(result,null,2)+'\n');
}
