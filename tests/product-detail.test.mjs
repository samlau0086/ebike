import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeProduct, safeUrl, plainText, fetchProducts, productsQuery, productJsonLd } from '../src/data/products.mjs';

const media = name => ({ sourceUrl: `https://example.com/${name}.webp`, altText: name });
const base = (slug = 'model-a') => ({ slug, name: 'Model A', image: media('main'), galleryImages: { nodes: [media('main'), media('side')] } });
const response = (nodes, hasNextPage = false, endCursor = null) => ({ ok: true, json: async () => ({ data: { products: { nodes, pageInfo: { hasNextPage, endCursor } } } }) });

test('透明页头仅根据菜单与搜索入口的展开状态恢复背景', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.site-header-transparent:has(.nav-product-trigger[aria-expanded="true"])'));
  assert.ok(css.includes('.site-header-transparent:has(.search-toggle[aria-expanded="true"])'));
  assert.ok(!css.includes('.site-header-transparent:has([aria-expanded="true"])'));
});

test('目录专用参数逐行清理并与详情核心参数独立', () => {
  const product = normalizeProduct({ ...base(), hanchiProductDetail: { catalogParameters: '<b>350W</b> power\r\n\n  28km/h  \r48V &amp; battery', specificationGroups: [{ title: '规格', rows: [{ label: '电机', value: '350W', highlight: true }] }] } });
  assert.deepEqual(product.catalogParameters, ['350W power', '28km/h', '48V & battery']);
  assert.equal(product.highlights[0].label, '电机');
  assert.deepEqual(normalizeProduct(base()).catalogParameters, []);
});

test('目录参数字段未注册时仅移除该字段并保留原有数据', async () => {
  const calls = [], warnings = [];
  const products = await fetchProducts('x', async (_, options) => {
    calls.push(JSON.parse(options.body));
    return calls.length === 1 ? { ok: true, json: async () => ({ errors: [{ message: 'Cannot query field "catalogParameters" on type "HanchiProductDetail".' }] }) } : response([{ ...base(), hanchiProductDetail: { tagline: '保留' } }]);
  }, message => warnings.push(message));
  assert.ok(calls[0].query.includes('catalogParameters'));
  assert.ok(!calls[1].query.includes('catalogParameters'));
  assert.equal(products[0].tagline, '保留');
  assert.deepEqual(products[0].catalogParameters, []);
  assert.equal(warnings.length, 1);
});

test('透明页头默认关闭且仅接受真实布尔值', () => {
  assert.equal(normalizeProduct(base()).transparentHeader, false);
  for (const value of [true, false, null, 'true', 'false', 1, 0]) {
    assert.equal(normalizeProduct({ ...base(), hanchiProductDetail: { transparentHeader: value } }).transparentHeader, value === true);
  }
  assert.ok(productsQuery().includes('transparentHeader'));
  assert.ok(!productsQuery(true, false).includes('transparentHeader'));
  assert.ok(productsQuery(true, false).includes('tagline'));
});

test('仅新开关缺失时重试保留旧 ACF 内容，后续分页沿用兼容查询', async () => {
  const calls = [], warnings = [];
  const missing = { message: 'Cannot query field "transparentHeader" on type "HanchiProductDetail".' };
  const products = await fetchProducts('x', async (_, options) => {
    calls.push(JSON.parse(options.body));
    if (calls.length === 1) return { ok: true, json: async () => ({ errors: [missing] }) };
    return response([{ ...base(calls.length === 2 ? 'a' : 'b'), hanchiProductDetail: { tagline: 'Keep existing content' } }], calls.length === 2, 'next');
  }, message => warnings.push(message));
  assert.equal(calls.length, 3);
  assert.equal(warnings.length, 1);
  assert.equal(calls[2].variables.after, 'next');
  assert.ok(calls.slice(1).every(call => !call.query.includes('transparentHeader') && call.query.includes('tagline')));
  assert.ok(products.every(p => p.tagline === 'Keep existing content' && p.transparentHeader === false));
  await assert.rejects(fetchProducts('x', async () => ({ ok: true, json: async () => ({ errors: [missing, { message: 'Permission denied' }] }) })), /GraphQL 查询失败/);
});

test('产品数据清理、图集去重、核心参数上限与可选模块', () => {
  const p = normalizeProduct({ ...base(), shortDescription: '<p>Real &amp; verified</p>', hanchiProductDetail: {
    tagline: ' Everyday mobility ', heroBackground: '#112233',
    colors: [{ name: 'Green', swatch: '#123456', images: { nodes: [media('green')] } }, { name: '', swatch: 'red' }],
    detailImages: { nodes: Array.from({ length: 8 }, (_, i) => media(`detail-${i}`)) },
    specificationGroups: [{ title: 'Powertrain', rows: Array.from({ length: 6 }, (_, i) => ({ label: `Parameter ${i}`, value: `${i} unit`, highlight: true })) }, { title: '', rows: [{ label: 'x', value: 'y' }] }],
    features: [{ title: 'Design', description: '<b>Durable</b>', image: { node: media('feature') } }, { title: 'No image' }],
    videoUrl: 'https://example.com/video.mp4', videoPoster: { node: media('poster') },
  } });
  assert.equal(p.description, 'Real & verified');
  assert.equal(p.gallery.length, 2);
  assert.equal(p.colors.length, 1);
  assert.equal(p.colors[0].images[0].alt, 'green');
  assert.equal(p.detailImages.length, 5);
  assert.equal(p.groups.length, 1);
  assert.equal(p.highlights.length, 4);
  assert.equal(p.features.length, 1);
  assert.equal(p.features[0].description, 'Durable');
  assert.equal(p.specificationImage.src, p.gallery[0].src);
  assert.equal(p.videoPoster.alt, 'poster');
});

test('无图、配色图片回退、无效规格与 URL 安全', () => {
  const empty = normalizeProduct({ slug: 'empty', name: 'Empty' });
  assert.deepEqual(empty.gallery, []);
  assert.deepEqual(empty.highlights, []);
  assert.equal(empty.background, '#eef0ed');
  assert.equal(empty.specificationImage, null);
  const p = normalizeProduct({ slug: 'color', name: 'Color', hanchiProductDetail: {
    colors: [{ name: 'Blue', swatch: '#0011ff', images: { nodes: [media('blue')] } }],
    specificationGroups: [{ title: 'Empty', rows: [{ label: '', value: 'x' }, { label: 'x', value: '' }] }],
    videoUrl: 'javascript:alert(1)', heroBackground: 'url(https://bad.example)',
  } });
  assert.equal(p.gallery[0].alt, 'blue');
  assert.equal(p.groups.length, 0);
  assert.equal(p.videoUrl, '');
  for (const url of ['javascript:alert(1)', 'data:text/html,x', '/relative', 'https://user:pass@example.com']) assert.equal(safeUrl(url), '');
  assert.equal(safeUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(plainText('<script>bad()</script><style>x{}</style><p>Hello&nbsp; world</p>'), 'Hello world');
  for (const slug of ['', '../', '..', 'a/b', 'a?b', 'a#b', 'a\\b']) assert.throws(() => normalizeProduct({ slug, name: 'x' }));
});

test('Product JSON-LD 仅包含真实数据并防止结束 script 标签', () => {
  const p = normalizeProduct(base());
  p.name = '</script><script>alert(1)</script>';
  p.sku = 'SKU-A';
  const json = productJsonLd(p);
  assert.ok(!json.includes('<'));
  const data = JSON.parse(json);
  assert.equal(data.name, p.name);
  assert.equal(data.sku, 'SKU-A');
  assert.equal(data['@type'], 'Product');
  assert.ok(!('offers' in data));
  assert.ok(!('aggregateRating' in data));
});

test('产品查询分页并传递后续游标', async () => {
  const calls = [];
  const products = await fetchProducts('https://example.com/graphql', async (_, options) => {
    calls.push(JSON.parse(options.body));
    return calls.length === 1 ? response([base('a')], true, 'cursor-1') : response([base('b')]);
  });
  assert.equal(products.length, 2);
  assert.equal(calls[0].variables.after, null);
  assert.equal(calls[1].variables.after, 'cursor-1');
  assert.ok(calls[0].query.includes('hanchiProductDetail'));
});

test('仅整个 ACF 字段组不存在时降级，子字段及混合错误失败', async () => {
  const calls = [], warnings = [];
  await fetchProducts('x', async (_, options) => {
    calls.push(JSON.parse(options.body));
    return calls.length === 1 ? { ok: true, json: async () => ({ errors: [{ message: 'Cannot query field "hanchiProductDetail" on type "SimpleProduct".' }] }) } : response([base()]);
  }, message => warnings.push(message));
  assert.equal(calls.length, 2);
  assert.ok(!calls[1].query.includes('hanchiProductDetail'));
  assert.equal(warnings.length, 1);
  for (const message of ['Cannot query field "tagline" on type "HanchiProductDetail".', 'Permission denied']) {
    await assert.rejects(fetchProducts('x', async () => ({ ok: true, json: async () => ({ errors: [{ message }] }) })), /GraphQL 查询失败/);
  }
});

test('HTTP、格式、重复 slug 与分页游标错误终止构建', async () => {
  await assert.rejects(fetchProducts('x', async () => ({ ok: false, status: 503 })), /503/);
  await assert.rejects(fetchProducts('x', async () => ({ ok: true, json: async () => ({ data: {} }) })), /格式无效/);
  await assert.rejects(fetchProducts('x', async () => response([base(), base()])), /slug 重复/);
  await assert.rejects(fetchProducts('x', async () => response([], true, null)), /游标无效/);
  await assert.rejects(fetchProducts('x', async () => response([], true, 'same')), /游标无效/);
});

test('ACF 导入定义拥有唯一 key、正确媒体类型与查询映射', () => {
  const [group] = JSON.parse(readFileSync(new URL('../docs/acf-product-detail.json', import.meta.url), 'utf8'));
  const keys = new Set([group.key]);
  const fields = [];
  function visit(items) {
    for (const field of items) {
      assert.ok(!keys.has(field.key), `重复字段 key：${field.key}`);
      keys.add(field.key); fields.push(field);
      assert.equal(field.show_in_graphql, 1);
      assert.ok(productsQuery().includes(field.graphql_field_name));
      if (['image', 'gallery'].includes(field.type)) assert.equal(field.return_format, 'id');
      if (field.sub_fields) visit(field.sub_fields);
    }
  }
  visit(group.fields);
  assert.equal(group.graphql_field_name, 'HanchiProductDetail');
  assert.equal(group.map_graphql_types_from_location_rules, 1);
  assert.deepEqual(group.graphql_types, ['SimpleProduct', 'VariableProduct', 'ExternalProduct', 'GroupProduct']);
  assert.equal(group.location[0][0].value, 'product');
  assert.equal(fields.find(f => f.name === 'detail_images').max, 5);
  assert.equal(fields.find(f => f.name === 'swatch').required, 0);
  assert.equal(fields.find(f => f.name === 'colors').label, '产品规格');
  const title = fields.find(f => f.name === 'specification_title');
  assert.equal(title.label, '规格标题');
  assert.equal(title.graphql_field_name, 'specificationTitle');
  const direction = fields.find(f => f.name === 'direction');
  assert.deepEqual(direction.choices, { image_left: '图左文右', image_right: '图右文左' });
  assert.equal(direction.return_format, 'value');
  const transparent = fields.find(f => f.name === 'transparent_header');
  assert.equal(transparent.type, 'true_false');
  assert.equal(transparent.default_value, 0);
  assert.equal(transparent.ui, 1);
  assert.equal(transparent.graphql_field_name, 'transparentHeader');
});

test('规格标题按纯文本清理，规格无色值仍保留并回退默认标题', () => {
  const p = normalizeProduct({ ...base(), hanchiProductDetail: { colors: [
    { specificationTitle: '<b>Battery options</b>', name: '72 V / 32 Ah' },
    { specificationTitle: ' ', name: 'Standard', swatch: 'url(bad)' },
  ] } });
  assert.equal(p.colors.length, 2);
  assert.equal(p.colors[0].specificationTitle, 'Battery options');
  assert.equal(p.colors[1].specificationTitle, 'Available specifications');
  assert.ok(p.colors.every(item => item.swatch === ''));
});

test('卖点方向显式设置优先，空值和非法值按可见项顺序交错', () => {
  const feature = direction => ({ title: 'Feature', image: media('feature'), direction });
  const p = normalizeProduct({ ...base(), hanchiProductDetail: { features: [
    feature('image_right'), feature('image_left'), { title: 'No image' }, feature(null), feature('invalid'),
  ] } });
  assert.deepEqual(p.features.map(item => item.direction), ['image_right', 'image_left', 'image_left', 'image_right']);
});

test('新子字段缺失时独立兼容重试，保留已有字段与分页状态', async () => {
  const calls = [], warnings = [];
  const missing = field => ({ message: `Cannot query field "${field}" on type "HanchiProductDetail_${field === 'direction' ? 'Features' : 'Colors'}".` });
  const products = await fetchProducts('x', async (_, options) => {
    calls.push(JSON.parse(options.body));
    if (calls.length === 1) return { ok: true, json: async () => ({ errors: [missing('specificationTitle'), missing('direction'), { message: 'Cannot query field "transparentHeader" on type "HanchiProductDetail".' }] }) };
    return response([{ ...base(calls.length === 2 ? 'a' : 'b'), hanchiProductDetail: { tagline: 'Keep', colors: [{ name: 'Standard' }] } }], calls.length === 2, 'next');
  }, message => warnings.push(message));
  assert.equal(calls.length, 3);
  assert.equal(warnings.length, 1);
  assert.equal(calls[2].variables.after, 'next');
  assert.ok(calls.slice(1).every(call => !/specificationTitle|direction|transparentHeader/.test(call.query) && call.query.includes('tagline')));
  assert.ok(products.every(p => p.tagline === 'Keep' && p.colors[0].specificationTitle === 'Available specifications'));
  for (const errors of [[missing('direction'), { message: 'Permission denied' }], [{ message: 'Cannot query field "direction" on type "OtherType".' }]]) {
    await assert.rejects(fetchProducts('x', async () => ({ ok: true, json: async () => ({ errors }) })), /GraphQL 查询失败/);
  }
});

test('细节图片带限制整个区块尺寸，不在移动端换行；模板使用配置标题和方向', () => {
  const css = readFileSync(new URL('../src/styles/product-detail.css', import.meta.url), 'utf8');
  assert.match(css, /\.product-details-strip\{[^}]*max-width:1920px;[^}]*max-height:380px;/);
  assert.match(css, /\.product-details-strip\{[^}]*gap:10px;/);
  assert.doesNotMatch(css, /\.product-details-strip\{[^}]*flex-wrap:wrap/);
  const template = readFileSync(new URL('../src/components/ProductDetail.astro', import.meta.url), 'utf8');
  assert.ok(template.includes('colors[0].specificationTitle'));
  assert.ok(template.includes("t('Available specifications')"));
  assert.ok(template.includes('gallery: p.gallery, colors'));
  assert.ok(template.includes("item.direction === 'image_right'"));
  assert.ok(!template.includes('Available colors'));
  assert.ok(!template.includes('data-selected-color'), '规格 Tab 旁不渲染重复的名称内容');
});
