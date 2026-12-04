# Blog 文章 Header Banner 字段定义

## 导入与使用

沿用项目已有 ACF 与新版 WPGraphQL for ACF，不使用 PRO 专属字段，不新增插件代码、数据库表或环境变量。

1. 在 WordPress 后台打开「ACF → 工具 → 导入字段组」，选择 [acf-blog-banner.json](acf-blog-banner.json) 导入。
2. 确认「Blog 文章 Header Banner」字段组启用，位置规则为「文章类型等于文章」，Show in GraphQL 开启，GraphQL 字段组名称为 `HanchiBlogBanner`。
3. 编辑文章，设置图片、文字和透明页头开关，点击更新。
4. 重新执行前端 `npm run build` 并部署 `dist/`；本地开发时重启开发服务器以清除查询缓存。

只需导入本文件，不必重复导入产品字段组。已有同名字段组时先备份并核对 key，避免覆盖自定义配置。本次未自动导入或修改后台内容。

## 字段定义表

Banner 在桌面和移动端均铺满页面宽度，标题块位于图片内部，没有右侧装饰留白；透明页头开关仅控制导航背景与位置，不改变横幅宽度。

所有字段均为可选，作用于每篇原生 Post；通过 `Post.hanchiBlogBanner` 查询。

| 后台标签 | ACF 字段名 | GraphQL 字段名 | 类型 | 默认／留空行为 |
| --- | --- | --- | --- | --- |
| Banner 背景图片 | `banner_image` | `bannerImage` | Image，返回 ID | 沿用 Blog 默认图片；建议约 2200×1200 横图 |
| Banner 标题 | `banner_title` | `bannerTitle` | Text | `NEWS & INSIGHTS` |
| Banner 副标题 | `banner_subtitle` | `bannerSubtitle` | Text | `The Hanchi journal` |
| 透明页头 | `transparent_header` | `transparentHeader` | True / False，UI 开关 | 默认开启；明确关闭值 `false` 不会被默认值覆盖 |

图片经 WPGraphQL for ACF 作为媒体连接读取 `bannerImage { node { sourceUrl } }`。Banner 图片为装饰背景；文章特色图、列表卡片图和 Open Graph 图片仍使用原生特色图，互不替代。默认远程图片是临时图库素材，上线前需更换为获批准的品牌图片。

详情 Banner 复用列表的大图、错位深绿标题块和移动端布局；正文保留唯一 H1（原生文章标题），Banner 不额外生成 H1。透明开关开启时复用全站滚动和菜单状态逻辑；关闭时导航保持正常白底，Banner 仍显示。列表页现有 Banner 不受本字段组影响。

未导入整个字段组时，查询警告后回退原生 Post，横幅使用默认值且透明页头开启；其他 GraphQL 错误或网络错误会终止构建。已导入字段组时须保留表内全部字段并开启 GraphQL 暴露。

## GraphQL 核对

在后台 GraphiQL 查询：

```graphql
query BlogBannerCheck {
  posts(first: 1, where: { status: PUBLISH }) {
    nodes {
      title
      hanchiBlogBanner {
        bannerImage { node { sourceUrl } }
        bannerTitle
        bannerSubtitle
        transparentHeader
      }
    }
  }
}
```

正式验收时分别保存开启和关闭状态、选择真实图片并重新构建，检查桌面与手机页面、滚动及展开导航后的可读性。
