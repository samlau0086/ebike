# Headless Gravity Forms Bridge

独立 WordPress 安全扩展插件，为 WPGraphQL for Gravity Forms 的原生 `submitGfForm` mutation 增加来源限制、字段校验和服务端隐藏字段。要求 WordPress 6.0+、PHP 8.0+（mbstring），并启用 Gravity Forms、WPGraphQL、WPGraphQL for Gravity Forms。不修改主题或第三方插件源码，不再注册旧的 `/wp-json/headless-gf/v1/submit` REST 路由。

## 安装与配置

将本目录放入 WordPress 的 `wp-content/plugins/`，启用 **Headless Gravity Forms Bridge**。使用 WP-CLI 配置选项（以下是当前 RFQ 表单的真实字段 ID；其他站点应改为自己的 ID）：

```bash
wp plugin activate headless-gravity-forms
wp option update headless_gf_config '{"form_id":1,"fields":{"name":1,"company":3,"email":4,"country":5,"phone":9,"message":6,"page_url":7,"ip":8},"allowed_origins":["http://localhost:4321","http://127.0.0.1:4321","https://ebike.local","http://ebike.local"]}' --format=json
```

插件不提供后台配置页面。可通过 WP-CLI 或 `headless_gf_config` Filter 配置；未启用 Turnstile 时不需要密钥。选项为空时拒绝提交，不自动创建或修改表单。迁移后需配置前端正式来源（协议、域名、端口精确匹配，无尾部斜线）。生产环境应移除本地开发来源，保留 HTTPS 正式来源。

`allowed_origins` 是 WordPress 数据库选项 `headless_gf_config` 的一部分，不是 Cloudflare Turnstile Widget 的 Hostnames，也不是前端 GraphQL 接口地址。插件会将浏览器的 `Origin`（例如 `https://example.com`）与该列表精确比较；列表项必须包含协议，可包含非默认端口，不带路径或末尾斜线。若 GraphQL 返回 `origin_not_allowed`，先在实际处理请求的生产 WordPress 实例检查运行配置：

```bash
wp option get headless_gf_config --format=json
wp option patch update headless_gf_config allowed_origins '["https://example.com","https://www.example.com"]' --format=json
wp option get headless_gf_config --format=json
```

请将示例域名替换为实际承载表单的前端来源；不要把 GraphQL API 域名加入列表来代替前端域名。`wp option patch update` 只更新 `allowed_origins`，保留同一选项中的表单 ID 和字段映射。若服务器上以 root 运行 WP-CLI，按环境需要追加 `--allow-root`。若数据库选项已正确但仍报错，检查 `headless_gf_config` Filter 是否覆盖了该选项。

### 可选 Cloudflare Turnstile（1.3.0）

此功能独立于主题，复用现有 RFQ 配置和 mutation 包装层，不新增表单字段、数据库表或第三方 PHP 依赖。前端构建配置 `PUBLIC_TURNSTILE_SITE_KEY`；后台在 `wp-config.php` 的加载 WordPress 代码之前加入以下占位配置，并在实际环境替换值（真实密钥不得入库）：

```php
define('HEADLESS_GF_TURNSTILE_SECRET_KEY', 'replace-with-secret-key');
define('HEADLESS_GF_TURNSTILE_HOSTNAME', 'www.example.com');
```

hostname 必须为实际前端域名，不包含协议、端口或路径，并在 Turnstile 组件允许列表中。当前配置接受一个精确 hostname；同时服务裸域与 www 时应统一表单访问域名，不能用通配符代替精确校验。Secret Key 只存服务端，前端只使用公开 Site Key。WordPress 需能访问 `https://challenges.cloudflare.com/turnstile/v0/siteverify`。

浏览器通过 `X-Turnstile-Token` Header 发送一次性 Token。插件在限流后、调用原生 resolver 前验证 Siteverify 的成功状态、精确 hostname 与 `rfq` action；验证失败、缺配置、缺少/超长/无效/过期/已用 Token、远程异常均返回 `verification_failed`，不执行保存。通过现有解析后的 mutation 包装层校验，不依赖 query 字符串匹配，作用范围仍限于配置的表单。服务端不缓存已验证 Token，不允许请求参数关闭验证。

插件注册 `graphql_access_control_allow_headers`，追加 `X-Turnstile-Token`；原有来源白名单不变，跨域时需实际检查 OPTIONS 和反向代理/WAF 是否允许该 Header，不能将 fetch 请求转为交互式挑战页。

为兼容参考项目的可选逻辑，Secret Key 未配置或仅空白时不执行验证。启用须同时配置前端 Site Key 与后端常量；停用须同时清空前端 Site Key、重新构建，并清空后端 Secret Key。已配置 Secret Key 但缺 hostname 时拒绝提交，不会降级放行。升级需同步部署此 PHP 文件，单独发布前端不构成服务端保护。

`name/company/country` 对应单行文本、`email` 对应邮箱、`phone` 对应 Phone、`message` 对应段落文本、`page_url/ip` 对应 Hidden。前端 Country 使用可搜索 Combobox，但后端字段类型仍为 Gravity Forms 单行文本。ID 不得重复，原表单仍由 Gravity Forms 管理；停用或卸载不会删除表单、Entries 或配置。

`phone` 映射为可选扩展：没有电话字段的旧站点可不配置；提交非空电话却缺少映射时会拒绝请求，避免静默丢失数据。当前 RFQ 使用字段 `9`，模式为 International (formatted)，前端通过 `libphonenumber-js` 生成 `country/national/formatted/e164` 四个字符串键，再将整个 JSON 字符串作为该字段的 `value` 提交（不是 GraphQL 对象）。插件校验结构、长度、国家代码及 E.164 格式，剔除额外键后交给原生 resolver 验证与保存。其他站点使用普通 Phone 模式时按文本处理并保留原生验证。插件不强制 Country 与电话国家一致，允许用户单独选择电话区号。

## 请求与行为

浏览器向 `/graphql` 发送 JSON，包含 `query` 与 `variables.input`。使用 `SubmitGfFormInput` 的 `id` 和 `fieldValues`；邮箱使用 `emailValues.value`，其他当前字段使用 `value`。前端提交姓名（必填）、邮箱（必填）、公司、国家、Phone、Message 和 Page URL（必填），不提交 IP；可见字段与后台 RFQ 结构一一对应。`website` 蜜罐仅在前端检查，不构成服务端反机器人措施。请求返回 `errors { id message }` 与 `entry { id }`；只读取新提交 Entry 的标识，不查询其他客户数据。

扩展仅作用于配置的 RFQ 表单，其他表单仍遵循原插件行为。使用 `graphql_pre_mutate_and_get_payload` 包装原生 resolver，丢弃客户端 IP、草稿及 Entry 元数据，只传入经过校验的字段和固定提交参数。每次调用隔离并恢复 POST 状态，临时过滤器在异常时也清理。

Page URL 来自提交时的 `window.location.href`，包括路径、查询参数与锚点；后端要求该 URL 与请求 Origin 同源且位于来源白名单。URL 为客户端提供的上下文，不可用作审计或权限凭据；切勿将密码、Token 等敏感内容放入 URL。

IP 不从浏览器请求正文或任意转发头读取，默认使用 WordPress 请求的 `REMOTE_ADDR`。通过 `GFAPI::submit_form()` 执行标准验证、反垃圾检查、通知和 Feed。Hidden 字段及 Gravity Forms 原生 Source URL / IP 同步保存；原生来源在通知前写入。仅在当前提交的状态签名生成之前，将已校验的 Page URL 与服务端 IP 设为隐藏字段默认值，兼容 Gravity Forms 的隐藏字段状态校验，不关闭校验、不修改原表单配置。启用 Gravity Forms 的禁止保存 IP 选项时，隐藏 IP 同样留空。

WordPress 位于 CDN/反向代理后时，必须在服务器验证可信代理并恢复真实地址，或通过 `headless_gf_client_ip` Filter 仅在可信代理条件下适配。不要无条件信任 `X-Forwarded-For`。本机开发通常记录回环地址，不代表公网 IP。

## 安全与限制

使用 Cloudflare 时，部署侧 Cache Rules、Security Rules、GraphQL 预检、限流及误报处理见 [Cloudflare 缓存与安全配置](../../docs/CLOUDFLARE.md)。本插件不会自动创建 Cloudflare 规则；GraphQL 应绕过共享缓存，不返回交互式挑战页，也不能整体跳过 WAF。该部署文档中的域名和路径须替换为当前站点的实际值。

- 这是匿名公开询价接口，无需登录和 API Key；Origin 白名单与 CORS 限制浏览器来源，不等于机器人身份验证。
- 验证字段类型、文本长度、姓名、邮箱、字段映射及来源；提取后的业务数据最多 24,000 字节（非整个 GraphQL 请求限制）。仅支持当前文档所列简单字段，不支持分页、文件上传或 Gravity Forms 内置验证码字段；Turnstile 通过独立 Header 接入。
- 基础限流每个 IP 10 分钟最多 10 次有效格式请求，使用加盐哈希键，不将原始 IP 写入限流键。Transient 计数不是原子锁；生产环境应增加网关并发限流和防机器人措施。
- Gravity Forms 配置的通知仍会按原设置发送；接口成功意味着保存 Entry，不保证邮件最终送达。垃圾提交遵循 Gravity Forms 原生反垃圾处理。
- GraphQL 请求即使返回 HTTP 200 也可能失败。来源、请求格式、配置或服务端异常通过顶层 `errors` 返回 `origin_not_allowed`、`invalid_fields`、`invalid_page_url`、`rate_limited`、`invalid_form_configuration`、`validation_failed` 或 `submission_failed` 等错误码；Gravity Forms 原生字段校验失败则保留在 `submitGfForm.errors { id message }`，前端向用户显示可修正的字段原因并检查非空 Entry ID。不要再按旧 REST 状态码判断成功。

## 验证与维护

前端填写测试资料后，进入 Forms → RFQ → Entries 核对八个字段（包括电话），以及原生来源与 IP。部署插件源码更新后不需要改数据库表结构，已有 `headless_gf_config` 选项继续使用；新增 Phone 时需补充 `fields.phone` 映射，本地 RFQ 为 `9`。修改表单或字段 ID 时同步修改选项和前端 `src/scripts/rfq.mjs` 的 mutation 输入；修改域名时更新来源白名单和 `PUBLIC_WORDPRESS_GRAPHQL_URL`，然后重新构建。浏览器需能访问并信任该端点，跨域预检由 WPGraphQL 处理；来源准入仍由本扩展在服务端检查。

从项目根目录执行 `npm test`，以及 `php tests/wordpress-rfq.test.php`（PHP 需启用 mbstring）。真实通知邮件与生产可信代理应单独验收。

人机验证隔离测试：每次独立执行 `php tests/wordpress-rfq.test.php <场景>`，场景包括 `blank`、`valid`、`missing-token`、`oversized-token`、`missing-hostname`、`invalid`、`expired`、`replayed`、`wrong-hostname`、`wrong-action`、`network-error`、`http-error`、`malformed`。测试模拟 Cloudflare，不调用真实 API；拒绝场景检查原生 resolver 未执行，停用与有效场景检查正常保存替身条目。真实域名上线需另验收 Token、预检、Entry 及通知。
