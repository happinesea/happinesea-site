import { execFileSync } from 'node:child_process';
import { appendFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { isScalar, parseDocument } from 'yaml';
import { cmsArticleSchema } from './lib/pages-articles.mjs';

const articles = 'src/content/articles';

export async function publishScheduledCmsArticles(cwd, now = new Date()) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
  if (
    git('branch', '--show-current').trim() !== 'main' ||
    git('status', '--porcelain')
  )
    throw new Error('Scheduled publication requires a clean main checkout');

  const publicationTime = new Date(Math.floor(now.valueOf() / 1000) * 1000);
  const stamp = publicationTime.toISOString();
  const changes = new Map();

  for (const entry of await readdir(join(cwd, articles), {
    withFileTypes: true,
  })) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const file = `${articles}/${entry.name}`;
    const source = await readFile(join(cwd, file), 'utf8');
    const frontmatter = source.match(
      /^(---(\r?\n))([\s\S]*?)(\r?\n---(?=\r?\n|$))/,
    );
    if (!frontmatter) throw new Error(`Missing article frontmatter: ${file}`);
    const [, opening, newline, yaml] = frontmatter;
    const document = parseDocument(yaml);
    if (document.errors.length) throw new Error(`Invalid YAML: ${file}`);
    const original = document.toJS();
    const data = cmsArticleSchema.parse(original);
    if (data.slug + '.md' !== entry.name)
      throw new Error(`CMS slug mismatch: ${file}`);
    if (
      data.content_status !== 'published' ||
      data.published_at != null ||
      data.publish_at > publicationTime
    )
      continue;

    const node = document.get('published_at', true);
    let updated;
    if (node === undefined) {
      if (document.contents?.flow)
        throw new Error(`Expected block-style article frontmatter: ${file}`);
      updated = `${yaml}${newline}published_at: ${stamp}`;
    } else {
      if (!isScalar(node) || !node.range)
        throw new Error(`Invalid published_at: ${file}`);
      const [start, end] = node.range;
      updated =
        yaml.slice(0, start) +
        (start === end ? ' ' : '') +
        stamp +
        yaml.slice(end);
    }
    const check = parseDocument(updated);
    if (check.errors.length) throw new Error(`Invalid updated YAML: ${file}`);
    const replacement = check.toJS();
    const candidate = cmsArticleSchema.parse(replacement);
    delete original.published_at;
    delete replacement.published_at;
    if (!isDeepStrictEqual(original, replacement))
      throw new Error(
        `Scheduled publication would modify other metadata: ${file}`,
      );
    if (candidate.published_at?.toISOString() !== stamp)
      throw new Error(`Failed to set published_at: ${file}`);
    changes.set(
      file,
      opening + updated + source.slice(opening.length + yaml.length),
    );
  }

  if (!changes.size) return 0;
  for (const [file, source] of changes)
    await writeFile(join(cwd, file), source);
  const files = git('diff', '--name-only', '-z', 'HEAD')
    .split('\0')
    .filter(Boolean);
  if (files.length !== changes.size || files.some((file) => !changes.has(file)))
    throw new Error('Scheduled publication changed unexpected files');
  git('add', '--', ...changes.keys());
  git('commit', '-m', 'Publish scheduled CMS articles');
  return changes.size;
}

if (import.meta.main) {
  const count = await publishScheduledCmsArticles(process.cwd());
  console.log(`Scheduled CMS articles published: ${count}`);
  if (process.env.GITHUB_OUTPUT)
    await appendFile(process.env.GITHUB_OUTPUT, `published=${count > 0}\n`);
}
