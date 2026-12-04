export function initLanguageSwitcher(root = document) {
  root.querySelectorAll('.language-switcher').forEach(switcher => {
    const trigger = switcher.querySelector('summary');
    if (!trigger) return;
    let hovering = false;

    // 同步原生展开状态，避免 details 的关闭内容阻止 hover 下拉显示。
    switcher.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return;
      hovering = true;
      switcher.open = true;
    });
    switcher.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'mouse') return;
      hovering = false;
      switcher.open = false;
    });
    trigger.addEventListener('click', event => {
      // 鼠标悬停时点击不收起；触屏与键盘继续使用原生 details 操作。
      if (hovering && event.detail > 0) event.preventDefault();
    });
    switcher.addEventListener('focusout', event => {
      if (!hovering && !switcher.contains(event.relatedTarget)) switcher.open = false;
    });
    switcher.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !switcher.open) return;
      event.preventDefault();
      trigger.focus();
      switcher.open = false;
    });
    root.addEventListener('pointerdown', event => {
      if (!switcher.contains(event.target)) switcher.open = false;
    });
  });
}
