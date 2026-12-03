import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';
import { getHomeArticles } from '../../../../lib/home-articles';
import { homeImage } from '../../../../lib/home-images';

export const getStaticPaths = (async () => {
  const { latestSlides, news, rcArticles } = await getHomeArticles();
  const sources = new Set(
    [...latestSlides, ...news, ...rcArticles].map(({ data }) => data.hero?.src),
  );
  const routes = new Map<
    string,
    {
      params: { key: string; width: string };
      props: { path: string; width: number };
    }
  >();
  for (const src of sources) {
    const image = src && (await homeImage(src));
    if (!image) continue;
    for (const width of image.widths) {
      routes.set(image.key + '/' + width, {
        params: { key: image.key, width: String(width) },
        props: { path: image.path, width },
      });
    }
  }
  return [...routes.values()];
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const bytes = await sharp(props.path)
    .autoOrient()
    .resize({ width: props.width, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': 'image/webp' },
  });
};
