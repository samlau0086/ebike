import test from 'node:test';
import assert from 'node:assert/strict';
import { initHeaderScroll } from '../src/scripts/header-scroll.mjs';

function fixture(enabled = true, scrollY = 0) {
  const classes = new Set(), listeners = new Map();
  const header = { classList: { toggle: (name, active) => active ? classes.add(name) : classes.delete(name) } };
  const view = { scrollY, addEventListener: (name, listener, options) => listeners.set(name, { listener, options }) };
  return { root: { querySelector: () => enabled ? header : null, defaultView: view }, view, classes, listeners };
}

test('透明页头顶部、滚动、回顶与历史恢复同步', () => {
  const f = fixture();
  initHeaderScroll(f.root);
  assert.equal(f.classes.has('is-scrolled'), false);
  assert.equal(f.listeners.get('scroll').options.passive, true);
  f.view.scrollY = 1;
  f.listeners.get('scroll').listener();
  assert.equal(f.classes.has('is-scrolled'), true);
  f.view.scrollY = 0;
  f.listeners.get('scroll').listener();
  assert.equal(f.classes.has('is-scrolled'), false);
  f.view.scrollY = 200;
  f.listeners.get('pageshow').listener();
  assert.equal(f.classes.has('is-scrolled'), true);
});

test('初始化时已滚动立即恢复底色，关闭开关不注册监听', () => {
  const scrolled = fixture(true, 400);
  initHeaderScroll(scrolled.root);
  assert.equal(scrolled.classes.has('is-scrolled'), true);
  const normal = fixture(false);
  initHeaderScroll(normal.root);
  assert.equal(normal.listeners.size, 0);
});
