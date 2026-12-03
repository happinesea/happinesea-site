import { getCollection } from 'astro:content';
import { publishedCmsArticles } from '../../scripts/lib/pages-articles.mjs';

export async function getHomeArticles() {
  const insights = [
    ...(await getCollection('insights')).filter(
      ({ data }) => data.content_status === 'published',
    ),
    ...(await getCollection('wordpressInsights')),
    ...publishedCmsArticles(await getCollection('cmsArticles')),
  ].sort(
    (a, b) => b.data.published_at.valueOf() - a.data.published_at.valueOf(),
  );
  const latestSlides = insights.slice(0, 5);
  const news = insights
    .filter(({ data }) => data.topic !== 'RC技術')
    .slice(0, 3);
  const rcArticles = insights
    .filter(({ data }) => data.topic === 'RC技術')
    .slice(0, 3);
  return { latestSlides, news, rcArticles };
}
