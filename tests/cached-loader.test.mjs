import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCachedLoader } from '../src/data/cached-loader.mjs';
import { getProducts } from '../src/data/products.mjs';
import { getCategoryContent } from '../src/data/category-content.mjs';
import { getPrimaryMenu } from '../src/data/primary-menu.mjs';
import { getProductCatalog } from '../src/data/product-catalog.mjs';

test('相同端点的并发和后续读取复用同一请求，不同端点互相隔离', async () => {
  let calls = 0;
  const get = createCachedLoader(async endpoint => ({ endpoint, count: ++calls }));
  const first = get('a');
  assert.equal(first, get('a'));
  const [a, b] = await Promise.all([first, get('b')]);
  assert.equal(await get('a'), a);
  assert.notEqual(a, b);
  assert.equal(calls, 2);
});

test('失败立即移除缓存，后续请求可以重试且不会产生未处理的拒绝', async () => {
  let calls = 0;
  const get = createCachedLoader(() => {
    if (++calls === 1) throw new Error('暂时不可用');
    return '恢复成功';
  });
  await assert.rejects(get('a'), /暂时不可用/);
  assert.equal(await get('a'), '恢复成功');
  assert.equal(await get('a'), '恢复成功');
  assert.equal(calls, 2);
});

test('开发短缓存从成功时计时，到期后刷新，慢请求仍合并', async () => {
  let time = 0;
  let calls = 0;
  let finish;
  const get = createCachedLoader(() => {
    calls++;
    return new Promise(resolve => { finish = resolve; });
  }, { maxAge: 30, now: () => time });
  const first = get('a');
  await Promise.resolve();
  time = 100;
  assert.equal(get('a'), first);
  finish('旧内容');
  await first;
  time = 129;
  assert.equal(await get('a'), '旧内容');
  time = 130;
  const refreshed = get('a');
  assert.notEqual(refreshed, first);
  assert.equal(get('a'), refreshed);
  await Promise.resolve();
  finish('新内容');
  assert.equal(await refreshed, '新内容');
  assert.equal(calls, 2);
});

test('静态构建快照在后续页面生成时不会过期', async () => {
  let time = 0;
  let calls = 0;
  const get = createCachedLoader(async () => ++calls, { maxAge: Infinity, now: () => time });
  assert.equal(await get('a'), 1);
  time = Number.MAX_SAFE_INTEGER;
  assert.equal(await get('a'), 1);
});

test('产品、分类和双语菜单接入缓存，切换分类不重复查询', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (_endpoint, options) => {
    const { query } = JSON.parse(options.body);
    calls.push(query);
    const pageInfo = { hasNextPage: false };
    const data = query.includes('query ProductDetails')
      ? { products: { nodes: [{ slug: 'model', name: '车型' }], pageInfo } }
      : query.includes('query CategoryContent')
        ? { productCategories: { nodes: [{ id: 'category', description: '分类' }], pageInfo } }
        : { menu: { menuItems: { nodes: [{ id: 'products', label: 'Products', url: '/products/' }], pageInfo } } };
    return { ok: true, json: async () => ({ data }) };
  });
  const endpoint = 'https://cache-test.example/graphql';
  const loadCatalog = lang => Promise.all([getProducts(endpoint), getCategoryContent(endpoint), getPrimaryMenu(endpoint, lang)]);
  const [english, chinese] = await Promise.all([loadCatalog('en'), loadCatalog('zh')]);
  await loadCatalog('en');
  assert.equal(calls.length, 3);
  assert.equal(english[0], chinese[0]);
  assert.equal(english[1], chinese[1]);
  assert.equal(english[2][0].href, '/products/');
  assert.equal(chinese[2][0].href, '/zh/products/');
  assert.equal(chinese[2][0].label, '产品');
  const catalog = await getProductCatalog(endpoint);
  assert.equal(catalog.products, english[0]);
  assert.equal(calls.length, 3);
});

test('目录与详情使用缓存入口，首屏分类横幅预加载', async () => {
  const catalog = await readFile(new URL('../src/components/ProductCatalog.astro', import.meta.url), 'utf8');
  const detail = await readFile(new URL('../src/pages/product/[slug].astro', import.meta.url), 'utf8');
  const route = await readFile(new URL('../src/pages/product-category/[...slug].astro', import.meta.url), 'utf8');
  assert.match(catalog, /\(!import\.meta\.env\.DEV && Astro\.props\.catalogData\) \|\| await getProductCatalog\(endpoint, lang\)/);
  assert.match(route, /withAssignedProductCategories\(await getProductCatalog\(endpoint\), await getCategoryContent\(endpoint\)\)/);
  assert.match(route, /props: \{ \.\.\.path\.props, catalogData \}/);
  assert.match(detail, /await getProducts\(/);
  assert.match(catalog, /<link slot="head" rel="preload" as="image" href=\{bannerImage\} fetchpriority="high"/);
});
