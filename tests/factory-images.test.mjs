import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pageTranslations } from '../src/data/page-translations.mjs';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('八张本地工厂素材内容唯一，且全部接入对应页面', async () => {
  const files = await readdir(new URL('../src/assets/factory/', import.meta.url));
  assert.equal(files.length, 8);
  const hashes = await Promise.all(files.map(async file => createHash('sha256')
    .update(await readFile(new URL(`../src/assets/factory/${file}`, import.meta.url))).digest('hex')));
  assert.equal(new Set(hashes).size, 8);
  const photo = await read('src/components/FactoryPhoto.astro');
  for (const file of files) assert.ok(photo.includes(`../assets/factory/${file}`));
  const placements = {
    HomePage: ['workshop', 'warehouse'],
    AboutPage: ['staging', 'line', 'rows'],
    OemOdmPage: ['frames', 'assembly', 'workstation'],
  };
  for (const [page, keys] of Object.entries(placements)) {
    const source = await read(`src/components/pages/${page}.astro`);
    for (const key of keys) assert.ok(source.includes(`photo="${key}"`));
    if (page !== 'HomePage') assert.ok(!source.includes('images.unsplash.com'));
    for (const [, key] of source.matchAll(/\bt\('([^']+)'/g)) {
      assert.equal(pageTranslations[key]?.length, 3, `缺少三语翻译：${key}`);
    }
  }
});

test('工厂图片使用响应式本地优化，首屏优先，其余懒加载', async () => {
  const photo = await read('src/components/FactoryPhoto.astro');
  assert.match(photo, /import \{ Image \} from 'astro:assets'/);
  for (const attribute of ['width=', 'widths=', 'sizes=', 'alt=', 'format="webp"']) {
    assert.ok(photo.includes(attribute));
  }
  assert.match(photo, /loading=\{hero \? 'eager' : 'lazy'\}/);
  assert.match(photo, /fetchpriority=\{hero \? 'high' : 'auto'\}/);
  const home = await read('src/components/pages/HomePage.astro');
  assert.match(home, /photo="workshop"[^>]+ hero/);
  const css = await read('src/styles.css');
  assert.match(css, /\.hero\.factory-hero:before\{[^}]+background:linear-gradient[^}]+\}/);
  assert.match(css, /@media\(max-width:680px\)\{\.factory-split-image/);
});
