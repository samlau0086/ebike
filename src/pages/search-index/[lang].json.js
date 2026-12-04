import { getSearchIndex } from '../../data/search-index.mjs';

export function getStaticPaths() {
  return ['en', 'zh', 'hi', 'pt'].map(lang => ({ params: { lang } }));
}

export async function GET({ params }) {
  const pages = await getSearchIndex(import.meta.env.WORDPRESS_GRAPHQL_URL || 'https://ebike.local/graphql', params.lang);
  return new Response(JSON.stringify(pages), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
