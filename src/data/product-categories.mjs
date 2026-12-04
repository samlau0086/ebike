import { mapMenuUrl } from './primary-menu.mjs';
import { productPath } from './products.mjs';

// 分类页复用产品目录的菜单归类规则，不改变后台菜单或产品数据。
export function buildProductCategories(menu, endpoint, products = [], content = new Map()) {
  const root = menu.find(item => mapMenuUrl(item.url, endpoint) === '/products/');
  return (root?.children || []).map((category, index) => {
    const paths = new Set(category.children.flatMap(sub => sub.children.map(item => item.href.split(/[?#]/)[0])));
    const members = products.filter(product => paths.has(productPath(product.slug, product.lang || 'en')));
    return {
      name: category.label, href: category.href, key: `category-${index}`, ...content.get(category.connectedNode?.node?.id),
      slugs: members.map(product => product.slug),
      productPaths: members.map(product => productPath(product.slug, product.lang || 'en')),
    };
  });
}

// 完整路径区分跨语言的同名 slug，同时兼容旧目录数据。
export function categoryHasProduct(category, product) {
  return category.productPaths ? category.productPaths.includes(productPath(product.slug, product.lang || 'en')) : category.slugs.includes(product.slug);
}

export function productCategoryPaths(categories, lang = 'en') {
  const paths = new Map();
  for (const category of categories) {
    // 外部链接以及已有页面保留原目标，仅生成站内分类路径。
    const prefix = ['zh', 'hi', 'pt'].includes(lang) ? `/${lang}` : '';
    const pattern = new RegExp(`^${prefix}/product-category/(.+?)/(?:[?#].*)?$`);
    const match = pattern.exec(category.href);
    if (match && !paths.has(match[1])) paths.set(match[1], { params: { slug: match[1] }, props: { categoryHref: category.href } });
  }
  return [...paths.values()];
}

// 只补齐详情分类入口；已有菜单分类继续采用原有归类规则。
export function withAssignedProductCategories(catalog, content = new Map(), lang = 'en') {
  const categories = new Map(catalog.categories.map(category => [category.href, category]));
  for (const product of catalog.products) {
    for (const category of product.categories || []) {
      const href = ['zh', 'hi', 'pt'].includes(lang) ? `/${lang}${category.href}` : category.href;
      if (!categories.has(href)) categories.set(href, {
        ...category, ...content.get(category.id), href, key: `assigned-${category.slug}`,
        slugs: catalog.products.filter(item => item.categories?.some(term => term.href === category.href)).map(item => item.slug),
        productPaths: catalog.products.filter(item => item.categories?.some(term => term.href === category.href)).map(item => productPath(item.slug, item.lang || 'en')),
      });
    }
  }
  return { ...catalog, categories: [...categories.values()] };
}
