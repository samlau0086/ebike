import { normalizeQuery, searchContent } from '../data/search.mjs';

// 同语言请求合并，失败后移除缓存，下一次输入可重试。
export function createSearchLoader(fetcher = globalThis.fetch) {
  const cache = new Map();
  return function load(lang) {
    if (!cache.has(lang)) {
      const request = Promise.resolve().then(async () => {
        const response = await fetcher(`/search-index/${lang}.json`, { signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error('搜索索引加载失败');
        const pages = await response.json();
        if (!Array.isArray(pages) || pages.some(page => !page || page.lang !== lang || typeof page.title !== 'string' || typeof page.description !== 'string' || typeof page.keywords !== 'string' || typeof page.url !== 'string' || !/^\/(?!\/)/.test(page.url) || /[\\\s]/.test(page.url))) throw new Error('搜索索引格式无效');
        return pages;
      }).catch(error => { cache.delete(lang); throw error; });
      cache.set(lang, request);
    }
    return cache.get(lang);
  };
}

export const loadSearchIndex = createSearchLoader();

export function initSearchDropdown(form, { doc = document, win = window, load = loadSearchIndex, delay = 250 } = {}) {
  const input = form.querySelector('input[name="q"]');
  const dropdown = form.querySelector('[data-search-dropdown]');
  const status = form.querySelector('[data-search-status]');
  const options = form.querySelector('[data-search-options]');
  const all = form.querySelector('[data-search-all]');
  if (!input || !dropdown || !status || !options || !all || form.dataset.searchReady) return;
  form.dataset.searchReady = 'true';
  const lang = form.dataset.searchLang === 'zh' ? 'zh' : 'en';
  const zh = lang === 'zh';
  let timer, version = 0, active = -1, links = [], composing = false;
  function select(index) {
    active = index;
    links.forEach((link, i) => link.setAttribute('aria-selected', String(i === active)));
    if (links[active]) {
      input.setAttribute('aria-activedescendant', links[active].id);
      links[active].scrollIntoView?.({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }
  function close() {
    clearTimeout(timer);
    version++;
    dropdown.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    select(-1);
    input.setAttribute('aria-busy', 'false');
  }
  function show(message) {
    options.replaceChildren(); links = []; select(-1);
    all.hidden = true;
    status.textContent = message;
    dropdown.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }
  async function search(query, current) {
    show(zh ? '正在搜索…' : 'Searching…');
    input.setAttribute('aria-busy', 'true');
    try {
      const pages = await load(lang);
      if (current !== version) return;
      const results = searchContent(query, lang, pages);
      show(results.length ? (zh ? `找到 ${results.length} 项结果` : `${results.length} results found`) : (zh ? '未找到相关结果，请尝试其他关键词。' : 'No results found. Try another keyword.'));
      for (const [i, result] of results.slice(0, 5).entries()) {
        const link = doc.createElement('a');
        link.className = 'search-suggestion'; link.href = result.url;
        link.id = `${input.id}-option-${i}`;
        link.setAttribute('role', 'option'); link.setAttribute('aria-selected', 'false'); link.tabIndex = -1;
        if (result.image && /^(https?:)\/\//.test(result.image)) {
          const image = doc.createElement('img');
          image.src = result.image; image.alt = ''; image.width = 64; image.height = 48; image.loading = 'lazy';
          link.append(image);
        }
        const copy = doc.createElement('span');
        const title = doc.createElement('strong'); title.textContent = result.title;
        const description = doc.createElement('span'); description.textContent = result.description;
        copy.append(title, description); link.append(copy);
        link.addEventListener('pointerdown', event => event.preventDefault());
        link.addEventListener('mouseenter', () => select(i));
        options.append(link); links.push(link);
      }
      all.href = `${form.getAttribute('action')}?q=${encodeURIComponent(query)}`;
      all.hidden = !results.length;
    } catch {
      if (current === version) show(zh ? '搜索暂不可用，请重新输入重试。' : 'Search is unavailable. Type again to retry.');
    } finally {
      if (current === version) input.setAttribute('aria-busy', 'false');
    }
  }
  function schedule() {
    close();
    const query = normalizeQuery(input.value);
    if (!query || composing) return;
    const current = version;
    timer = setTimeout(() => search(query, current), delay);
  }
  input.addEventListener('input', schedule);
  input.addEventListener('focus', schedule);
  input.addEventListener('compositionstart', () => { composing = true; close(); });
  input.addEventListener('compositionend', () => { composing = false; schedule(); });
  input.addEventListener('keydown', event => {
    if (event.isComposing || composing) return;
    if (event.key === 'Escape' && !dropdown.hidden) {
      event.preventDefault(); event.stopPropagation(); close();
    } else if (['ArrowDown', 'ArrowUp'].includes(event.key) && !dropdown.hidden && links.length) {
      event.preventDefault();
      select(event.key === 'ArrowDown' ? (active + 1) % links.length : (active < 0 ? links.length - 1 : (active - 1 + links.length) % links.length));
    } else if (event.key === 'Enter' && !dropdown.hidden && links[active]) {
      event.preventDefault(); win.location.assign(links[active].href);
    }
  });
  form.addEventListener('submit', event => {
    const query = normalizeQuery(input.value);
    if (!query) { event.preventDefault(); close(); return; }
    input.value = query;
    close();
  });
  form.addEventListener('focusout', event => { if (!form.contains(event.relatedTarget)) close(); });
  doc.addEventListener('click', event => { if (!form.contains(event.target)) close(); });
  form.addEventListener('search:close', close);
  return { close };
}

export function initSearchDropdowns(doc = document) {
  doc.querySelectorAll('[data-search-form]').forEach(form => initSearchDropdown(form, { doc }));
}

export async function initSearchPage({ doc = document, win = window, load = loadSearchIndex } = {}) {
  const root = doc.querySelector('[data-search-page]');
  if (!root) return;
  const input = root.querySelector('input[name="q"]');
  const summary = root.querySelector('[data-search-summary]');
  const list = root.querySelector('[data-search-results]');
  const query = normalizeQuery(new URLSearchParams(win.location.search).get('q'));
  if (!query) return;
  const lang = root.dataset.lang === 'zh' ? 'zh' : 'en';
  const zh = lang === 'zh';
  input.value = query;
  doc.title = zh ? `${query} - 搜索 | 瀚驰` : `${query} - Search | Hanchi`;
  summary.textContent = zh ? '正在搜索…' : 'Searching…';
  list.setAttribute('aria-busy', 'true');
  try {
    const results = searchContent(query, lang, await load(lang));
    summary.textContent = zh ? `为您找到相关结果，共 ${results.length} 项。` : `${results.length} results found.`;
    list.replaceChildren();
    if (!results.length) {
      const empty = doc.createElement('p'); empty.className = 'search-empty';
      empty.textContent = zh ? '未找到相关结果，请尝试其他关键词。' : 'No results found. Try another keyword.';
      list.append(empty);
    }
    for (const result of results) {
      const article = doc.createElement('article'); article.className = 'search-result';
      const link = doc.createElement('a'); link.href = result.url; link.className = 'search-result-link';
      const copy = doc.createElement('div');
      const title = doc.createElement('h2'); title.textContent = result.title;
      const description = doc.createElement('p'); description.textContent = result.description;
      copy.append(title, description); link.append(copy);
      if (result.image && /^(https?:)\/\//.test(result.image)) {
        const image = doc.createElement('img'); image.src = result.image; image.alt = ''; image.width = 320; image.height = 200; image.loading = 'lazy'; link.append(image);
      }
      article.append(link); list.append(article);
    }
  } catch {
    summary.textContent = zh ? '搜索暂不可用，请重试。' : 'Search is unavailable. Please retry.';
    const retry = doc.createElement('button'); retry.type = 'button'; retry.className = 'btn btn-dark';
    retry.textContent = zh ? '重试' : 'Retry';
    retry.addEventListener('click', () => { list.replaceChildren(); initSearchPage({ doc, win, load }); });
    list.replaceChildren(retry);
  } finally { list.setAttribute('aria-busy', 'false'); }
}
