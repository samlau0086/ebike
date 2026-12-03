// 仅透明页头订阅滚动；初始化及历史页面恢复时同步当前滚动位置。
export function initHeaderScroll(root = document) {
  const header = root.querySelector('[data-transparent-header]');
  const view = root.defaultView;
  if (!header || !view) return;
  const update = () => header.classList.toggle('is-scrolled', view.scrollY > 0);
  update();
  view.addEventListener('scroll', update, { passive: true });
  view.addEventListener('pageshow', update);
}
