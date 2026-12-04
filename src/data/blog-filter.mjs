export function filterPosts(posts, query = '', tag = '') {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return posts.filter(post => (!tag || post.tags.some(item => item.slug === tag)) && terms.every(term => `${post.title} ${post.excerpt} ${post.tags.map(item => item.name).join(' ')}`.toLocaleLowerCase().includes(term)));
}

export function paginatePosts(posts, page = 1, size = 6) {
  const total = Math.max(1, Math.ceil(posts.length / size));
  const current = Math.min(total, Math.max(1, Math.trunc(Number(page)) || 1));
  return { items: posts.slice((current - 1) * size, current * size), current, total };
}
