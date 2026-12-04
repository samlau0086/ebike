import { createCachedLoader } from './cached-loader.mjs';
import { getAllProducts, productPath, relatedProducts } from './products.mjs';

const query = `query PrimaryMenu($after: String) {
  menu(id: "PRIMARY", idType: LOCATION) {
    menuItems(first: 100, after: $after) {
      nodes { id parentId label url target connectedNode { node { ... on Product { image { sourceUrl } } ... on ProductCategory { id } } } }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

const translations = {
  '/': ['首页', 'मुखपृष्ठ', 'Início'],
  '/products/': ['产品', 'उत्पाद', 'Produtos'],
  '/oem-odm/': ['定制能力', 'OEM और ODM', 'OEM e ODM'],
  '/about/': ['关于我们', 'हमारे बारे में', 'Sobre nós'],
  '/contact/': ['联系', 'संपर्क', 'Contacto'],
};
const zhRoutes = new Set(Object.keys(translations));

function productImageUrl(node, endpoint) {
  const value = node.connectedNode?.node?.image?.sourceUrl;
  if (typeof value !== 'string' || !value.trim()) return undefined;
  try {
    const url = new URL(value, endpoint);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function mapMenuUrl(value, endpoint, lang = 'en') {
  const backend = new URL(endpoint);
  const url = new URL(value, backend);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error(`不支持的菜单链接协议：${url.protocol}`);
  if (url.origin !== backend.origin) return url.href;
  const path = url.pathname === '/' ? '/' : `${url.pathname.replace(/\/+$/, '')}/`;
  const localized = ['zh', 'hi', 'pt'].includes(lang) && (zhRoutes.has(path) || /^\/product-category\/.+\/$/.test(path)) ? `/${lang}${path}` : path;
  return `${localized}${url.search}${url.hash}`;
}

export function buildMenuTree(nodes, endpoint, lang = 'en') {
  const items = new Map();
  for (const node of nodes) {
    if (!node.id || !node.label || !node.url || items.has(node.id)) throw new Error('Primary Menu 包含无效或重复的菜单项');
    const href = mapMenuUrl(node.url, endpoint, lang);
    const englishPath = mapMenuUrl(node.url, endpoint);
    const index = { zh: 0, hi: 1, pt: 2 }[lang];
    items.set(node.id, { ...node, href, imageUrl: productImageUrl(node, endpoint), label: index === undefined ? node.label : translations[englishPath]?.[index] || node.label, children: [] });
  }
  const roots = [];
  for (const item of items.values()) {
    if (!item.parentId) roots.push(item);
    else {
      const parent = items.get(item.parentId);
      if (!parent || parent === item) throw new Error(`Primary Menu 的菜单项“${item.label}”缺少有效父项`);
      parent.children.push(item);
    }
  }
  const visited = new Set();
  function visit(item) {
    if (visited.has(item.id)) throw new Error('Primary Menu 包含循环层级');
    visited.add(item.id);
    item.children.forEach(visit);
  }
  roots.forEach(visit);
  if (visited.size !== items.size) throw new Error('Primary Menu 包含无法访问的循环层级');
  return roots;
}

export async function fetchPrimaryMenu(endpoint, fetcher = fetch) {
  const nodes = [];
  let after = null;
  do {
    const response = await fetcher(endpoint, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables: { after } }),
    });
    if (!response.ok) throw new Error(`GraphQL 请求失败：HTTP ${response.status}`);
    const result = await response.json();
    if (result.errors?.length) throw new Error(`GraphQL 查询失败：${result.errors.map(error => error.message).join('；')}`);
    const connection = result.data?.menu?.menuItems;
    if (!connection || !Array.isArray(connection.nodes) || !connection.pageInfo) throw new Error('未找到 PRIMARY 菜单或菜单数据无效');
    nodes.push(...connection.nodes);
    if (!connection.pageInfo.hasNextPage) break;
    if (!connection.pageInfo.endCursor || connection.pageInfo.endCursor === after) throw new Error('Primary Menu 分页游标无效');
    after = connection.pageInfo.endCursor;
  } while (true);
  if (!nodes.length) throw new Error('PRIMARY 菜单为空');
  return nodes;
}

const getMenuNodes = createCachedLoader(endpoint => fetchPrimaryMenu(endpoint));
export async function getPrimaryMenu(endpoint, lang) {
  const [nodes, products] = await Promise.all([getMenuNodes(endpoint), getAllProducts(endpoint)]);
  return localizeProductMenu(buildMenuTree(nodes, endpoint, lang), products, lang);
}

export function localizeProductMenu(menu, products, lang = 'en') {
  const paths = new Map();
  for (const product of products) {
    const group = relatedProducts(product, products);
    const target = group.find(item => (item.lang || 'en') === lang) || group.find(item => (item.lang || 'en') === 'en') || product;
    paths.set(productPath(product.slug, product.lang || 'en'), { href: productPath(target.slug, target.lang || 'en'), target: target === product ? null : target });
  }
  const visit = items => items.map(item => {
    const url = new URL(item.href, 'https://frontend.invalid');
    const match = url.origin === 'https://frontend.invalid' && paths.get(url.pathname);
    return { ...item, ...(match ? { href: `${match.href}${url.search}${url.hash}`, ...(match.target ? { label: match.target.name, imageUrl: match.target.gallery?.[0]?.src || item.imageUrl } : {}) } : {}), children: visit(item.children) };
  });
  return visit(menu);
}
