import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createPayload, submitRFQ, initRFQForms } from '../src/scripts/rfq.mjs';
import { formatPhone, countryPhoneSelection, phonePopupPlacement } from '../src/scripts/phone.mjs';

test('国家与电话下拉共用居中 SVG 箭头，避免字符基线造成图标偏下', async () => {
  for (const name of ['CountrySearchDropdown', 'PhoneField']) {
    const source = await readFile(new URL(`../src/components/${name}.astro`, import.meta.url), 'utf8');
    assert.match(source, /<DropdownChevron\s*\/>/);
    assert.doesNotMatch(source, /⌄/);
  }
  const country = await readFile(new URL('../src/components/CountrySearchDropdown.astro', import.meta.url), 'utf8');
  assert.match(country, /\.country-toggle\{[^}]*align-items:center;justify-content:center/);
});

test('区号下拉在下方空间足够时优先向下，不因上方更宽敞而上翻', () => {
  const result = phonePopupPlacement({ left: 600, top: 432, bottom: 483 }, { left: 0, top: 0, width: 1298, height: 832 }, 300);
  assert.equal(result.top, 488);
  assert.equal(result.height, 300);
});

test('区号下拉下方不足时向上，筛选后的短面板紧贴输入框', () => {
  const viewport = { left: 0, top: 0, width: 1298, height: 832 };
  const rect = { left: 600, top: 700, bottom: 751 };
  assert.equal(phonePopupPlacement(rect, viewport, 300).top, 395);
  assert.equal(phonePopupPlacement(rect, viewport, 110).top, 585);
  assert.equal(phonePopupPlacement(rect, viewport, 60).top, 756);
});

test('区号下拉约束手机宽度和键盘缩小后的可视区域', () => {
  const result = phonePopupPlacement({ left: 220, top: 270, bottom: 321 }, { left: 0, top: 50, width: 390, height: 350 }, 300);
  assert.equal(result.width, 354);
  assert.equal(result.left, 18);
  assert.equal(result.top, 50);
  assert.equal(result.height, 215);
});

test('电话转换为 Gravity Forms 国际 JSON，支持本地号码、完整号码和可选留空', () => {
  assert.equal(formatPhone('', 'CN'), '');
  const cn = JSON.parse(formatPhone('187 3783 3333', 'CN'));
  assert.equal(cn.e164, '+8618737833333');
  assert.equal(cn.country, 'cn');
  assert.ok(cn.national && cn.formatted);
  assert.equal(JSON.parse(formatPhone('020 7946 0018', 'GB')).e164, '+442079460018');
  assert.equal(JSON.parse(formatPhone('+49 30 901820', 'US')).e164, '+4930901820');
  for (const value of ['123', 'abc', 'not a phone 18737833333', '+999123456789']) assert.throws(() => formatPhone(value, 'CN'), /INVALID_PHONE/);
});

test('国家改变自动同步，手动区号不被相同国家覆盖，清空再选可重新同步', () => {
  assert.deepEqual(countryPhoneSelection('China', '', 'US'), { previousCountry: 'CN', selectedCode: 'CN' });
  assert.deepEqual(countryPhoneSelection('China', 'CN', 'GB'), { previousCountry: 'CN', selectedCode: 'GB' });
  assert.deepEqual(countryPhoneSelection('Germany', 'CN', 'GB'), { previousCountry: 'DE', selectedCode: 'DE' });
  const cleared = countryPhoneSelection('', 'CN', 'GB');
  assert.deepEqual(cleared, { previousCountry: '', selectedCode: 'GB' });
  assert.equal(countryPhoneSelection('China', cleared.previousCountry, cleared.selectedCode).selectedCode, 'CN');
});

test('Phone ID 9 通过 WPGraphQL 提交，号码使用手动所选区号而不是 Country', async () => {
  const data = new Map([['country', 'China'], ['phone_country', 'GB'], ['phone', '020 7946 0018']]);
  const payload = createPayload(data, 'http://localhost:4321/contact/');
  await submitRFQ('/graphql', payload, async (_, options) => {
    const fields = JSON.parse(options.body).variables.input.fieldValues;
    assert.equal(fields.find(field => field.id === 5).value, 'China');
    assert.equal(JSON.parse(fields.find(field => field.id === 9).value).e164, '+442079460018');
    assert.equal(fields.some(field => field.id === 8), false);
    return { ok: true, json: async () => ({ data: { submitGfForm: { entry: { id: 'test' } } } }) };
  });
});

test('前端字段与 Gravity Forms 结构一致，Page URL 使用提交时地址，忽略前端伪造 IP', () => {
  const data = new Map([['name', ' 测试 '], ['ip', '8.8.8.8'], ['page_url', 'https://wrong.example'], ['country', 'China'], ['message', '需求']]);
  const payload = createPayload(data, 'http://localhost:4321/product/model/?q=%E4%B8%AD#rfq');
  assert.equal(payload.name, '测试');
  assert.equal(payload.country, 'China');
  assert.equal(payload.message, '需求');
  for (const field of ['product_interest', 'cooperation_type', 'quantity']) assert.equal(field in payload, false);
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
  await assert.rejects(
    submitRFQ('/submit', {}, async () => ({ ok: true, json: async () => ({ data: { submitGfForm: { errors: [{ id: 4, message: 'The email address entered is invalid.' }], entry: null } } }) })),
    error => error.code === 'validation_failed' && error.fieldErrors[0].id === 4,
  );
  await assert.rejects(submitRFQ('/submit', {}, async () => { throw new Error('network'); }), /network/);
  await assert.rejects(submitRFQ('/submit', {}, async () => ({ ok: true, json: async () => { throw new Error('invalid JSON'); } })), /invalid JSON/);
  await assert.rejects(submitRFQ('/graphql', {}, async () => ({ ok: true, json: async () => ({ errors: [{ message: 'rate_limited' }] }) })), error => error.code === 'rate_limited');
});

test('四种语言的联系页及弹窗复用同一表单组件，不再含占位投递', async () => {
  for (const path of ['src/components/RFQModal.astro', 'src/components/pages/ContactPage.astro']) {
    const source = await readFile(new URL('../' + path, import.meta.url), 'utf8');
    assert.match(source, /<RFQForm/);
    assert.doesNotMatch(source, /formspree|YOUR_FORM_ID/);
  }
  for (const [path, lang] of [['src/pages/contact.astro', 'en'], ['src/pages/zh/contact.astro', 'zh'], ['src/pages/hi/contact.astro', 'hi'], ['src/pages/pt/contact.astro', 'pt']]) {
    const source = await readFile(new URL('../' + path, import.meta.url), 'utf8');
    assert.match(source, new RegExp(`<ContactPage lang="${lang}"`));
    assert.doesNotMatch(source, /formspree|YOUR_FORM_ID/);
  }
  const form = await readFile(new URL('../src/components/RFQForm.astro', import.meta.url), 'utf8');
  for (const name of ['page_url', 'ip']) assert.match(form, new RegExp(`type="hidden" name="${name}"`));
  assert.match(form, /CountrySearchDropdown/);
  const country = await readFile(new URL('../src/components/CountrySearchDropdown.astro', import.meta.url), 'utf8');
  const layout = await readFile(new URL('../src/layouts/BaseLayout.astro', import.meta.url), 'utf8');
  assert.match(country, /fi fi-\$\{country\.code\.toLowerCase\(\)\}/);
  assert.match(country, /country-selected-flag/);
  assert.doesNotMatch(country, /flagcdn\.com|String\.fromCodePoint/);
  assert.match(layout, /flag-icons\/css\/flag-icons\.min\.css/);
  for (const name of ['product_interest', 'cooperation_type', 'quantity']) assert.doesNotMatch(form, new RegExp(`name="${name}"`));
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
    delete form.dataset.rfqBound;
    initRFQForms(root, async () => {
      const error = new Error('RFQ_SUBMISSION_FAILED');
      error.code = 'validation_failed';
      error.fieldErrors = [{ id: 4, message: 'The email address entered is invalid.' }];
      throw error;
    });
    await handler(event);
    assert.equal(status.textContent, 'The email address entered is invalid.');
    assert.equal(button.textContent, '提交询价');
    assert.equal(page.value, root.defaultView.location.href);
  } finally { globalThis.FormData = originalFormData; }
});
