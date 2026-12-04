import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeProduct, normalizeCategories, productsQuery } from '../src/data/products.mjs';
import { normalizePost, fetchPosts } from '../src/data/blog.mjs';
import { withAssignedProductCategories, productCategoryPaths } from '../src/data/product-categories.mjs';

const terms = { nodes: [
  { id: 'city', slug: 'city', name: '<b>City &amp; daily</b>', uri: '/product-category/parent/city/' },
  { id: 'tour', slug: 'tour', name: 'Tour' },
] };

test('详情分类按后台返回顺序读取，清理名称并保留层级路径', () => {
  const product = normalizeProduct({ slug: 'model', name: 'Model', productCategories: terms });
  assert.deepEqual(product.categories, [
    { id: 'city', slug: 'city', name: 'City & daily', href: '/product-category/parent/city/' },
    { id: 'tour', slug: 'tour', name: 'Tour', href: '/product-category/tour/' },
  ]);
  const post = normalizePost({ slug: 'story', title: 'Story', categories: { nodes: [{ ...terms.nodes[0], uri: '/category/news/city/' }] } });
  assert.equal(post.categories[0].href, '/category/news/city/');
  assert.equal(post.categories[0].name, 'City & daily');
});

test('无分类及无效数据不生成分类入口，危险链接不能注入', () => {
  assert.deepEqual(normalizePost({ slug: 'story', title: 'Story' }).categories, []);
  assert.deepEqual(normalizeProduct({ slug: 'model', name: 'Model', productCategories: { nodes: [] } }).categories, []);
  assert.deepEqual(normalizeCategories({ nodes: [null, { slug: '../bad', name: '坏数据' }, { slug: 'a', name: '' }] }, '/category/'), []);
  for (const uri of ['https://evil.test/category/city/', '//evil.test/', '/category/../city/', '/category/%2e%2e/city/', '/category/%2Fcity/', '/category/bad?x=1/', '/category/%zz/']) {
    const [category] = normalizeCategories({ nodes: [{ slug: 'city', name: 'City', uri }] }, '/category/');
    assert.equal(category.href, '/category/city/');
  }
});

test('查询包含原生分类，ACF 降级不会丢失文章分类', async () => {
  assert.match(productsQuery(false), /productCategories\(first: 100\) \{ nodes \{ id slug name uri \} \}/);
  let calls = 0;
  const posts = await fetchPosts('endpoint', async (_, options) => {
    assert.match(JSON.parse(options.body).query, /categories\(first: 100\) \{ nodes \{ id slug name uri \} \}/);
    if (++calls === 1) return { ok: true, json: async () => ({ errors: [{ message: 'Cannot query field "hanchiBlogBanner" on type "Post".' }] }) };
    return { ok: true, json: async () => ({ data: { posts: { nodes: [{ slug: 'story', title: 'Story', categories: terms }], pageInfo: { hasNextPage: false } } } }) };
  });
  assert.equal(posts[0].categories.length, 2);
});

test('补齐产品分类路由，按真实归属列出产品且不改变已有菜单分类', () => {
  const products = ['a', 'b'].map(slug => normalizeProduct({ slug, name: slug, productCategories: terms }));
  const menuCategory = { name: '菜单标题', href: '/product-category/tour/', slugs: ['a'], key: 'category-0' };
  const catalog = { products, categories: [menuCategory] };
  const result = withAssignedProductCategories(catalog, new Map([['city', { description: '分类说明' }]]));
  assert.equal(catalog.categories.length, 1);
  assert.equal(result.categories[0], menuCategory);
  assert.deepEqual(result.categories[1].slugs, ['a', 'b']);
  assert.equal(result.categories[1].description, '分类说明');
  assert.deepEqual(productCategoryPaths(result.categories).map(path => path.params.slug), ['tour', 'parent/city']);
});

test('上下两种 breadcrumb 均传入分类，保留当前位置及无分类回退', async () => {
  for (const [type, prop, fallback] of [['Blog', 'title', 'Blog'], ['Product', 'name', 'Products']]) {
    const component = await readFile(new URL(`../src/components/${type}Breadcrumb.astro`, import.meta.url), 'utf8');
    assert.match(component, /const category = categories\[0\]/);
    assert.ok(component.includes(type === 'Product' ? "category?.name || t('Products')" : `category?.name || '${fallback}'`));
    assert.ok(component.includes(`category?.href || '/${fallback.toLowerCase()}/'`));
    assert.ok(component.includes(`<span aria-current="page">{${prop}}</span>`));
    const page = await readFile(new URL(type === 'Blog' ? '../src/pages/blog/[slug].astro' : '../src/components/ProductDetail.astro', import.meta.url), 'utf8');
    assert.equal((page.match(/categories=\{(?:post|p)\.categories\}/g) || []).length, 2);
  }
});
