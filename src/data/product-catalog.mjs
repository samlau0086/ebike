import { getProducts } from './products.mjs';
import { getPrimaryMenu } from './primary-menu.mjs';
import { getCategoryContent } from './category-content.mjs';
import { buildProductCategories } from './product-categories.mjs';

export async function getProductCatalog(endpoint, lang = 'en') {
  // 路由生成时并行读取，页面直接复用 props，避免菜单请求之后再串行等待产品。
  const [products, menu, content] = await Promise.all([
    getProducts(endpoint, lang), getPrimaryMenu(endpoint, lang), getCategoryContent(endpoint),
  ]);
  return { products, categories: buildProductCategories(menu, endpoint, products, content) };
}
