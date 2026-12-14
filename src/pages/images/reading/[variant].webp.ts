import type { APIRoute } from 'astro';
import { readingPhotos, renderPhoto } from '../../../lib/reading-images';

export async function getStaticPaths() {
  return Array.from((await readingPhotos).variants.keys(), variant => ({ params: { variant } }));
}

export const GET: APIRoute = async ({ params }) => {
  const photo = (await readingPhotos).variants.get(params.variant || '');
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await renderPhoto(photo)), { headers: { 'Content-Type': 'image/webp' } });
};
