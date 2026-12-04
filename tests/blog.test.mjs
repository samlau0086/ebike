import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fetchPosts, normalizePost, normalizeBlogBanner, blogHeroImage, sanitizeArticle, filterPosts, paginatePosts, relatedPosts } from '../src/data/blog.mjs';
import { initBlogList } from '../src/scripts/blog.mjs';

const node = (slug = 'story') => ({ slug, title: 'News &amp; insights', date: '2026-09-30T12:00:00', content: '<p>文章内容</p>', excerpt: '<p>Electric mobility</p>', tags: { nodes: [{ slug: 'mobility', name: 'Mobility' }] } });
const response = (nodes, pageInfo = { hasNextPage: false }) => ({ ok: true, json: async () => ({ data: { posts: { nodes, pageInfo } } }) });

test('列表与详情 Banner 全宽且无右侧外扩，与透明页头开关无关', async () => {
  const styles = await readFile(new URL('../src/styles/blog.css', import.meta.url), 'utf8');
  const heroRules = [...styles.matchAll(/\.blog-hero\s*\{([^}]+)\}/g)].map(match => match[1]);
  assert.ok(heroRules.length > 0);
  assert.match(heroRules[0], /(?:^|;)width:100%;/);
  for (const rule of heroRules.slice(1)) assert.doesNotMatch(rule, /(?:^|;)width:/);
  assert.doesNotMatch(styles, /\.blog-hero:{1,2}after|right:\s*-/);
  assert.match(styles, /\.blog-hero-label\{[^}]*right:5%;/);
  for (const file of ['index.astro', '[slug].astro']) {
    const page = await readFile(new URL(`../src/pages/blog/${file}`, import.meta.url), 'utf8');
    assert.match(page, /<BlogHero(?:\s|\/)/);
  }
});

test('Banner 默认配置、自定义内容及明确关闭透明页头', () => {
  assert.deepEqual(normalizeBlogBanner(null), { image: blogHeroImage, title: 'NEWS & INSIGHTS', subtitle: 'The Hanchi journal', transparentHeader: true });
  const banner = normalizePost({ ...node(), hanchiBlogBanner: { bannerImage: { node: { sourceUrl: 'https://example.com/banner.jpg' } }, bannerTitle: '<b>Journal</b>', bannerSubtitle: 'Hanchi &amp; news', transparentHeader: false } }).banner;
  assert.deepEqual(banner, { image: 'https://example.com/banner.jpg', title: 'Journal', subtitle: 'Hanchi & news', transparentHeader: false });
  assert.equal(normalizeBlogBanner({ bannerImage: { node: { sourceUrl: 'javascript:alert(1)' } } }).image, blogHeroImage);
});

test('Banner 字段组缺失时重试，保持原生文章及后续分页', async () => {
  let calls = 0;
  const posts = await fetchPosts('endpoint', async (_endpoint, options) => {
    const body = JSON.parse(options.body);
    calls++;
    if (calls === 1) {
      assert.match(body.query, /hanchiBlogBanner/);
      return { ok: true, json: async () => ({ errors: [{ message: 'Cannot query field "hanchiBlogBanner" on type "Post".' }] }) };
    }
    assert.doesNotMatch(body.query, /hanchiBlogBanner/);
    assert.equal(body.variables.after, calls === 2 ? null : 'cursor');
    return response([node(String(calls))], { hasNextPage: calls === 2, endCursor: 'cursor' });
  });
  assert.equal(posts.length, 2);
  assert.equal(posts[0].banner.transparentHeader, true);
  await assert.rejects(fetchPosts('endpoint', async () => ({ ok: true, json: async () => ({ errors: [{ message: 'Cannot query field "bannerTitle" on type "HanchiBlogBanner".' }] }) })), /bannerTitle/);
});

test('ACF 导入定义与页面接线一致且字段 key 唯一', async () => {
  const groups = JSON.parse(await readFile(new URL('../docs/acf-blog-banner.json', import.meta.url), 'utf8'));
  const [group] = groups;
  assert.equal(group.graphql_field_name, 'HanchiBlogBanner');
  assert.equal(group.show_in_graphql, 1);
  assert.equal(group.location[0][0].value, 'post');
  assert.deepEqual(group.fields.map(field => field.graphql_field_name), ['bannerImage', 'bannerTitle', 'bannerSubtitle', 'transparentHeader']);
  assert.equal(group.fields[3].default_value, 1);
  assert.ok(group.fields.every(field => field.show_in_graphql === 1));
  const allKeys = [];
  const collect = value => { if (!value || typeof value !== 'object') return; if (value.key) allKeys.push(value.key); Object.values(value).forEach(collect); };
  for (const file of ['acf-blog-banner.json', 'acf-product-detail.json', 'acf-product-category.json']) collect(JSON.parse(await readFile(new URL(`../docs/${file}`, import.meta.url), 'utf8')));
  assert.equal(new Set(allKeys).size, allKeys.length);
  const page = await readFile(new URL('../src/pages/blog/[slug].astro', import.meta.url), 'utf8');
  assert.match(page, /<Header transparent=\{post.banner.transparentHeader\}/);
  assert.match(page, /<BlogHero image=\{post.banner.image\}/);
  assert.equal((page.match(/<h1[> ]/g) || []).length, 1);
});

test('文章详情移除悬浮工具栏并保留正文返回与分享入口', async () => {
  const page = await readFile(new URL('../src/pages/blog/[slug].astro', import.meta.url), 'utf8');
  const styles = await readFile(new URL('../src/styles/blog.css', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /blog-tools|data-blog-top|Back to top|Contact Hanchi/);
  assert.doesNotMatch(styles, /blog-tools/);
  assert.match(page, /← All articles/);
  assert.match(page, /data-blog-share/);
});

test('文章数据保留实际元信息并处理缺图缺作者', () => {
  const post = normalizePost(node('新闻'));
  assert.equal(post.title, 'News & insights');
  assert.equal(post.href, '/blog/%E6%96%B0%E9%97%BB/');
  assert.equal(post.dateLabel, 'Sep 30, 2026');
  assert.equal(post.image, null);
  assert.equal(post.author, '');
  assert.equal(normalizePost({ ...node(), date: null }).dateLabel, '');
  for (const slug of ['../test', '..', 'a?b', 'a\\b', 'a#b']) assert.throws(() => normalizePost(node(slug)));
  assert.equal(normalizePost({ ...node(), featuredImage: { node: { sourceUrl: 'javascript:alert(1)' } } }).image, null);
});

test('正文白名单保留排版并移除脚本、事件、iframe、危险链接和样式', () => {
  const html = sanitizeArticle('<script>alert(1)</script><h2>标题</h2><p onclick="alert(1)" style="position:fixed">正文</p><img src="https://example.com/a.jpg" onerror="alert(1)"><img src="data:image/svg+xml,bad"><a href="javascript:alert(1)">危险链接</a><iframe src="https://example.com"></iframe><table><tr><td>单元格</td></tr></table>');
  assert.match(html, /<h2>标题<\/h2>/);
  assert.match(html, /<table>/);
  assert.match(html, /loading="lazy"/);
  assert.doesNotMatch(html, /script|onclick|onerror|iframe|javascript:|data:|style=/);
});

test('读取所有文章分页并明确查询公开文章', async () => {
  let calls = 0;
  const posts = await fetchPosts('https://example.com/graphql', async (_endpoint, options) => {
    const body = JSON.parse(options.body);
    assert.match(body.query, /status: PUBLISH/);
    calls++;
    assert.equal(body.variables.after, calls === 1 ? null : 'cursor');
    return response([node(String(calls))], { hasNextPage: calls === 1, endCursor: 'cursor' });
  });
  assert.equal(posts.length, 2);
  assert.deepEqual(await fetchPosts('endpoint', async () => response([])), []);
});

test('查询失败、错误结构、重复游标及重复 slug 不静默通过', async () => {
  await assert.rejects(fetchPosts('endpoint', async () => ({ ok: false, status: 503 })), /503/);
  await assert.rejects(fetchPosts('endpoint', async () => ({ ok: true, json: async () => ({ errors: [{ message: '错误' }] }) })), /错误/);
  await assert.rejects(fetchPosts('endpoint', async () => ({ ok: true, json: async () => ({ data: {} }) })), /数据无效/);
  await assert.rejects(fetchPosts('endpoint', async () => response([node()], { hasNextPage: true, endCursor: 'same' })), /游标/);
  await assert.rejects(fetchPosts('endpoint', async () => response([node(), node()])), /重复/);
});

test('搜索大小写、多词、标签和分页边界', () => {
  const posts = Array.from({ length: 14 }, (_, i) => normalizePost(node(String(i))));
  assert.equal(filterPosts(posts, '  ELECTRIC insights ').length, 14);
  assert.equal(filterPosts(posts, 'nothing').length, 0);
  assert.equal(filterPosts(posts, '', 'mobility').length, 14);
  assert.equal(filterPosts(posts, '', 'unknown').length, 0);
  assert.equal(paginatePosts(posts, 2).items.length, 6);
  assert.equal(paginatePosts(posts, 999).current, 3);
  assert.equal(paginatePosts(posts, -1).current, 1);
  assert.equal(paginatePosts(posts, 'bad').current, 1);
  assert.deepEqual(paginatePosts([], 99), { items: [], current: 1, total: 1 });
});

test('相关文章排除当前项并优先共同标签', () => {
  const current = normalizePost(node('current'));
  const noTag = { ...normalizePost(node('other')), tags: [] };
  const sameTag = normalizePost(node('related'));
  assert.deepEqual(relatedPosts([current, noTag, sameTag], current).map(post => post.slug), ['related', 'other']);
});

test('列表交互保留标签、重置页码、支持翻页与历史恢复', () => {
  const saved = Object.fromEntries(['document', 'location', 'history', 'window'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const posts = Array.from({ length: 14 }, (_, i) => normalizePost(node(String(i))));
  const cards = posts.map(post => ({ dataset: { slug: post.slug }, hidden: false }));
  const input = { value: '' }, form = {}, empty = {}, status = {}, count = {};
  const pagination = { children: [], replaceChildren() { this.children = []; }, append(child) { this.children.push(child); }, querySelector() { return this.children.find(child => child.current); } };
  const elements = { '#blog-search': input, '.blog-search': form, '[data-blog-empty]': empty, '[data-blog-status]': status, '[data-blog-count]': count, '[data-blog-pagination]': pagination };
  const root = { querySelector: key => elements[key], querySelectorAll: () => cards, scrollIntoView() {} };
  form.addEventListener = (_event, handler) => { form.submit = handler; };
  const listeners = {};
  const navigate = value => { const url = new URL(value, globalThis.location.href); globalThis.location = { href: url.href, search: url.search }; };
  try {
    Object.defineProperty(globalThis, 'location', { configurable: true, writable: true, value: { href: 'https://example.com/blog/?tag=mobility&page=2', search: '?tag=mobility&page=2' } });
    Object.defineProperty(globalThis, 'history', { configurable: true, value: { pushState: (_state, _title, url) => navigate(url) } });
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { addEventListener: (event, handler) => { listeners[event] = handler; } } });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: {
      querySelector: key => key === '[data-blog-list]' ? root : { textContent: JSON.stringify(posts) },
      createElement: () => ({ setAttribute(key) { if (key === 'aria-current') this.current = true; }, addEventListener(_event, handler) { this.click = handler; }, focus() {} }),
    } });
    initBlogList();
    assert.deepEqual(cards.filter(card => !card.hidden).map(card => card.dataset.slug), ['6', '7', '8', '9', '10', '11']);
    input.value = 'news';
    form.submit({ preventDefault() {} });
    assert.equal(new URL(location.href).searchParams.get('tag'), 'mobility');
    assert.equal(new URL(location.href).searchParams.get('page'), null);
    assert.equal(cards.filter(card => !card.hidden).length, 6);
    pagination.children.find(link => link.textContent === '→').click({ button: 0, preventDefault() {} });
    assert.equal(new URL(location.href).searchParams.get('page'), '2');
    navigate('/blog/?q=missing'); listeners.popstate();
    assert.equal(empty.hidden, false);
    assert.equal(input.value, 'missing');
    navigate('/blog/'); listeners.popstate();
    assert.equal(input.value, '');
    assert.equal(empty.hidden, true);
    assert.equal(status.hidden, true);
  } finally {
    for (const [key, descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
