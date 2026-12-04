import { createCachedLoader } from './cached-loader.mjs';
import { localizePath, normalizeLocale } from './i18n.mjs';

// WPML 的地区代码映射到前端实际提供的四种语言。
export function productLocale(code) {
  const base = typeof code === 'string' ? code.toLowerCase().replace(/_/g, '-').split('-')[0] : 'en';
  return ['en', 'zh', 'hi', 'pt'].includes(base) ? base : null;
}
export const productPath = (slug, lang = 'en') => localizePath(`/product/${encodeURIComponent(slug)}/`, lang);

const media = 'sourceUrl altText';
const detailFields = (omitted = new Set()) => `tagline heroBackground ${omitted.has('catalogParameters') ? '' : 'catalogParameters'}
  colors { ${omitted.has('specificationTitle') ? '' : 'specificationTitle'} name swatch images(first: 20) { nodes { ${media} } } }
  detailImages(first: 5) { nodes { ${media} } }
  specificationImage { node { ${media} } }
  specificationGroups { title rows { label value highlight } }
  features { ${omitted.has('direction') ? '' : 'direction'} title description image { node { ${media} } } }
  videoUrl videoPoster { node { ${media} } }`;
const types = ['SimpleProduct', 'VariableProduct', 'ExternalProduct', 'GroupProduct'];

export function productsQuery(withAcf = true, withTransparentHeader = true, omitted = new Set()) {
  return `query ProductDetails($after: String) {
    products(first: 100, after: $after, where: { language: "all" }) {
      nodes { databaseId status language { code } translations { databaseId slug status language { code } }
        slug name shortDescription image { ${media} }
        productCategories(first: 100) { nodes { id slug name uri } }
        galleryImages(first: 100) { nodes { ${media} } }
        ${types.map(type => `... on ${type} { sku ${withAcf ? `hanchiProductDetail { ${withTransparentHeader ? 'transparentHeader' : ''} ${detailFields(omitted)} }` : ''} }`).join('\n')}
      }
      pageInfo { hasNextPage endCursor }
    }
  }`;
}

export function safeUrl(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function plainText(value) {
  return typeof value === 'string' ? value.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#0*39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim() : '';
}
const list = value => Array.isArray(value) ? value : [];

// 分类链接限定为站内路由，保留后台分类的父子路径。
export function normalizeCategories(connection, base) {
  return list(connection?.nodes).filter(item => typeof item?.slug === 'string' && item.slug && !/[/?#\\]|^\.{1,2}$/.test(item.slug) && plainText(item.name)).map(item => {
    const uri = typeof item.uri === 'string' ? item.uri : '';
    const path = uri.startsWith(base) ? uri.slice(base.length).replace(/\/$/, '') : '';
    const validPath = path && path.split('/').every(segment => {
      try { return segment && !/[/?#\\]|^\.{1,2}$/.test(decodeURIComponent(segment)); } catch { return false; }
    });
    return { id: item.id, slug: item.slug, name: plainText(item.name), href: `${base}${validPath ? path : encodeURIComponent(item.slug)}/` };
  });
}
const color = value => /^#[0-9a-f]{6}$/i.test(value || '') ? value : '';
function image(value, fallback) {
  const item = value?.node || value;
  const src = safeUrl(item?.sourceUrl);
  return src ? { src, alt: plainText(item.altText) || fallback } : null;
}
function images(value, fallback) {
  const unique = new Map();
  for (const item of list(value?.nodes || value)) {
    const normalized = image(item, fallback);
    if (normalized) unique.set(normalized.src, normalized);
  }
  return [...unique.values()];
}

export function normalizeProduct(node) {
  if (!node || typeof node.slug !== 'string' || !node.slug || /[/?#\\]|^\.{1,2}$/.test(node.slug) || !plainText(node.name)) throw new Error('产品名称或 slug 无效');
  const name = plainText(node.name);
  const acf = node.hanchiProductDetail || {};
  const primary = image(node.image, name);
  const gallery = images([...(primary ? [{ sourceUrl: primary.src, altText: primary.alt }] : []), ...list(node.galleryImages?.nodes)], name);
  const groups = list(acf.specificationGroups).map(group => ({
    title: plainText(group.title),
    rows: list(group.rows).map(row => ({ label: plainText(row.label), value: plainText(row.value), highlight: row.highlight === true })).filter(row => row.label && row.value),
  })).filter(group => group.title && group.rows.length);
  const colors = list(acf.colors).map(item => ({ specificationTitle: plainText(item.specificationTitle) || 'Available specifications', name: plainText(item.name), swatch: color(item.swatch), images: images(item.images, name) })).filter(item => item.name);
  return {
    id: node.databaseId, lang: productLocale(node.language?.code),
    translationIds: list(node.translations).filter(item => item.status === 'publish').map(item => item.databaseId).filter(Number.isInteger),
    slug: node.slug, name, sku: plainText(node.sku), description: plainText(node.shortDescription),
    categories: normalizeCategories(node.productCategories, '/product-category/'),
    tagline: plainText(acf.tagline), background: color(acf.heroBackground) || '#eef0ed',
    transparentHeader: acf.transparentHeader === true,
    gallery: gallery.length ? gallery : colors.flatMap(item => item.images).slice(0, 20), colors,
    detailImages: images(acf.detailImages, `${name} detail`).slice(0, 5), groups,
    highlights: groups.flatMap(group => group.rows).filter(row => row.highlight).slice(0, 4),
    catalogParameters: typeof acf.catalogParameters === 'string' ? acf.catalogParameters.split(/\r\n|\r|\n/).map(plainText).filter(Boolean) : [],
    specificationImage: image(acf.specificationImage, name) || primary,
    features: list(acf.features).map(item => ({ title: plainText(item.title), description: plainText(item.description), image: image(item.image, name), direction: ['image_left', 'image_right'].includes(item.direction) ? item.direction : '' })).filter(item => item.title && item.image).map((item, index) => ({ ...item, direction: item.direction || (index % 2 === 1 ? 'image_right' : 'image_left') })),
    videoUrl: safeUrl(acf.videoUrl), videoPoster: image(acf.videoPoster, name),
  };
}

export async function fetchProducts(endpoint, fetcher = fetch, warn = console.warn) {
  let withAcf = true;
  let withTransparentHeader = true;
  const omitted = new Set();
  let after = null;
  const cursors = new Set();
  const products = new Map();
  while (true) {
    const response = await fetcher(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: productsQuery(withAcf, withTransparentHeader, omitted), variables: { after } }), signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`产品 GraphQL 请求失败：HTTP ${response.status}`);
    const result = await response.json();
    if (result.errors?.length) {
      // 仅对本次新增的可选字段兼容重试；混合权限或其他配置错误仍终止构建。
      const optionalFields = result.errors.map(error => {
        if (withTransparentHeader && /^Cannot query field "transparentHeader" on type "HanchiProductDetail"\./.test(error.message)) return 'transparentHeader';
        if (!omitted.has('catalogParameters') && /^Cannot query field "catalogParameters" on type "HanchiProductDetail"\./.test(error.message)) return 'catalogParameters';
        const match = /^Cannot query field "(specificationTitle|direction)" on type "HanchiProductDetail[A-Za-z0-9_]+"\./.exec(error.message);
        return match && !omitted.has(match[1]) ? match[1] : null;
      });
      if (withAcf && optionalFields.every(Boolean)) {
        for (const field of new Set(optionalFields)) {
          if (field === 'transparentHeader') withTransparentHeader = false;
          else omitted.add(field);
        }
        warn(`产品 ACF 缺少 ${[...new Set(optionalFields)].join('、')}：使用兼容默认值并保留原有内容，请按 docs/ACF-PRODUCT-DETAIL.md 补充字段。`);
        continue;
      }
      // 仅在整个 ACF 字段组尚未注册时退回基础产品，配置错误仍需修复。
      if (withAcf && result.errors.every(error => /^Cannot query field "hanchiProductDetail" on type "(?:SimpleProduct|VariableProduct|ExternalProduct|GroupProduct)"/.test(error.message))) {
        withAcf = false;
        warn('产品详情 ACF 字段组尚未注册：暂时仅生成基础产品页，请导入 docs/acf-product-detail.json。');
        continue;
      }
      throw new Error(`产品 GraphQL 查询失败：${result.errors.map(error => error.message).join('；')}`);
    }
    const connection = result.data?.products;
    if (!Array.isArray(connection?.nodes) || !connection.pageInfo) throw new Error('产品 GraphQL 数据格式无效');
    for (const node of connection.nodes) {
      if (node.status && node.status !== 'publish') continue;
      const product = normalizeProduct(node);
      if (!product.lang) continue;
      const key = `${product.lang}:${product.slug}`;
      if (products.has(key)) throw new Error(`产品 slug 重复：${key}`);
      products.set(key, product);
    }
    if (!connection.pageInfo.hasNextPage) break;
    after = connection.pageInfo.endCursor;
    if (!after || cursors.has(after)) throw new Error('产品分页游标无效');
    cursors.add(after);
  }
  return [...products.values()];
}

export const getAllProducts = createCachedLoader(endpoint => fetchProducts(endpoint));

// 每个不可变产品快照只建立一次双向关联，兼容译文仅回指源产品的情况。
const translationGroups = new WeakMap();
export function relatedProducts(product, products) {
  if (!translationGroups.has(products)) {
    const byId = new Map(products.filter(item => item.id != null).map(item => [item.id, item]));
    const order = new Map(products.map((item, index) => [item, index]));
    const neighbors = new Map(products.map(item => [item, new Set()]));
    for (const item of products) for (const id of item.translationIds || []) {
      const target = byId.get(id);
      if (target) { neighbors.get(item).add(target); neighbors.get(target).add(item); }
    }
    const groups = new Map();
    for (const item of products) {
      if (groups.has(item)) continue;
      const members = new Set([item]);
      for (const member of members) for (const target of neighbors.get(member)) members.add(target);
      const group = [...members].sort((a, b) => order.get(a) - order.get(b));
      for (const member of members) groups.set(member, group);
    }
    translationGroups.set(products, groups);
  }
  // 元数据中存在但未成功读取的译文，不视为已生成页面。
  return translationGroups.get(products).get(product) || [];
}

export function productLanguagePaths(product, products) {
  return Object.fromEntries(relatedProducts(product, products).map(item => [item.lang || 'en', productPath(item.slug, item.lang || 'en')]));
}

export function selectProducts(products, lang = 'en') {
  const locale = normalizeLocale(lang);
  return products.filter(product => {
    if ((product.lang || 'en') === locale) return true;
    return (product.lang || 'en') === 'en' && !relatedProducts(product, products).some(item => item.lang === locale);
  });
}

const localizedSnapshots = new WeakMap();
export async function getProducts(endpoint, lang = 'en') {
  const products = await getAllProducts(endpoint);
  if (!localizedSnapshots.has(products)) localizedSnapshots.set(products, new Map());
  const snapshots = localizedSnapshots.get(products);
  const locale = normalizeLocale(lang);
  if (!snapshots.has(locale)) snapshots.set(locale, selectProducts(products, locale));
  return snapshots.get(locale);
}

export function productJsonLd(product) {
  return JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: product.name,
    ...(product.description ? { description: product.description } : {}),
    ...(product.sku ? { sku: product.sku } : {}),
    ...(product.gallery.length ? { image: product.gallery.map(item => item.src) } : {}),
    additionalProperty: product.groups.flatMap(group => group.rows).map(row => ({ '@type': 'PropertyValue', name: row.label, value: row.value })),
  }).replace(/</g, '\\u003c');
}
