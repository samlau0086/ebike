import { filterPosts, paginatePosts } from '../data/blog-filter.mjs';

export function initBlogList() {
  const root = document.querySelector('[data-blog-list]');
  if (!root) return;
  const posts = JSON.parse(document.querySelector('#blog-index').textContent);
  const cards = [...root.querySelectorAll('[data-blog-card]')];
  const pagination = root.querySelector('[data-blog-pagination]');
  const input = root.querySelector('#blog-search');
  const form = root.querySelector('.blog-search');
  const render = () => {
    const params = new URLSearchParams(location.search);
    const query = (params.get('q') || '').slice(0, 120), tag = params.get('tag') || '';
    const filtered = filterPosts(posts, query, tag);
    const { items, current, total } = paginatePosts(filtered, params.get('page'));
    const visible = new Set(items.map(post => post.slug));
    cards.forEach(card => { card.hidden = !visible.has(card.dataset.slug); });
    input.value = query;
    root.querySelector('[data-blog-empty]').hidden = filtered.length !== 0;
    root.querySelector('[data-blog-status]').hidden = !query && !tag;
    root.querySelector('[data-blog-count]').textContent = `${filtered.length} article${filtered.length === 1 ? '' : 's'}${query ? ` matching “${query}”` : ''}${tag ? ` · ${posts.flatMap(post => post.tags).find(item => item.slug === tag)?.name || tag}` : ''}`;
    pagination.replaceChildren();
    pagination.hidden = total <= 1;
    const addLink = (page, label, active = false) => {
      const link = document.createElement('a');
      const url = new URL(location.href);
      url.searchParams.set('page', String(page));
      link.href = `${url.pathname}${url.search}`;
      link.textContent = label;
      link.setAttribute('aria-label', label === '→' ? 'Next page' : label === '←' ? 'Previous page' : `Page ${page}`);
      if (active) link.setAttribute('aria-current', 'page');
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault(); history.pushState({}, '', link.href); render();
        root.scrollIntoView({ block: 'start' });
        pagination.querySelector('[aria-current]')?.focus();
      });
      pagination.append(link);
    };
    if (current > 1) addLink(current - 1, '←');
    // 仅展示当前页附近的页码，避免大量文章时生成过长导航。
    [...new Set([1, ...Array.from({ length: 5 }, (_, i) => current - 2 + i), total])].filter(page => page >= 1 && page <= total).sort((a, b) => a - b).forEach((page, index, pages) => {
      if (index && page - pages[index - 1] > 1) { const gap = document.createElement('span'); gap.textContent = '…'; pagination.append(gap); }
      addLink(page, String(page), page === current);
    });
    if (current < total) addLink(current + 1, '→');
  };
  form.addEventListener('submit', event => {
    event.preventDefault(); const url = new URL(location.href);
    if (input.value.trim()) url.searchParams.set('q', input.value.trim().slice(0, 120));
    else url.searchParams.delete('q');
    url.searchParams.delete('page'); history.pushState({}, '', url); render();
  });
  window.addEventListener('popstate', render);
  render();
}
