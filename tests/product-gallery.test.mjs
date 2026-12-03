import test from 'node:test';
import assert from 'node:assert/strict';
import { initProductGallery } from '../src/scripts/product-gallery.mjs';

// 只模拟图集需要的 DOM 接口，执行真实事件处理函数。
function fixture(empty = false) {
  function element(dataset = {}) {
    const listeners = {}, attrs = {};
    return { dataset, children: [], hidden: false,
      append(child) { this.children.push(child); },
      replaceChildren() { this.children = []; },
      setAttribute(name, value) { attrs[name] = value; },
      getAttribute(name) { return attrs[name]; },
      addEventListener(name, fn) { listeners[name] = fn; },
      emit(name, event = {}) { listeners[name]?.({ target: this, preventDefault() {}, ...event }); },
      closest() { return this; },
      querySelectorAll() { return this.children; },
    };
  }
  const image = empty ? null : element();
  const thumbs = element(), previous = element(), next = element(), gallery = element(), selected = element(), title = element();
  const colors = [element({ colorIndex: '0' }), element({ colorIndex: '1' })];
  const data = { gallery: empty ? [] : [{ src: 'main', alt: 'Main' }, { src: 'side', alt: 'Side' }], colors: [
    { specificationTitle: 'Battery options', name: 'Green', images: empty ? [] : [{ src: 'green', alt: 'Green' }] }, { name: 'White', images: [] },
  ] };
  thumbs.children = data.gallery.map((_, i) => element({ imageIndex: String(i) }));
  const root = { querySelector: selector => ({ '[data-product-gallery]': { textContent: JSON.stringify(data) }, '[data-main-image]': image, '[data-thumbnails]': thumbs, '[data-gallery-prev]': previous, '[data-gallery-next]': next, '.product-gallery': gallery, '[data-selected-color]': selected, '[data-specification-title]': title })[selector], querySelectorAll: () => colors };
  const originalDocument = globalThis.document;
  globalThis.document = { createElement: () => element() };
  initProductGallery(root);
  return { image, thumbs, previous, next, gallery, colors, selected, title, restore() { globalThis.document = originalDocument; } };
}

test('缩略图、循环箭头与左右方向键同步选中图像', () => {
  const f = fixture();
  try {
    f.thumbs.emit('click', { target: f.thumbs.children[1] });
    assert.equal(f.image.src, 'side');
    f.next.emit('click');
    assert.equal(f.image.src, 'main');
    f.previous.emit('click');
    assert.equal(f.image.src, 'side');
    f.gallery.emit('keydown', { key: 'ArrowRight' });
    assert.equal(f.image.src, 'main');
    assert.equal(f.thumbs.children[0].getAttribute('aria-pressed'), 'true');
    f.gallery.emit('keydown', { key: 'ArrowLeft' });
    assert.equal(f.image.alt, 'Side');
  } finally { f.restore(); }
});

test('切换配色重建缩略图、更新名称并支持无配色图时回退', () => {
  const f = fixture();
  try {
    f.colors[0].emit('click');
    assert.equal(f.image.src, 'green');
    assert.equal(f.selected.textContent, 'Green');
    assert.equal(f.title.textContent, 'Battery options');
    assert.equal(f.thumbs.children.length, 1);
    assert.equal(f.next.hidden, true);
    f.colors[1].emit('click');
    assert.equal(f.title.textContent, 'Available specifications');
    assert.equal(f.image.src, 'main');
    assert.equal(f.next.hidden, false);
    assert.equal(f.thumbs.children.length, 2);
    assert.equal(f.colors[0].getAttribute('aria-pressed'), 'false');
    assert.equal(f.colors[1].getAttribute('aria-pressed'), 'true');
  } finally { f.restore(); }
});

test('无图产品的箭头、键盘与配色事件不会崩溃', () => {
  const f = fixture(true);
  try {
    f.next.emit('click'); f.previous.emit('click');
    f.gallery.emit('keydown', { key: 'ArrowLeft' });
    f.colors[0].emit('click');
    assert.equal(f.thumbs.children.length, 0);
    assert.equal(f.next.hidden, true);
  } finally { f.restore(); }
});
