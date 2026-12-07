import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initLanguageSwitcher } from '../src/scripts/language-switcher.mjs';

function fixture() {
  const events = new Map(), clicks = new Map(), documentEvents = new Map();
  const trigger = { addEventListener: (name, listener) => clicks.set(name, listener), focus: () => { trigger.focused = true; } };
  const option = {};
  const switcher = {
    open: false,
    querySelector: () => trigger,
    addEventListener: (name, listener) => events.set(name, listener),
    contains: target => [trigger, option].includes(target),
  };
  initLanguageSwitcher({
    querySelectorAll: () => [switcher],
    addEventListener: (name, listener) => documentEvents.set(name, listener),
  });
  return { switcher, trigger, option, events, clicks, documentEvents };
}

test('鼠标悬停展开、移出收起，悬停点击不切换原生状态', () => {
  const f = fixture();
  f.events.get('pointerenter')({ pointerType: 'mouse' });
  assert.equal(f.switcher.open, true);
  let prevented = false;
  f.clicks.get('click')({ detail: 1, preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  f.events.get('pointerleave')({ pointerType: 'mouse' });
  assert.equal(f.switcher.open, false);
});

test('触屏不触发悬停，触屏点击和键盘激活保留原生行为', () => {
  const f = fixture();
  f.events.get('pointerenter')({ pointerType: 'touch' });
  assert.equal(f.switcher.open, false);
  const fail = () => assert.fail('不能阻止原生点击');
  f.clicks.get('click')({ detail: 1, preventDefault: fail });
  f.switcher.open = true;
  f.events.get('pointerleave')({ pointerType: 'touch' });
  assert.equal(f.switcher.open, true);
  f.events.get('pointerenter')({ pointerType: 'mouse' });
  f.clicks.get('click')({ detail: 0, preventDefault: fail });
});

test('内部焦点移动不关闭，焦点移出与外部点击关闭', () => {
  const f = fixture();
  f.switcher.open = true;
  f.events.get('focusout')({ relatedTarget: f.option });
  assert.equal(f.switcher.open, true);
  f.events.get('focusout')({ relatedTarget: null });
  assert.equal(f.switcher.open, false);
  f.switcher.open = true;
  f.documentEvents.get('pointerdown')({ target: f.option });
  assert.equal(f.switcher.open, true);
  f.documentEvents.get('pointerdown')({ target: {} });
  assert.equal(f.switcher.open, false);
});

test('Escape 关闭并恢复入口焦点', () => {
  const f = fixture();
  f.switcher.open = true;
  let prevented = false;
  f.events.get('keydown')({ key: 'Escape', preventDefault: () => { prevented = true; } });
  assert.equal(f.switcher.open, false);
  assert.equal(f.trigger.focused, true);
  assert.equal(prevented, true);
});

test('页头初始化语言交互，下拉状态及箭头共用 open，间隙提供悬停桥接', async () => {
  const header = await readFile(new URL('../src/components/Header.astro', import.meta.url), 'utf8');
  const css = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(header, /initLanguageSwitcher\(\)/);
  assert.match(css, /\.language-switcher\[open\] \.language-dropdown\{display:block\}/);
  assert.match(css, /\.language-switcher\[open\] \.language-chevron\{transform:rotate\(180deg\)\}/);
  assert.match(css, /\.language-dropdown::before\{[^}]*top:-10px;[^}]*height:10px/);
  assert.doesNotMatch(css, /\.language-switcher:(?:hover|focus-within) \.language-dropdown\{display:block/);
});

test('Blog 语言下拉展开不取消透明页头白字，白字与按钮使用相同的背景切换条件', async () => {
  const css = await readFile(new URL('../src/styles/blog.css', import.meta.url), 'utf8');
  const whiteText = css.match(/(body:has\(\.blog-hero\)[^\n]+) :is\(([^\n]+)\)\{color:#fff\}/);
  const quoteButton = css.match(/(body:has\(\.blog-hero\)[^\n]+) \.btn-dark\{/);
  assert.ok(whiteText);
  assert.ok(quoteButton);
  assert.equal(whiteText[1], quoteButton[1]);
  assert.doesNotMatch(whiteText[1], /language-switcher/);
  for (const selector of ['.brand-name', '.brand-name span', 'nav a', '.nav-product-trigger', '.lang-switch', '.search-toggle', '.menu-toggle']) {
    assert.ok(whiteText[2].split(',').includes(selector), `缺少透明页头白字规则：${selector}`);
  }
  assert.doesNotMatch(whiteText[2], /language-option|language-dropdown/);
  for (const state of ['.is-scrolled', '.nav-open', '.nav-product-trigger[aria-expanded="true"]', '.search-toggle[aria-expanded="true"]', '.primary-submenu[open]']) {
    assert.ok(whiteText[1].includes(state), `缺少页头背景切换条件：${state}`);
  }
});
