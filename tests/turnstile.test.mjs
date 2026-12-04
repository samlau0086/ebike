import test from 'node:test';
import assert from 'node:assert/strict';
import { initRFQForms, submitRFQ } from '../src/scripts/rfq.mjs';
import { loadTurnstile } from '../src/scripts/turnstile.mjs';

test('停用时不发验证 Header，启用时 Token 仅通过 Header 发送', async () => {
  for (const token of ['', 'test-token']) {
    await submitRFQ('/graphql', {}, async (_, options) => {
      assert.equal(options.headers['X-Turnstile-Token'], token || undefined);
      assert.doesNotMatch(options.body, /test-token|turnstile/i);
      return { ok: true, json: async () => ({ data: { submitGfForm: { entry: { id: '1' } } } }) };
    }, token);
  }
});

function fakeForm(siteKey = 'site-key', lang = 'zh') {
  const button = { disabled: false, textContent: '提交询价' };
  const status = { textContent: '', setAttribute() {}, removeAttribute() {}, focus() {} };
  const container = { clientWidth: 240 };
  const form = {
    dataset: { lang, turnstileSitekey: siteKey }, action: '/graphql', button, status, container, resets: 0,
    elements: { namedItem: () => ({ value: '' }) }, reportValidity: () => true,
    querySelector: selector => selector.includes('submit') ? button : selector.includes('verification') ? container : status,
    addEventListener: (_, handler) => { form.handler = handler; },
    setAttribute() {}, removeAttribute() {}, reset() { form.resets++; },
  };
  return form;
}

test('两张表单独立验证、过期、异常、成功重置及失败保留输入', async () => {
  const original = globalThis.FormData;
  globalThis.FormData = class { get() { return ''; } };
  try {
    const forms = [fakeForm(), fakeForm('site-key', 'en')], widgets = [], resetIds = [], submissions = [];
    const api = {
      render(container, options) { widgets.push(options); assert.equal(options.size, 'compact'); return widgets.length - 1; },
      reset(id) { resetIds.push(id); },
    };
    let fail = false;
    const root = { querySelectorAll: () => forms, defaultView: { location: { href: 'http://localhost/contact/' } } };
    initRFQForms(root, async (...args) => { submissions.push(args); if (fail) throw Object.assign(new Error(), { code: 'verification_failed' }); }, async () => api);
    await Promise.resolve();
    const event = { preventDefault() {} };
    assert.ok(forms.every(form => form.button.disabled));
    await forms[0].handler(event);
    assert.equal(submissions.length, 0);
    assert.match(forms[0].status.textContent, /先完成/);
    widgets[0].callback('first-token');
    assert.equal(forms[0].button.disabled, false);
    assert.equal(forms[1].button.disabled, true);
    widgets[0]['expired-callback']();
    assert.equal(forms[0].button.disabled, true);
    widgets[0]['error-callback']();
    assert.match(forms[0].status.textContent, /暂不可用/);
    widgets[0]['timeout-callback']();
    widgets[0].callback('new-token');
    widgets[1].callback('second-token');
    assert.equal(widgets[0].action, 'rfq');
    assert.equal(widgets[0].language, 'zh-cn');
    assert.equal(widgets[1].language, 'en');
    const pending = forms[0].handler(event);
    await forms[0].handler(event);
    await pending;
    assert.equal(submissions.length, 1);
    assert.equal(submissions[0][3], 'new-token');
    assert.equal(forms[0].resets, 1);
    assert.equal(forms[0].button.disabled, true);
    assert.equal(forms[1].button.disabled, false);
    assert.deepEqual(resetIds, [0]);
    fail = true;
    widgets[0].callback('retry-token');
    await forms[0].handler(event);
    assert.equal(forms[0].resets, 1);
    assert.match(forms[0].status.textContent, /验证失败/);
    assert.deepEqual(resetIds, [0, 0]);
    assert.equal(forms[0].button.disabled, true);
  } finally { globalThis.FormData = original; }
});

test('空白 Site Key 不加载外部服务，脚本失败时不允许提交', async () => {
  for (const siteKey of ['', '   ', 'enabled']) {
    const form = fakeForm(siteKey);
    const root = { querySelectorAll: () => [form], defaultView: { location: { href: '/contact/' } } };
    let loads = 0;
    initRFQForms(root, async () => {}, async () => { loads++; throw new Error('offline'); });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(loads, siteKey.trim() ? 1 : 0);
    assert.equal(form.button.disabled, Boolean(siteKey.trim()));
    if (siteKey.trim()) assert.match(form.status.textContent, /暂不可用/);
  }
});

test('API 加载合并、失败后可重试，已有 API 不再创建脚本', async () => {
  const scripts = [];
  const root = {
    defaultView: { setTimeout, clearTimeout },
    createElement() {
      const handlers = {};
      return { handlers, addEventListener: (type, fn) => { handlers[type] = fn; }, remove() {} };
    },
    head: { append: script => scripts.push(script) },
  };
  const first = loadTurnstile(root), second = loadTurnstile(root);
  assert.equal(first, second);
  assert.equal(scripts.length, 1);
  scripts[0].handlers.error();
  await assert.rejects(first, /TURNSTILE_UNAVAILABLE/);
  const retry = loadTurnstile(root);
  assert.equal(scripts.length, 2);
  root.defaultView.turnstile = { render() {} };
  scripts[1].handlers.load();
  assert.equal(await retry, root.defaultView.turnstile);
  assert.equal(await loadTurnstile(root), root.defaultView.turnstile);
  assert.equal(scripts.length, 2);
});
