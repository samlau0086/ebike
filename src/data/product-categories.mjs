import { mapMenuUrl } from './primary-menu.mjs';

// 分类页复用产品目录的菜单归类规则，不改变后台菜单或产品数据。
export function buildProductCategories(menu, endpoint, products = [], content = new Map()) {
  const root = menu.find(item => mapMenuUrl(item.url, endpoint) === '/products/');
  return (root?.children || []).map((category, index) => {
    const paths = new Set(category.children.flatMap(sub => sub.children.map(item => item.href)));
    return {
      name: category.label, href: category.href, key: `category-${index}`, ...content.get(category.connectedNode?.node?.id),
      slugs: products.filter(product => paths.has(`/product/${encodeURIComponent(product.slug)}/`) || paths.has(`/product/${product.slug}/`)).map(product => product.slug),
    };
  });
}

export function productCategoryPaths(categories) {
  const paths = new Map();
  for (const category of categories) {
    // 外部链接以及已有页面保留原目标，仅生成站内分类路径。
    const match = /^\/product-category\/(.+?)\/(?:[?#].*)?$/.exec(category.href);
    if (match && !paths.has(match[1])) paths.set(match[1], { params: { slug: match[1] }, props: { categoryHref: category.href } });
  }
  return [...paths.values()];
}
