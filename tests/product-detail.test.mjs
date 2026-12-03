import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeProduct, safeUrl, plainText, fetchProducts, productsQuery, productJsonLd } from '../src/data/products.mjs';

const media = name => ({ sourceUrl: `https://example.com/${name}.webp`, altText: name });
const base = (slug = 'model-a') => ({ slug, name: 'Model A', image: media('main'), galleryImages: { nodes: [media('main'), media('side')] } });
const response = (nodes, hasNextPage = false, endCursor = null) => ({ ok: true, json: async () => ({ data: { products: { nodes, pageInfo: { hasNextPage, endCursor } } } }) });

test('产品数据清理、图集去重、核心参数上限与可选模块', () => {
  const p = normalizeProduct({ ...base(), shortDescription: '<p>Real &amp; verified</p>', hanchiProductDetail: {
    tagline: ' Everyday mobility ', heroBackground: '#112233',
    colors: [{ name: 'Green', swatch: '#123456', images: { nodes: [media('green')] } }, { name: 'Invalid', swatch: 'red' }],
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
  assert.equal(fields.find(f => f.name === 'swatch').required, 1);
});
