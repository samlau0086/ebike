// 仅用于隔离测试，不写入 WordPress。
export const productNodes = [
  { databaseId: 1, slug: 'bike', name: 'English model', language: { code: 'en-us' }, translations: [{ databaseId: 2, status: 'publish' }, { databaseId: 3, status: 'publish' }, { databaseId: 4, status: 'publish' }, { databaseId: 9, status: 'draft' }] },
  { databaseId: 2, slug: 'zh-bike', name: '中文车型', language: { code: 'zh-cn' }, translations: [{ databaseId: 1, status: 'publish' }] },
  { databaseId: 3, slug: 'bike', name: 'हिन्दी मॉडल', language: { code: 'hi' }, translations: [{ databaseId: 1, status: 'publish' }] },
  { databaseId: 4, slug: 'modelo', name: 'Modelo português', language: { code: 'pt-pt' }, translations: [{ databaseId: 1, status: 'publish' }] },
  { databaseId: 5, slug: 'english-only', name: 'English fallback', language: { code: 'en-us' } },
  { databaseId: 9, slug: 'draft-bike', name: '草稿车型', status: 'draft', language: { code: 'zh-cn' } },
].map(node => ({
  status: 'publish', shortDescription: `${node.name} description`,
  image: { sourceUrl: 'https://example.com/product.jpg' },
  productCategories: { nodes: [{ id: 'city', slug: 'city', name: 'City', uri: '/product-category/city/' }] },
  hanchiProductDetail: { tagline: `${node.name} tagline`, colors: [{ name: 'Standard' }] },
  ...node,
}));

export const menuNodes = [
  { id: 'root', label: 'Products', url: '/products/' },
  { id: 'city', parentId: 'root', label: 'City', url: '/product-category/city/' },
  { id: 'series', parentId: 'city', label: 'Series', url: '#' },
  { id: 'bike', parentId: 'series', label: 'English model', url: '/product/bike/?ref=menu#specs' },
  { id: 'fallback', parentId: 'series', label: 'English fallback', url: '/product/english-only/' },
  { id: 'external', label: '外部产品', url: 'https://external.example/product/bike/' },
];

export const connection = nodes => ({ nodes, pageInfo: { hasNextPage: false, endCursor: null } });
