import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createPayload, submitRFQ, initRFQForms } from '../src/scripts/rfq.mjs';

test('所有业务字段保留，Page URL 使用提交时地址，忽略前端伪造 IP', () => {
  const data = new Map([['name', ' 测试 '], ['ip', '8.8.8.8'], ['page_url', 'https://wrong.example'], ['product_interest', 'Model A'], ['quantity', '500']]);
  const payload = createPayload(data, 'http://localhost:4321/product/model/?q=%E4%B8%AD#rfq');
  assert.equal(payload.name, '测试');
  assert.equal(payload.product_interest, 'Model A');
  assert.equal(payload.quantity, '500');
  assert.equal(payload.page_url, 'http://localhost:4321/product/model/?q=%E4%B8%AD#rfq');
  assert.equal('ip' in payload, false);
});

test('POST JSON 不携带登录凭证，只接受明确成功响应', async () => {
  const payload = { name: 'Test' };
  await submitRFQ('/submit', payload, async (url, options) => {
    assert.equal(url, '/submit');
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'omit');
    const body = JSON.parse(options.body);
    assert.match(body.query, /submitGfForm/);
    assert.equal(body.variables.input.id, '1');
    assert.equal(body.variables.input.fieldValues[0].value, 'Test');
    assert.equal(body.variables.input.fieldValues.some(field => field.id === 8), false);
    return { ok: true, json: async () => ({ data: { submitGfForm: { entry: { id: 'test' }, errors: null } } }) };
  });
  for (const result of [{ ok: false, data: { errors: [{ message: 'rate_limited' }] } }, { ok: true, data: {} }, { ok: true, data: { data: { submitGfForm: { errors: [{ id: 4, message: 'invalid' }], entry: null } } } }]) {
    await assert.rejects(submitRFQ('/submit', {}, async () => ({ ok: result.ok, json: async () => result.data })), /RFQ_SUBMISSION_FAILED/);
  }
  await assert.rejects(submitRFQ('/submit', {}, async () => { throw new Error('network'); }), /network/);
  await assert.rejects(submitRFQ('/submit', {}, async () => ({ ok: true, json: async () => { throw new Error('invalid JSON'); } })), /invalid JSON/);
  await assert.rejects(submitRFQ('/graphql', {}, async () => ({ ok: true, json: async () => ({ errors: [{ message: 'rate_limited' }] }) })), error => error.code === 'rate_limited');
});

test('英文和中文联系页及弹窗复用同一组件，不再含占位投递', async () => {
  for (const path of ['src/components/RFQModal.astro', 'src/pages/contact.astro', 'src/pages/zh/contact.astro']) {
    const source = await readFile(new URL('../' + path, import.meta.url), 'utf8');
    assert.match(source, /<RFQForm/);
    assert.doesNotMatch(source, /formspree|YOUR_FORM_ID/);
  }
  const form = await readFile(new URL('../src/components/RFQForm.astro', import.meta.url), 'utf8');
  for (const name of ['page_url', 'ip']) assert.match(form, new RegExp(`type="hidden" name="${name}"`));
});

test('提交期间禁用按钮、防重复；失败保留输入，成功清空，恢复按钮及状态', async () => {
  const originalFormData = globalThis.FormData;
  globalThis.FormData = class { get(name) { return name === 'name' ? 'Test' : ''; } };
  try {
    let handler, resolve, resets = 0;
    const page = { value: '' }, attrs = new Map();
    const button = { disabled: false, textContent: '提交询价' };
    const status = { textContent: '', removeAttribute() {}, setAttribute() {}, focus() {} };
    const form = {
      dataset: { lang: 'zh' }, action: '/submit', elements: { namedItem: () => page },
      addEventListener: (_, fn) => handler = fn, reportValidity: () => true,
      querySelector: selector => selector.includes('submit') ? button : status,
      setAttribute: (key, value) => attrs.set(key, value), removeAttribute: key => attrs.delete(key), reset: () => resets++,
    };
    const root = { querySelectorAll: () => [form], defaultView: { location: { href: 'http://localhost:4321/contact/' } } };
    let requests = 0;
    initRFQForms(root, () => { requests++; return new Promise(done => resolve = done); });
    const event = { preventDefault() {} };
    const pending = handler(event);
    assert.equal(button.disabled, true);
    await handler(event);
    assert.equal(requests, 1);
    resolve({ success: true });
    await pending;
    assert.equal(resets, 1);
    assert.equal(button.disabled, false);
    assert.equal(attrs.has('aria-busy'), false);
    assert.match(status.textContent, /已提交/);
    delete form.dataset.rfqBound;
    initRFQForms(root, async () => { throw new Error('offline'); });
    await handler(event);
    assert.equal(resets, 1);
    assert.match(status.textContent, /提交失败/);
    assert.equal(button.textContent, '提交询价');
    assert.equal(page.value, root.defaultView.location.href);
  } finally { globalThis.FormData = originalFormData; }
});
