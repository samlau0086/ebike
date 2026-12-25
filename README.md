# 瀚驰电动出行企业网站

面向河南瀚驰科技集团的响应式 B2B 企业网站，以英文为默认语言，并提供简体中文、Hindi 和 Portuguese 页面。四种语言复用同一套页面结构、图片、组件与交互，只替换本地化文案及对应语言链接。

首页“集团业务”三栏展示工程机械、电动车摩托车与 OEM 定制、香港国际贸易，工程机械卡片使用静态设备图，并链接到紧随其后的独立“资源钻采装备与制造配套能力”区域。独立区域以三图同屏的大幅轮播展示用户提供的全部 7 张设备照片，当前图片居中，前后图片位于两侧；素材保存在 `src/assets/business/engineering-machinery/`。轮播每 5 秒切换，支持左右按钮、圆点、键盘和暂停开关，悬停或键盘聚焦时暂停，减少动态效果偏好下关闭自动播放。图片由 Astro 生成响应式 WebP。其余业务卡片沿用工厂场景占位。正式素材要求及 AI 生图提示词见[首页三大业务板块图片需求规划](docs/home-business-images.md)。文案说明协同制造与供应链能力。

## 技术栈与目录

使用 Astro 7、Astro 组件、JavaScript/TypeScript 和原生 CSS，采用 npm 管理依赖，构建为静态站点；导航、产品详情及 Blog 在构建时读取 WordPress 的 WPGraphQL，其他页面内容仍为本地静态内容，未接入身份认证。Blog 使用 `sanitize-html` 在构建时清理文章正文。

- `src/pages/`：英文页面，以及 `zh/`、`hi/`、`pt/` 三组本地化路由入口。
- `src/components/pages/`：首页、关于、OEM/ODM 和联系页的四语共享页面结构。
- `src/components/`：导航、产品目录、搜索结果、页脚及询价弹窗等共享组件。
- `src/data/i18n.mjs`、`src/data/page-translations.mjs`、`src/data/ui-translations.mjs`：语言路径、页面文案和通用界面译文。
- `src/layouts/`：页面布局与元信息。
- `src/data/search.mjs`、`src/data/search-index.mjs`：本地页面、WordPress 产品／分类／文章搜索索引及匹配逻辑。
- `src/scripts/search.mjs`、`src/components/SearchDropdown.astro`：共用 AJAX 加载、搜索联想下拉与结果页交互。
- `src/styles.css`：共用样式与响应式布局。
- `src/data/products.mjs`：产品查询、分页、数据归一化与 Product JSON-LD。
- `src/components/ProductDetail.astro`、`src/styles/product-detail.css`：产品详情布局及响应式样式。
- `docs/`：ACF 字段定义表、可导入 JSON，以及 Cloudflare 缓存与安全配置说明。
- `tests/`：Node.js 原生回归测试。
- `wordpress/headless-gravity-forms/`：独立 Gravity Forms 公开提交桥接插件及安装说明。
- `public/`：静态资源。

导航按 WordPress `PRIMARY` 菜单的位置、顺序和层级生成。链接指向 `/products/` 的一级菜单含子项时使用 Products Mega Menu：二级菜单作为分类 Tab，三级菜单作为分类下的 Sub Tab，四级菜单作为对应 Sub Tab 下的产品卡片。Sub Tab 用于切换而不跳转，其链接可在 WordPress 中设为 `#`；产品沿用菜单名称与链接。每个分类默认显示第一个 Sub Tab，切换分类时保留各自的选择；空分类或空 Sub Tab 不显示产品卡片。无子项时一级菜单直接作为链接，其他导航的子项使用普通可展开子菜单。

Mega Menu 桌面端支持鼠标悬停展开与切换分类和 Sub Tab；以视口宽度 ≥681px 和实际鼠标事件判断是否启用悬停，不依赖浏览器的 `hover`／`any-hover` 能力报告，避免误判为触屏后只能点击。Products 一级文字保留后台菜单配置的真实链接及语言路径，点击或按 Enter 直接跳转，支持 Ctrl/Command 点击和新标签页打开；旁边的独立箭头按钮用于展开菜单，窄屏和触屏也可点击箭头操作，不拦截文字链接。顶部分类 Tab 为真实链接，点击或按 Enter 直接进入后台菜单配置的产品分类页面，支持 Ctrl/Command 点击和新标签页打开。触屏点击分类同样直接跳转，Sub Tab 仍只切换内容。键盘可用 Enter/Space 操作箭头按钮与 Sub Tab，在一级文字链接或箭头按钮按方向键 ↓ 进入分类、Tab 移动焦点、Escape 关闭。卡片显示菜单项名称、链接及关联 WooCommerce 产品的图片；没有可用图片时只显示文字，不读取产品描述。四级以下菜单不会在 Mega Menu 内显示。

Products 下配置为站内 `/product-category/{slug}/` 的二级菜单会在构建时生成对应分类页（支持层级路径），复用产品目录布局。分类产品沿用目录现有的菜单归类规则：只展示该分类下 Sub Tab 中配置的产品，不自动读取 WooCommerce 分类归属；未配置产品时显示空分类提示。分类标题、产品和空态在构建时生成，关闭 JavaScript 也能查看；每页六项的分页需要 JavaScript。分类页导航提供全部产品和其他分类的直接链接。外链及其他现存页面仍使用原菜单目标；中文、Hindi 和 Portuguese 菜单共用 PRIMARY 数据，站内产品分类链接分别添加 `/zh/`、`/hi/`、`/pt/` 前缀，并生成对应语言分类页。分类名称和分类描述沿用后台菜单及分类数据，产品优先读取对应语言译文，不自动翻译；已带语言前缀的菜单链接不会重复添加前缀，查询参数和锚点保持不变。

四语产品目录 `/products/`、`/zh/products/`、`/hi/products/` 和 `/pt/products/` 在构建时读取 WooCommerce 产品及产品详情 ACF：卡片使用产品名称、主图、`tagline` 和产品级 `catalog_parameters`（每行一项）；未填写时回退规格行中勾选的前四项重点参数，优先链接对应语言的已发布产品译文，缺译文时链接英文产品详情。此目录参数不改变详情页的核心参数。分类筛选复用 PRIMARY 菜单中 Products 下的二级分类，以及其三级 Sub Tab 下的四级产品链接；未加入菜单的产品仍显示在“全部产品”。每页最多显示六项，筛选和分页需要 JavaScript；关闭 JavaScript 时展示全部产品。目录界面使用对应语言，产品内容优先读取后台对应译文；分类名称沿用菜单配置，不自动翻译。

分类横幅正文读取 WooCommerce 产品分类原生 Description；横幅图片和介绍区标题、说明使用分类 ACF，未配置各字段时分别使用原有默认值。菜单二级项必须关联真实产品分类，分类页面及目录筛选才能读取分类内容；全部产品使用默认值。字段表与导入方法见 [产品分类 ACF 文档](docs/ACF-PRODUCT-CATEGORY.md)，可导入 [字段组 JSON](docs/acf-product-category.json)。字段组未注册时保留原生描述并使用默认 ACF 内容。修改后台后须重新构建。默认横幅仍为临时远程图片，上线前须替换为获批准素材。

产品目录与分类页参考 belaroprecision 的目录快照方式：产品、分类内容及菜单按 GraphQL 端点缓存 Promise，合并并发请求；同一次静态构建复用数据，产品详情也复用产品快照。分类路由生成时并行读取三类数据，并通过 props 交给页面，避免先等待菜单、再查询产品的串行开销。失败的请求立即移除缓存，下次读取可以重试，不使用旧数据掩盖错误。开发服务器成功读取后缓存 30 秒，到期后的首次访问重新查询，后台改动无需重启即可更新；生产内容变更仍须重新构建。分类横幅通过 HTML head 中的高优先级图片预加载提前请求，其余产品图片保持懒加载。缓存只存在于 Node.js 进程，不向浏览器暴露新的接口，不改变静态部署、分类筛选或分页规则。

## WordPress 菜单配置

在 WordPress 将菜单分配给 `PRIMARY` 位置，安装并启用 WPGraphQL 和提供 WooCommerce 产品 GraphQL 类型的扩展。产品卡片的菜单项需关联 WooCommerce 产品，并在产品中设置产品图片；未设置时后端可能返回 WooCommerce 默认占位图。构建和开发服务器需要访问 GraphQL 端点：可将 `.env.example` 复制为 `.env`，设置 `WORDPRESS_GRAPHQL_URL`；本地未设置时默认为 `https://ebike.local/graphql`。修改菜单或产品图片后需重新构建静态站点；查询失败、菜单不存在或为空时构建会报错，不会静默使用过期菜单。部署构建环境也必须能访问并信任该端点。

### Cloudflare Pages 部署配置

Cloudflare Pages 的构建环境不能访问本机的 `ebike.local`。项目设置使用根目录 `/`，构建命令为 `npm run build`，输出目录为 `dist`。在 Pages 项目的 **Settings → Environment variables** 中，为实际部署环境（至少 Production）新增以下变量，并将值替换为 WordPress 对外可访问的 HTTPS GraphQL 地址：

```text
WORDPRESS_GRAPHQL_URL=https://你的-wordpress-域名/graphql
PUBLIC_WORDPRESS_GRAPHQL_URL=https://你的-wordpress-域名/graphql
```

`WORDPRESS_GRAPHQL_URL` 用于构建时读取菜单、产品、分类和 Blog；`PUBLIC_WORDPRESS_GRAPHQL_URL` 用于浏览器提交询价及 Blog 评论。两者可以相同，但不能继续使用 `https://ebike.local/graphql`。保存变量后重新部署，不要只重试旧构建。若 WordPress 使用自定义 GraphQL 路径，应填写实际路径，并确认该地址从公网可以返回 WPGraphQL 响应（不是站点首页或 404 页面）。

#### Cache Rules 与 Security Rules

配置步骤、可替换的规则表达式、执行顺序、套餐限制及验收／回滚方法见 [Cloudflare 缓存与安全配置](docs/CLOUDFLARE.md)。该文档是建议配置，不代表已在 Cloudflare 账户中启用。

前端 Pages 优先使用内置缓存，不对全站 HTML 强制长缓存；WordPress 后台与 GraphQL 绕过边缘缓存。GraphQL 同时承载构建查询、询价、评论和投票，不能配置为交互式挑战页，也不能按 RFQ 提交次数限制整个接口；跨域部署必须允许 OPTIONS 预检及 `X-Turnstile-Token` Header。安全例外应只处理实际命中的误报规则，不能整体跳过 WAF 或限流。

后端同源链接映射为前端相同路径，保留查询参数和锚点；外部 HTTP(S) 链接保持原地址。中文、Hindi 和 Portuguese 页面将首页、产品概览、定制、关于、联系及站内产品分类映射到各自语言前缀，核心菜单标题使用对应译文；其余后台项目沿用 WordPress 标题和原路径。前端已提供 `/product/{slug}/` 英文详情、`/zh/product/{slug}/`、`/hi/product/{slug}/`、`/pt/product/{slug}/` 译文详情及菜单驱动的四语分类路由；产品菜单链接按 WPML 翻译关联替换为目标语言的实际 slug，缺译文时保留英文入口。菜单数据与静态页面在构建时生成，但产品图片由浏览器直接从返回的图片地址加载，因此访客必须能访问并信任该地址；正式部署时不可使用仅本机可访问的 `ebike.local` 图片地址。

本地 Local 自签名证书需要由操作系统信任。当前 Node.js 22.23.4 环境可在 PowerShell 使用系统证书运行，例如：

```powershell
$env:NODE_OPTIONS='--use-system-ca'
npm run build
```

开发服务器同样可在设置该变量后运行 `npm run dev`。其他 Node.js 版本或构建环境请使用其支持的可信 CA 配置，不要关闭 TLS 校验。

## 页面路由

- `/` — 英文首页
- `/products/` — 产品分类概览
- `/products/electric-bicycles/`
- `/products/electric-two-wheelers/`
- `/products/motorcycles/`
- `/product/{slug}/` — WordPress 已公开英文产品详情页
- `/zh/product/{slug}/`、`/hi/product/{slug}/`、`/pt/product/{slug}/` — 对应语言已公开译文详情，使用译文自己的 slug；缺译文不生成占位详情页
- `/product-category/{slug}/` — Products 二级菜单配置的英文产品分类页
- `/zh/product-category/{slug}/` — 中文产品分类页，支持层级路径，产品优先使用中文译文
- `/hi/product-category/{slug}/` — Hindi 产品分类页，支持层级路径，产品优先使用 Hindi 译文
- `/pt/product-category/{slug}/` — Portuguese 产品分类页，支持层级路径，产品优先使用 Portuguese 译文
- `/oem-odm/` — 定制与合作能力
- `/about/` — 公司与集团架构
- `/contact/` — 询价表单
- `/search/` — 英文搜索结果页
- `/blog/` — 英文 Blog 列表，支持关键词搜索、标签筛选及每页六篇分页
- `/blog/{slug}/` — WordPress 已公开文章的英文详情页
- `/category/{slug}/` — 已公开文章所属分类的英文归档页，支持层级路径
- `/zh/` — 中文首页；产品、定制、关于、联系页面使用对应的 `/zh/` 前缀
- `/zh/search/` — 中文搜索结果页
- `/hi/` — Hindi 首页；产品、定制、关于、联系和搜索使用对应的 `/hi/` 前缀
- `/pt/` — Portuguese 首页；产品、定制、关于、联系和搜索使用对应的 `/pt/` 前缀

## 本地启动

需要满足当前 Astro 依赖要求的 Node.js 环境及 npm。沿用项目锁文件安装依赖：

```bash
npm install
npm run dev
```

生产构建与本地预览：

```bash
npm run build
npm run preview
```

构建产物位于 `dist/`，可部署到静态网站托管服务。搜索无需第三方服务；菜单及产品详情构建依赖上述 WordPress GraphQL 配置。

## 产品详情与 ACF

产品详情 breadcrumb 使用 WooCommerce 实际分配的第一个分类，展示为 `Home / 产品类目 / 产品标题`；未分配分类时仍显示 `Home / Products / 产品标题`。多分类按 GraphQL 返回顺序取第一项，不推断主分类。为避免分类链接失效，未在菜单中配置但已分配给产品的分类也生成静态分类页，按 WooCommerce 实际归属展示产品；已有菜单分类继续沿用菜单归类规则，产品目录的筛选规则不变。

产品根字段新增透明页头开关：ACF 名称 `transparent_header`，GraphQL 名称 `transparentHeader`，True / False 类型，默认关闭。开启后页头在顶部透明，滚动恢复正常背景，面包屑移至底部询价区块之前并居中；关闭时面包屑在页头下方居中。已有字段组只需补充此字段并启用 Show in GraphQL，未补充时会警告并保留旧 ACF 内容、按关闭处理。生产内容变更后需重新构建。具体定义见 [ACF 文档](docs/ACF-PRODUCT-DETAIL.md)。

详情页参考用户提供的 TAILG 产品页结构，沿用瀚驰品牌：主视觉图集、名称与产品规格、核心参数、细节图带、分组规格、卖点图文、视频及询价入口。图集支持缩略图、箭头、键盘及规格切换；规格 Tab 选中后不在旁边重复显示规格名称，保留选中样式、规格标题与图集切换。参数分组采用原生折叠面板。询价弹窗会预填当前车型，并通过下述桥接插件投递至 Gravity Forms。

原“产品配色”改称“产品规格”，为兼容已有内容保留 `colors` 字段标识。新增子字段 `specification_title`（GraphQL：`specificationTitle`）替换固定标题：初始使用第一项，选择规格后使用所选项标题，留空显示 `Available specifications`；色值可选，无色值时显示文字按钮。细节图片带整个区块居中、单排展示，最大宽度 1920px、最大高度 380px。卖点新增 `direction` 下拉选择：`image_left`（图左文右）或 `image_right`（图右文左）；留空保留交错布局，移动端统一图上文下。已有后台请保留旧字段 key，补充新字段并启用 GraphQL 后重新构建。

产品名、slug、SKU、短描述、主图和相册复用 WooCommerce；扩展内容通过 ACF 配置。完整的字段名、类型、子字段、必填规则及 GraphQL 验证方式见 [ACF 字段定义表](docs/ACF-PRODUCT-DETAIL.md)，可直接导入 [ACF 字段组 JSON](docs/acf-product-detail.json)。后台需 ACF PRO、新版 WPGraphQL for ACF 及已有 WooCommerce GraphQL 扩展，无新增前端依赖或环境变量，也不需要项目数据库 Migration。

空模块自动隐藏；详情页核心参数来自规格行中勾选的前 4 项。整个 ACF 字段组未注册时会警告并生成基础产品页；仅缺少新增的 `transparentHeader`、`catalogParameters`、`specificationTitle` 或 `direction` 时警告并采用兼容默认值，保留其余内容；其他查询或网络错误终止构建。内容发布后须重新构建站点。Product JSON-LD 使用实际内容，不虚构价格、库存和评分。字段导入与真实产品媒体联调尚需后台验收；当前后台的示例产品不代表正式车型。产品详情已在构建时自动加入站内搜索，索引随站点重新构建更新。

## Blog 列表与文章详情

列表与详情 Banner 在桌面和移动端均为全宽图片，不保留右侧装饰留白，标题块位于横幅内部；透明页头开启或关闭均不影响 Banner 宽度。

文章详情顶部复用列表的大图 Banner 与错位标题块，支持每篇文章设置图片、标题、副标题及 `transparent_header` 开关，默认开启透明导航，滚动或展开菜单后恢复白底；关闭时 Banner 在白底导航下方。原生文章标题仍为正文唯一 H1。字段定义和操作步骤见 [Blog Banner ACF 文档](docs/ACF-BLOG-BANNER.md)，可直接导入 [ACF JSON](docs/acf-blog-banner.json)。未导入字段组时警告并使用默认横幅；其他查询错误仍终止构建。修改后台后须重新构建；列表 Banner 配置保持不变。

文章详情页提供 `Home / 文章类目 / 当前文章` breadcrumb，使用 WordPress 实际分配的第一个分类；未分配分类时回退为 `Home / Blog / 当前文章`。多分类按 GraphQL 返回顺序取第一项；WordPress 默认的 Uncategorized 若仍分配给文章，也作为实际分类展示。分类链接指向 `/category/{slug}/` 静态归档页，展示直接分配该分类的公开文章，关闭 JavaScript 也能查看。关闭透明页头时 breadcrumb 显示在 Banner 下方、正文内容上方；开启时显示在详情页底部、相关文章之后。当前文章标题作为不可点击的当前位置。修改分类或归属后需重新构建并部署。

文章详情页不显示右下角 BACK／CONTACT／TOP 悬浮工具栏；返回列表与分享入口保留在正文下方，联系入口使用全站导航。MU 投票插件部署时，除复制 `hanchi-blog-votes` 子目录外，还必须将 `wordpress/hanchi-blog-votes-loader.php` 放入 `wp-content/mu-plugins/` 根目录；WordPress 不会自动扫描子目录。若插件已放入子目录但接口缺失，通常就是缺少此加载入口。

Blog 参考用户提供的 TAILG 新闻列表及详情截图的内容层级，保留瀚驰品牌、共用页头页脚与询价弹窗，不复制参考网站文章或图片。列表采用大图横幅、错位标题块、双列文章卡片、搜索框和推荐侧栏；详情采用标题及发布日期／作者、富文本正文、标签、推荐文章、上一篇／下一篇、复制链接分享、评论与 up/down vote 及最多三篇相关文章。评论由浏览器运行时通过 WordPress GraphQL 原生 `createComment` 读写，支持通过 Reply 对指定评论进行层级回复；投票由 `wordpress/hanchi-blog-votes` MU 插件提供；部署时需开启文章评论、配置 GraphQL CORS 和 WAF 限速。移动端内容与侧栏纵向排列，手机卡片为单列。页脚提供 Blog 入口；若需要顶部入口，请在 WordPress PRIMARY 菜单配置 `/blog/`，前端不擅自修改后台菜单。

评论与投票并行加载、独立展示，评论不再等待投票接口。浏览器通过 `sessionStorage` 按 GraphQL 端点和文章 ID 缓存最多 100 条已审核公开评论，60 秒内重访或刷新直接使用缓存、不重复请求评论；投票数量及当前访客状态仍独立实时读取，不写入评论缓存。缓存只保留公开展示字段，不包含邮箱或表单输入；存储不可用时自动回退为实时请求。

超过 60 秒的评论快照先展示、同时后台刷新；刷新失败会明确提示正在展示旧评论，下次访问重试，不延长缓存时间。快照最多保留 24 小时，超过后不再展示；后台审核、删除或修改可能在 60 秒有效期内暂未反映，断网时旧快照最多保留上述时长。评论提交成功后立即清除对应缓存并强制刷新；列表刷新失败不会把成功提交误报为失败。投票成功只更新按钮，不重建评论列表。

投票插件 1.1.0 将逐条汇总改为批量 SQL：非空评论列表的票数汇总仅一次查询，有有效访客 token 时另一次查询个人状态，空列表不查投票表；此数量不包含 WordPress 获取评论等查询。接口格式和数据表结构不变，无新增依赖、环境变量或数据库 Migration。升级时须将仓库中的新版 PHP 文件同步至 WordPress 实际 MU 插件目录，单独发布前端不能启用后端批量优化，详见 [投票插件说明](wordpress/hanchi-blog-votes/README.md)。

文章读取 WordPress 原生 Post 的标题、slug、摘要、正文、发布日期、作者、特色图片及前 100 个标签，详情 Banner 使用可选 ACF 字段组，沿用已有 ACF 和 WPGraphQL for ACF，无新增前端依赖、环境变量或数据库结构。仅查询公开文章，按发布日期降序读取全部分页；发布、修改或删除文章后需重新构建。正文支持常用段落、标题、图片、列表、引用、链接和表格；`sanitize-html` 按白名单过滤脚本、事件属性、任意样式、嵌入 iframe 与危险协议，视频嵌入暂不支持。缺少特色图时使用品牌文字占位，不伪造新闻图片。

列表搜索标题、摘要及标签（非正文全文搜索），URL 使用 `q`、`tag` 和 `page` 参数，例如 `/blog/?q=mobility&page=2`；搜索忽略大小写，多词需全部匹配，搜索会重置页码并保留标签，前进／后退恢复筛选。搜索、标签筛选和分页需要 JavaScript；关闭 JavaScript 显示全部文章并可进入详情。推荐侧栏显示最新文章，详情排除当前文章；相关文章优先共同标签，不足时补充最新文章。Blog 尚无独立中文路由，中文页脚链接同一英文 Blog；全站搜索在构建时收录 Blog 列表及公开文章，匹配标题、摘要、标签和清理后的正文文本。

横幅暂复用远程图库自行车照片，并非瀚驰实拍素材，上线前应替换为获批准的品牌照片。后台当前只有 `hello-world` 默认文章，已验证其列表及详情静态路由生成；正式发布前需补充经审核的真实文章、摘要、特色图与正文，并确认访客可访问 WordPress 图片地址。文章链接统一为 `/blog/{slug}/`，在正文中手工插入的后台绝对链接不会自动重写。分享使用浏览器剪贴板 API，需 HTTPS 或 localhost；失败时提示手工复制地址。SEO 沿用布局的 Title、Description，并为详情补充基础 Open Graph；正式域名尚为占位值，未生成依赖正式域名的 Canonical。

Blog 回归测试位于 `tests/blog.test.mjs`，随 `npm test` 执行，覆盖数据归一化、公开文章查询与分页、异常处理、正文 HTML 清理、关键词／标签筛选、分页边界、相关文章排序，以及列表提交、翻页与历史恢复交互。已使用真实浏览器检查桌面和手机列表／详情、搜索命中及空态、返回恢复与移动导航；当前只有一篇真实文章，多文章分页使用隔离测试数据验证，长文配图、相邻文章及相关文章展示仍需正式内容验收。

## RFQ 与 Gravity Forms

四语联系页和全站询价弹窗统一使用 `src/components/RFQForm.astro` 和 `src/scripts/rfq.mjs`，通过 WPGraphQL 原生 `submitGfForm` mutation 提交，不再使用 Formspree 或自定义 REST 提交路由。界面标签、校验、提交状态和 Turnstile 语言随当前页面切换，字段名与提交数据协议保持一致。`PUBLIC_WORDPRESS_GRAPHQL_URL` 是浏览器可公开访问的提交地址，默认 `https://ebike.local/graphql`；与构建时使用的 `WORDPRESS_GRAPHQL_URL` 分别配置。部署到正式域名时须修改并重新构建，不能继续使用本地域名。国家选择器使用本地打包的 `flag-icons` 展示旗帜，不依赖操作系统 Emoji 字体或第三方图片服务；提交值中的国家名称仍使用英文标准名称，以保持后台数据一致。

WordPress 需启用 Gravity Forms、WPGraphQL、WPGraphQL for Gravity Forms，以及仓库内的 [Headless Gravity Forms Bridge](wordpress/headless-gravity-forms/README.md) 安全扩展，按插件文档配置表单 ID、字段映射和精确前端来源白名单。本地后端 RFQ 表单 ID 为 `1`，字段映射为 Full Name `1`、Company Name `3`、Email `4`、Country `5`、Phone `9`、Message `6`、Page URL `7`、IP `8`。最后两个字段必须为 Hidden；插件不修改原表单结构、不创建数据库表。`allowed_origins` 是 WordPress 选项 `headless_gf_config` 中的前端来源白名单，格式如 `https://hcjwf.com`；它不同于 `PUBLIC_WORDPRESS_GRAPHQL_URL` 指向的 GraphQL API 地址，也不同于 Turnstile Widget 的 Hostnames。若提交返回 `origin_not_allowed`，应检查实际 WordPress 实例中的该选项及 `headless_gf_config` Filter，而不是只检查 Turnstile Hostnames；查看和安全更新命令见插件文档。前端 mutation 的表单及字段 ID 当前按此结构配置；更换表单时需同时修改 `rfq.mjs` 与后端映射。Gravity Forms 返回公开字段校验错误时，桥接层保留 `errors { id message }`，前端显示具体可修正原因；配置、来源及服务端异常仍只显示受控通用错误。

前端可见字段与 Gravity Forms 后台结构保持一致：Full Name、Company Name、Email、Country、Phone、Message；Page URL 和 IP 为隐藏字段。Country 使用可搜索 Combobox 下拉，展示国家旗帜与名称，支持键盘导航和输入筛选，后端仍按 Gravity Forms 的单行文本字段保存。

Phone 为可选电话字段，复用 `PhoneField.astro` 和 `src/scripts/phone.mjs`。Country 选定或改变时自动切换电话区号；区号也可手动选择，支持按国家名称、ISO 代码或区号搜索，不反向修改 Country。同一 Country 未改变时保留手选区号，再次改变 Country 时重新联动。区号默认美国 `+1`，成功清空表单时恢复默认值；联系页与弹窗各自独立。Country 和 Phone 共享 `src/data/countries.mjs` 国家数据，采用 `libphonenumber-js` 提供区号与号码格式化，本地国旗资源不依赖 Emoji。当前 Gravity Forms Phone 使用 International (formatted) 模式，提交 `country/national/formatted/e164` 四键 JSON 字符串；桥接插件校验结构，再由 Gravity Forms 原生验证及保存。

区号下拉优先在输入框下方展开，仅下方空间不足且上方空间更多时向上展开；根据筛选后的实际面板高度定位，并随滚动、视口及移动端键盘变化更新位置。

Page URL 在提交时自动读取当前页面完整网址；IP 从 WordPress 服务端请求获取，浏览器不获取或提交 IP，也不调用第三方 IP 服务。字段及原生 Source URL / IP 同步保存，遵守后台禁止保存 IP 的隐私选项。反向代理后的真实 IP 必须配置可信代理，不能直接信任任意转发头；本地访问通常记录回环地址。

提交期间禁用按钮防止重复，成功后清空表单并显示提示，失败保留输入方便重试。表单需要 JavaScript。后端扩展原生 `submitGfForm`，校验来源及字段后调用该 mutation 的原生 resolver，保留 Gravity Forms 验证、通知和 Feed；成功代表 Entry 已保存，不保证邮件投递成功。浏览器同时检查 GraphQL 顶层错误、字段错误与 Entry ID，不把 HTTP 200 自动视为成功。来源限制、长度校验、前端蜜罐及每 IP 10 分钟 10 次的基础限流不替代生产环境网关并发限流。配置方式、安全限制和部署说明见插件 README。

### 可选 Turnstile 人机验证

参考 belaroprecision 的 RFQ，接入 Cloudflare Turnstile。四语联系页与全站弹窗共用实现，API 脚本在同页只加载一次，各表单单独持有 Token 和 widget；验证通过后才能提交，Token 过期、加载失败或验证异常时禁用提交并提示。提交成功或失败都会重置当前表单的验证，不影响另一表单；失败仍保留输入。验证区域不足 300px 或表单隐藏时采用 compact 尺寸，避免手机布局溢出。

启用步骤：

1. 在 Cloudflare Turnstile 创建组件，将实际前端 hostname 加入允许列表。
2. 在前端 `.env` 或构建环境设置 `PUBLIC_TURNSTILE_SITE_KEY`（公开 Site Key），重新构建站点。
3. 将仓库内桥接插件更新至 WordPress，在 `wp-config.php` 配置 `HEADLESS_GF_TURNSTILE_SECRET_KEY`（私密 Secret Key）和 `HEADLESS_GF_TURNSTILE_HOSTNAME`（精确前端 hostname，不含协议、端口和路径），示例见插件 README。不要将 Secret Key 放入任何 `PUBLIC_` 变量或提交到 Git。

浏览器使用 `X-Turnstile-Token` Header 发送 Token；插件已向 WPGraphQL 的 CORS 允许 Header 列表添加此项，跨域部署仍需检查实际 OPTIONS 响应。WordPress 在调用 RFQ 原生 resolver 前请求 Siteverify，要求 `success === true`、hostname 匹配且 action 为 `rfq`；缺少 Token、hostname、验证失败或网络异常均拒绝保存。校验位于现有 mutation 包装层，不依赖查询文本正则匹配，且不影响其他表单。WordPress 须能通过 HTTPS 访问 Cloudflare。

与参考项目一致，未配置或仅空白 Site Key 时，前端不展示验证区域、不加载外部脚本、不发送验证 Header；未配置或仅空白服务端 Secret Key 时，后台停用验证。停用必须同步清空前端 Site Key 并重新构建，以及清空后台 Secret Key；仅隐藏前端不能绕过已启用的后端校验。当前仓库不包含真实密钥，也未修改本地 `.env`、真实 WordPress 配置或部署插件，实际启用须完成上述配置。

## 站内搜索

点击导航搜索图标，在导航下展开搜索面板；输入关键词后按 Enter 或点击搜索图标提交，也可选择热门词。关闭按钮或 Escape 可收起面板并恢复按钮焦点；移动端搜索面板与导航菜单互斥。

透明页头（如 Blog Banner）下的搜索面板允许联想列表覆盖下方内容，不由外层面板滚动或裁切；列表自身按桌面／移动视口剩余高度限高滚动。

导航与结果页的搜索框共用 AJAX dropdown：输入非空关键词后防抖 250ms，通过同源 `fetch` 按需加载 `/search-index/en.json`、`zh.json`、`hi.json` 或 `pt.json`，显示最多五条建议（标题、摘要、可选图片）及“查看全部结果”。同语言的请求合并并在当前页面缓存；后续输入在浏览器内匹配，不为每次按键请求 WordPress。旧查询返回不覆盖新词，清空、关闭或点击外部会取消待展示结果；输入法合成期间不搜索。支持上下方向键选择、Enter 跳转、Escape 先关闭下拉，再按一次关闭导航搜索面板。加载、无结果与网络失败都有对应语言提示，失败后重新输入可重试。

结果页通过 URL 的 `q` 参数读取关键词，例如 `/search/?q=Electric%20Bicycles`、`/zh/search/?q=电动自行车`、`/hi/search/` 或 `/pt/search/`，使用相同索引和匹配逻辑。页面展示输入框、结果数量、标题、摘要及可选图片，并提供对应语言的无结果提示与网络失败重试按钮。

索引在 Astro 构建时复用现有 WordPress 查询，包含本地产品概览／定制／关于／联系页面、WooCommerce 产品详情、菜单实际生成的产品分类页、Blog 列表和公开文章。产品匹配名称、SKU、短描述、标语及目录参数，文章匹配标题、摘要、标签与正文文本；不读取私有用户数据，不提供价格或库存查询。仅索引已生成的站内路径，按 URL 去重。四语核心本地页面使用对应译文；产品索引优先收录对应语言已公开译文及其实际详情路径，缺译文时收录英文回退产品，不重复收录已被译文替代的英文源产品。产品分类链接使用当前语言前缀，分类名称仍来自菜单；文章仍链接英文详情，不自动翻译。

搜索需要 JavaScript，采用大小写不敏感的子串匹配，多个空格分隔的词必须全部命中，标题匹配优先；输入最多 120 个字符。结果文本使用 `textContent` 渲染，索引加载校验站内链接，搜索页保留 `noindex, follow`。这是静态内容快照搜索，不是运行时后台实时查询；后台发布、修改或删除内容后必须重新构建并部署，确保 HTML 与 JSON 索引一起更新。部署后若 CDN 缓存 JSON，应同步刷新 `/search-index/*.json`。

新增或修改本地可搜索页面时仍需维护 `src/data/search.mjs`；产品、菜单分类及文章由 `src/data/search-index.mjs` 自动组装，无需手动登记。无需新增前端依赖、环境变量或数据库 Migration，沿用 `WORDPRESS_GRAPHQL_URL` 及下述 WPML 后台依赖，查询失败会中止构建而不是生成残缺索引。本地分类概览的占位配图仍不代表真实产品。

`tests/search-dropdown.test.mjs` 覆盖动态索引、语言与路径、AJAX 缓存和失败重试、输入防抖及输入法合成、异步竞态、键盘选择、关闭与清空、空白提交、无结果，以及结果页纯文本渲染和重试。已检查桌面导航联想与键盘产品跳转、390px 手机中文结果页的文章联想及无结果提示；后台仍含示例产品和默认文章，上线前须更换正式内容。

## 测试

```bash
npm test
npm run build
```

WordPress 桥接逻辑额外运行 `php tests/wordpress-rfq.test.php`（需 PHP 8.0+ 和 mbstring）；这是隔离测试，不写真实 Entries。RFQ 的 Node.js 回归覆盖字段保留、隐藏信息、异常响应、重复提交、成功清空及失败保留，以及电话格式化、区号联动与 Phone 字段映射。PHP 测试包含电话 JSON 校验、空可选值及旧配置兼容；上线前还应实际提交并在 WordPress Entries 中核对字段，以及单独验收邮件送达。

`tests/turnstile.test.mjs` 随 `npm test` 执行，覆盖验证 Header、可选开关、双表单隔离、过期与异常、提交后重置及脚本加载合并。PHP 人机验证场景用独立进程运行 `php tests/wordpress-rfq.test.php <场景>`，场景为 `blank`、`valid`、`missing-token`、`oversized-token`、`missing-hostname`、`invalid`、`expired`、`replayed`、`wrong-hostname`、`wrong-action`、`network-error`、`http-error`、`malformed`；使用模拟 Siteverify，不请求真实服务、不保存真实询价。正式上线仍需验收真实 Token、CORS、域名及网络可用性。

评论优化测试位于 `tests/blog-comments.test.mjs`，随 `npm test` 执行，覆盖并行加载、60 秒缓存、旧快照刷新与失败保留、缓存隔离及损坏、存储不可用、提交后失效、异步竞态、回复和投票局部更新。投票批量查询另运行 `php tests/wordpress-blog-votes.test.php`（需 PHP 8.0+）；使用隔离的 WordPress／数据库替身，检查 100 条评论仍只需两次投票 SQL、无 token 时一次、空列表零次，以及参数占位符、HMAC 和接口兼容，不向真实后台提交评论或投票。

`npm test` 使用 Node.js 原生测试运行器，覆盖搜索、菜单链接映射、层级、分页和错误处理、Mega Menu 交互，以及产品数据归一化、查询降级、安全 URL、JSON-LD、ACF 字段唯一性和图集交互；透明页头测试覆盖顶部、下滚、回顶、页面恢复及关闭时不监听滚动。自动测试不代替真实浏览器验收。页面改动还应检查桌面与移动布局、子菜单、键盘操作及结果跳转。项目当前未配置独立 TypeScript 检查和 ESLint 命令。

`tests/cached-loader.test.mjs` 覆盖目录请求合并、端点隔离、失败重试、开发缓存到期、构建快照复用、双语菜单隔离及分类横幅预加载接线。

`tests/breadcrumb.test.mjs` 覆盖文章／产品原生分类查询、分类顺序与层级路径、安全链接、空分类回退接线、上下两种 breadcrumb 位置，以及补齐产品分类路由时保留已有菜单规则。

## Git 版本管理

项目使用 npm，`package-lock.json` 应与 `package.json` 一并提交。源码、`public/` 静态资源和项目配置应保留在版本管理中。

根目录 `.gitignore` 排除 `node_modules/`、Astro 生成目录 `.astro/`、默认构建目录 `dist/`、日志、操作系统生成文件及本地 `.env` 配置；`.env.example` 和 `.env.*.example` 不受这些环境配置规则影响，便于共享不含真实凭证的配置示例。

## 发布前检查

1. **验证正式询价投递。** 启用 WPGraphQL for Gravity Forms 和安全扩展，设置正式 `PUBLIC_WORDPRESS_GRAPHQL_URL` 与前端来源白名单，实际提交并核对 RFQ Entries、Page URL、IP 及通知邮件；生产反向代理需单独验收真实 IP。
2. **替换剩余占位图。** 首页工厂主视觉、集团介绍及关于／OEM/ODM 工厂图集已使用本地实拍；产品分类卡片及其他默认横幅仍有临时远程图库素材，须继续替换为客户批准的对应图片，不能视为瀚驰真实产品或设施。
3. **确认 OEM/ODM 范围。** 当前文案限于公司资料中所述的车型开发、配置定义、样件试制、工艺验证、生产、市场适配与出口协调。增加贴牌、模具、电池、电机、控制器、认证或设计服务宣传前，需另行确认。
4. **确认产品目录。** 产品详情模板已接入 WooCommerce 与 ACF；导入字段组并录入经客户批准的真实车型、图片和参数后重新构建，下载目录、MOQ 和交期不得使用未经确认的数据。
5. **审核法律与隐私文案。** 补充客户隐私政策、Cookie 要求及目标市场披露。

## 字体与设计

### 工厂实拍图片

首页、关于我们与 OEM/ODM 页面已接入用户提供的 `工厂素材/` 实拍照片，四种语言复用相同图片位置，Alt 与图片说明随语言切换。原目录保留不动；9 个文件中 `f819e2ed…` 与 `50f0e3d…` 内容完全相同，因此仅收录 8 张不同照片。

素材按语义命名保存在 `src/assets/factory/`，由 `src/components/FactoryPhoto.astro` 统一使用 Astro 内置 `Image` 构建本地 WebP、多尺寸 `srcset` 和 `sizes`，无需新增依赖或远程图片服务。首页主图优先加载，其余图片懒加载；图片声明宽高，减少布局偏移。修改素材或组件后需重新构建并部署完整 `dist/`。

| 原素材文件前缀 | 站内文件名 | 页面与位置 |
| --- | --- | --- |
| `98025fa3…` | `workshop-panorama.webp` | 首页顶部车间全景主视觉 |
| `50f0e3d1…` | `finished-vehicle-warehouse.webp` | 首页集团协同能力图文区 |
| `f6b0a79c…` | `vehicle-staging.webp` | 关于我们“我们是谁”图文区 |
| `56765f90…` | `assembly-line.webp` | 关于我们“走进工厂”整车装配线 |
| `df2e5452…` | `vehicle-rows.webp` | 关于我们“走进工厂”成品存放区 |
| `ab0628d2…` | `frame-production.webp` | OEM/ODM“生产现场”车架生产 |
| `b868de1d…` | `vehicle-assembly.webp` | OEM/ODM“生产现场”整车装配 |
| `ee3753cd…` | `assembly-workstation.webp` | OEM/ODM“生产现场”竖版装配工位 |

工厂照片仅展示可见的生产与仓储场景，不作为具体车型、认证、产能或交付承诺的依据。产品分类卡片及其他默认横幅中的远程占位图尚未全部替换，仍需提供与对应内容匹配的正式产品或品牌图片。

- 正文基础字号为 16px，原有更小字号已提高至 16px，以符合最小字号要求。
- Hindi 页面使用 `Noto Sans Devanagari`，其余拉丁文字沿用 `DM Sans` 与 `Manrope`，减少天城文字体回退造成的排版差异。
- 视觉方向为工业与出行 B2B，采用森林深绿、暖中性色背景、青柠点缀、大标题、摄影与明确的询价入口。
- 布局为原创，以 LUYUAN 网站作为企业导航、产品探索和品牌叙事的高层参考，不复制其素材或代码。搜索界面参考提供的截图结构，同时沿用瀚驰品牌色。

## 多语言

语言切换器在桌面端鼠标悬停时展开，移出按钮与下拉框区域后收起；按钮与下拉框之间保留连续的悬停区域。触屏保留点击展开，键盘可通过 Enter／Space 展开、Tab 选择语言，Escape 关闭并返回入口焦点。未启用 JavaScript 时仍可点击原生折叠入口使用。

Blog 透明页头顶部展开语言下拉时，品牌、导航和图标保持白色，下拉框独立使用白底与深色文字；滚动页面或展开主导航、产品菜单、搜索时仍恢复白底深色页头。相关样式条件与语言交互由 `tests/language-switcher.test.mjs` 回归检查。

Astro i18n 以英文为默认语言（URL 无前缀），简体中文使用 `/zh/`，Hindi 使用 `/hi/`，Portuguese 使用 `/pt/`。首页、关于、OEM/ODM、联系页统一由 `src/components/pages/` 中的共享组件渲染，因此四语页面具有完全一致的结构、图片、组件和交互；`page-translations.mjs` 提供页面文案，`ui-translations.mjs` 提供导航、页脚、产品目录、搜索和询价界面文案。

语言切换器显示对应国旗，并优先保持首页、产品目录、分类、定制、关于、联系和搜索的当前对应路径。产品详情按 WPML 关联跳转对应已发布译文，可使用不同 slug；目标译文不存在时跳转目标语言的产品目录。Blog 等尚无本地化路由的页面切换语言时仍回到目标语言首页。产品名、短描述、参数及 ACF 正文读取对应译文，不使用前端机器翻译；分类名称仍来自菜单或后台分类，文章仍沿用英文内容。询价字段名和提交数据键在四种语言间保持一致；搜索索引按语言代码生成。

### 后台产品译文与发布流程

后台需要已有的 WPML、WPML GraphQL、WooCommerce Multilingual、ACFML，以及 WooCommerce／ACF 的 WPGraphQL 扩展。产品查询通过 `where: { language: "all" }` 一次分页读取跨语言公开产品及 `language`、`translations` 关联，前端按语言选择译文并复用同一构建快照。本地已确认 WPML 语言代码 `en-us`、`zh-cn`、`hi`、`pt-pt`，分别映射前端 `en`（无前缀）、`zh`、`hi`、`pt`；不支持的语言不生成路由。语言／翻译字段不可查询时构建直接报错，不会静默生成英文假译文页。

1. 在 WPML 中为英文产品建立对应语言的**关联译文**，不要新建无关联的独立产品来代替翻译。
2. 补齐并发布译文的产品名称、slug、短描述、图片及产品详情 ACF。ACFML 字段的翻译／复制设置由后台维护，前端读取各译文实际返回的数据，不额外回填英文正文。仅填写字段而未发布的译文不会生成详情页。
3. 执行 `npm run build`，部署完整 `dist/`。有译文的产品卡片、菜单和搜索会自动使用对应语言前缀及译文 slug，无需逐个修改前端链接。默认英文不添加 `/en/` 前缀。
4. 缺译文时目录、菜单和搜索保留英文产品链接；在详情页切换到缺失语言时进入目标语言产品目录，不生成不存在的详情链接。
5. 发布、修改或撤回译文后均须重新构建部署，HTML 与 `/search-index/*.json` 一起更新，并刷新 CDN 缓存。

截至 2026-12-04，本地后台仅有三个已公开英文示例产品，尚无已发布关联译文。真实后台构建用于验证当前查询兼容性；四语详情、不同 slug、跨语言同 slug、缺译文与草稿过滤由隔离数据验证，正式译文仍需录入后验收。

`tests/product-i18n.test.mjs` 随 `npm test` 执行，覆盖语言映射、分页及 ACF 降级、关联与回退、菜单／分类／搜索链接及缓存隔离。完整路由回归使用独立模拟 GraphQL 和随机临时构建目录，不连接或修改真实 WordPress、不覆盖常规 `dist/`；结束时自动清理临时产物。在 PowerShell 显式启用：

```powershell
$env:PRODUCT_I18N_BUILD_TEST='1'
node --test tests/product-i18n-build.test.mjs
Remove-Item Env:PRODUCT_I18N_BUILD_TEST
```

## 文案采用的公司事实

基于提供的 2026 年公司介绍：

- 总部：中国河南省郑州市。
- 集团成员企业：3 家。
- 自产产品线：摩托车与电动车，共 2 类。
- 出口品类：新车及二手车、电动自行车、摩托车，共 3 类。
- 重点出口区域：东南亚、非洲、中亚、中东，共 4 个区域。
- 年出口额：人民币 1.8 亿元，涵盖全部出口品类，并非仅电动自行车。
- 制造实体负责摩托车与电动车研发生产。
- 集团能力包括车型开发、配置定义、样件试制、工艺验证、装配、过程检查、下线测试、检验整备及出口协调。

## 公司资料中的联系方式

- 邮箱：hcjt@hanchiguoji.com
- 电话：+86 187 3783 3333
- WhatsApp：+86 175 1321 5707；联系页展示二维码，页脚提供 WhatsApp 直达链接。
- 二维码原始素材：项目根目录 `hanchi-whatsapp.webp`；页面使用裁切优化后的 `src/assets/contact/whatsapp-qr.webp`。
- 网站：www.hanchiguoji.com
- 地址：中国河南省郑州市郑东新区大华智能产业园。
