import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import {
  articleOnlyChanges,
  isArticlePush,
} from '../../scripts/publication-deployment.mjs';
import {
  cmsArticleSchema,
  publishedCmsArticles,
} from '../../scripts/lib/pages-articles.mjs';
import { publishScheduledCmsArticles } from '../../scripts/publish-cms-articles.mjs';

const now = new Date('2026-12-02T09:07:13.987Z');
const past = '2026-12-02T18:00:00+09:00';
const future = '2026-12-03T18:00:00+09:00';
const metadata = (slug, status, desired, actual = '') =>
  [
    '---',
    'content_origin: pages-cms',
    `slug: ${slug}`,
    'title: Article',
    'topic: RC技術',
    'hero:',
    '  src: /images/articles/mvgp8zk7-l666b1so.jpeg',
    '  alt: Illustration',
    `content_status: ${status}`,
    `publish_at: ${desired}`,
    ...(actual ? [actual] : []),
    '---',
    '',
    'Article body.',
    '',
  ].join('\n');

test('only stamped published CMS articles are exposed', () => {
  const entry = (slug, status, desired, actual) => ({
    id: slug,
    data: cmsArticleSchema.parse(
      parse(metadata(slug, status, desired, actual).split('---')[1]),
    ),
  });
  const stamped = entry(
    'stamped',
    'published',
    future,
    'published_at: 2026-12-01T00:00:00Z',
  );
  const waiting = entry('due', 'published', past);
  assert.equal(waiting.data.updated_at, undefined);
  assert.deepEqual(
    publishedCmsArticles([
      entry('draft', 'draft', future),
      entry('waiting', 'published', future),
      waiting,
      stamped,
    ]).map(({ id }) => id),
    ['stamped'],
  );
  assert.throws(
    () => entry('bad', 'published', '2026-12-02T18:00:00'),
    /publish_at/,
  );
});

test('scheduled publisher commits only due articles once and no-ops on retry', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'happinesea-cms-scheduler-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'core.autocrlf', 'false');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  const dir = join(cwd, 'src/content/articles');
  await mkdir(dir, { recursive: true });
  const due = metadata('due', 'published', past);
  const nullable = metadata(
    'nullable',
    'published',
    past,
    'published_at: null # system',
  );
  const stamped = metadata(
    'stamped',
    'published',
    future,
    'published_at: 2026-12-01T00:00:00Z',
  );
  const draft = metadata('draft', 'draft', past);
  const waiting = metadata('waiting', 'published', future);
  for (const [slug, source] of Object.entries({
    due,
    nullable,
    stamped,
    draft,
    waiting,
  })) {
    await writeFile(join(dir, slug + '.md'), source);
  }
  git('add', '.');
  git('commit', '-qm', 'Fixture');
  assert.equal(await publishScheduledCmsArticles(cwd, now), 2);
  const value = '2026-12-02T09:07:13.000Z';
  assert.equal(
    await readFile(join(dir, 'due.md'), 'utf8'),
    due.replace('\n---\n', `\npublished_at: ${value}\n---\n`),
  );
  assert.equal(
    await readFile(join(dir, 'nullable.md'), 'utf8'),
    nullable.replace('null # system', value + ' # system'),
  );
  for (const [slug, source] of Object.entries({ stamped, draft, waiting })) {
    assert.equal(await readFile(join(dir, slug + '.md'), 'utf8'), source);
  }
  const files = git('diff', '--name-only', 'HEAD^', 'HEAD').split('\n');
  assert.deepEqual(files, [
    'src/content/articles/due.md',
    'src/content/articles/nullable.md',
  ]);
  assert.equal(
    isArticlePush('push', 'refs/heads/main', articleOnlyChanges(files)),
    true,
  );
  const head = git('rev-parse', 'HEAD');
  assert.equal(
    await publishScheduledCmsArticles(cwd, new Date(now.getTime() + 1000)),
    0,
  );
  assert.equal(git('rev-parse', 'HEAD'), head);
  assert.equal(git('status', '--porcelain'), '');

  const alias = metadata(
    'alias',
    'published',
    past,
    'published_at: &stamp null\nextra: *stamp',
  );
  await writeFile(join(dir, 'alias.md'), alias);
  git('add', 'src/content/articles/alias.md');
  git('commit', '-qm', 'Add aliased fixture');
  const beforeRejected = git('rev-parse', 'HEAD');
  await assert.rejects(
    publishScheduledCmsArticles(cwd, now),
    /modify other metadata/,
  );
  assert.equal(git('rev-parse', 'HEAD'), beforeRejected);
  assert.equal(git('status', '--porcelain'), '');
});

test('CMS merge settings keep the system timestamp outside editable fields', async () => {
  const config = parse(await readFile('.pages.yml', 'utf8'));
  const collection = config.content.find(({ name }) => name === 'articles');
  assert.equal(config.settings.content.merge, true);
  const fields = collection.fields.map(({ name }) => name);
  assert.ok(fields.includes('publish_at'));
  assert.ok(!fields.includes('published_at'));
  const source = { published_at: '2026-12-01T00:00:00Z' };
  const guiSave = Object.fromEntries(
    Object.entries({ publish_at: future, published_at: null }).filter(([key]) =>
      fields.includes(key),
    ),
  );
  assert.deepEqual(
    { ...source, ...guiSave },
    { ...source, publish_at: future },
  );
});

test('scheduler uses a main push that can trigger the existing deploy workflow', async () => {
  const scheduler = parse(
    await readFile('.github/workflows/publish-cms-articles.yml', 'utf8'),
  );
  const deploy = parse(await readFile('.github/workflows/deploy.yml', 'utf8'));
  assert.deepEqual(scheduler.on.schedule, [
    { cron: '7,17,27,37,47,57 * * * *' },
  ]);
  assert.ok(Object.hasOwn(scheduler.on, 'workflow_dispatch'));
  assert.deepEqual(scheduler.permissions, { contents: 'read' });
  assert.equal(scheduler.concurrency['cancel-in-progress'], false);
  const job = scheduler.jobs.publish;
  assert.equal(
    job.if,
    "github.ref == 'refs/heads/main' && github.event_name == 'schedule'",
  );
  const preflight = scheduler.jobs.preflight;
  assert.equal(
    preflight.if,
    "github.ref == 'refs/heads/main' && github.event_name == 'workflow_dispatch'",
  );
  assert.equal(preflight.steps.length, 1);
  const [check] = preflight.steps;
  assert.equal(check.env.GH_TOKEN, '${{ secrets.CMS_PUBLICATION_PUSH_TOKEN }}');
  assert.match(check.run, /test -n "\$GH_TOKEN"/);
  assert.match(check.run, /gh api repos\/happinesea\/happinesea-site/);
  assert.match(check.run, /\.permissions\.push/);
  assert.match(check.run, /has\("allow_merge_commit"\)/);
  assert.doesNotMatch(check.run, /git |checkout|publish-cms-articles|--method/);
  assert.equal(job.steps[0].with.ref, 'main');
  assert.equal(job.steps[0].with['persist-credentials'], false);
  const push = job.steps.at(-1);
  assert.equal(push.if, "steps.schedule.outputs.published == 'true'");
  assert.equal(push.env.GH_TOKEN, '${{ secrets.CMS_PUBLICATION_PUSH_TOKEN }}');
  assert.match(push.run, /push origin HEAD:refs\/heads\/main/);
  assert.deepEqual(deploy.on.push.branches, ['main']);
  assert.ok(job.steps.every((step) => !step.uses?.includes('deploy-pages')));
});
