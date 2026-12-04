import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchProducts, getProducts, normalizeProduct, productLanguagePaths, productLocale, productPath, selectProducts } from '../src/data/products.mjs';
import { buildMenuTree, localizeProductMenu } from '../src/data/primary-menu.mjs';
import { buildProductCategories, categoryHasProduct } from '../src/data/product-categories.mjs';
import { buildSearchIndex } from '../src/data/search-index.mjs';
import { languagePath } from '../src/data/i18n.mjs';
import { productNodes, menuNodes, connection } from './fixtures/product-i18n.mjs';

const endpoint = 'https://product-i18n.example/graphql';
const response = nodes => ({ ok: true, json: async () => ({ data: { products: connection(nodes) } }) });
const products = productNodes.filter(node => node.status === 'publish').map(normalizeProduct);

test('WPML 地区代码映射到前端前缀，保留并编码译文 slug', () => {
  assert.deepEqual(['en-us', 'zh-CN', 'hi', 'pt_PT', 'fr'].map(productLocale), ['en', 'zh', 'hi', 'pt', null]);
  assert.equal(productPath('车型 1', 'zh'), '/zh/product/%E8%BD%A6%E5%9E%8B%201/');
  assert.equal(productPath('bike'), '/product/bike/');
});

test('查询跨语言产品并过滤未公开和不支持语言，跨语言允许同 slug', async () => {
  const loaded = await fetchProducts(endpoint, async (_, options) => {
    const { query } = JSON.parse(options.body);
    assert.match(query, /where: \{ language: "all" \}/);
    assert.match(query, /databaseId status language \{ code \} translations/);
    return response([...productNodes, { databaseId: 20, slug: 'fr-bike', name: 'Français', language: { code: 'fr' } }]);
  });
  assert.equal(loaded.length, 5);
  assert.deepEqual(loaded.filter(item => item.slug === 'bike').map(item => item.lang), ['en', 'hi']);
  await assert.rejects(fetchProducts(endpoint, async () => response([productNodes[0], productNodes[0]])), /slug 重复/);
});

test('分页与 ACF 降级仍保留语言和译文关联字段', async () => {
  let calls = 0;
  const loaded = await fetchProducts(endpoint, async (_, options) => {
    const { query, variables } = JSON.parse(options.body);
    assert.match(query, /language: "all"/);
    assert.match(query, /translations \{ databaseId slug status language \{ code \} \}/);
    calls++;
    if (calls === 1) return { ok: true, json: async () => ({ errors: [{ message: 'Cannot query field "hanchiProductDetail" on type "SimpleProduct".' }] }) };
    assert.doesNotMatch(query, /hanchiProductDetail/);
    if (calls === 2) return { ok: true, json: async () => ({ data: { products: { nodes: productNodes.slice(0, 2), pageInfo: { hasNextPage: true, endCursor: 'page2' } } } }) };
    assert.equal(variables.after, 'page2');
    return response(productNodes.slice(2));
  }, () => {});
  assert.equal(calls, 3);
  assert.equal(loaded.length, 5);
});

test('按数据库 ID 关联不同 slug 与同 slug，仅公开读取成功的译文可生成链接', () => {
  const expected = { en: '/product/bike/', zh: '/zh/product/zh-bike/', hi: '/hi/product/bike/', pt: '/pt/product/modelo/' };
  for (const product of products.slice(0, 4)) assert.deepEqual(productLanguagePaths(product, products), expected);
  assert.deepEqual(productLanguagePaths(products[4], products), { en: '/product/english-only/' });
  assert.deepEqual(productLanguagePaths(products[0], [products[0], products[1]]), { en: expected.en, zh: expected.zh });
});

test('各语言目录优先译文，不重复英文源产品，缺译文回退英文', () => {
  for (const [lang, translatedId] of [['en', 1], ['zh', 2], ['hi', 3], ['pt', 4]]) {
    assert.deepEqual(selectProducts(products, lang).map(item => item.id), [translatedId, 5]);
  }
  assert.deepEqual(selectProducts([products[0], products[4]], 'zh').map(item => item.id), [1, 5]);
});

test('菜单递归指向真实译文，保留查询参数、锚点、外链和原菜单树', () => {
  const original = buildMenuTree(menuNodes, endpoint, 'zh');
  const before = structuredClone(original);
  const localized = localizeProductMenu(original, products, 'zh');
  const cards = localized[0].children[0].children[0].children;
  assert.equal(cards[0].href, '/zh/product/zh-bike/?ref=menu#specs');
  assert.equal(cards[0].label, '中文车型');
  assert.equal(cards[0].imageUrl, 'https://example.com/product.jpg');
  assert.equal(cards[1].href, '/product/english-only/');
  assert.equal(localized[1].href, 'https://external.example/product/bike/');
  assert.deepEqual(original, before);
  const custom = [{ href: '/product/bike/', label: '自定义菜单标题', children: [] }];
  assert.equal(localizeProductMenu(custom, products, 'en')[0].label, '自定义菜单标题');
  const categories = buildProductCategories(localized, endpoint, selectProducts(products, 'zh'));
  assert.deepEqual(categories[0].slugs, ['zh-bike', 'english-only']);
});

test('分类以完整语言路径归类，跨语言同 slug 不串分类', () => {
  const sameSlug = [products[0], { ...products[1], slug: 'bike' }];
  const menu = [{ url: '/products/', children: [{ label: 'City', href: '/zh/product-category/city/', children: [{ children: [{ href: '/zh/product/bike/' }] }] }] }];
  const [category] = buildProductCategories(menu, endpoint, sameSlug);
  assert.equal(categoryHasProduct(category, sameSlug[0]), false);
  assert.equal(categoryHasProduct(category, sameSlug[1]), true);
});

test('搜索收录所选译文及英文回退，不收录英文重复项和其他语言译文', () => {
  const index = buildSearchIndex(selectProducts(products, 'zh'), [], [], 'zh').filter(item => item.type === 'product');
  assert.deepEqual(index.map(item => item.url), ['/zh/product/zh-bike/', '/product/english-only/']);
  assert.equal(index[0].title, '中文车型');
  assert.equal(index[0].description, '中文车型 tagline');
});

test('详情页语言切换按关联找译文，缺译文回退目标语言产品目录', () => {
  const paths = productLanguagePaths(products[0], products);
  assert.equal(languagePath('/product/bike/', 'zh', paths), '/zh/product/zh-bike/');
  assert.equal(languagePath('/zh/product/zh-bike/', 'en', paths), '/product/bike/');
  const missing = productLanguagePaths(products[4], products);
  assert.equal(languagePath('/product/english-only/', 'pt', missing), '/pt/products/');
  assert.equal(languagePath('/product/english-only/', 'en', missing), '/product/english-only/');
});

test('产品快照按端点隔离、按语言筛选，共享一次跨语言查询', async t => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls++; return response(productNodes); });
  const [en, zh] = await Promise.all([getProducts(endpoint), getProducts(endpoint, 'zh')]);
  assert.deepEqual(en.map(item => item.id), [1, 5]);
  assert.deepEqual(zh.map(item => item.id), [2, 5]);
  assert.equal(await getProducts(endpoint, 'zh'), zh);
  assert.equal(calls, 1);
  await getProducts('https://other-product-i18n.example/graphql', 'pt');
  assert.equal(calls, 2);
});
