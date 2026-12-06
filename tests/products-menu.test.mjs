import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initProductsMenu } from '../src/scripts/products-menu.mjs';

// 只模拟菜单使用到的 DOM 接口，测试真实初始化函数注册的事件行为。
function fixture(hover = true, desktop = true) {
  const root = { activeElement: null };
  function element(dataset = {}) {
    const listeners = new Map();
    const attributes = new Map();
    const classes = new Set();
    const node = {
      dataset, hidden: false, children: [],
      classList: {
        toggle(name, active) { if (active) classes.add(name); else classes.delete(name); },
        contains: name => classes.has(name),
      },
      setAttribute: (name, value) => attributes.set(name, value),
      getAttribute: name => attributes.get(name),
      addEventListener(name, callback) {
        if (!listeners.has(name)) listeners.set(name, []);
        listeners.get(name).push(callback);
      },
      emit(name, data = {}) {
        const event = { target: node, preventDefault() {}, ...data };
        for (const callback of listeners.get(name) ?? []) callback(event);
        return event;
      },
      contains: target => target === node || node.children.some(child => child.contains(target)),
      focus() { root.activeElement = node; node.emit('focus'); },
    };
    return node;
  }
  Object.assign(root, element());
  const trigger = element();
  const link = element();
  const entry = element();
  entry.children = [link, trigger];
  // 模拟入口内元素的悬停、焦点离开以及键盘冒泡。
  for (const node of [trigger, link]) {
    const emit = node.emit;
    node.emit = (name, data = {}) => {
      const event = emit(name, data);
      if (['pointerenter', 'pointerleave', 'focusout', 'keydown'].includes(name)) entry.emit(name, event);
      return event;
    };
  }
  const menu = element();
  const tabs = ['bikes', 'scooters', 'motorcycles'].map(megaTab => element({ megaTab }));
  const panels = tabs.map(tab => element({ megaPanel: tab.dataset.megaTab }));
  const subtabs = ['0-0', '0-1', '1-0'].map(megaSubtab => element({ megaSubtab, megaCategory: megaSubtab[0] }));
  const subpanels = subtabs.map(tab => element({ megaSubpanel: tab.dataset.megaSubtab, megaCategory: tab.dataset.megaCategory }));
  subpanels[1].hidden = true;
  menu.hidden = true;
  menu.children = [...tabs, ...panels, ...subtabs, ...subpanels];
  menu.querySelectorAll = selector => ({ '[data-mega-tab]': tabs, '[data-mega-panel]': panels, '[data-mega-subtab]': subtabs, '[data-mega-subpanel]': subpanels })[selector] ?? [];
  root.querySelector = selector => ({ '[data-products-toggle]': trigger, '[data-products-entry]': entry, '#products-mega': menu })[selector] ?? null;
  root.defaultView = {
    matchMedia: query => ({ matches: (!query.includes('min-width') || desktop) && (!query.includes('hover') || hover) }),
  };
  initProductsMenu(root);
  return { root, trigger, link, entry, menu, tabs, panels, subtabs, subpanels, outside: element() };
}

test('Products 一级文字保留真实链接及新标签页属性，点击不阻止跳转', () => {
  const header = readFileSync(new URL('../src/components/Header.astro', import.meta.url), 'utf8');
  assert.match(header, /data-products-entry><a href=\{item.href\} target=\{item.target === '_blank'[^>]+>\{item.label\}<\/a><button/);
  assert.match(header, /data-products-toggle aria-label=/);
  for (const desktop of [true, false]) {
    const { root, link, menu } = fixture(true, desktop);
    for (const modifiers of [{}, { ctrlKey: true }, { metaKey: true }, { pointerType: 'touch' }]) {
      let prevented = false;
      link.emit('click', { ...modifiers, preventDefault() { prevented = true; } });
      root.emit('click', { target: link });
      assert.equal(prevented, false);
      assert.equal(menu.hidden, true);
    }
  }
});

test('Products 文字悬停展开，焦点在文字和箭头间移动不关闭，方向键进入分类', () => {
  const { link, trigger, menu, tabs, root } = fixture();
  link.emit('pointerenter', { pointerType: 'mouse' });
  assert.equal(menu.hidden, false);
  link.emit('focusout', { relatedTarget: trigger });
  assert.equal(menu.hidden, false);
  let prevented = false;
  link.emit('keydown', { key: 'Enter', preventDefault() { prevented = true; } });
  assert.equal(prevented, false);
  link.emit('keydown', { key: 'ArrowDown', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(root.activeElement, tabs[0]);
});

test('Sub Tab 切换对应产品且不影响其他分类', () => {
  const { subtabs, subpanels } = fixture();
  subtabs[1].emit('pointerenter', { pointerType: 'mouse' });
  assert.deepEqual(subpanels.map(panel => panel.hidden), [true, false, false]);
  assert.equal(subtabs[1].getAttribute('aria-selected'), 'true');
  subtabs[0].focus();
  assert.deepEqual(subpanels.map(panel => panel.hidden), [false, true, false]);
  subtabs[1].emit('click');
  assert.deepEqual(subpanels.map(panel => panel.hidden), [true, false, false]);
});

test('触屏通过点击切换 Sub Tab', () => {
  const { subtabs, subpanels } = fixture(false);
  subtabs[1].emit('pointerenter', { pointerType: 'touch' });
  assert.equal(subpanels[1].hidden, true);
  subtabs[1].emit('click');
  assert.deepEqual(subpanels.map(panel => panel.hidden), [true, false, false]);
});

test('鼠标悬停入口直接展开，点击不会反向关闭', () => {
  const { trigger, menu } = fixture();
  trigger.emit('pointerenter', { pointerType: 'mouse' });
  assert.equal(menu.hidden, false);
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  trigger.emit('click', { pointerType: 'mouse', detail: 1 });
  assert.equal(menu.hidden, false);
});

test('悬停分类无需点击即可切换，并同步选中状态', () => {
  const { tabs, panels } = fixture();
  tabs[1].emit('pointerenter', { pointerType: 'mouse' });
  assert.deepEqual(panels.map(panel => panel.hidden), [true, false, true]);
  assert.deepEqual(tabs.map(tab => tab.getAttribute('aria-expanded')), ['false', 'true', 'false']);
  assert.equal(tabs[1].classList.contains('active'), true);
});

test('浏览器报告不支持 hover 时，桌面实际鼠标仍可展开、切换和延迟收起', async () => {
  const { trigger, menu, tabs, panels, subtabs, subpanels } = fixture(false);
  const mouse = { pointerType: 'mouse' };
  trigger.emit('pointerenter', mouse);
  assert.equal(menu.hidden, false);
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  trigger.emit('click', { ...mouse, detail: 1 });
  assert.equal(menu.hidden, false);
  tabs[1].emit('pointerenter', mouse);
  assert.deepEqual(panels.map(panel => panel.hidden), [true, false, true]);
  tabs[0].emit('pointerenter', mouse);
  subtabs[1].emit('pointerenter', mouse);
  assert.equal(subpanels[1].hidden, false);
  assert.equal(subtabs[1].getAttribute('aria-selected'), 'true');
  trigger.emit('pointerleave', mouse);
  menu.emit('pointerenter', mouse);
  await new Promise(resolve => setTimeout(resolve, 220));
  assert.equal(menu.hidden, false);
  menu.emit('pointerleave', mouse);
  await new Promise(resolve => setTimeout(resolve, 220));
  assert.equal(menu.hidden, true);
});

test('窄屏即使使用鼠标也保留点击展开和切换，不启用 hover', () => {
  const { trigger, menu, tabs, panels, subtabs, subpanels } = fixture(true, false);
  const mouse = { pointerType: 'mouse' };
  trigger.emit('pointerenter', mouse);
  assert.equal(menu.hidden, true);
  trigger.emit('click', { ...mouse, detail: 1 });
  assert.equal(menu.hidden, false);
  tabs[0].emit('click');
  tabs[1].emit('pointerenter', mouse);
  assert.equal(panels[0].hidden, false);
  subtabs[1].emit('pointerenter', mouse);
  assert.equal(subpanels[1].hidden, true);
  subtabs[1].emit('click');
  assert.equal(subpanels[1].hidden, false);
  trigger.emit('click', { ...mouse, detail: 1 });
  assert.equal(menu.hidden, true);
});

test('鼠标从入口移动至面板不闪退，离开面板延迟收起', async () => {
  const { trigger, menu } = fixture();
  const mouse = { pointerType: 'mouse' };
  trigger.emit('pointerenter', mouse);
  trigger.emit('pointerleave', mouse);
  assert.equal(menu.hidden, false);
  menu.emit('pointerenter', mouse);
  await new Promise(resolve => setTimeout(resolve, 220));
  assert.equal(menu.hidden, false);
  menu.emit('pointerleave', mouse);
  await new Promise(resolve => setTimeout(resolve, 220));
  assert.equal(menu.hidden, true);
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
});

test('触屏不通过 pointerenter 展开，仍可点击开关和切换', () => {
  const { trigger, menu, tabs, panels } = fixture(false);
  trigger.emit('pointerenter', { pointerType: 'touch' });
  assert.equal(menu.hidden, true);
  trigger.emit('click', { pointerType: 'touch', detail: 1 });
  assert.equal(menu.hidden, false);
  tabs[2].emit('click');
  assert.deepEqual(panels.map(panel => panel.hidden), [true, true, false]);
  trigger.emit('click', { pointerType: 'touch', detail: 1 });
  assert.equal(menu.hidden, true);
});

test('混合输入设备的触摸事件不会误触发 hover', () => {
  const { trigger, menu, tabs, panels } = fixture();
  trigger.emit('pointerenter', { pointerType: 'touch' });
  assert.equal(menu.hidden, true);
  trigger.emit('click', { pointerType: 'touch', detail: 1 });
  tabs[1].emit('click');
  tabs[2].emit('pointerenter', { pointerType: 'touch' });
  assert.equal(panels[1].hidden, false);
  trigger.emit('click', { pointerType: 'touch', detail: 1 });
  assert.equal(menu.hidden, true);
});

test('键盘进入分类并随焦点切换，Escape 关闭并恢复焦点', () => {
  const { root, trigger, menu, tabs, panels } = fixture();
  trigger.emit('keydown', { key: 'ArrowDown' });
  assert.equal(menu.hidden, false);
  assert.equal(root.activeElement, tabs[0]);
  tabs[2].focus();
  assert.equal(panels[2].hidden, false);
  root.emit('keydown', { key: 'Escape' });
  assert.equal(menu.hidden, true);
  assert.equal(root.activeElement, trigger);
  trigger.emit('click', { detail: 0 });
  assert.equal(menu.hidden, false);
  trigger.emit('click', { detail: 0 });
  assert.equal(menu.hidden, true);
});

test('焦点在入口与面板间移动保持展开，移出或点击外部关闭', () => {
  const { root, trigger, menu, tabs, outside } = fixture();
  trigger.emit('pointerenter', { pointerType: 'mouse' });
  trigger.emit('focusout', { relatedTarget: tabs[0] });
  assert.equal(menu.hidden, false);
  menu.emit('focusout', { relatedTarget: outside });
  assert.equal(menu.hidden, true);
  trigger.emit('pointerenter', { pointerType: 'mouse' });
  root.emit('click', { target: tabs[0] });
  assert.equal(menu.hidden, false);
  root.emit('click', { target: outside });
  assert.equal(menu.hidden, true);
});

test('分类使用真实链接，点击与修饰键点击不阻止浏览器跳转', () => {
  const header = readFileSync(new URL('../src/components/Header.astro', import.meta.url), 'utf8');
  assert.match(header, /<a[^\n]+href=\{category.href\}[^\n]+data-mega-tab=/);
  assert.match(header, /target=\{category.target === '_blank'/);
  for (const hover of [true, false]) {
    const { tabs, panels } = fixture(hover);
    for (const modifiers of [{}, { ctrlKey: true }, { metaKey: true }]) {
      let prevented = false;
      tabs[1].emit('click', { ...modifiers, preventDefault() { prevented = true; } });
      assert.equal(prevented, false);
      assert.equal(panels[1].hidden, false);
    }
  }
});
