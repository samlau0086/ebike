import { searchPages } from './search.mjs';
import { getProductCatalog } from './product-catalog.mjs';
import { productCategoryPaths } from './product-categories.mjs';
import { getPosts } from './blog.mjs';
import { plainText, productPath } from './products.mjs';

// 复用实际生成页面的数据与路径，不把后台管理链接或未发布内容加入索引。
export function buildSearchIndex(products, posts, categories, lang = 'en') {
  const entries = searchPages.filter(page => page.lang === lang).map(page => ({ ...page, type: 'page' }));
  for (const product of products) entries.push({
    lang, type: 'product', title: product.name, url: productPath(product.slug, product.lang || 'en'),
    description: (product.tagline || product.description || '').slice(0, 240),
    keywords: [product.sku, product.description, ...(product.catalogParameters || [])].filter(Boolean).join(' '),
    image: product.gallery?.[0]?.src,
  });
  const categoryUrls = new Set(productCategoryPaths(categories, lang).map(route => `${lang === 'en' ? '' : `/${lang}`}/product-category/${route.params.slug}/`));
  for (const category of categories) {
    const url = category.href.split(/[?#]/)[0];
    if (categoryUrls.has(url)) entries.push({ lang, type: 'category', title: category.name, url, description: plainText(category.description).slice(0, 240), keywords: category.name });
  }
  entries.push({ lang, type: 'page', title: lang === 'zh' ? '新闻与洞察（英文）' : 'News & Insights', url: '/blog/', description: lang === 'zh' ? '瀚驰新闻、出行洞察与公司动态。' : 'Hanchi news, mobility insights and company updates.', keywords: 'blog news 新闻 文章' });
  for (const post of posts) entries.push({
    lang, type: 'article', title: post.title, url: post.href, description: post.excerpt.slice(0, 240),
    keywords: [plainText(post.content), ...post.tags.map(tag => tag.name)].join(' '), image: post.image?.src,
  });
  return [...new Map(entries.map(entry => [entry.url, entry])).values()];
}

export async function getSearchIndex(endpoint, lang) {
  const [{ products, categories }, posts] = await Promise.all([getProductCatalog(endpoint, lang), getPosts(endpoint)]);
  return buildSearchIndex(products, posts, categories, lang);
}
