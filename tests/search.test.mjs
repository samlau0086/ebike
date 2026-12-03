import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { searchContent, searchPages } from '../src/data/search.mjs';

test('空白查询不返回结果', () => {
  assert.deepEqual(searchContent('  '), []);
});
test('关键词忽略大小写和首尾空白，标题匹配优先', () => {
  assert.equal(searchContent('  ELECTRIC BICYCLES  ')[0].url, '/products/electric-bicycles/');
});
test('多个关键词必须全部匹配，支持同义关键词', () => {
  assert.equal(searchContent('electric scooter')[0].url, '/products/electric-two-wheelers/');
  assert.equal(searchContent('ebike')[0].url, '/products/electric-bicycles/');
  assert.deepEqual(searchContent('electric nonexistent'), []);
});
test('中英文搜索隔离', () => {
  assert.equal(searchContent('电动自行车', 'zh')[0].url, '/zh/products/');
  assert.ok(searchContent('OEM', 'zh').every(page => page.lang === 'zh'));
  assert.ok(searchContent('OEM').every(page => page.lang === 'en'));
});
test('特殊字符作为普通文本处理', () => {
  assert.deepEqual(searchContent('<script>alert(1)</script>'), []);
  assert.deepEqual(searchContent('['), []);
});
test('索引链接均指向实际页面，且同语言下不重复', () => {
  const urls = new Set();
  for (const page of searchPages) {
    const path = `../src/pages${page.url.slice(0, -1)}`;
    assert.ok(existsSync(new URL(`${path}.astro`, import.meta.url)) || existsSync(new URL(`${path}/index.astro`, import.meta.url)), page.url);
    assert.ok(!urls.has(page.url), page.url);
    urls.add(page.url);
  }
});
