// Run from the site root after the Astro build. --source checks image generation
// independently without relying on a previous dist directory.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { articleMedia } from '../src/data/article-media.ts';
import { readingPhotos, renderPhoto, heroAttrs, thumbAttrs } from '../src/lib/reading-images.ts';
import { products, getProductImg } from '../src/data/products.ts';

const sourceOnly = process.argv.includes('--source');
const dir = sourceOnly ? 'public' : 'dist';
const { photos, variants } = await readingPhotos;
const lengths = new Map();
const text = file => readFile(file, 'utf8');
for (const [src, photo] of photos) {
  const original = await readFile('public' + src);
  if (!sourceOnly) assert.ok((await readFile('dist' + src)).equals(original), src);
  lengths.set(src, original.length);
  for (const width of [88, 96]) assert.match(thumbAttrs(photos, src, width).src, /-thumb-\d+\.webp$/);
  assert.equal(heroAttrs(photos, src, 'single').src, src);
  assert.ok(photo.variants.hero.every(v => v.width <= photo.width), src);
}
for (const v of variants.values()) {
  const data = sourceOnly ? await renderPhoto(v) : await readFile('dist' + v.url);
  const meta = await sharp(data).metadata();
  assert.equal(meta.format, 'webp', v.url);
  assert.equal(meta.width, v.width, v.url);
  if (v.role === 'thumb') assert.equal(meta.height, meta.width, v.url);
  lengths.set(v.url, data.length);
}
assert.match(await text(dir + '/_redirects'), /^\/contacts\/\s+\/contact\/\s+301\s*$/m);
const entries = Object.entries(articleMedia);
const previewSources = entries.filter(([slug]) => slug !== 'kitayskiy-chay-dlya-magazina').map(([, p]) => p.src);
const unique = urls => [...new Set(urls)];
const sum = numbers => numbers.reduce((s, n) => s + n, 0);
const total = urls => sum(unique(urls).map(url => lengths.get(url)));
const atWidth = (variants, width) => variants.find(v => v.width >= width) || variants.at(-1);
const compare = (before, after) => ({ before, after, savedPct: Math.round((1 - after / before) * 1000) / 10 });
const thumbBytes = w => total(previewSources.map(src => atWidth(photos.get(src).variants.thumb, w).url));
const cards = JSON.parse(await text('src/data/product-image-variants.json'));
const cardBytes = (pixels, legacy) => sum(products.map(p => {
  const { variants } = cards[getProductImg(p)];
  assert.ok(variants.some(v => v.cardOnly && v.width === 384) || variants.at(-1).width <= 384);
  const matches = variants.filter(v => v.width >= 320 && (!legacy || !v.cardOnly));
  return atWidth(matches, pixels).bytes;
}));
const largest = unique(previewSources).sort((a, b) => lengths.get(b) - lengths.get(a))[0];
const hero = photos.get(largest);
const heroWidth = hero.height > hero.width ? 280 : Math.min(350, Math.ceil(280 * hero.width / hero.height));
const summary = {
  scope: sourceOnly ? 'Source variants only' : 'Production build and local source files',
  note: 'Image file bytes, using the smallest candidate at or above the target pixels. Cold-cache estimates, not measured network traffic. All thumbnails counted once per unique URL after a full scroll.',
  articles: entries.length, originals: photos.size, renditions: variants.size, indexThumbnails: previewSources.length,
  index390Dpr2: compare(total(previewSources), thumbBytes(144)),
  indexDesktopDpr1: compare(total(previewSources), thumbBytes(88)),
  largestHero: { original: largest, at390Dpr2: compare(lengths.get(largest), lengths.get(atWidth(hero.variants.hero, heroWidth * 2).url)) },
  catalogue390Dpr2: compare(cardBytes(390 * 2, true), cardBytes(171 * 2, false)),
};
assert.ok(summary.index390Dpr2.savedPct > 0);
assert.ok(summary.catalogue390Dpr2.savedPct > 0);
if (!sourceOnly) {
  const blog = await text('dist/blog/index.html');
  const countThumbs = (html, size) => (html.match(new RegExp('src="/images/reading/[a-f0-9]+-thumb-' + size + '\\.webp"', 'g')) || []).length;
  assert.equal(countThumbs(blog, 88), previewSources.length);
  for (const [slug, media] of entries) {
    const page = await text('dist/blog/' + slug + '/index.html');
    const figure = page.match(/<figure class="article-hero[^"]*">[\s\S]*?<\/figure>/)?.[0];
    assert.ok(figure?.includes('src="' + media.src + '"') && figure.includes('-hero-') && figure.includes('srcset='), slug);
    assert.ok(figure.includes('photo-credit') && figure.includes('<figcaption>'), slug);
    assert.equal(countThumbs(page, 96), 2, slug);
  }
  const catalogue = await text('dist/catalog/index.html');
  assert.match(catalogue, /sizes="auto, [^"]*calc\(50vw - 22px\)/);
  assert.match(catalogue, /-384\.webp 384w/);
  assert.doesNotMatch(await text('dist/sitemap-0.xml'), /\/images\/reading\//);
}
await mkdir('artifacts', { recursive: true });
await writeFile('artifacts/reading-assets' + (sourceOnly ? '-source' : '') + '.json', JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary));
