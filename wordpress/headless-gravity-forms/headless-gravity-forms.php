<?php
/**
 * Plugin Name: Headless Gravity Forms Bridge
 * Description: 为 WPGraphQL Gravity Forms 原生提交增加来源限制、校验与服务端隐藏字段。
 * Version: 1.3.0
 * Requires at least: 6.0
 * Requires PHP: 8.0
 */
namespace HeadlessGravityForms;

defined('ABSPATH') || exit;

function config(): array {
    return (array) apply_filters('headless_gf_config', get_option('headless_gf_config', []));
}

function origin(string $url): string {
    $parts = wp_parse_url($url);
    if (!$parts || empty($parts['host']) || !in_array($parts['scheme'] ?? '', ['https', 'http'], true) || isset($parts['user']) || isset($parts['pass'])) {
        return '';
    }
    $port = $parts['port'] ?? null;
    $suffix = $port && !(($parts['scheme'] === 'https' && $port === 443) || ($parts['scheme'] === 'http' && $port === 80)) ? ':' . $port : '';
    return strtolower($parts['scheme'] . '://' . $parts['host']) . $suffix;
}

function allowed_origin(string $url): bool {
    $candidate = origin($url);
    return $candidate !== '' && in_array($candidate, config()['allowed_origins'] ?? [], true);
}

function failure(string $code, int $status): \WP_Error {
    // 不向匿名访客泄露表单结构、数据库错误或提交内容。
    return new \WP_Error($code, '无法提交询价，请检查填写内容或稍后重试。', ['status' => $status]);
}

add_filter('graphql_access_control_allow_headers', function ($headers) {
    $headers[] = 'X-Turnstile-Token';
    return array_unique($headers);
});

/** 沿用参考项目的 Siteverify、hostname 和 action 校验，不接受客户端关闭验证。 */
function verify_turnstile(): bool {
    $secret = defined('HEADLESS_GF_TURNSTILE_SECRET_KEY') ? trim((string) HEADLESS_GF_TURNSTILE_SECRET_KEY) : '';
    if ($secret === '') return true;
    $hostname = defined('HEADLESS_GF_TURNSTILE_HOSTNAME') ? trim((string) HEADLESS_GF_TURNSTILE_HOSTNAME) : '';
    $token = $_SERVER['HTTP_X_TURNSTILE_TOKEN'] ?? '';
    if ($hostname === '' || !is_string($token) || trim($token) === '' || strlen($token) > 2048) return false;
    $response = wp_remote_post('https://challenges.cloudflare.com/turnstile/v0/siteverify', [
        'timeout' => 5,
        'body' => ['secret' => $secret, 'response' => trim($token)],
    ]);
    if (is_wp_error($response) || wp_remote_retrieve_response_code($response) !== 200) return false;
    $result = json_decode(wp_remote_retrieve_body($response), true);
    return is_array($result) && ($result['success'] ?? false) === true
        && is_string($result['hostname'] ?? null) && hash_equals($hostname, $result['hostname'])
        && is_string($result['action'] ?? null) && hash_equals('rfq', $result['action']);
}

// 包装扩展原生 submitGfForm，不注册独立 REST 路由，不影响其他表单。
add_filter('graphql_pre_mutate_and_get_payload', function ($pre, $mutation, $resolver, $input) {
    if ($pre !== null || strtolower($mutation) !== 'submitgfform') return $pre;
    $form_id = \WPGraphQL\GF\Utils\Utils::get_form_id_from_id($input['id']);
    if ($form_id !== absint(config()['form_id'] ?? 0)) return $pre;
    $settings = config();
    $data = [];
    foreach ($input['fieldValues'] as $field) {
        $key = array_search((int) $field['id'], $settings['fields'], true);
        if ($key !== false && $key !== 'ip') {
            if (array_key_exists($key, $data)) throw new \GraphQL\Error\UserError('invalid_fields');
            $data[$key] = $key === 'email' ? ($field['emailValues']['value'] ?? '') : ($field['value'] ?? '');
        }
    }
    $result = submit($data, $_SERVER['HTTP_ORIGIN'] ?? '', $resolver);
    if (is_wp_error($result)) throw new \GraphQL\Error\UserError($result->get_error_code());
    return $result;
}, 10, 4);

function submit(array $data, string $request_origin, ?callable $resolver = null) {
    if (!allowed_origin($request_origin)) return failure('origin_not_allowed', 403);
    if (strlen(json_encode($data)) > 24000) {
        return failure('payload_too_large', 413);
    }
    $limits = ['name' => 200, 'company' => 200, 'email' => 254, 'country' => 200, 'phone' => 1000, 'message' => 10000, 'product_interest' => 200, 'cooperation_type' => 200, 'quantity' => 200, 'page_url' => 2048, 'website' => 200];
    $values = [];
    foreach ($limits as $key => $limit) {
        $value = $data[$key] ?? '';
        if (!is_string($value) || mb_strlen($value) > $limit) {
            return failure('invalid_fields', 422);
        }
        $values[$key] = in_array($key, ['page_url', 'phone'], true) ? trim($value) : ($key === 'message' ? sanitize_textarea_field($value) : sanitize_text_field($value));
    }
    if ($values['website'] !== '' || $values['name'] === '' || !is_email($values['email'])) {
        return failure('invalid_fields', 422);
    }
    $page_url = esc_url_raw($values['page_url'], ['http', 'https']);
    if (!$page_url || !allowed_origin($page_url) || origin($page_url) !== origin($request_origin)) {
        return failure('invalid_page_url', 422);
    }
    $settings = config();
    if (!class_exists('GFAPI')) {
        return failure('gravity_forms_unavailable', 503);
    }
    $form_id = absint($settings['form_id'] ?? 0);
    $form = \GFAPI::get_form($form_id);
    if (!$form || empty($form['is_active']) || !empty($form['is_trash'])) {
        return failure('form_unavailable', 503);
    }
    $fields = $settings['fields'] ?? [];
    $types = ['name' => 'text', 'company' => 'text', 'email' => 'email', 'country' => 'text', 'message' => 'textarea', 'page_url' => 'hidden', 'ip' => 'hidden'];
    // Phone 映射可选，兼容仍未添加电话字段的站点。
    if (isset($fields['phone'])) {
        $types['phone'] = 'phone';
        if ($values['phone'] !== '') {
            $phone_fields = array_filter($form['fields'], fn($field) => (int) $field->id === (int) $fields['phone']);
            $phone_field = reset($phone_fields);
            if (($phone_field->phoneFormat ?? '') === 'formatted') {
                $phone = json_decode($values['phone'], true);
                if (!is_array($phone)) return failure('invalid_fields', 422);
                foreach (['country', 'national', 'formatted', 'e164'] as $key) {
                    if (!isset($phone[$key]) || !is_string($phone[$key]) || strlen($phone[$key]) > 100 || sanitize_text_field($phone[$key]) !== $phone[$key]) return failure('invalid_fields', 422);
                }
                if (!preg_match('/^[a-zA-Z]{2}$/D', $phone['country']) || !preg_match('/^\+[1-9][0-9]{1,14}$/D', $phone['e164'])) return failure('invalid_fields', 422);
                $values['phone'] = json_encode(array_intersect_key($phone, array_flip(['country', 'national', 'formatted', 'e164'])));
            } else {
                $values['phone'] = sanitize_text_field($values['phone']);
            }
        }
    } elseif ($values['phone'] !== '') {
        return failure('invalid_form_configuration', 503);
    }
    foreach ($types as $key => $type) {
        $matches = array_filter($form['fields'], fn($field) => (int) $field->id === (int) ($fields[$key] ?? 0) && $field->type === $type);
        if (count($matches) !== 1) {
            return failure('invalid_form_configuration', 503);
        }
    }
    if (count(array_unique($fields)) !== count($types)) {
        return failure('invalid_form_configuration', 503);
    }
    // 不接受前端 ip 或任意 X-Forwarded-For。代理部署仅通过可信服务端过滤器适配。
    $ip = (string) apply_filters('headless_gf_client_ip', $_SERVER['REMOTE_ADDR'] ?? '');
    if (!filter_var($ip, FILTER_VALIDATE_IP)) {
        return failure('invalid_client_ip', 400);
    }
    $rate_key = 'hgf_rate_' . hash_hmac('sha256', $ip, wp_salt());
    $count = (int) get_transient($rate_key);
    if ($count >= 10) {
        return failure('rate_limited', 429);
    }
    // 基础限流用于防止普通重复请求；生产环境还应在网关启用并发限流与防机器人保护。
    set_transient($rate_key, $count + 1, 10 * MINUTE_IN_SECONDS);
    // 在调用原生 resolver 前强制验证，覆盖别名及 variables 等 GraphQL 提交形式。
    if (!verify_turnstile()) return failure('verification_failed', 403);
    $message = [$values['message']];
    foreach (['product_interest' => 'Product interest', 'cooperation_type' => 'Cooperation type', 'quantity' => 'Estimated order quantity'] as $key => $label) {
        if ($values[$key] !== '') {
            $message[] = $label . ': ' . $values[$key];
        }
    }
    $values['message'] = trim(implode("\n\n", $message));
    $values['page_url'] = $page_url;
    $values['ip'] = empty($form['personalData']['preventIP']) ? $ip : '';
    $inputs = [];
    foreach ($types as $key => $type) {
        $inputs[] = ['id' => (int) $fields[$key]] + ($key === 'email' ? ['emailValues' => ['value' => $values[$key]]] : ['value' => $values[$key]]);
    }
    // 同步原生 Source URL / IP，在通知及 Feed 执行前写入，避免来源变成 API URL。
    $save_entry = function ($entry) use ($page_url, $values) {
        $entry['source_url'] = $page_url;
        $entry['ip'] = $values['ip'];
        \GFAPI::update_entry_property($entry['id'], 'source_url', $page_url);
        \GFAPI::update_entry_property($entry['id'], 'ip', $values['ip']);
        return $entry;
    };
    $hook = 'gform_entry_post_save_' . $form_id;
    // 只在本次桥接提交期间设置已验证的默认值，兼容 Hidden 状态签名；不修改数据库配置。
    $prepare_form = function ($submission_form) use ($form_id, $fields, $values) {
        if ((int) $submission_form['id'] !== $form_id) {
            return $submission_form;
        }
        foreach ($submission_form['fields'] as $index => $field) {
            foreach (['page_url', 'ip'] as $key) {
                if ((int) $field->id === (int) $fields[$key]) {
                    $submission_form['fields'][$index] = clone $field;
                    $submission_form['fields'][$index]->defaultValue = $values[$key];
                }
            }
        }
        return $submission_form;
    };
    // 通用 pre_validation 在 GFAPI 的优先级 50 状态签名生成之前运行，避免表单元数据缓存影响。
    $prepare_hook = 'gform_pre_validation';
    add_filter($prepare_hook, $prepare_form);
    add_filter($hook, $save_entry, 5);
    $previous_post = $_POST;
    $_POST = [];
    try {
        // 使用标准提交链，保留 Gravity Forms 校验、反垃圾、通知和 Feed。
        $resolver ??= \WPGraphQL\GF\Mutation\SubmitForm::mutate_and_get_payload();
        $result = $resolver(['id' => (string) $form_id, 'fieldValues' => $inputs, 'sourcePage' => 1, 'targetPage' => 0, 'saveAsDraft' => false]);
    } catch (\Throwable $error) {
        return failure('submission_failed', 500);
    } finally {
        remove_filter($hook, $save_entry, 5);
        remove_filter($prepare_hook, $prepare_form);
        $_POST = $previous_post;
    }
    if (is_wp_error($result)) {
        return failure('submission_failed', 503);
    }
    // 原生字段校验错误属于 submitGfForm 的正常响应，保留字段 ID 与公开校验文案，
    // 让前端能提示用户修正具体字段；无错误但没有 Entry 时才视为异常失败。
    if (!empty($result['errors'])) {
        return $result;
    }
    if (empty($result['entryId'])) {
        return failure('validation_failed', 422);
    }
    return $result;
}
