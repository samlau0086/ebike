import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMenuTree } from '../src/data/primary-menu.mjs';
import { buildProductCategories, productCategoryPaths, withAssignedProductCategories } from '../src/data/product-categories.mjs';
import { readFile } from 'node:fs/promises';

const endpoint = 'https://ebike.local/graphql';

test('中文分类补齐真实归属时不覆盖菜单规则，保留层级路径', () => {
  const menuCategory = { name: '菜单分类', href: '/zh/product-category/one/', slugs: [], key: 'category-0' };
  const products = [{ slug: 'model', categories: [
    { id: 'one', slug: 'one', href: '/product-category/one/' },
    { id: 'child', slug: 'child', href: '/product-category/parent/child/' },
  ] }];
  const catalog = withAssignedProductCategories({ products, categories: [menuCategory] }, new Map(), 'zh');
  assert.equal(catalog.categories[0], menuCategory);
  assert.deepEqual(catalog.categories[0].slugs, []);
  assert.deepEqual(catalog.categories[1].slugs, ['model']);
  assert.equal(products[0].categories[1].href, '/product-category/parent/child/');
  assert.deepEqual(productCategoryPaths(catalog.categories, 'zh'), [
    { params: { slug: 'one' }, props: { categoryHref: '/zh/product-category/one/' } },
    { params: { slug: 'parent/child' }, props: { categoryHref: '/zh/product-category/parent/child/' } },
  ]);
});

test('中文分类路由复用中文目录及开发模式刷新逻辑', async () => {
  const route = await readFile(new URL('../src/pages/zh/product-category/[...slug].astro', import.meta.url), 'utf8');
  assert.match(route, /getProductCatalog\(endpoint, 'zh'\)/);
  assert.match(route, /productCategoryPaths\(catalogData.categories, 'zh'\)/);
  assert.match(route, /<ProductCatalog lang="zh" categoryHref=\{categoryHref\} catalogData=\{catalogData\} includeAssignedCategories/);
  const component = await readFile(new URL('../src/components/ProductCatalog.astro', import.meta.url), 'utf8');
  assert.match(component, /withAssignedProductCategories\(catalogData, await getCategoryContent\(endpoint\), lang\)/);
});
const nodes = [
  { id: 'root', label: 'Products', url: '/products/' },
  { id: 'one', parentId: 'root', label: '分类一', url: '/product-category/one/' },
  { id: 'sub', parentId: 'one', label: '系列', url: '#' },
  { id: 'product', parentId: 'sub', label: '车型', url: '/product/model/' },
  { id: 'empty', parentId: 'root', label: '空分类', url: '/product-category/empty/' },
];

test('中英文目录复用菜单归类，空分类不混入其他产品', () => {
  for (const lang of ['en', 'zh']) {
    const categories = buildProductCategories(buildMenuTree(nodes, endpoint, lang), endpoint, [{ slug: 'model' }, { slug: 'other' }]);
    assert.deepEqual(categories.map(category => category.slugs), [['model'], []]);
    assert.equal(categories[0].href, `${lang === 'zh' ? '/zh' : ''}/product-category/one/`);
    assert.equal(categories[0].name, '分类一');
    assert.deepEqual(productCategoryPaths(categories, lang).map(path => path.params.slug), ['one', 'empty']);
  }
});

test('分类路由支持层级、去重且排除外链与已有页面', () => {
  const categories = ['/product-category/parent/child/', '/product-category/parent/child/?x=1#top', 'https://example.com/product-category/external/', '/products/motorcycles/'].map(href => ({ href }));
  assert.deepEqual(productCategoryPaths(categories), [{ params: { slug: 'parent/child' }, props: { categoryHref: categories[0].href } }]);
  assert.deepEqual(buildProductCategories([], endpoint), []);
});
