import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMenuTree, fetchPrimaryMenu, mapMenuUrl } from '../src/data/primary-menu.mjs';

const endpoint = 'https://ebike.local/graphql';
test('映射站内、中文及外部链接并拒绝危险协议', () => {
  assert.equal(mapMenuUrl('https://ebike.local/about?x=1#top', endpoint, 'zh'), '/zh/about/?x=1#top');
  assert.equal(mapMenuUrl('/products/motorcycles', endpoint, 'zh'), '/products/motorcycles/');
  assert.equal(mapMenuUrl('https://example.com/page', endpoint), 'https://example.com/page');
  assert.throws(() => mapMenuUrl('javascript:alert(1)', endpoint));
});
test('保持菜单顺序和父子层级', () => {
  const tree = buildMenuTree([{ id: '1', parentId: null, label: 'Products', url: '/products' }, { id: '2', parentId: '1', label: 'Bikes', url: '/products/electric-bicycles' }], endpoint, 'zh');
  assert.equal(tree[0].label, '产品');
  assert.equal(tree[0].children[0].href, '/products/electric-bicycles/');
  assert.throws(() => buildMenuTree([{ id: '1', parentId: 'missing', label: 'X', url: '/' }], endpoint));
});

test('中文产品分类补齐语言前缀，保留层级、查询和锚点，不改外链或已有中文链接', () => {
  assert.equal(mapMenuUrl('https://ebike.local/product-category/parent/child?x=1#top', endpoint, 'zh'), '/zh/product-category/parent/child/?x=1#top');
  assert.equal(mapMenuUrl('/zh/product-category/one/', endpoint, 'zh'), '/zh/product-category/one/');
  assert.equal(mapMenuUrl('/product-category/one/', endpoint), '/product-category/one/');
  assert.equal(mapMenuUrl('https://example.com/product-category/one/', endpoint, 'zh'), 'https://example.com/product-category/one/');
  assert.equal(mapMenuUrl('/product/one/', endpoint, 'zh'), '/product/one/');
  const tree = buildMenuTree([
    { id: 'p', label: 'Products', url: '/products/' },
    { id: 'c', parentId: 'p', label: 'Product Category 1', url: '/product-category/one/' },
  ], endpoint, 'zh');
  assert.equal(tree[0].children[0].href, '/zh/product-category/one/');
  assert.equal(tree[0].children[0].label, 'Product Category 1');
});
test('Products 菜单保留多个分类及其产品的顺序和链接', () => {
  const tree = buildMenuTree([
    { id: 'p', parentId: null, label: 'Products', url: '/products' },
    { id: 'c1', parentId: 'p', label: 'Category 1', url: '/product-category/one/' },
    { id: 'i1', parentId: 'c1', label: 'Product 1', url: '/product/one/' },
    { id: 'i2', parentId: 'c1', label: 'Product 2', url: '/product/two/' },
    { id: 'c2', parentId: 'p', label: 'Category 2', url: '/product-category/two/' },
  ], endpoint);
  assert.deepEqual(tree[0].children.map(item => item.label), ['Category 1', 'Category 2']);
  assert.deepEqual(tree[0].children[0].children.map(item => item.href), ['/product/one/', '/product/two/']);
  assert.deepEqual(tree[0].children[1].children, []);
});
test('查询所有分页并报告 GraphQL 错误', async () => {
  let calls = 0;
  const fetcher = async () => ({ ok: true, json: async () => ({ data: { menu: { menuItems: { nodes: [{ id: String(++calls) }], pageInfo: { hasNextPage: calls === 1, endCursor: 'next' } } } } }) });
  assert.equal((await fetchPrimaryMenu(endpoint, fetcher)).length, 2);
  await assert.rejects(fetchPrimaryMenu(endpoint, async () => ({ ok: true, json: async () => ({ errors: [{ message: '错误' }] }) })), /错误/);
});
test('查询产品图片并安全地映射图片地址', async () => {
  const nodes = [
    { id: '1', label: '产品', url: '/product/one/', connectedNode: { node: { image: { sourceUrl: '/wp-content/uploads/product.jpg' } } } },
    { id: '2', label: '无图', url: '/product/two/', connectedNode: null },
    { id: '3', label: '无效图片', url: '/product/three/', connectedNode: { node: { image: { sourceUrl: 'javascript:alert(1)' } } } },
  ];
  const fetched = await fetchPrimaryMenu(endpoint, async (_url, options) => {
    assert.match(JSON.parse(options.body).query, /\.\.\. on Product\s*\{\s*image\s*\{\s*sourceUrl/);
    return { ok: true, json: async () => ({ data: { menu: { menuItems: { nodes, pageInfo: { hasNextPage: false } } } } }) };
  });
  const tree = buildMenuTree(fetched, endpoint);
  assert.equal(tree[0].imageUrl, 'https://ebike.local/wp-content/uploads/product.jpg');
  assert.equal(tree[1].imageUrl, undefined);
  assert.equal(tree[2].imageUrl, undefined);
});
