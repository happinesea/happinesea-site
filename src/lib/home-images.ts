import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import sharp from 'sharp';

const publicDir = resolve('public');
const variantWidths = [480, 800, 1200];
const images = new Map<string, ReturnType<typeof inspectImage>>();

async function inspectImage(src: string) {
  const path = resolve(publicDir, '.' + decodeURIComponent(src));
  const location = relative(publicDir, path);
  if (
    location === '..' ||
    location.startsWith('..' + sep) ||
    isAbsolute(location)
  )
    throw new Error(`Home image is outside public: ${src}`);
  const bytes = await readFile(path);
  const metadata = await sharp(bytes).metadata();
  const { width, height } = metadata.autoOrient;
  const widths =
    width > variantWidths[0] && (metadata.pages ?? 1) === 1
      ? [...new Set(variantWidths.map((limit) => Math.min(width, limit)))]
      : [];
  const key = createHash('sha256').update(bytes).digest('hex').slice(0, 20);
  return { key, path, width, height, widths };
}

export function homeImage(src: string) {
  if (!/^\/(?!\/).+\.(avif|jpe?g|png|webp)$/i.test(src)) return undefined;
  if (import.meta.env.DEV) return inspectImage(src);
  const cached = images.get(src);
  if (cached) return cached;
  const image = inspectImage(src);
  images.set(src, image);
  return image;
}

export function homeImagePath(key: string, width: number) {
  return `/assets/home-preview/${key}/${width}.webp`;
}
