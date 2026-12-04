import { plainText, safeUrl } from './products.mjs';
import { createCachedLoader } from './cached-loader.mjs';

export async function fetchCategoryContent(endpoint, fetcher = fetch, warn = console.warn) {
  let withAcf = true;
  let after = null;
  const seen = new Set();
  const categories = new Map();
  while (true) {
    const query = `query CategoryContent($after: String) { productCategories(first: 100, after: $after) { nodes { id description ${withAcf ? 'hanchiCategoryCatalog { bannerImage { node { sourceUrl } } introTitle introDescription }' : ''} } pageInfo { hasNextPage endCursor } } }`;
    const response = await fetcher(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables: { after } }), signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`产品分类 GraphQL 请求失败：HTTP ${response.status}`);
    const result = await response.json();
    if (result.errors?.length) {
      if (withAcf && result.errors.every(error => /^Cannot query field "hanchiCategoryCatalog" on type "ProductCategory"\./.test(error.message))) {
        withAcf = false;
        warn('产品分类 ACF 字段组尚未注册：使用默认内容，请导入 docs/acf-product-category.json。');
        continue;
      }
      throw new Error(`产品分类 GraphQL 查询失败：${result.errors.map(error => error.message).join('；')}`);
    }
    const connection = result.data?.productCategories;
    if (!Array.isArray(connection?.nodes) || !connection.pageInfo) throw new Error('产品分类 GraphQL 数据格式无效');
    for (const node of connection.nodes) {
      if (!node.id || categories.has(node.id)) throw new Error('产品分类 ID 无效或重复');
      const acf = node.hanchiCategoryCatalog || {};
      categories.set(node.id, { description: plainText(node.description), bannerImage: safeUrl(acf.bannerImage?.node?.sourceUrl), introTitle: plainText(acf.introTitle), introDescription: plainText(acf.introDescription) });
    }
    if (!connection.pageInfo.hasNextPage) break;
    after = connection.pageInfo.endCursor;
    if (!after || seen.has(after)) throw new Error('产品分类分页游标无效');
    seen.add(after);
  }
  return categories;
}

export const getCategoryContent = createCachedLoader(endpoint => fetchCategoryContent(endpoint));
