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
