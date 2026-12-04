import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMenuTree } from '../src/data/primary-menu.mjs';
import { buildProductCategories, productCategoryPaths } from '../src/data/product-categories.mjs';

const endpoint = 'https://ebike.local/graphql';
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
    assert.equal(categories[0].href, '/product-category/one/');
    assert.equal(categories[0].name, '分类一');
    assert.deepEqual(productCategoryPaths(categories).map(path => path.params.slug), ['one', 'empty']);
  }
});

test('分类路由支持层级、去重且排除外链与已有页面', () => {
  const categories = ['/product-category/parent/child/', '/product-category/parent/child/?x=1#top', 'https://example.com/product-category/external/', '/products/motorcycles/'].map(href => ({ href }));
  assert.deepEqual(productCategoryPaths(categories), [{ params: { slug: 'parent/child' }, props: { categoryHref: categories[0].href } }]);
  assert.deepEqual(buildProductCategories([], endpoint), []);
});
