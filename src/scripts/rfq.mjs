import { formatPhone } from './phone.mjs';

/** 所有询价入口共用提交协议，IP 始终留给 WordPress 获取。 */
export function createPayload(data, pageUrl) {
  const value = name => String(data.get(name) || '').trim();
  return Object.fromEntries([
    ...['name', 'company', 'email', 'country', 'message', 'website'].map(name => [name, value(name)]),
    ['page_url', pageUrl],
    ['phone', formatPhone(value('phone'), value('phone_country') || 'US')],
  ]);
}

export async function submitRFQ(endpoint, payload, fetcher = fetch) {
  if (payload.website) throw new Error('RFQ_SUBMISSION_FAILED');
  const input = { id: '1', fieldValues: [
    { id: 1, value: payload.name }, { id: 3, value: payload.company },
    { id: 4, emailValues: { value: payload.email } }, { id: 5, value: payload.country },
    { id: 6, value: payload.message }, { id: 7, value: payload.page_url },
    { id: 9, value: payload.phone || '' },
  ] };
  const response = await fetcher(endpoint, {
    method: 'POST', credentials: 'omit',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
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

export function initRFQForms(root = document, submit = submitRFQ) {
  root.querySelectorAll('[data-rfq-form]').forEach(form => {
    if (form.dataset.rfqBound) return;
    form.dataset.rfqBound = 'true';
    const page = form.elements.namedItem('page_url');
    page.value = root.defaultView.location.href;
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (form.dataset.submitting || !form.reportValidity()) return;
      const zh = form.dataset.lang === 'zh';
      const button = form.querySelector('[type="submit"]');
      const status = form.querySelector('[data-form-status]');
      const label = button.textContent;
      form.dataset.submitting = 'true';
      form.setAttribute('aria-busy', 'true');
      button.disabled = true;
      button.textContent = zh ? '提交中…' : 'Sending…';
      status.removeAttribute('data-error');
      status.textContent = '';
      page.value = root.defaultView.location.href;
      try {
        await submit(form.action, createPayload(new FormData(form), page.value));
        form.reset();
        status.textContent = zh ? '询价已提交，我们会尽快与您联系。' : 'Thank you! Your enquiry has been submitted. Our team will contact you soon.';
      } catch (error) {
        status.setAttribute('data-error', '');
        const fieldMessage = error.fieldErrors?.find(item => item?.message)?.message;
        status.textContent = fieldMessage || (error.code === 'rate_limited'
          ? (zh ? '提交过于频繁，请稍后再试。' : 'Too many requests. Please try again later.')
          : (zh ? '提交失败，请检查填写内容后重试；也可通过邮箱联系我们。' : 'Submission failed. Check your details and try again, or contact us by email.'));
      } finally {
        page.value = root.defaultView.location.href;
        delete form.dataset.submitting;
        form.removeAttribute('aria-busy');
        button.disabled = false;
        button.textContent = label;
        status.focus();
      }
    });
  });
}
