import { existsSync, readFileSync } from 'node:fs';
import { manualPublicCopy, verifyBuiltManualCopy } from './scripts/lib/manual-public-copy.mjs';
import receiverManuals from './src/lib/receiver-manuals.mjs';
import sitemap from '@astrojs/sitemap';
import starlight from '@astrojs/starlight';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { sitemapSerializer } from './scripts/lib/sitemap.mjs';
import { fileURLToPath } from 'node:url';
import existingJapaneseManuals from './src/data/manuals/existing-ja.json' with { type: 'json' };
import { verifyExistingJapaneseManuals } from './scripts/lib/existing-ja-manuals.mjs';
import { satteri } from '@astrojs/markdown-satteri';
import { semanticHeadingPunctuation } from './scripts/lib/manual-semantic-structure.mjs';
import { catalogueManualSidebar } from './scripts/lib/manual-navigation.mjs';
import { cmsArticleImages, finalizeCmsArticleImages } from './scripts/lib/pages-articles.mjs';

verifyExistingJapaneseManuals(existingJapaneseManuals, new URL('./public/', import.meta.url));

const publicationMode = process.env.PUBLICATION_MODE || 'staging';
if (!['staging', 'production'].includes(publicationMode))
  throw new TypeError(`Unknown PUBLICATION_MODE: ${publicationMode}`);
const production = publicationMode === 'production';
const fidelityPreview = process.env.MANUAL_FIDELITY_PREVIEW === '1';
const editorialSidebarPath = new URL('./.superpowers/manual-editorial-sidebar.json', import.meta.url);
const editorialSidebar = fidelityPreview && existsSync(editorialSidebarPath)
  ? [{ label: 'レビュー用マニュアル', items: JSON.parse(readFileSync(editorialSidebarPath, 'utf8')).map(({ label, items }) =>
      items.length === 1 ? { ...items[0], label } : { label, items, collapsed: true }) }]
  : [];
const fidelityPreviewPaths = [
  './src/content/docs/manuals/fidelity-preview/',
  './public/assets/manual-fidelity-preview/',
];
if (
  (fidelityPreview || fidelityPreviewPaths.some((path) => existsSync(new URL(path, import.meta.url)))) &&
  (!fidelityPreview || production || process.env.CI)
) throw new Error('Manual fidelity previews require explicit local staging and cannot be deployed');

// Local fidelity previews use production URL and asset semantics, while the
// local-only guard above keeps all candidate routes out of deployable builds.
const productionUrls = production || fidelityPreview;
const ownerDrawings = process.env.DRAWING_OWNER_PREVIEW === '1';
if (ownerDrawings && (production || process.env.CI)) throw new Error('Owner drawing preview is local-only');
const buildOutput = new URL(
  fidelityPreview ? './.superpowers/manual-fidelity-build/' :
    ownerDrawings ? './.superpowers/drawing-publication-build/' : './dist/',
  import.meta.url,
);

export default defineConfig({
  outDir: fileURLToPath(buildOutput),
  markdown: {
    processor: satteri({ hastPlugins: [semanticHeadingPunctuation(existingJapaneseManuals.manuals), cmsArticleImages(productionUrls ? '/' : '/happinesea-site'), manualPublicCopy()] }),
  },
  site: productionUrls ? 'https://happinesea.com' : 'https://happinesea.github.io',
  base: productionUrls ? '/' : '/happinesea-site',
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    {name:'manual-public-copy',hooks:{'astro:build:done': async ({dir})=>verifyBuiltManualCopy(fileURLToPath(dir), { fidelityPreview })}},
    {name:'cms-article-assets',hooks:{'astro:build:done': async ({dir})=>finalizeCmsArticleImages(fileURLToPath(dir))}},
    sitemap({
      // Aliases are finalized after Astro; the post-build gate verifies canonical targets.
      serialize: sitemapSerializer(
        fileURLToPath(buildOutput),
        productionUrls ? 'https://happinesea.com/' : 'https://happinesea.github.io/happinesea-site/',
      ),
    }),
    starlight({
      title: 'happinesea hobby マニュアル',
      disable404Route: true,
      locales: {
        root: { label: '日本語', lang: 'ja' },
      },
      sidebar: [...editorialSidebar, ...catalogueManualSidebar({
        generated: receiverManuals.manuals,
        existing: existingJapaneseManuals.manuals,
        includePreview: !production,
        legacy: [
          {
            label: 'RC4GS V2',
            items: [
              { label: 'はじめに・目次', slug: 'manuals/rc4gs-v2' },
              { label: '第1章 送信機と受信機', slug: 'manuals/rc4gs-v2/chapter-01' },
              { label: '第2章 機能', slug: 'manuals/rc4gs-v2/chapter-02' },
            ],
          },
          {
            label: 'RC8X',
            items: [
              { label: 'はじめに・目次', slug: 'manuals/rc8x' },
              {
                label: '第1章 リモートコントロールシステム',
                slug: 'manuals/rc8x/chapter-01',
              },
              { label: '第2章 基本機能', slug: 'manuals/rc8x/chapter-02' },
              { label: 'サポート・ご購入のお礼', slug: 'manuals/rc8x/back-matter' },
            ],
          },
          {
            label: 'RC8P',
            collapsed: true,
            items: [
              { label: 'はじめに・目次', slug: 'manuals/rc8p' },
              { label: '第1章 送信機とR8FG受信機', slug: 'manuals/rc8p/chapter-01' },
              { label: '第2章 基本機能', slug: 'manuals/rc8p/chapter-02' },
              { label: '第3章 ファームウェア更新', slug: 'manuals/rc8p/chapter-03' },
              { label: '第4章 カスタムスイッチ音声', slug: 'manuals/rc8p/chapter-04' },
              { label: 'サポート・ご購入のお礼', slug: 'manuals/rc8p/back-matter' },
            ],
          },
        ],
      })],
      customCss: ['./src/styles/global.css', './src/styles/starlight.css'],
      components: {
        Head: './src/components/manuals/Head.astro',
        SiteTitle: './src/components/manuals/SiteTitle.astro',
        PageTitle: './src/components/manuals/PageTitle.astro',
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
