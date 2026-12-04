# 产品详情页与 ACF 字段定义

## 页面结构与数据来源

英文详情页路由为 `/product/{slug}/`，构建时从 WooCommerce 获取已公开产品。参照用户提供的 TAILG 截图组织为：大幅产品图集 → 名称、标语与产品规格 → 核心参数 → 细节图片带 → 分组规格 → 可配置方向的卖点图文 → 产品视频 → 询价入口。沿用瀚驰品牌色，不复制参考网站图片、商标和产品参数。

标题、slug、SKU、短描述、产品图片及产品相册直接使用 WooCommerce 自带字段，不要在 ACF 重复建立。短描述按纯文本显示；媒体 Alt 从 WordPress 媒体库读取，留空时使用产品名称。现有站点默认英文，请在这些字段中填写经确认的英文内容。本次未新增中文详情路由。

## 安装与导入

后台需要 WooCommerce、WPGraphQL、提供 WooCommerce 产品类型的 GraphQL 扩展、ACF PRO（Gallery 和 Repeater 字段需要）及新版 WPGraphQL for ACF。前端不需要新增 npm 依赖。

1. 在 WordPress 的 ACF → 工具 → 导入字段组中导入同目录的 [acf-product-detail.json](./acf-product-detail.json)。不要用它覆盖已有同 key 的字段组；有现存定义时应先比较并备份。
2. 确认字段组“产品详情”显示在 `product` 文章类型，已启用 Show in GraphQL。
3. 字段组 GraphQL Type Name 为 `HanchiProductDetail`，查询字段为 `hanchiProductDetail`。导入文件采用手动类型映射：`map_graphql_types_from_location_rules: 1`，映射 `SimpleProduct`、`VariableProduct`、`ExternalProduct`、`GroupProduct`。请确认后台扩展提供这些类型。
4. 编辑产品，录入需要展示的模块并发布。图集顺序、规格顺序和卖点顺序均跟随后台录入顺序。
5. 运行下面的 GraphQL 查询确认媒体连接及子字段正常，再重新执行 `npm run build` 并发布 `dist/`。开发中修改内容后刷新页面；生产静态页不会实时同步后台。

字段组设置中的 `graphql_field_name` 使用 PascalCase 类型名，插件将查询字段转为 lowerCamelCase；各普通字段的同名配置显式指定下表的查询名。导入定义针对新版媒体连接 API，不兼容旧版图片直接返回 `sourceUrl` 的查询结构。

## 根字段定义表

所有根字段均可选；Repeater 创建一行后，该行标注必填的子字段必须填写。图片和 Gallery 的 ACF 返回格式统一为 ID；GraphQL 使用媒体连接，不依赖 PHP 返回格式。

| 中文标签 | ACF 字段名 | GraphQL 查询名 | ACF 类型 | 约束与用途 |
| --- | --- | --- | --- | --- |
| 产品目录参数 | `catalog_parameters` | `catalogParameters` | Textarea | 每行一条，仅显示在产品目录及分类卡片；留空回退规格行的前 4 个核心参数 |
| 透明页头 | `transparent_header` | `transparentHeader` | True / False | 默认关闭（`default_value: 0`），启用开关界面（`ui: 1`）；控制页头透明及面包屑位置 |
| 产品标语 | `tagline` | `tagline` | Text | 产品名下的一句话 |
| 主视觉背景色 | `hero_background` | `heroBackground` | Color Picker | 六位 HEX，默认 `#eef0ed`，不支持透明度 |
| 产品规格 | `colors` | `colors` | Repeater | 保留旧字段标识；规格标题、规格名称、可选色值及对应图集，见子表 |
| 细节图片带 | `detail_images` | `detailImages` | Gallery | ID 数组，最多 5 张；整个区块最大 1920×380px，居中单排展示 |
| 规格区产品图 | `specification_image` | `specificationImage` | Image | ID，可选，缺省使用 WooCommerce 主图 |
| 规格分组 | `specification_groups` | `specificationGroups` | Repeater | 分组标题及参数行，见子表 |
| 卖点图文 | `features` | `features` | Repeater | 每项可设置图文方向，未设置时左右交错，见子表 |
| 产品视频直链 | `video_url` | `videoUrl` | URL | HTTP(S) 可播放媒体地址，推荐 MP4/H.264，不支持视频网页、iframe 或 YouTube 链接 |
| 视频封面 | `video_poster` | `videoPoster` | Image | ID，可选；只在存在视频时使用 |

## 子字段定义表

| 所属路径 | 中文标签 | ACF 字段名 / GraphQL 查询名 | 类型 | 必填 | 返回格式与用途 |
| --- | --- | --- | --- | --- | --- |
| `colors[]` | 规格标题 | `specification_title` / `specificationTitle` | Text | 否 | 替换原 Available colors；初始使用第一项，切换时使用所选项标题；留空显示 Available specifications |
| `colors[]` | 规格名称 | `name` / `name` | Text | 是 | 如 Graphite 或 72 V / 32 Ah；显示名称与无障碍标签 |
| `colors[]` | 色值 | `swatch` / `swatch` | Color Picker | 否 | 六位 HEX，如 `#303632`；留空或无效时不显示色块，但保留文字按钮 |
| `colors[]` | 该规格图片 | `images` / `images` | Gallery | 否 | ID 数组，最多 20 张；切换规格时切换图集，留空回退 WooCommerce 图集 |
| `specification_groups[]` | 分组标题 | `title` / `title` | Text | 是 | 如 Dimensions、Powertrain |
| `specification_groups[]` | 规格行 | `rows` / `rows` | Repeater | 否 | 没有有效行的分组不显示 |
| `specification_groups[].rows[]` | 参数名称 | `label` / `label` | Text | 是 | 如 Battery、Dimensions |
| `specification_groups[].rows[]` | 参数值（含单位） | `value` / `value` | Text | 是 | 自带单位，如 `72 V / 32 Ah`；仅录入真实已确认参数 |
| `specification_groups[].rows[]` | 展示为核心参数 | `highlight` / `highlight` | True / False | 否 | 默认 false；全产品按顺序取前 4 个勾选项显示在上方，不重复录入 |
| `features[]` | 卖点标题 | `title` / `title` | Text | 是 | 文本标题 |
| `features[]` | 图文方向 | `direction` / `direction` | Select | 否 | `image_left` = 图左文右；`image_right` = 图右文左；返回 Value，单选、允许空值；留空按可见项顺序交错，移动端统一图上文下 |
| `features[]` | 卖点说明 | `description` / `description` | Textarea | 否 | 纯文本段落，HTML 不渲染，空白合并 |
| `features[]` | 卖点图片 | `image` / `image` | Image | 是 | ID，推荐 4:3 横图 |

## 展示规则与素材建议

- 已有产品详情字段组无需覆盖或重新导入：备份后在该组新增 Textarea 字段 `catalog_parameters`，字段 key 为 `field_hanchi_catalog_parameters`，开启 Show in GraphQL 并设置查询名 `catalogParameters`，换行格式选“无格式”。完整 JSON 供新建字段组使用；每个产品分别编辑，按行输入目录文案。此字段不改变详情页核心参数，留空时目录沿用原有核心参数，二者均为空时隐藏参数区。
- 已有字段组只需补充根字段 `transparent_header`（key 为 `field_hanchi_transparent_header`），开启 Show in GraphQL，查询名设为 `transparentHeader`；无需覆盖整组或重新录入产品内容。
- 产品规格沿用 `field_hanchi_colors` / `colors`，只修改中文标签，不重命名或删除旧字段；其名称和图片子字段也保留旧 key。新增规格标题 key 为 `field_hanchi_option_specification_title`；色值改为可选。卖点新增方向 key 为 `field_hanchi_feature_direction`。已有字段组请先备份，再增补字段并开启 Show in GraphQL，不必重新录入已有内容。同一组选项若希望共用标题，可为各项填写相同标题。
- 透明页头开启：页头固定覆盖首屏背景，向下滚动即恢复正常背景，返回顶部重新透明；菜单或搜索展开时恢复背景以保证可读性。保留现有深绿文字，建议搭配浅色主视觉。
- 开启时面包屑移至底部 `Your next move starts here.` 区块之前；关闭时显示在页头下方。两种状态均水平居中，默认关闭。
- 首屏使用 WooCommerce 主图与相册，按 URL 去重；没有这些图片时使用规格图片。全部无图时显示产品名，不伪造产品图。
- 规格选项不会改变 SKU、价格或库存，只切换展示图片、规格标题与选中名称，不替代 WooCommerce 变体选择。
- 细节图片带整体宽度不超过 1920px，高度为 `min(20vw, 380px)`，桌面与移动端均单排等宽展示；图片按 `object-fit: cover` 裁切，最大高度限制不是上传尺寸限制。
- 图集支持缩略图、上一张/下一张和左右方向键。JS 不可用时仍显示首图，规格折叠使用原生 `details`。
- 未填写的可选模块自动隐藏；不完整的规格行及缺少标题/图片的卖点不展示。产品名与 slug 无效或 API 错误会终止构建。
- 主视觉建议统一画布、透明底或背景一致的产品图，约 1600×1100；细节图建议 5 张方图，卖点图建议 1600×1200，视频封面建议 1920×1080。以上为素材建议，不是上传尺寸限制。
- 优先上传压缩后的 WebP/JPEG，使用媒体库 Alt；前端不会代理或转换远程图片。正式部署时图片和视频必须是访客可公开访问的 HTTPS 地址，不能继续使用仅本机可达的 `ebike.local`。
- Product JSON-LD 从实际名称、短描述、SKU、图集与规格生成，不虚构价格、库存或评分。只有 Product 属性并不保证获得 Google 富媒体结果。
- 询价弹窗预填当前车型；现有 Formspree 仍是占位端点，需另行接通，不能视为已开通询价投递。

## GraphQL 验证

在后台 GraphiQL 中执行，确认能返回字段而非 schema 错误。四种产品类型的片段均需可查询，示例仅展开 SimpleProduct：

```graphql
query VerifyProductDetail {
  products(first: 1) {
    nodes {
      slug
      name
      ... on SimpleProduct {
        hanchiProductDetail {
          transparentHeader
          tagline
          catalogParameters
          heroBackground
          colors { specificationTitle name swatch images(first: 20) { nodes { sourceUrl altText } } }
          detailImages(first: 5) { nodes { sourceUrl altText } }
          specificationImage { node { sourceUrl altText } }
          specificationGroups { title rows { label value highlight } }
          features { direction title description image { node { sourceUrl altText } } }
          videoUrl
          videoPoster { node { sourceUrl altText } }
        }
      }
    }
  }
}
```

若整个 `hanchiProductDetail` 字段尚未注册，前端会记录警告并仅生成基础产品页；仅缺少新增 `transparentHeader`、`catalogParameters`、`specificationTitle` 或 `direction` 时，会警告并分别按关闭、核心参数回退、默认标题、交错方向处理，保留其余 ACF 内容。其他子字段错误、混合权限错误、类型映射不全、网络错误等不会被静默忽略。请按报错检查插件版本、字段 GraphQL 名称及映射。

## 验证边界

导入 JSON 是交付文件，尚未自动写入真实 WordPress 后台。已用本地测试数据覆盖所有模块的数据转换，并使用真实后台验证未注册字段时的基础产品构建；字段组导入、真实产品内容录入及配色媒体联调仍需在后台完成后验收。不要把示例参数当作真实车型数据。

本轮规格标题、可选色值、卖点方向与细节图片带尺寸已增加自动回归检查；自动检查不代表桌面或移动端真实浏览器视觉验收，新增字段仍需后台配置并联调。

透明页头已使用本地开关测试数据完成桌面与 390px 移动端浏览器验收：顶部透明、下滚恢复背景、回顶重新透明，两种状态下面包屑均仅出现一次且居中，位置符合上述规则；搜索和移动导航展开时页头恢复背景，未观察到横向溢出。临时验收路由已移除，此验收不代表真实后台已补充字段。
