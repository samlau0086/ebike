import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fetchCategoryContent } from '../src/data/category-content.mjs';
import { buildProductCategories } from '../src/data/product-categories.mjs';

const response = data => ({ ok: true, json: async () => data });
test('分类字段按关联 ID 合并，清理描述并拒绝不安全图片', async () => {
  const content = await fetchCategoryContent('https://example.com/graphql', async () => response({ data: { productCategories: { nodes: [{ id: 'term', description: '<p>分类描述</p>', hanchiCategoryCatalog: { bannerImage: { node: { sourceUrl: 'javascript:alert(1)' } }, introTitle: '标题', introDescription: '说明' } }], pageInfo: { hasNextPage: false } } } }));
  const categories = buildProductCategories([{ url: '/products/', children: [{ label: '分类', href: '/product-category/a/', connectedNode: { node: { id: 'term' } }, children: [] }] }], 'https://example.com/graphql', [], content);
  assert.equal(categories[0].description, '分类描述');
  assert.equal(categories[0].bannerImage, '');
  assert.equal(categories[0].introTitle, '标题');
});

test('字段组未注册时回退但保留分类描述，其他错误终止', async () => {
  let calls = 0;
  const content = await fetchCategoryContent('https://example.com/graphql', async () => ++calls === 1 ? response({ errors: [{ message: 'Cannot query field "hanchiCategoryCatalog" on type "ProductCategory".' }] }) : response({ data: { productCategories: { nodes: [{ id: 'a', description: '说明' }], pageInfo: { hasNextPage: false } } } }), () => {});
  assert.equal(content.get('a').description, '说明');
  assert.equal(content.get('a').introTitle, '');
  await assert.rejects(fetchCategoryContent('https://example.com/graphql', async () => response({ errors: [{ message: '权限错误' }] })), /权限错误/);
});

test('分类 ACF 导入字段名称与分类位置一致', async () => {
  const [group] = JSON.parse(await readFile(new URL('../docs/acf-product-category.json', import.meta.url)));
  assert.deepEqual(group.fields.map(field => field.name), ['banner_image', 'intro_title', 'intro_description']);
  assert.equal(group.location[0][0].value, 'product_cat');
  assert.equal(group.graphql_field_name, 'HanchiCategoryCatalog');
});
