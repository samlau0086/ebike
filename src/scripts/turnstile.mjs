// 同一页面只加载一次 API，联系页和弹窗分别持有自己的 widget。
const loaders = new WeakMap();

export function loadTurnstile(root) {
  const view = root.defaultView;
  if (view.turnstile) return Promise.resolve(view.turnstile);
  if (!loaders.has(view)) {
    const pending = new Promise((resolve, reject) => {
      const script = root.createElement('script');
      const timer = view.setTimeout(() => fail(), 15000);
      const fail = () => {
        view.clearTimeout(timer);
        script.remove();
        reject(new Error('TURNSTILE_UNAVAILABLE'));
      };
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.addEventListener('load', () => {
        view.clearTimeout(timer);
        if (view.turnstile) resolve(view.turnstile);
        else fail();
      });
      script.addEventListener('error', fail);
      root.head.append(script);
    });
    loaders.set(view, pending);
    pending.catch(() => loaders.delete(view));
  }
  return loaders.get(view);
}
