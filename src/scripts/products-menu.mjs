// 鼠标悬停作为桌面端主交互，触屏与键盘保留独立操作入口。
export function initProductsMenu(root = document) {
  const trigger = root.querySelector('[data-products-toggle]');
  const menu = root.querySelector('#products-mega');
  if (!trigger || !menu) return;
  const entry = root.querySelector('[data-products-entry]') ?? trigger;

  const tabs = [...menu.querySelectorAll('[data-mega-tab]')];
  const panels = [...menu.querySelectorAll('[data-mega-panel]')];
  const subtabs = [...menu.querySelectorAll('[data-mega-subtab]')];
  const subpanels = [...menu.querySelectorAll('[data-mega-subpanel]')];
  // 实际输入类型由事件判断，避免浏览器错误报告 hover 能力时禁用鼠标交互。
  const hoverEnabled = () => root.defaultView.matchMedia('(min-width: 681px)').matches;
  let closeTimer;

  function cancelClose() {
    clearTimeout(closeTimer);
  }

  function setOpen(open) {
    cancelClose();
    menu.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
  }

  function contains(target) {
    return target && (entry.contains(target) || menu.contains(target));
  }

  function activateTab(tab) {
    tabs.forEach(item => {
      const active = item === tab;
      item.classList.toggle('active', active);
      item.setAttribute('aria-expanded', String(active));
    });
    panels.forEach(panel => {
      const active = panel.dataset.megaPanel === tab.dataset.megaTab;
      panel.hidden = !active;
      panel.classList.toggle('active', active);
    });
  }

  function activateSubtab(tab) {
    subtabs.filter(item => item.dataset.megaCategory === tab.dataset.megaCategory).forEach(item => {
      const active = item === tab;
      item.classList.toggle('active', active);
      item.setAttribute('aria-selected', String(active));
    });
    subpanels.filter(panel => panel.dataset.megaCategory === tab.dataset.megaCategory).forEach(panel => {
      panel.hidden = panel.dataset.megaSubpanel !== tab.dataset.megaSubtab;
    });
  }

  [entry, menu].forEach(element => {
    element.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse' && hoverEnabled()) setOpen(true);
    });
    element.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'mouse' || !hoverEnabled()) return;
      cancelClose();
      // 跨过导航与面板之间的间隙时，留出移动时间，进入面板后取消关闭。
      closeTimer = setTimeout(() => setOpen(false), 180);
    });
    element.addEventListener('focusout', event => {
      if (!contains(event.relatedTarget)) setOpen(false);
    });
  });

  trigger.addEventListener('click', event => {
    // 桌面鼠标点击不反向关闭刚由 hover 展开的菜单。
    const mouseClick = hoverEnabled() && event.detail > 0 && event.pointerType !== 'touch';
    setOpen(mouseClick || menu.hidden);
  });
  trigger.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown') return;
    event.preventDefault();
    setOpen(true);
    tabs[0]?.focus();
  });
  // 文字链接保留 Enter 跳转，通过方向键进入下拉内容。
  if (entry !== trigger) entry.addEventListener('keydown', event => {
    if (event.target === trigger || event.key !== 'ArrowDown') return;
    event.preventDefault();
    setOpen(true);
    tabs[0]?.focus();
  });

  tabs.forEach(tab => {
    tab.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse' && hoverEnabled()) activateTab(tab);
    });
    tab.addEventListener('click', () => activateTab(tab));
    tab.addEventListener('focus', () => activateTab(tab));
  });

  subtabs.forEach(tab => {
    tab.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse' && hoverEnabled()) activateSubtab(tab);
    });
    tab.addEventListener('click', () => activateSubtab(tab));
    tab.addEventListener('focus', () => activateSubtab(tab));
  });

  root.addEventListener('click', event => {
    if (!contains(event.target)) setOpen(false);
  });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) {
      const restoreFocus = contains(root.activeElement);
      setOpen(false);
      if (restoreFocus) trigger.focus();
    }
  });
}
