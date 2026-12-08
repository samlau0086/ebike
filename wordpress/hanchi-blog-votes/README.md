# Hanchi Blog Votes

WordPress 的 MU 插件目录不会递归加载子目录中的 PHP 文件，因此不能只复制目录。请按下面结构部署：

```text
wp-content/mu-plugins/
├── hanchi-blog-votes-loader.php
└── hanchi-blog-votes/
    └── hanchi-blog-votes.php
```

将本目录复制到 `wp-content/mu-plugins/hanchi-blog-votes/`，再将仓库中的 `wordpress/hanchi-blog-votes-loader.php` 复制到 `wp-content/mu-plugins/` 根目录。也可以直接把 `hanchi-blog-votes.php` 复制到根目录，但推荐使用加载入口保留目录结构。

插件注册 `Post.hanchiCommentVotes` 查询和 `hanchiVoteComment` mutation，并创建独立投票表；评论仍使用 WordPress 原生 `createComment`。生产环境需开启文章评论、配置 GraphQL CORS 和 WAF 限速。插件只保存基于 WordPress salt 的 HMAC，不保存访客原始 token，停用时保留投票数据。

Cloudflare 的 Cache Rules／Security Rules 配置、限流及验收步骤见 [Cloudflare 缓存与安全配置](../../docs/CLOUDFLARE.md)。GraphQL 不使用共享边缘缓存或交互式挑战；投票响应包含访客状态，不能跨访客复用缓存。评论、投票、询价和构建查询共用 GraphQL 路径，网关限流需考虑总请求量，不能直接套用 RFQ 的提交频率。本插件不自动设置 Cloudflare 规则。

## 1.1.0 升级与批量查询

将新版 `hanchi-blog-votes.php` 替换到实际安装目录 `wp-content/mu-plugins/hanchi-blog-votes/hanchi-blog-votes.php`，保留根目录加载入口。若此前直接安装在 MU 根目录，应更新那个实际加载的文件，避免同时安装两份。仅发布 Astro 前端或更新本仓库不会自动升级后端插件。

此版本保留原有 GraphQL 字段、mutation、返回格式及单条汇总函数，数据库版本仍为 `1`，无需 Migration，也不清空已有投票。批量汇总将最多 100 条已审核评论的逐条 SQL 改为一次 `IN (...) GROUP BY comment_id`；有效访客 token 的个人状态另用一次批量查询，token 无效或缺省时不查询个人状态，空评论列表不查询投票表。查询次数不包含 WordPress 自身获取评论的查询。评论 ID 使用预处理占位符，个人状态使用 token 的 HMAC 查询，无需新增依赖或配置。

前端评论采用独立的 60 秒会话缓存及后台刷新，投票数据仍实时加载，不放入评论缓存。投票请求失败不阻塞评论展示；投票成功只更新对应按钮。

## 隔离测试

在仓库根目录使用 PHP 8.0+ 执行：

```bash
php tests/wordpress-blog-votes.test.php
php -l wordpress/hanchi-blog-votes/hanchi-blog-votes.php
```

测试使用 WordPress／数据库替身，覆盖批量查询次数、空列表、顺序、无票补零、SQL 占位符、HMAC、表前缀及 resolver 兼容，不连接真实数据库。升级部署后仍需在实际 WordPress 环境验收接口；前端测试另执行 `npm test`。
