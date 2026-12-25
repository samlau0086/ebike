import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { productNodes, menuNodes, connection } from './fixtures/product-i18n.mjs';

// 显式启用：不连接真实 WordPress，独立目录构建，不覆盖常规 dist。
test('隔离静态构建生成真实四语详情、卡片、菜单、搜索与语言切换链接', { skip: process.env.PRODUCT_I18N_BUILD_TEST !== '1', timeout: 120000 }, async () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const temporary = await mkdtemp(join(tmpdir(), 'ebike-product-i18n-'));
  const output = join(temporary, 'dist');
  const calls = new Map();
  const server = createServer(async (request, response) => {
    try {
      let body = '';
      for await (const chunk of request) body += chunk;
      const { query } = JSON.parse(body);
      const operation = /query (\w+)/.exec(query)?.[1];
      calls.set(operation, (calls.get(operation) || 0) + 1);
      const data = operation === 'ProductDetails' ? { products: connection(productNodes) }
        : operation === 'PrimaryMenu' ? { menu: { menuItems: connection(menuNodes) } }
        : operation === 'CategoryContent' ? { productCategories: connection([]) }
        : operation === 'BlogPosts' ? { posts: connection([]) } : null;
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify(data ? { data } : { errors: [{ message: `未预期的测试查询：${operation}` }] }));
    } catch {
      response.statusCode = 500;
      response.end('{}');
    }
  });
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const endpoint = `http://127.0.0.1:${server.address().port}/graphql`;
    await new Promise((resolveBuild, reject) => {
      const child = spawn(process.execPath, [join(root, 'node_modules/astro/bin/astro.mjs'), 'build', '--outDir', output], {
        cwd: root, env: { ...process.env, WORDPRESS_GRAPHQL_URL: endpoint }, stdio: ['ignore', 'pipe', 'pipe'],
      });
      let log = '';
      child.stdout.on('data', chunk => { log += chunk; });
      child.stderr.on('data', chunk => { log += chunk; });
      child.once('error', reject);
      child.once('close', code => code === 0 ? resolveBuild() : reject(new Error(`隔离构建失败（${code}）：\n${log}`)));
    });
    const html = path => readFile(join(output, path, 'index.html'), 'utf8');
    const variants = [
      ['en', 'product/bike', 'English model', 'en', '/product/bike/'],
      ['zh', 'zh/product/zh-bike', '中文车型', 'zh-CN', '/zh/product/zh-bike/'],
      ['hi', 'hi/product/bike', 'हिन्दी मॉडल', 'hi', '/hi/product/bike/'],
      ['pt', 'pt/product/modelo', 'Modelo português', 'pt', '/pt/product/modelo/'],
    ];
    for (const [lang, path, name, htmlLang, href] of variants) {
      const detail = await html(path);
      assert.ok(detail.includes(`<html lang="${htmlLang}"`));
      assert.ok(detail.includes(`<h1>${name}</h1>`));
      for (const [, , , , target] of variants) assert.ok(detail.includes(`href="${target}"`), `${path} 缺少语言切换 ${target}`);
      const prefix = lang === 'en' ? '' : `${lang}/`;
      const home = await html(prefix);
      const engineering = home.match(/<section class="section engineering-section"[\s\S]*?<\/section>/)?.[0];
      assert.ok(engineering, `${lang} 首页缺少独立工程机械区域`);
      assert.equal((engineering.match(/data-carousel-slide=/g) || []).length, 7);
      const contactPage = await html(`${prefix}contact`);
      assert.ok(contactPage.includes('https://wa.me/8617513215707'), `${lang} 联系页缺少 WhatsApp 入口`);
      assert.ok(contactPage.includes('whatsapp-qr'), `${lang} 联系页缺少 WhatsApp 二维码`);
      const catalog = await html(`${prefix}products`);
      assert.ok(catalog.includes(`class="catalog-more" href="${href}"`));
      assert.ok(catalog.includes(`href="${href}?ref=menu#specs"`));
      assert.ok(catalog.includes('href="/product/english-only/"'));
      const category = await html(`${prefix}product-category/city`);
      assert.ok(category.includes(`class="catalog-more" href="${href}"`));
      const index = JSON.parse(await readFile(join(output, `search-index/${lang}.json`), 'utf8'));
      assert.deepEqual(index.filter(item => item.type === 'product').map(item => item.url), [href, '/product/english-only/']);
      for (const entry of index) await access(join(output, decodeURIComponent(entry.url), 'index.html'));
    }
    const fallback = await html('product/english-only');
    for (const lang of ['zh', 'hi', 'pt']) {
      assert.ok(fallback.includes(`href="/${lang}/products/" hreflang="${lang}"`));
      await assert.rejects(access(join(output, lang, 'product/english-only/index.html')));
    }
    await assert.rejects(access(join(output, 'zh/product/draft-bike/index.html')));
    assert.equal(calls.get('ProductDetails'), 1, '构建只读取一次跨语言产品快照');
  } finally {
    await new Promise(resolveClose => server.close(resolveClose));
    // 只清理本测试创建的随机临时目录。
    assert.ok(resolve(temporary).startsWith(resolve(tmpdir()) + (process.platform === 'win32' ? '\\' : '/')));
    await rm(temporary, { recursive: true, force: true });
  }
});
