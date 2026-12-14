import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import sharp from 'sharp';
import { articleMedia } from '../data/article-media.ts';

// Only build static renditions of reviewed local photos. Sharing, licences and
// full-resolution fallbacks always point to the original editorial assets.
const root = resolve('public/images');
const sizes = { hero: [320, 480, 640, 768, 960, 1280, 1600, 1920], thumb: [88, 96, 144, 176, 192, 288] };
type Role = keyof typeof sizes;
type Variant = { input: string; role: Role; width: number; name: string; url: string };
type Photo = { width: number; height: number; variants: Record<Role, Variant[]> };

async function planPhotos() {
  const originals = new Set(Object.values(articleMedia).flatMap(m => m.second ? [m.src, m.second] : [m.src]));
  const photos = new Map<string, Photo>();
  const variants = new Map<string, Variant>();
  for (const src of originals) {
    const input = resolve('public', '.' + src);
    if (!input.startsWith(root + sep)) throw new Error('Expected a local article photograph: ' + src);
    const bytes = await readFile(input);
    const { width, height } = (await sharp(bytes).metadata()).autoOrient;
    const hash = createHash('sha256').update('reading-v1').update(bytes).digest('hex').slice(0, 20);
    const build = (role: Role, limit: number) => {
      // Do not recompress a native WebP or a small JPEG at its original size.
      // Skip near-duplicate widths such as 768 on an 800 px image.
      const native = role === 'hero' && limit === width && (src.endsWith('.webp') || bytes.length < 128 * 1024);
      const threshold = role === 'thumb' ? limit : limit * (native && bytes.length < 64000 ? .8 : .9);
      const widths = sizes[role].filter(n => n < threshold).concat(limit);
      return widths.map(w => {
        if (native && w === limit) return { input, name: '', role, width: w, url: src };
        const name = `${hash}-${role}-${w}`;
        const item = { input, name, role, width: w, url: `/images/reading/${name}.webp` };
        variants.set(name, item);
        return item;
      });
    };
    photos.set(src, { width, height, variants: {
      hero: build('hero', Math.min(width, height > width ? 1140 : 1920)),
      thumb: build('thumb', Math.min(width, height, 288)),
    } });
  }
  return { photos, variants };
}

// Reuse metadata across all pages in one build. Each file is created by the
// static endpoint, so a removed article cannot leave stale photos in dist.
export const readingPhotos = planPhotos();

export async function renderPhoto({ input, role, width, name }: Variant) {
  const cache = resolve('artifacts/reading-photos');
  const destination = resolve(cache, name + '.webp');
  try {
    return await readFile(destination);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const square = role === 'thumb';
  const data = await sharp(input).rotate()
    .resize({ width, height: square ? width : undefined, fit: 'cover', withoutEnlargement: true })
    .webp({ quality: square ? 80 : 86, effort: 4 }).toBuffer();
  await mkdir(cache, { recursive: true });
  await writeFile(destination, data);
  return data;
}

export function heroAttrs(photos: Map<string, Photo>, src: string, layout: 'single' | 'paired' | 'feature') {
  const { width, height, variants } = photos.get(src)!;
  // Match the reading stylesheet, including the height limit on contained photos.
  const cap = (maxHeight: number) => Math.ceil(maxHeight * width / height);
  const sizes = layout === 'feature'
    ? '(max-width: 639px) calc(100vw - 42px), (max-width: 767px) calc(100vw - 66px), (min-width: 1280px) 547px, calc(45vw - 29px)'
    : layout === 'paired'
      ? '(max-width: 480px) calc(50vw - 22px), (min-width: 1208px) 578px, calc(50vw - 24px)'
      : height > width
        ? '(max-width: 480px) 280px, 380px'
        : `(max-width: 480px) min(calc(100vw - 40px), ${cap(280)}px), (max-width: 850px) min(calc(100vw - 44px), ${cap(570)}px), min(calc(100vw - 48px), ${Math.min(960, cap(570))}px)`;
  return {
    src, width, height, sizes,
    srcset: variants.hero.map(v => `${v.url} ${v.width}w`).join(', '),
  };
}

export function thumbAttrs(photos: Map<string, Photo>, src: string, width: 88 | 96) {
  const { variants: { thumb } } = photos.get(src)!;
  return {
    src: (thumb.find(v => v.width === width) || thumb[0]).url,
    width, height: width, loading: 'lazy' as const, decoding: 'async' as const,
    sizes: `(max-width: ${width === 88 ? 767 : 480}px) 72px, ${width}px`,
    srcset: thumb.map(v => `${v.url} ${v.width}w`).join(', '),
  };
}
