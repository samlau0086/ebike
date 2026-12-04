import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildSearchIndex } from '../src/data/search-index.mjs';
import { normalizeQuery, searchContent } from '../src/data/search.mjs';
import { createSearchLoader, initSearchDropdown, initSearchPage } from '../src/scripts/search.mjs';

const page = (title = 'Electric bike') => ({ lang: 'en', title, description: 'Daily commute', keywords: 'sku-123', url: '/product/bike/' });
const tick = () => new Promise(resolve => setTimeout(resolve, 10));
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };

test('透明页头搜索面板不裁切联想列表，滚动与视口限高由列表承担', async () => {
  const css = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
  const panelRules = [...css.matchAll(/\.site-header-transparent\+\.search-panel\{([^}]+)\}/g)].map(match => match[1]);
  assert.ok(panelRules.some(rule => /overflow:visible/.test(rule)));
  assert.ok(panelRules.every(rule => !/overflow(?:-[xy])?:(?:auto|scroll|hidden|clip)/.test(rule)));
  assert.match(css, /\.search-dropdown\{[^}]*overflow:auto/);
  assert.match(css, /\.site-header-transparent\+\.search-panel \.search-dropdown\{[^}]*100dvh - 210px/);
  assert.match(css, /@media\(max-width:680px\)\{\.site-header-transparent\+\.search-panel\{top:72px\}\.site-header-transparent\+\.search-panel \.search-dropdown\{[^}]*100dvh - 180px/);
});

test('构建索引收录实际产品、菜单分类和文章，中文共享后台原文且路径去重', () => {
  const products = [{ slug: '测试 bike', name: 'City 100', sku: 'HC100', description: 'City commute', gallery: [{ src: 'https://example.com/bike.jpg' }], catalogParameters: ['48V'] }];
  const posts = [{ title: 'Factory news', href: '/blog/factory/', excerpt: 'New line', content: '<p>Assembly testing</p>', tags: [{ name: 'Export' }] }];
  const categories = [{ name: 'City', href: '/zh/product-category/city/', description: '<b>Daily rides</b>' }, { name: '外链', href: 'https://other.test/' }, { name: '重复', href: '/zh/product-category/city/' }];
  const index = buildSearchIndex(products, posts, categories, 'zh');
  assert.ok(index.every(entry => entry.lang === 'zh'));
  assert.equal(searchContent('HC100', 'zh', index)[0].url, '/product/%E6%B5%8B%E8%AF%95%20bike/');
  assert.equal(searchContent('48V', 'zh', index)[0].title, 'City 100');
  assert.equal(searchContent('Assembly Export', 'zh', index)[0].url, '/blog/factory/');
  assert.equal(index.filter(entry => entry.url === '/zh/product-category/city/').length, 1);
  assert.equal(index.some(entry => entry.url.startsWith('https:')), false);
  assert.equal(index.some(entry => entry.url === '/about/'), false);
  assert.equal(index.filter(entry => entry.type === 'article')[0].keywords.includes('<p>'), false);
});

test('查询长度限制、非字符串与空输入均受控', () => {
  assert.equal(normalizeQuery('  city  '), 'city');
  assert.equal(normalizeQuery('x'.repeat(121)).length, 120);
  assert.equal(normalizeQuery(null), '');
  assert.deepEqual(searchContent(undefined), []);
});

test('AJAX 请求合并缓存、语言隔离与失败后重试', async () => {
  let calls = 0;
  const load = createSearchLoader(async url => {
    calls++;
    const lang = url.includes('/zh.') ? 'zh' : 'en';
    return { ok: true, json: async () => [{ ...page(), lang }] };
  });
  const first = load('en');
  assert.equal(first, load('en'));
  await first; await load('en'); await load('zh');
  assert.equal(calls, 2);
  let attempts = 0;
  const retry = createSearchLoader(async () => {
    if (++attempts === 1) throw new Error('断网');
    return { ok: true, json: async () => [page()] };
  });
  await assert.rejects(retry('en'), /断网/);
  assert.equal((await retry('en')).length, 1);
});

test('HTTP、JSON 结构与不安全跳转地址不接受', async () => {
  for (const response of [
    { ok: false }, { ok: true, json: async () => ({}) },
    ...[null, { ...page(), lang: 'zh' }, { ...page(), url: '//evil.test/' }, { ...page(), url: 'javascript:alert(1)' }, { ...page(), url: '/\\evil.test' }].map(value => ({ ok: true, json: async () => [value] })),
  ]) await assert.rejects(createSearchLoader(async () => response)('en'));
});

// 轻量 DOM 替身只实现本模块使用的接口，验证异步状态和真实事件处理器。
class Element {
  constructor() { this.children = []; this.attrs = {}; this.handlers = {}; this.dataset = {}; this.hidden = false; this.value = ''; }
  setAttribute(key, value) { this.attrs[key] = value; }
  getAttribute(key) { return this.attrs[key]; }
  removeAttribute(key) { delete this.attrs[key]; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  addEventListener(name, fn) { (this.handlers[name] ||= []).push(fn); }
  fire(name, event = {}) { event.preventDefault ||= () => { event.prevented = true; }; event.stopPropagation ||= () => { event.stopped = true; }; for (const fn of this.handlers[name] || []) fn(event); return event; }
}

function setup(load) {
  const input = new Element(), dropdown = new Element(), status = new Element(), options = new Element(), all = new Element();
  input.id = 'search'; dropdown.hidden = true;
  const elements = { 'input[name="q"]': input, '[data-search-dropdown]': dropdown, '[data-search-status]': status, '[data-search-options]': options, '[data-search-all]': all };
  const form = new Element(); form.querySelector = selector => elements[selector]; form.attrs.action = '/search/';
  form.contains = element => Object.values(elements).includes(element);
  const doc = new Element(); doc.createElement = () => new Element();
  const assigned = [];
  const win = { location: { assign: href => assigned.push(href) } };
  initSearchDropdown(form, { doc, win, load, delay: 0 });
  const type = value => { input.value = value; input.fire('input'); };
  return { form, input, dropdown, status, options, all, doc, type, assigned };
}

test('下拉最多五项、全部结果入口、键盘循环与 Enter 跳转', async () => {
  const ui = setup(async () => Array.from({ length: 8 }, (_, i) => ({ ...page(`Bike ${i}`), url: `/product/bike-${i}/` })));
  ui.type('bike'); await tick();
  assert.equal(ui.dropdown.hidden, false);
  assert.equal(ui.options.children.length, 5);
  assert.equal(ui.all.href, '/search/?q=bike');
  assert.equal(ui.input.attrs['aria-busy'], 'false');
  ui.input.fire('keydown', { key: 'ArrowUp' });
  assert.equal(ui.input.attrs['aria-activedescendant'], 'search-option-4');
  ui.input.fire('keydown', { key: 'ArrowDown' });
  assert.equal(ui.input.attrs['aria-activedescendant'], 'search-option-0');
  assert.equal(ui.options.children[0].attrs['aria-selected'], 'true');
  ui.input.fire('keydown', { key: 'Enter' });
  assert.deepEqual(ui.assigned, ['/product/bike-0/']);
});

test('防抖、输入法合成、清空和纯空白提交', async () => {
  let calls = 0;
  const ui = setup(async () => { calls++; return [page()]; });
  ui.type('b'); ui.type('bi'); ui.type('bike'); await tick();
  assert.equal(calls, 1);
  ui.input.fire('compositionstart'); ui.type('电'); await tick();
  assert.equal(calls, 1);
  ui.input.fire('compositionend'); await tick();
  assert.equal(calls, 2);
  ui.type('  '); await tick();
  assert.equal(ui.dropdown.hidden, true);
  assert.equal(ui.form.fire('submit').prevented, true);
});

test('异步旧请求不能覆盖新词，清空与关闭后不能重新展开', async () => {
  const old = deferred(), latest = deferred(); let calls = 0;
  const ui = setup(() => ++calls === 1 ? old.promise : latest.promise);
  ui.type('old'); await tick(); ui.type('new'); await tick();
  latest.resolve([page('New bike')]); await tick();
  assert.equal(ui.options.children[0].children[0].children[0].textContent, 'New bike');
  old.resolve([page('Old bike')]); await tick();
  assert.equal(ui.options.children[0].children[0].children[0].textContent, 'New bike');
  for (const close of [ui => ui.type(''), ui => ui.form.fire('search:close'), ui => ui.input.fire('keydown', { key: 'Escape' })]) {
    const pending = deferred(); const current = setup(() => pending.promise);
    current.type('bike'); await tick(); close(current); pending.resolve([page()]); await tick();
    assert.equal(current.dropdown.hidden, true);
    assert.equal(current.input.attrs['aria-expanded'], 'false');
  }
});

test('无结果、失败重试、点击外部与焦点离开均正确处理', async () => {
  let calls = 0;
  const ui = setup(async () => { if (++calls === 1) throw new Error('失败'); return []; });
  ui.type('bike'); await tick(); assert.match(ui.status.textContent, /unavailable/);
  ui.type('other'); await tick(); assert.match(ui.status.textContent, /No results/);
  assert.equal(ui.all.hidden, true);
  ui.doc.fire('click', { target: new Element() }); assert.equal(ui.dropdown.hidden, true);
  ui.input.fire('focus'); await tick();
  ui.form.fire('focusout', { relatedTarget: new Element() }); assert.equal(ui.dropdown.hidden, true);
});

test('结果页复用异步索引、纯文本渲染和加载失败重试', async () => {
  const root = new Element(), input = new Element(), summary = new Element(), list = new Element();
  root.dataset.lang = 'en';
  root.querySelector = selector => ({ 'input[name="q"]': input, '[data-search-summary]': summary, '[data-search-results]': list })[selector];
  const doc = { querySelector: () => root, createElement: () => new Element() };
  const win = { location: { search: '?q=bike' } }; let calls = 0;
  const load = async () => { if (++calls === 1) throw new Error('失败'); return [page('<script>bike</script>')]; };
  await initSearchPage({ doc, win, load }); assert.match(summary.textContent, /unavailable/);
  list.children[0].fire('click'); await tick();
  assert.equal(input.value, 'bike');
  assert.equal(summary.textContent, '1 results found.');
  assert.equal(list.children[0].children[0].children[0].children[0].textContent, '<script>bike</script>');
  assert.equal(list.attrs['aria-busy'], 'false');
});
