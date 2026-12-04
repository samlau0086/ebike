import { formatPhone } from './phone.mjs';
import { loadTurnstile } from './turnstile.mjs';

/** 所有询价入口共用提交协议，IP 始终留给 WordPress 获取。 */
export function createPayload(data, pageUrl) {
  const value = name => String(data.get(name) || '').trim();
  return Object.fromEntries([
    ...['name', 'company', 'email', 'country', 'message', 'website'].map(name => [name, value(name)]),
    ['page_url', pageUrl],
    ['phone', formatPhone(value('phone'), value('phone_country') || 'US')],
  ]);
}

export async function submitRFQ(endpoint, payload, fetcher = fetch, turnstileToken = '') {
  if (payload.website) throw new Error('RFQ_SUBMISSION_FAILED');
  const input = { id: '1', fieldValues: [
    { id: 1, value: payload.name }, { id: 3, value: payload.company },
    { id: 4, emailValues: { value: payload.email } }, { id: 5, value: payload.country },
    { id: 6, value: payload.message }, { id: 7, value: payload.page_url },
    { id: 9, value: payload.phone || '' },
  ] };
  const response = await fetcher(endpoint, {
    method: 'POST', credentials: 'omit',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(turnstileToken ? { 'X-Turnstile-Token': turnstileToken } : {}) },
    body: JSON.stringify({ query: 'mutation SubmitRFQ($input: SubmitGfFormInput!) { submitGfForm(input: $input) { errors { id message } entry { id } } }', variables: { input } }),
  });
  const result = await response.json();
  const submission = result.data?.submitGfForm;
  if (!response.ok || result.errors?.length || submission?.errors?.length || !submission?.entry?.id) {
    const error = new Error('RFQ_SUBMISSION_FAILED');
    error.code = result.errors?.[0]?.message || (submission?.errors?.length ? 'validation_failed' : 'submission_failed');
    error.fieldErrors = submission?.errors || [];
    throw error;
  }
  return result;
}

export function initRFQForms(root = document, submit = submitRFQ, loadVerification = loadTurnstile) {
  root.querySelectorAll('[data-rfq-form]').forEach(form => {
    if (form.dataset.rfqBound) return;
    form.dataset.rfqBound = 'true';
    const page = form.elements.namedItem('page_url');
    page.value = root.defaultView.location.href;
    const zh = form.dataset.lang === 'zh';
    const button = form.querySelector('[type="submit"]');
    const status = form.querySelector('[data-form-status]');
    const siteKey = form.dataset.turnstileSitekey?.trim() || '';
    let token = '', api, widgetId;
    const updateButton = () => { button.disabled = Boolean(form.dataset.submitting || (siteKey && !token)); };
    const verificationError = () => {
      token = '';
      updateButton();
      status.setAttribute('data-error', '');
      status.textContent = zh ? '人机验证暂不可用，请刷新页面后重试。' : 'Verification is unavailable. Please reload and try again.';
    };
    if (siteKey) {
      updateButton();
      status.textContent = zh ? '请完成人机验证后提交。' : 'Please complete verification before submitting.';
      loadVerification(root).then(verification => {
        api = verification;
        const container = form.querySelector('[data-rfq-verification]');
        widgetId = api.render(container, {
          sitekey: siteKey, action: 'rfq', theme: 'light', size: container.clientWidth >= 300 ? 'flexible' : 'compact', language: zh ? 'zh-cn' : 'en',
          'response-field': false,
          callback: value => {
            token = value;
            updateButton();
            if (!form.dataset.submitting) {
              status.removeAttribute('data-error');
              status.textContent = '';
            }
          },
          'expired-callback': () => {
            token = '';
            updateButton();
            status.textContent = zh ? '人机验证已过期，请重新验证。' : 'Verification expired. Please verify again.';
          },
          'error-callback': verificationError,
          'timeout-callback': verificationError,
        });
      }).catch(verificationError);
    }
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (form.dataset.submitting || !form.reportValidity()) return;
      if (siteKey && !token) {
        status.setAttribute('data-error', '');
        status.textContent = zh ? '请先完成人机验证。' : 'Please complete verification first.';
        status.focus();
        return;
      }
      const label = button.textContent;
      form.dataset.submitting = 'true';
      form.setAttribute('aria-busy', 'true');
      button.disabled = true;
      button.textContent = zh ? '提交中…' : 'Sending…';
      status.removeAttribute('data-error');
      status.textContent = '';
      page.value = root.defaultView.location.href;
      try {
        await submit(form.action, createPayload(new FormData(form), page.value), undefined, token);
        form.reset();
        status.textContent = zh ? '询价已提交，我们会尽快与您联系。' : 'Thank you! Your enquiry has been submitted. Our team will contact you soon.';
      } catch (error) {
        status.setAttribute('data-error', '');
        const fieldMessage = error.fieldErrors?.find(item => item?.message)?.message;
        status.textContent = fieldMessage || (error.code === 'rate_limited'
          ? (zh ? '提交过于频繁，请稍后再试。' : 'Too many requests. Please try again later.')
          : error.code === 'verification_failed'
            ? (zh ? '人机验证失败，请重新验证后提交。' : 'Verification failed. Please verify again and submit.')
            : (zh ? '提交失败，请检查填写内容后重试；也可通过邮箱联系我们。' : 'Submission failed. Check your details and try again, or contact us by email.'));
      } finally {
        page.value = root.defaultView.location.href;
        delete form.dataset.submitting;
        form.removeAttribute('aria-busy');
        // Token 用于一次提交；无论成功还是失败都只重置当前表单。
        if (siteKey) {
          token = '';
          try { if (widgetId !== undefined) api.reset(widgetId); } catch { verificationError(); }
        }
        updateButton();
        button.textContent = label;
        status.focus();
      }
    });
  });
}
