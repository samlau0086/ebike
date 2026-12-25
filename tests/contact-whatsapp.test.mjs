import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { pageTranslations } from '../src/data/page-translations.mjs';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('联系页展示 WhatsApp 二维码和号码，页脚提供 WhatsApp 直达链接', async () => {
  const contactPage = await read('src/components/pages/ContactPage.astro');
  const footer = await read('src/components/Footer.astro');
  assert.ok(contactPage.includes("import whatsappQr from '../../assets/contact/whatsapp-qr.webp'"));
  assert.ok(contactPage.includes("alt={t('WhatsApp contact QR code')}"));
  assert.ok(contactPage.includes('https://wa.me/8617513215707'));
  assert.ok(contactPage.includes('+86 175 1321 5707'));
  assert.ok(footer.includes('https://wa.me/8617513215707'));
  await access(new URL('../hanchi-whatsapp.webp', import.meta.url));
  await access(new URL('../src/assets/contact/whatsapp-qr.webp', import.meta.url));
  for (const key of ['WhatsApp', 'WhatsApp contact QR code', 'Scan to chat with us on WhatsApp.']) {
    assert.equal(pageTranslations[key]?.length, 3, `缺少三语译文：${key}`);
  }
});
