<?php
/** 不加载 WordPress 的提交协议回归测试，不写入真实表单。 */
define('ABSPATH', __DIR__);
define('MINUTE_IN_SECONDS', 60);
$verification_scenario = $argv[1] ?? '';
if ($verification_scenario !== '') {
    define('HEADLESS_GF_TURNSTILE_SECRET_KEY', $verification_scenario === 'blank' ? '  ' : 'test-secret');
    if ($verification_scenario !== 'missing-hostname') define('HEADLESS_GF_TURNSTILE_HOSTNAME', 'localhost');
}
$verification_calls = 0;
function wp_remote_post($url, $options) {
    $GLOBALS['verification_calls']++;
    check($url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify', '验证请求仅发往 Cloudflare Siteverify');
    check($options['body'] === ['secret' => 'test-secret', 'response' => 'test-token'] && $options['timeout'] === 5, '服务端发送密钥与 Token 并限制超时');
    $scenario = $GLOBALS['verification_scenario'];
    if ($scenario === 'network-error') return new WP_Error('network', 'timeout', []);
    return ['status' => $scenario === 'http-error' ? 500 : 200, 'body' => $scenario === 'malformed' ? 'not-json' : json_encode([
        'success' => !in_array($scenario, ['invalid', 'expired', 'replayed'], true),
        'hostname' => $scenario === 'wrong-hostname' ? 'evil.example' : 'localhost',
        'action' => $scenario === 'wrong-action' ? 'comment' : 'rfq',
    ])];
}
function wp_remote_retrieve_response_code($response) { return $response['status']; }
function wp_remote_retrieve_body($response) { return $response['body']; }
$settings = ['form_id' => 1, 'fields' => ['name' => 1, 'company' => 3, 'email' => 4, 'country' => 5, 'message' => 6, 'page_url' => 7, 'ip' => 8], 'allowed_origins' => ['http://localhost:4321']];
$filters = []; $transients = [];
function add_action(...$args) {}
function add_filter($name, $fn, ...$args) { $GLOBALS['filters'][$name] = $fn; }
function remove_filter($name, ...$args) { unset($GLOBALS['filters'][$name]); }
function apply_filters($name, $value) { return isset($GLOBALS['filters'][$name]) ? $GLOBALS['filters'][$name]($value) : $value; }
function get_option(...$args) { return $GLOBALS['settings']; }
function wp_parse_url($url) { return parse_url($url); }
function absint($value) { return abs((int) $value); }
function sanitize_text_field($value) { return trim(strip_tags($value)); }
function sanitize_textarea_field($value) { return trim(strip_tags($value)); }
function is_email($value) { return filter_var($value, FILTER_VALIDATE_EMAIL); }
function esc_url_raw($value, ...$args) { return $value; }
function wp_salt() { return 'test-only-salt'; }
function get_transient($key) { return $GLOBALS['transients'][$key] ?? 0; }
function set_transient($key, $value, $ttl) { $GLOBALS['transients'][$key] = $value; }
function is_wp_error($value) { return $value instanceof WP_Error; }
class WP_Error { public function __construct(public $code, public $message, public $data) {} }
class GFAPI {
    public static $inputs;
    public static $prevent_ip = false;
    public static $invalid = false;
    public static $properties = [];
    public static function get_form($id) {
        $types = ['text', 'text', 'email', 'text', 'textarea', 'hidden', 'hidden', 'phone'];
        return ['id' => $id, 'is_active' => true, 'personalData' => ['preventIP' => self::$prevent_ip], 'fields' => array_map(fn($id, $type) => (object) (compact('id', 'type') + ['phoneFormat' => 'formatted']), [1,3,4,5,6,7,8,9], $types)];
    }
    public static function update_entry_property($id, $key, $value) { self::$properties[$key] = $value; }
    public static function submit_form($id, $inputs) {
        self::$inputs = $inputs;
        $form = apply_filters('gform_pre_validation', self::get_form($id));
        foreach ($form['fields'] as $field) {
            if ($field->type === 'hidden' && ($field->defaultValue ?? '') !== $inputs['input_' . $field->id]) {
                return ['is_valid' => false];
            }
        }
        if (self::$invalid) return ['is_valid' => false];
        apply_filters('gform_entry_post_save_1', ['id' => 100]);
        return ['is_valid' => true, 'entry_id' => 100];
    }
}
require __DIR__ . '/../wordpress/headless-gravity-forms/headless-gravity-forms.php';
function check($condition, $message) { if (!$condition) throw new Exception($message); echo "通过：{$message}\n"; }
function send_test($data) {
    return \HeadlessGravityForms\submit($data, 'http://localhost:4321', function ($input) {
        check($input['saveAsDraft'] === false && !isset($input['entryMeta']), '原生 mutation 不接受客户端元数据或草稿参数');
        $inputs = [];
        foreach ($input['fieldValues'] as $field) $inputs['input_' . $field['id']] = $field['emailValues']['value'] ?? $field['value'];
        $result = GFAPI::submit_form((int) $input['id'], $inputs);
        return ['entryId' => $result['entry_id'] ?? null, 'errors' => empty($result['is_valid']) ? [['message' => 'invalid']] : null];
    });
}
$_POST = ['unrelated' => 'preserved'];
$_SERVER['REMOTE_ADDR'] = '203.0.113.7';
$_SERVER['HTTP_X_FORWARDED_FOR'] = '8.8.8.8';
$valid = ['name' => '测试用户', 'email' => 'rfq-test@example.com', 'company' => 'Test', 'country' => 'China', 'message' => '测试询价', 'page_url' => 'http://localhost:4321/contact/?q=%E4%B8%AD#form', 'product_interest' => 'Model A', 'quantity' => '500', 'ip' => '1.1.1.1'];
if ($verification_scenario !== '') {
    if ($verification_scenario !== 'missing-token') $_SERVER['HTTP_X_TURNSTILE_TOKEN'] = $verification_scenario === 'oversized-token' ? str_repeat('a', 2049) : 'test-token';
    $result = send_test($valid);
    if (in_array($verification_scenario, ['valid', 'blank'], true)) {
        check(is_array($result) && $result['entryId'] === 100, '有效验证或停用时允许原生提交');
    } else {
        check($result instanceof WP_Error && $result->code === 'verification_failed', '验证失败时返回受控错误：' . $verification_scenario);
        check(GFAPI::$inputs === null, '验证失败不调用原生 resolver、不写 Entry');
    }
    $no_remote = in_array($verification_scenario, ['blank', 'missing-token', 'missing-hostname', 'oversized-token'], true);
    check($verification_calls === ($no_remote ? 0 : 1), '缺少配置或 Token 时不调用远程验证，其余请求仅验证一次');
    check(in_array('X-Turnstile-Token', apply_filters('graphql_access_control_allow_headers', ['Content-Type']), true), '跨域允许验证 Header');
    exit;
}
check(\HeadlessGravityForms\allowed_origin('https://evil.example') === false, '拒绝非白名单来源');
$result = send_test($valid);
check(is_array($result) && $result['entryId'] === 100, '通过原生 mutation 返回已保存条目');
check($_POST === ['unrelated' => 'preserved'], '原生提交隔离并恢复 POST 状态');
check(\HeadlessGravityForms\submit($valid, 'https://evil.example')->code === 'origin_not_allowed', '服务端拒绝非允许来源');
check(GFAPI::$inputs['input_8'] === '203.0.113.7', 'IP 来自服务端，不信任正文与转发头');
check(GFAPI::$inputs['input_7'] === $valid['page_url'], 'Page URL 保留查询参数编码与锚点');
check(GFAPI::$properties['source_url'] === $valid['page_url'] && GFAPI::$properties['ip'] === '203.0.113.7', '同步原生 Source URL 与 IP');
check(str_contains(GFAPI::$inputs['input_6'], 'Model A') && str_contains(GFAPI::$inputs['input_6'], '500'), '额外业务字段写入 Message');
check(!isset($filters['gform_entry_post_save_1']), '提交后清理临时过滤器');
check(!isset($filters['gform_pre_validation']), '隐藏字段默认值仅在本次提交生效');
// 旧配置不强制增加电话；显式映射后必须保留 GF 的四个 JSON 键。
$phone = json_encode(['country' => 'cn', 'national' => '187 3783 3333', 'formatted' => '+86 187 3783 3333', 'e164' => '+8618737833333']);
check(send_test($valid + ['phone' => $phone])->code === 'invalid_form_configuration', '没有电话映射时不静默丢弃号码');
$settings['fields']['phone'] = 9;
check(is_array(send_test($valid + ['phone' => $phone])) && json_decode(GFAPI::$inputs['input_9'], true)['e164'] === '+8618737833333', '格式化电话完整传递给原生 resolver');
check(is_array(send_test($valid)) && GFAPI::$inputs['input_9'] === '', '电话为可选字段，可留空');
foreach (['+8618737833333', '{broken', '{}', json_encode(['country' => 'CN', 'national' => [], 'formatted' => 'x', 'e164' => '+8618737833333']), json_encode(['country' => 'CN', 'national' => '123', 'formatted' => '<script>x</script>', 'e164' => '+8618737833333'])] as $invalid_phone) {
    check(send_test($valid + ['phone' => $invalid_phone])->code === 'invalid_fields', '拒绝无效电话结构或不安全值');
}
$transients = [];
foreach ([['email' => 'wrong'], ['name' => ''], ['company' => []], ['website' => 'spam'], ['page_url' => 'https://evil.example/'], ['message' => str_repeat('a', 10001)]] as $override) {
    check(send_test(array_replace($valid, $override)) instanceof WP_Error, '拒绝无效字段：' . array_key_first($override));
}
GFAPI::$prevent_ip = true;
check(is_array(send_test($valid)) && GFAPI::$inputs['input_8'] === '', '遵守 Gravity Forms 禁止保存 IP 设置');
GFAPI::$invalid = true;
$validation = send_test($valid);
check(is_array($validation) && $validation['errors'][0]['message'] === 'invalid', '保留 Gravity Forms 字段校验错误');
GFAPI::$invalid = false;
$missing_entry = \HeadlessGravityForms\submit($valid, 'http://localhost:4321', fn() => ['entryId' => null, 'errors' => null]);
check($missing_entry->code === 'validation_failed', '无字段错误但缺少 Entry 时返回通用校验失败');
$failed = \HeadlessGravityForms\submit($valid, 'http://localhost:4321', function () {
    check($_POST === [], '原生 resolver 不继承客户端 POST 状态');
    throw new Exception('test-only');
});
check($failed->code === 'submission_failed' && $_POST === ['unrelated' => 'preserved'], '异常提交恢复原 POST 状态');
check(!isset($filters['gform_entry_post_save_1']) && !isset($filters['gform_pre_validation']), '异常提交清理所有临时过滤器');
for ($i = 0; $i < 10; $i++) $result = send_test($valid);
check($result instanceof WP_Error && $result->code === 'rate_limited', '触发基础限流');
$settings['fields']['ip'] = 999;
check(send_test($valid)->code === 'invalid_form_configuration', '错误字段映射不静默丢失数据');
