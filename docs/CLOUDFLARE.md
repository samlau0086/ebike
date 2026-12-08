# Cloudflare 缓存与安全配置

## 1. 适用范围与前置检查

本项目使用 Astro 静态构建并部署到 Cloudflare Pages；WordPress 提供 WPGraphQL，构建阶段读取内容，浏览器运行时提交询价、读取／提交评论及投票。本说明仅提供人工配置方案，未读取账户现有规则、未部署或验证生产规则。官方行为核对日期：2026-12-09。

操作前记录现有规则名称、表达式、动作、顺序和启用状态，确认所在 Zone、套餐及实际域名，逐条新增并验证，不直接覆盖已有规则。以下均为占位值：

| 示例值 | 替换为 |
| --- | --- |
| `www.example.com` | Pages 前端正式 hostname，不含协议和路径；裸域如也承载页面，应一并纳入前端规则 |
| `cms.example.com` | WordPress 实际 hostname；构建与浏览器端点不同则分别配置 |
| `/graphql`、`/graphql/` | 实际 WPGraphQL 路径；如使用子目录，所有表达式与验收命令一起修改 |
| `https://www.example.com` | 实际前端 Origin，须与插件来源白名单精确一致 |

规则配置在域名对应的 Zone，而不是 Pages 的环境变量页面。WordPress 域名需经过 Cloudflare 代理才会应用其 Zone 规则；若前后端位于不同 Zone，应分别设置。自有 Zone 的规则不能套用到 Cloudflare 管理的 `*.pages.dev` 域名，也不能保护未经过该 Zone 的 WordPress 请求。Turnstile Siteverify 是 WordPress 发出的出站请求，不属于本站入站规则配置。

## 2. Cache Rules：缓存规则

### 2.1 配置入口与建议顺序

进入对应域名的 **Caching → Cache Rules → Create rule**，使用自定义表达式。Pages 自带部署缓存，默认不需要再配置全站 Cache Everything；自定义域名额外的 Zone 缓存可能在部署后继续返回旧页面。建议只在确有需要时启用下面的静态资源规则，并用绕过规则保护动态入口，依据见文末官方参考 1、2。

多条 Cache Rules 可叠加；同一设置冲突时，最后一条匹配规则生效。因此顺序采用“可选静态缓存在前，绕过在后”，不能在绕过规则之后再放宽泛的缓存规则。

| 顺序／建议名称 | 作用域 | 设置 |
| --- | --- | --- |
| 10 `Frontend hashed assets`（可选） | 前端 `/_astro/` 下已确认带内容哈希的构建资源 | Cache eligibility：Eligible for cache；Edge TTL：忽略源站缓存头并设 30 天；Browser TTL：Respect origin |
| 20 `Frontend search index bypass` | 前端 `/search-index/` | Cache eligibility：Bypass cache；不设置 Edge TTL／Browser TTL 覆盖 |
| 30 `WordPress bypass` | 整个 WordPress hostname | Cache eligibility：Bypass cache；不设置 Edge TTL／Browser TTL 覆盖 |

如果前后端不同 Zone，表中顺序只需在各自 Zone 内保证；顺序号是建议名称／排序，不是 Cloudflare API 参数。不要为了这些规则调整域名现有路由。

### 2.2 可复制表达式

规则 10（可选）：

```text
(http.host eq "www.example.com"
 and http.request.method in {"GET" "HEAD"}
 and starts_with(http.request.uri.path, "/_astro/"))
```

30 天是本项目建议值，不是 Cloudflare 默认值。启用前确认该路径仅用于内容哈希资源；不要扩展到 HTML、固定文件名 JSON 或可覆盖的上传文件。保留默认缓存键，不忽略查询参数，不增加 Cookie／Authorization 缓存例外，不剥离 `Set-Cookie`。项目当前未添加 `_headers` 文件，Browser TTL 仍遵循实际源站响应。

规则 20：

```text
(http.host eq "www.example.com"
 and starts_with(http.request.uri.path, "/search-index/"))
```

`en.json`、`zh.json`、`hi.json`、`pt.json` 使用固定文件名，须与 HTML 同一版本。此规则用于避免自定义 Zone 缓存叠加，**不表示关闭 Pages 内置缓存或清除浏览器缓存**。优先移除已有覆盖此路径的长缓存设置。

规则 30：

```text
(http.host eq "cms.example.com")
```

采用整个 WordPress hostname 绕过，是便于维护的保守基线：覆盖 `/graphql`、后台、登录、REST、预览及可能含会话信息的页面，也覆盖上传媒体。不要给这个 hostname 另配 Cache Everything；如以后需要缓存媒体，应单独评估公开目录和失效策略，不能直接取消动态入口保护。

本例假设 WordPress 使用独立 hostname。如果与前端共用 hostname，不要照抄整主机绕过；应按实际反向代理路由限定 WordPress 路径，并包含 GraphQL、`/wp-admin/`、`/wp-login.php`、`/wp-json/`、预览及会话请求，再验证不会误缓存用户内容。

Bypass 仅控制此层 Cloudflare 缓存，不能关闭 WordPress 插件／反向代理缓存，也不等于删除旧缓存。源站应将 GraphQL／登录／用户相关响应设置为不共享缓存，检查实际 `Cache-Control`（建议 `no-store`），不要为 API 强制设置 Edge TTL。请求使用 POST 不构成可任意缓存敏感接口的理由。

### 2.3 发布与缓存刷新

1. WordPress 内容变化后重新构建并部署完整 `dist/`；只清缓存不能更新静态快照。
2. 默认 Pages 部署使用其内置更新机制。若已有自定义 Zone 缓存，先移除或缩小导致旧内容的规则，再清理受影响的完整 URL。
3. 搜索索引逐项清理 `/search-index/en.json`、`zh.json`、`hi.json`、`pt.json` 的正式完整 URL；不要将 `/search-index/*.json` 当作单 URL 清理接口支持的通配符。
4. 必要时同步清理被额外缓存的 HTML。优先按 URL 操作，避免无必要清空整个 Zone；浏览器长缓存不能靠 CDN purge 撤回。

## 3. Security Rules：安全规则

### 3.1 入口与原则

新版面板进入 **Security → Security rules**，创建 Custom rules 或 Rate limiting rules；旧版入口通常位于 **Security → WAF**。名称、数量、可用字段、计数周期、动作和日志能力因套餐而异；以实际面板及官方参考 3～5 为准，缺少能力时在源站实现等效防护，不为套用示例升级或关闭安全机制。

按套餐提供的能力启用 WAF Managed Rules，并保留攻击检测。不要将整个 WordPress hostname、所有 POST、带 `Origin` 的请求或声称来自某个 User-Agent 的请求设为白名单。Origin 可以伪造，CORS 不是身份认证，Cache bypass 也不意味着 Security bypass。

### 3.2 建议的 Custom rules

按以下顺序添加，均限定实际 WordPress hostname；Block／Challenge 是终止动作，先命中后不会继续评估后面的自定义规则，不沿用 Cache Rules 的“最后匹配覆盖”逻辑。

**S10 `Block unused XML-RPC`（确认不使用后启用）**

```text
(http.host eq "cms.example.com"
 and http.request.uri.path eq "/xmlrpc.php")
```

Action：**Block**。只有确认不依赖 Jetpack、移动客户端、远程发布或其他 XML-RPC 集成时启用；本项目现有前端不调用该入口，不代表后台其他集成一定不使用。

**S20 `GraphQL method guard`**

```text
(http.host eq "cms.example.com"
 and http.request.uri.path in {"/graphql" "/graphql/"}
 and not http.request.method in {"GET" "HEAD" "POST" "OPTIONS"})
```

Action：**Block**。项目查询与 mutation 使用 JSON POST；保留 OPTIONS 预检，以及兼容的 GET／HEAD。此规则不是 GraphQL 内容校验，不能代替服务端权限检查。

**S30 `WordPress login challenge`（可选）**

```text
(http.host eq "cms.example.com"
 and http.request.uri.path eq "/wp-login.php"
 and http.request.method eq "GET")
```

Action：**Managed Challenge**，仅用于浏览器登录页面。启用后验收管理员登录、退出和密码重置；若有程序化登录，应先评估兼容性。不要扩大为整个 `/wp-admin/`，以免影响 `admin-ajax.php` 等请求，也不要覆盖 GraphQL。

### 3.3 GraphQL 与预检的兼容性／误报处理

`/graphql` 的 POST 和 OPTIONS 需要返回 API／CORS 响应，不能返回 Managed Challenge、JS Challenge 或 Under Attack 模式的 HTML 页面。Pages 构建器也无法完成浏览器挑战。当前表单通过 Header 提交 Turnstile Token，**未实现 Turnstile pre-clearance**，不能将 Token 验证当成 WAF 挑战通行凭证。

建议先在自定义挑战规则里排除实际 GraphQL 路径，而不是新增“跳过全部安全”的规则。如果仍有误报：

1. 根据 `CF-Ray`、时间、hostname、路径，在 Security Events 查找实际命中的产品和 Rule ID。
2. 对 Managed Rules 误报，仅为“实际 hostname + GraphQL 精确路径 + 必需方法”跳过已确认误报的具体 Managed Rule；不要跳过所有 Managed Rules 或 Rate limiting rules。可用的例外方式取决于套餐。
3. 若必须使用 Skip，开启匹配日志并将例外放在需要跳过的规则之前；Skip 只跳过明确选择的规则／产品，不是通用 Allow，也不能撤销之前已执行的 Block。
4. Bot Fight Mode 不能通过 WAF Skip 绕过，不要宣称某条 GraphQL Skip 能解决所有挑战；需按实际触发产品评估配置，不能直接关闭整站保护。

源站 CORS 仍应允许正式前端 Origin、POST／OPTIONS，以及 `Content-Type`、`X-Turnstile-Token` 请求 Header。不要在 Cloudflare 用 `Access-Control-Allow-Origin: *` 覆盖源站精确白名单，也不要把 OPTIONS 导向登录页或首页。

### 3.4 Rate limiting rules

GraphQL 同一路径承载多种操作，不能把 RFQ 插件的“每 IP 10 分钟 10 次”直接套到整个 `/graphql`，否则评论并行加载、投票及构建查询都会被计入。RFQ 插件的业务限流和 Turnstile 校验继续保留。

如果套餐支持 Host 和 Method，建议匹配：

```text
(http.host eq "cms.example.com"
 and http.request.uri.path in {"/graphql" "/graphql/"}
 and http.request.method eq "POST")
```

建议初始参数：按 IP 计数，**每 10 秒 60 次，超限 Block 10 秒**，不使用交互式挑战。该数值仅为待压测的起点，不是生产容量保证；应结合源站承载能力、实际构建峰值和共享 NAT 访问调整。若套餐不支持该周期或持续时间，使用其允许值并重新评估阈值，不能只换周期而保持次数不变。

低套餐可能只允许 Path 等字段，此时可使用：

```text
(http.request.uri.path in {"/graphql" "/graphql/"})
```

这种降级会覆盖该 Zone 所有 hostname 的同路径及 OPTIONS／GET 等方法。仅在确认无其他同路径业务后使用，并把正常预检／查询计入容量；不能将支持 Host／Method 的表达式原样粘贴到不支持它的套餐。需要细分 mutation 的严格限流应由服务端或支持相应解析能力的网关实施，不依靠 query 字符串正则充当 GraphQL 权限边界。

限流不是精确的业务计数器，检测和生效存在延迟。构建器共享出口也可能触发限流，不要凭 User-Agent 或可伪造的 Header 放行；先调整合理阈值，必要时另行设计可信构建访问机制。

## 4. 配置后验收

以下 PowerShell 命令使用占位域名，替换后再执行。只查询、不写入 Entry 或评论；不要在生产环境用循环压测或故意超限。

```powershell
# 连续读取搜索索引，核对部署版本、Content-Type 和缓存头。
curl.exe -sS -D - -o NUL "https://www.example.com/search-index/en.json"
curl.exe -sS -D - -o NUL "https://www.example.com/search-index/en.json"

# 检查带 Turnstile Header 的跨域预检，不需要发送真实 Token。
curl.exe -sS -i -X OPTIONS "https://cms.example.com/graphql" -H "Origin: https://www.example.com" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: content-type,x-turnstile-token"

# 只读 GraphQL；--% 适用于 Windows PowerShell，避免 JSON 引号被原生命令参数处理吞掉。
curl.exe --% -sS -i "https://cms.example.com/graphql" -H "Origin: https://www.example.com" -H "Content-Type: application/json" --data-raw "{\"query\":\"query { __typename }\"}"
```

验收标准：

- 索引是当前部署的 JSON，四语内容和页面一致；对可选 `/_astro/` 规则使用实际带哈希文件 URL 检查缓存，不能用不存在的资源测试。
- 预检为成功响应，允许的 Origin 与请求来源一致，允许 POST 及所需 Header；不含挑战 HTML 或重定向。不以 OPTIONS 正文必须为 JSON 作为标准。
- GraphQL POST 返回可解析 JSON，检查 `data`／`errors`，不能只看 HTTP 200；响应不得为共享缓存 `HIT`。`DYNAMIC`／`BYPASS` 均可能是合理结果，结合 `Cache-Control`、`Age` 与规则跟踪判断，不要求所有请求出现同一个状态值。
- 浏览器验证四语搜索、联系页／弹窗 Turnstile、评论加载及投票。真实询价／评论／投票会写后台数据，需使用获准的测试内容，并核对 RFQ Entry；邮件送达另行验收。
- 实际执行一次 Pages 构建并检查公开图片，确认无挑战／误限流；检查后台登录及现有集成。限流触发和错误路径测试在获准测试环境进行。

## 5. 故障排查与回滚

| 现象 | 优先检查 |
| --- | --- |
| 构建报 JSON 解析错误、403 或返回 HTML | GraphQL 是否命中挑战／拦截，使用 CF-Ray 查 Security Events |
| 表单预检失败、浏览器提示网络错误 | OPTIONS、来源白名单、允许 Header、重定向和 WAF 命中记录 |
| 返回 `origin_not_allowed` | WordPress 实际实例的 `headless_gf_config.allowed_origins`，不要只改 Cloudflare |
| 返回 `verification_failed` | Turnstile Site Key／Secret Key、hostname、action 及 Siteverify 出站连通性 |
| 发布后仍显示旧搜索／页面 | 是否重新构建、是否存在额外 Zone 长缓存、固定文件名索引及浏览器缓存 |
| 评论或构建间歇失败／限流 | GraphQL 共享路径计数、并行请求、NAT 及构建出口峰值 |

异常时先暂停本次新增的具体规则或恢复记录的原设置，不整体关闭 WAF／Turnstile；缓存误配先修正规则，再清理受影响 URL 并重验。保留时间、CF-Ray、规则 ID 和脱敏后的错误信息，不记录 RFQ 个人资料、请求 Token 或密钥。Cache bypass 不会自动修复 CORS，Security Skip 也不会刷新缓存。

## 6. 官方参考

1. [Pages 缓存与自定义域名注意事项](https://developers.cloudflare.com/pages/configuration/serving-pages/)
2. [Cache Rules 顺序与优先级](https://developers.cloudflare.com/cache/how-to/cache-rules/order/)
3. [Rate limiting rules 参数及套餐能力](https://developers.cloudflare.com/waf/rate-limiting-rules/)
4. [WAF Skip 的可用选项与限制](https://developers.cloudflare.com/waf/custom-rules/skip/options/)
5. [Challenge Pages 与 AJAX／fetch 兼容限制](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/)

相关项目配置见 [项目部署说明](../README.md)、[RFQ 桥接插件](../wordpress/headless-gravity-forms/README.md) 和 [评论投票插件](../wordpress/hanchi-blog-votes/README.md)。
