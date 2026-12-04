# 产品分类目录字段

在 WordPress 的 ACF 工具中导入 [产品分类字段组](acf-product-category.json)，确认字段组启用 Show in GraphQL；需要启用 WPGraphQL、WooCommerce GraphQL 扩展和 WPGraphQL for ACF。字段组位于 WooCommerce 产品分类（`product_cat`），不修改现有产品详情字段组。

| 后台字段 | ACF 名称 | GraphQL 名称 | 类型 | 留空行为 |
| --- | --- | --- | --- | --- |
| 分类 Banner 图片 | `banner_image` | `bannerImage` | Image | 使用现有默认横幅图 |
| 介绍区标题 | `intro_title` | `introTitle` | Text | 使用现有默认标题 |
| 介绍区说明 | `intro_description` | `introDescription` | Textarea | 使用现有默认说明 |

顶部横幅正文直接读取产品分类原生 Description，不属于 ACF；留空时显示原有默认文字。分类名使用 PRIMARY 菜单标签。全部产品没有对应分类，使用原有默认内容。分类内容不自动翻译。图片 URL 必须允许站点访客访问，修改内容后需重新构建。菜单二级项需关联真实 WooCommerce 产品分类，单纯填写分类 URL 的自定义菜单项无法关联字段。

导入后在“产品 → 分类”编辑各分类并保存；确认 GraphQL 的 `productCategories` 节点能读取 `description` 和 `hanchiCategoryCatalog { bannerImage { node { sourceUrl } } introTitle introDescription }`。若字段组尚未注册，构建会警告并保留分类原生描述及默认 ACF 内容；其他 GraphQL 错误会终止构建，以便排查配置问题。
