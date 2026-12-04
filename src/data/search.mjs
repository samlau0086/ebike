// 仅收录已存在的页面；产品照片沿用站内占位图，不代表实际产品。
const bicycleImage = 'https://images.unsplash.com/photo-1558981806-ec527fa84c39?auto=format&fit=crop&w=640&q=80';
const motorcycleImage = 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=640&q=80';
import { localizePath, translate } from './i18n.mjs';

export const searchPages = [
  { lang: 'en', title: 'Electric Bicycles', url: '/products/electric-bicycles/', description: 'Electric bicycles for daily commuting and short-distance mobility. Discuss product configurations, bulk purchasing and export coordination.', keywords: 'ebike e-bike bicycle bikes commuting', image: bicycleImage },
  { lang: 'en', title: 'Electric Two-Wheelers', url: '/products/electric-two-wheelers/', description: 'Electric two-wheeler development and manufacturing for overseas distributors, importers and regional partners.', keywords: 'electric scooter scooters two wheelers manufacturing', image: motorcycleImage },
  { lang: 'en', title: 'Motorcycles', url: '/products/motorcycles/', description: 'Motorcycle products for global partners, with configuration discussion, market adaptation and export support.', keywords: 'motorcycle motorbike motorcycles production', image: motorcycleImage },
  { lang: 'en', title: 'Our Two-Wheeler Portfolio', url: '/products/', description: 'Explore electric bicycles, electric two-wheelers and motorcycles for overseas markets.', keywords: 'products portfolio catalogue categories' },
  { lang: 'en', title: 'OEM & ODM Solutions', url: '/oem-odm/', description: 'From model development and specification definition to prototyping, process validation, production coordination and export execution.', keywords: 'customization manufacturing factory research development supply' },
  { lang: 'en', title: 'About Hanchi', url: '/about/', description: 'Henan Hanchi Technology Group combines R&D, manufacturing and international trade in Zhengzhou, China.', keywords: 'company group southeast asia africa central asia middle east export' },
  { lang: 'en', title: 'Contact Our Team', url: '/contact/', description: 'Discuss your target market, product requirements and order plans, or send a request for a quote.', keywords: 'contact rfq quote enquiry email telephone' },
  { lang: 'zh', title: '产品系列', url: '/zh/products/', description: '出口产品覆盖电动自行车、摩托车及新车与二手车；集团自产产品线包括摩托车与电动车。', keywords: '产品 电动自行车 电动车 摩托车 ebike scooter motorcycle' },
  { lang: 'zh', title: 'OEM & ODM 定制合作', url: '/zh/oem-odm/', description: '从车型开发、配置定义到样件试制、工艺验证、生产协调与出口执行，围绕目标市场开展合作。', keywords: '定制 研发 制造 生产 供货 OEM ODM' },
  { lang: 'zh', title: '关于瀚驰', url: '/zh/about/', description: '河南瀚驰科技集团总部位于郑州市，集摩托车与电动车研发制造、国际贸易于一体。', keywords: '公司 集团 河南 出口 国际贸易' },
  { lang: 'zh', title: '联系我们', url: '/zh/contact/', description: '提交目标市场、产品需求与采购计划，与瀚驰团队沟通报价和合作事宜。', keywords: '联系 询价 报价 采购 邮箱 电话 RFQ' },
];

// 核心静态页面复用同一套结构，并为搜索索引提供对应语言文案与路径。
for (const lang of ['hi', 'pt']) {
  for (const page of searchPages.filter(item => item.lang === 'en' && ['/products/', '/oem-odm/', '/about/', '/contact/'].includes(item.url))) {
    searchPages.push({
      ...page,
      lang,
      url: localizePath(page.url, lang),
      title: translate(lang, page.title),
      description: translate(lang, page.description),
    });
  }
}

export const normalizeQuery = query => typeof query === 'string' ? query.trim().slice(0, 120) : '';

export function searchContent(query, lang = 'en', pages = searchPages) {
  const terms = normalizeQuery(query).toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return pages.filter(page => page.lang === lang).map(page => {
    const title = page.title.toLocaleLowerCase();
    const content = `${title} ${page.description} ${page.keywords}`.toLocaleLowerCase();
    return { page, score: terms.every(term => content.includes(term)) ? terms.reduce((score, term) => score + (title.includes(term) ? 3 : 1), 0) : 0 };
  }).filter(result => result.score > 0).sort((a, b) => b.score - a.score).map(result => result.page);
}
