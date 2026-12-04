import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { languagePath, localizePath, translate } from '../src/data/i18n.mjs';
import { pageTranslations } from '../src/data/page-translations.mjs';
import { uiTranslations } from '../src/data/ui-translations.mjs';
import { buildMenuTree, mapMenuUrl } from '../src/data/primary-menu.mjs';
import { productCategoryPaths, withAssignedProductCategories } from '../src/data/product-categories.mjs';

const locales = ['en', 'zh', 'hi', 'pt'];
const sharedPages = ['index', 'about', 'contact', 'oem-odm'];

test('四种语言入口复用同一套完整页面组件', async () => {
  for (const page of sharedPages) {
    const component = page === 'index' ? 'HomePage' : `${page.split('-').map(part => part[0].toUpperCase() + part.slice(1)).join('')}Page`;
    for (const lang of locales) {
      const prefix = lang === 'en' ? '' : `${lang}/`;
      const source = await readFile(new URL(`../src/pages/${prefix}${page}.astro`, import.meta.url), 'utf8');
      assert.match(source, new RegExp(`<${component} lang="${lang}"`));
    }
  }
});

test('翻译字典为中文、Hindi 和 Portuguese 提供完整非空值', () => {
  for (const dictionary of [pageTranslations, uiTranslations]) {
    for (const [source, translations] of Object.entries(dictionary)) {
      assert.equal(translations.length, 3, `${source} 应包含三项译文`);
      translations.forEach(value => assert.equal(typeof value === 'string' && value.trim().length > 0, true, `${source} 存在空译文`));
    }
  }
  for (const lang of ['zh', 'hi', 'pt']) {
    assert.notEqual(translate(lang, 'Electric two-wheeler manufacturing and product scene'), 'Electric two-wheeler manufacturing and product scene');
    assert.equal(translate(lang, '{count} results found', { count: 3 }).includes('3'), true);
  }
});

test('共享页面与通用组件引用的静态文案均有三种译文', async () => {
  const files = [
    ...sharedPages.map(page => `src/components/pages/${page === 'index' ? 'Home' : page.split('-').map(part => part[0].toUpperCase() + part.slice(1)).join('')}Page.astro`),
    'src/components/Header.astro',
    'src/components/Footer.astro',
    'src/components/ProductCatalog.astro',
    'src/components/ProductDetail.astro',
    'src/components/ProductBreadcrumb.astro',
    'src/components/pages/ProductPage.astro',
    'src/components/RFQForm.astro',
    'src/components/RFQModal.astro',
    'src/components/SearchDropdown.astro',
    'src/components/SearchPage.astro',
    'src/components/CountrySearchDropdown.astro',
    'src/components/PhoneField.astro',
  ];
  for (const file of files) {
    const source = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    for (const match of source.matchAll(/\bt\('([^']+)'/g)) {
      const row = pageTranslations[match[1]] || uiTranslations[match[1]];
      assert.equal(Array.isArray(row) && row.length === 3, true, `${file} 缺少译文：${match[1]}`);
    }
  }
});

test('语言路径保持对应页面，未知详情页回退到目标语言首页', () => {
  assert.equal(localizePath('/about/', 'hi'), '/hi/about/');
  assert.equal(localizePath('/zh/contact/', 'pt'), '/pt/contact/');
  assert.equal(localizePath('https://example.com/about/', 'zh'), 'https://example.com/about/');
  assert.equal(languagePath('/pt/oem-odm/', 'zh'), '/zh/oem-odm/');
  assert.equal(languagePath('/hi/product-category/city/', 'pt'), '/pt/product-category/city/');
  assert.equal(languagePath('/product/demo/', 'hi'), '/hi/');
});

test('菜单与产品分类路径支持四种语言', () => {
  const endpoint = 'https://cms.example.com/graphql';
  const nodes = [
    { id: '1', parentId: null, label: 'Products', url: 'https://cms.example.com/products/', target: '' },
    { id: '2', parentId: '1', label: 'City', url: 'https://cms.example.com/product-category/city/', target: '' },
  ];
  assert.equal(buildMenuTree(nodes, endpoint, 'hi')[0].label, 'उत्पाद');
  assert.equal(buildMenuTree(nodes, endpoint, 'pt')[0].href, '/pt/products/');
  assert.equal(mapMenuUrl('https://cms.example.com/product-category/city/', endpoint, 'hi'), '/hi/product-category/city/');
  assert.deepEqual(productCategoryPaths([{ href: '/pt/product-category/city/' }], 'pt')[0].params, { slug: 'city' });
  const catalog = withAssignedProductCategories({
    categories: [],
    products: [{ slug: 'demo', categories: [{ id: '7', slug: 'city', name: 'City', href: '/product-category/city/' }] }],
  }, new Map(), 'hi');
  assert.equal(catalog.categories[0].href, '/hi/product-category/city/');
});
