import sanitizeHtml from 'sanitize-html';
import { plainText, safeUrl, normalizeCategories } from './products.mjs';
export { filterPosts, paginatePosts } from './blog-filter.mjs';

export const blogHeroImage = 'https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=2200&q=85';

export function normalizeBlogBanner(acf = {}) {
  return {
    image: safeUrl(acf?.bannerImage?.node?.sourceUrl) || blogHeroImage,
    title: plainText(acf?.bannerTitle) || 'NEWS & INSIGHTS',
    subtitle: plainText(acf?.bannerSubtitle) || 'The Hanchi journal',
    transparentHeader: acf?.transparentHeader ?? true,
  };
}

export function sanitizeArticle(html) {
  return sanitizeHtml(typeof html === 'string' ? html : '', {
    allowedTags: ['p', 'br', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'div', 'span'],
    allowedAttributes: { a: ['href', 'title'], img: ['src', 'alt', 'width', 'height', 'loading'], th: ['scope', 'colspan', 'rowspan'], td: ['colspan', 'rowspan'] },
    allowedSchemes: ['https', 'http', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['https', 'http'] },
    allowProtocolRelative: false,
    transformTags: { img: sanitizeHtml.simpleTransform('img', { loading: 'lazy' }) },
  });
}

export function normalizePost(node) {
  if (!node?.slug || typeof node.slug !== 'string' || /[/?#\\]|^\.{1,2}$/.test(node.slug) || !plainText(node.title)) throw new Error('文章标题或 slug 无效');
  const date = /^\d{4}-\d{2}-\d{2}/.test(node.date || '') ? node.date.slice(0, 10) : '';
  const media = node.featuredImage?.node;
  return {
    databaseId: Number(node.databaseId) || 0,
    slug: node.slug, href: `/blog/${encodeURIComponent(node.slug)}/`, title: plainText(node.title),
    excerpt: plainText(node.excerpt), content: sanitizeArticle(node.content),
    date, dateLabel: date && Number.isFinite(Date.parse(date)) ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(date)) : '',
    author: plainText(node.author?.node?.name),
    categories: normalizeCategories(node.categories, '/category/'),
    banner: normalizeBlogBanner(node.hanchiBlogBanner),
    image: safeUrl(media?.sourceUrl) ? { src: safeUrl(media.sourceUrl), alt: plainText(media.altText) || plainText(node.title) } : null,
    tags: (node.tags?.nodes || []).filter(tag => tag?.slug && tag?.name).map(tag => ({ slug: tag.slug, name: plainText(tag.name) })),
  };
}

export async function fetchPosts(endpoint, fetcher = fetch) {
  const posts = [], cursors = new Set();
  let after = null, withAcf = true;
  do {
    const response = await fetcher(endpoint, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: `query BlogPosts($after: String) {
        posts(first: 100, after: $after, where: { status: PUBLISH, orderby: { field: DATE, order: DESC } }) {
          nodes { databaseId slug title excerpt content date author { node { name } }
            categories(first: 100) { nodes { id slug name uri } }
            featuredImage { node { sourceUrl altText } } tags(first: 100) { nodes { slug name } }
            ${withAcf ? 'hanchiBlogBanner { bannerImage { node { sourceUrl } } bannerTitle bannerSubtitle transparentHeader }' : ''} }
          pageInfo { hasNextPage endCursor }
        }
      }`, variables: { after } }),
    });
    if (!response.ok) throw new Error(`Blog GraphQL 请求失败：HTTP ${response.status}`);
    const result = await response.json();
    // 仅字段组尚未导入时降级，网络和其他查询错误仍终止构建。
    if (withAcf && result.errors?.length && result.errors.every(error => /^Cannot query field "hanchiBlogBanner" on type "Post"\./.test(error.message))) {
      console.warn('Blog Banner ACF 字段组尚未注册，使用默认横幅与透明页头。');
      withAcf = false;
      continue;
    }
    if (result.errors?.length) throw new Error(`Blog GraphQL 查询失败：${result.errors.map(error => error.message).join('；')}`);
    const connection = result.data?.posts;
    if (!Array.isArray(connection?.nodes) || !connection.pageInfo) throw new Error('Blog 文章数据无效');
    posts.push(...connection.nodes.map(normalizePost));
    if (!connection.pageInfo.hasNextPage) break;
    after = connection.pageInfo.endCursor;
    if (!after || cursors.has(after)) throw new Error('Blog 分页游标无效');
    cursors.add(after);
  } while (true);
  if (new Set(posts.map(post => post.slug)).size !== posts.length) throw new Error('Blog 文章 slug 重复');
  return posts;
}

const cache = new Map();
export function getPosts(endpoint) {
  if (!cache.has(endpoint)) cache.set(endpoint, fetchPosts(endpoint));
  return cache.get(endpoint);
}

export function relatedPosts(posts, current, limit = 3) {
  return posts.filter(post => post.slug !== current.slug).map((post, index) => ({ post, index, score: post.tags.filter(tag => current.tags.some(item => item.slug === tag.slug)).length })).sort((a, b) => b.score - a.score || a.index - b.index).slice(0, limit).map(item => item.post);
}
