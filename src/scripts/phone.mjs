import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { countries, normalizeCountry } from '../data/countries.mjs';

/** 与 Gravity Forms International (formatted) 字段保持相同的数据结构。 */
export function formatPhone(value, country = 'US') {
  if (!String(value || '').trim()) return '';
  const phone = parsePhoneNumberFromString(String(value).trim(), { defaultCountry: country, extract: false });
  if (!phone?.isPossible() || !phone.country) throw new Error('INVALID_PHONE');
  return JSON.stringify({ country: phone.country.toLowerCase(), national: phone.formatNational(), formatted: phone.formatInternational(), e164: phone.number });
}

/** Country 真的改变才覆盖区号，手动选择区号不反向修改 Country。 */
export function countryPhoneSelection(value, previousCountry, selectedCode) {
  const match = countries.find(item => normalizeCountry(item.name) === normalizeCountry(value));
  return match && match.code !== previousCountry
    ? { previousCountry: match.code, selectedCode: match.code }
    : { previousCountry: match ? previousCountry : '', selectedCode };
}

/** 下方放得下时优先向下，否则选择空间更充足的一侧。 */
export function phonePopupPlacement(rect, viewport, contentHeight) {
  const gap = 5, edge = 18;
  const width = Math.min(365, viewport.width - edge * 2);
  const below = Math.max(0, viewport.top + viewport.height - rect.bottom - gap);
  const above = Math.max(0, rect.top - viewport.top - gap);
  const down = below >= contentHeight || below >= above;
  const height = Math.min(contentHeight, down ? below : above);
  return {
    width,
    left: Math.max(viewport.left + edge, Math.min(rect.left, viewport.left + viewport.width - width - edge)),
    top: down ? rect.bottom + gap : rect.top - height - gap,
    height,
  };
}

export function initPhoneFields(root = document) {
  root.querySelectorAll('[data-phone-field]').forEach(field => {
    if (field.dataset.bound) return;
    field.dataset.bound = 'true';
    const form = field.closest('form');
    const country = form.elements.namedItem('country');
    const selectedInput = field.querySelector('[name="phone_country"]');
    const number = field.querySelector('[name="phone"]');
    const toggle = field.querySelector('button');
    const flag = field.querySelector('[data-phone-flag]');
    const prefix = field.querySelector('[data-phone-prefix]');
    const popup = field.querySelector('[data-phone-popup]');
    const search = field.querySelector('[type="search"]');
    const list = field.querySelector('ul');
    const empty = field.querySelector('[data-phone-empty]');
    let selected = 'US', previousCountry = '', filtered = countries, active = -1;
    const validate = () => {
      try { formatPhone(number.value, selected); number.setCustomValidity(''); }
      catch { number.setCustomValidity(form.dataset.lang === 'zh' ? '请输入有效电话号码，或检查所选区号。' : 'Enter a valid phone number or check the selected country code.'); }
    };
    const close = () => {
      popup.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      search.setAttribute('aria-expanded', 'false');
      search.removeAttribute('aria-activedescendant');
      active = -1;
    };
    const position = () => {
      if (popup.hidden) return;
      const rect = toggle.getBoundingClientRect();
      const viewport = window.visualViewport;
      const bounds = {
        top: viewport?.offsetTop || 0, left: viewport?.offsetLeft || 0,
        width: viewport?.width || window.innerWidth, height: viewport?.height || window.innerHeight,
      };
      // 先恢复列表高度再测量，避免上次受限高度影响方向和筛选后的定位。
      popup.style.width = `${Math.min(365, bounds.width - 36)}px`;
      list.style.maxHeight = '236px';
      const contentHeight = popup.getBoundingClientRect().height;
      const chromeHeight = contentHeight - list.getBoundingClientRect().height;
      const placement = phonePopupPlacement(rect, bounds, contentHeight);
      list.style.maxHeight = `${Math.max(0, placement.height - chromeHeight)}px`;
      popup.style.left = `${placement.left}px`;
      popup.style.top = `${placement.top}px`;
    };
    const choose = (code, focus = false) => {
      const item = countries.find(item => item.code === code);
      selected = code;
      selectedInput.value = code;
      flag.className = `fi fi-${code.toLowerCase()}`;
      prefix.textContent = item.callingCode;
      toggle.setAttribute('aria-label', `${item.name} ${item.callingCode}`);
      validate(); close();
      if (focus) number.focus();
    };
    const highlight = index => {
      active = index;
      [...list.children].forEach((item, i) => item.classList.toggle('is-active', i === active));
      const item = list.children[index];
      if (item) { search.setAttribute('aria-activedescendant', item.id); item.scrollIntoView({ block: 'nearest' }); }
      else search.removeAttribute('aria-activedescendant');
    };
    const render = query => {
      const term = normalizeCountry(query);
      filtered = countries.filter(item => normalizeCountry(item.name).includes(term) || item.code.toLowerCase().includes(term) || item.callingCode.includes(term));
      list.replaceChildren(...filtered.map((item, index) => {
        const option = document.createElement('li');
        option.id = `${list.id}-${index}`;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(item.code === selected));
        const icon = document.createElement('span');
        icon.className = `fi fi-${item.code.toLowerCase()}`;
        icon.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span'); name.textContent = item.name;
        const code = document.createElement('span'); code.textContent = item.callingCode;
        option.append(icon, name, code);
        option.addEventListener('click', () => choose(item.code, true));
        option.addEventListener('pointermove', () => highlight(index));
        return option;
      }));
      empty.hidden = filtered.length > 0;
      popup.hidden = false;
      toggle.setAttribute('aria-expanded', 'true'); search.setAttribute('aria-expanded', 'true');
      highlight(-1); position();
    };
    const sync = () => {
      const next = countryPhoneSelection(country.value, previousCountry, selected);
      previousCountry = next.previousCountry;
      if (next.selectedCode !== selected) choose(next.selectedCode);
    };
    toggle.addEventListener('click', () => { if (popup.hidden) { search.value = ''; render(''); search.focus(); } else close(); });
    search.addEventListener('input', () => render(search.value));
    search.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        if (filtered.length) highlight(active < 0 ? (step === 1 ? 0 : filtered.length - 1) : (active + step + filtered.length) % filtered.length);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        if (active >= 0) choose(filtered[active].code, true);
        else if (filtered.length === 1) choose(filtered[0].code, true);
      } else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); toggle.focus(); }
    });
    list.addEventListener('pointerdown', event => { if (event.pointerType === 'mouse') event.preventDefault(); });
    document.addEventListener('pointerdown', event => { if (!field.contains(event.target)) close(); });
    field.addEventListener('focusout', event => { if (!field.contains(event.relatedTarget)) close(); });
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, { passive: true, capture: true });
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);
    country.addEventListener('input', sync); country.addEventListener('change', sync);
    number.addEventListener('input', validate);
    form.addEventListener('reset', () => { previousCountry = ''; number.value = ''; choose('US'); });
    choose(selected); sync();
  });
}
