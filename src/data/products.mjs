const media = 'sourceUrl altText';
const detailFields = `tagline heroBackground
  colors { name swatch images(first: 20) { nodes { ${media} } } }
  detailImages(first: 5) { nodes { ${media} } }
  specificationImage { node { ${media} } }
  specificationGroups { title rows { label value highlight } }
  features { title description image { node { ${media} } } }
  videoUrl videoPoster { node { ${media} } }`;
const types = ['SimpleProduct', 'VariableProduct', 'ExternalProduct', 'GroupProduct'];

export function productsQuery(withAcf = true) {
  return `query ProductDetails($after: String) {
    products(first: 100, after: $after) {
      nodes { slug name shortDescription image { ${media} }
        galleryImages(first: 100) { nodes { ${media} } }
        ${types.map(type => `... on ${type} { sku ${withAcf ? `hanchiProductDetail { ${detailFields} }` : ''} }`).join('\n')}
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
  const colors = list(acf.colors).map(item => ({ name: plainText(item.name), swatch: color(item.swatch), images: images(item.images, name) })).filter(item => item.name && item.swatch);
  return {
    slug: node.slug, name, sku: plainText(node.sku), description: plainText(node.shortDescription),
    tagline: plainText(acf.tagline), background: color(acf.heroBackground) || '#eef0ed',
    gallery: gallery.length ? gallery : colors.flatMap(item => item.images).slice(0, 20), colors,
    detailImages: images(acf.detailImages, `${name} detail`).slice(0, 5), groups,
    highlights: groups.flatMap(group => group.rows).filter(row => row.highlight).slice(0, 4),
    specificationImage: image(acf.specificationImage, name) || primary,
    features: list(acf.features).map(item => ({ title: plainText(item.title), description: plainText(item.description), image: image(item.image, name) })).filter(item => item.title && item.image),
    videoUrl: safeUrl(acf.videoUrl), videoPoster: image(acf.videoPoster, name),
  };
}

export async function fetchProducts(endpoint, fetcher = fetch, warn = console.warn) {
  let withAcf = true;
  let after = null;
  const cursors = new Set();
  const products = new Map();
  while (true) {
    const response = await fetcher(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: productsQuery(withAcf), variables: { after } }), signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`产品 GraphQL 请求失败：HTTP ${response.status}`);
    const result = await response.json();
    if (result.errors?.length) {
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
      const product = normalizeProduct(node);
      if (products.has(product.slug)) throw new Error(`产品 slug 重复：${product.slug}`);
      products.set(product.slug, product);
    }
    if (!connection.pageInfo.hasNextPage) break;
    after = connection.pageInfo.endCursor;
    if (!after || cursors.has(after)) throw new Error('产品分页游标无效');
    cursors.add(after);
  }
  return [...products.values()];
}

export function productJsonLd(product) {
  return JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: product.name,
    ...(product.description ? { description: product.description } : {}),
    ...(product.sku ? { sku: product.sku } : {}),
    ...(product.gallery.length ? { image: product.gallery.map(item => item.src) } : {}),
    additionalProperty: product.groups.flatMap(group => group.rows).map(row => ({ '@type': 'PropertyValue', name: row.label, value: row.value })),
  }).replace(/</g, '\\u003c');
}
