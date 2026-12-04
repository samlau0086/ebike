<?php
/** 不加载 WordPress 或连接数据库，验证投票批量查询及接口兼容性。 */
define('ABSPATH', __DIR__);
define('ARRAY_A', 'ARRAY_A');
$actions = []; $fields = [];
function add_action($name, $callback, ...$args) { $GLOBALS['actions'][$name] = $callback; }
function register_graphql_object_type(...$args) {}
function register_graphql_field($type, $name, $config) { $GLOBALS['fields'][$name] = $config; }
function register_graphql_mutation(...$args) {}
function absint($value) { return abs((int) $value); }
function wp_salt(...$args) { return '隔离测试 salt'; }
function get_comments($args) { $GLOBALS['comment_args'] = $args; return [3, 1, 2]; }
function check($condition, $message) { if (!$condition) throw new Exception($message); echo "通过：{$message}\n"; }
class TestVoteDatabase {
    public $prefix = 'custom_';
    public $queries = [];
    public $prepared = [];
    public function prepare($query, ...$args) {
        $this->prepared[] = [$query, $args];
        return $query;
    }
    public function get_results($query, $format) {
        $this->queries[] = $query;
        return str_contains($query, 'GROUP BY')
            ? [['comment_id' => 1, 'up' => '5', 'down' => '2'], ['comment_id' => 3, 'up' => '1', 'down' => '0']]
            : [['comment_id' => 1, 'vote' => '1'], ['comment_id' => 3, 'vote' => '-1']];
    }
}
$wpdb = new TestVoteDatabase();
require __DIR__ . '/../wordpress/hanchi-blog-votes/hanchi-blog-votes.php';
$token = str_repeat('a', 64);
check(hanchi_blog_vote_summaries([], $token) === [] && count($wpdb->queries) === 0, '空评论列表不查询数据库');
$result = hanchi_blog_vote_summaries([3, 1, 2], $token);
check(count($wpdb->queries) === 2, '多条评论固定执行两次批量 SQL');
check(array_column($result, 'commentId') === [3, 1, 2], '保持输入评论顺序');
check($result[0] === ['commentId' => 3, 'up' => 1, 'down' => 0, 'viewerVote' => 'down'], '批量返回反对状态');
check($result[1] === ['commentId' => 1, 'up' => 5, 'down' => 2, 'viewerVote' => 'up'], '批量返回赞成状态和整数票数');
check($result[2] === ['commentId' => 2, 'up' => 0, 'down' => 0, 'viewerVote' => ''], '无投票评论补零');
check($wpdb->prepared[0][1] === [3, 1, 2] && str_contains($wpdb->queries[0], 'IN (%d, %d, %d)'), '评论 ID 通过占位符传递');
check($wpdb->prepared[1][1] === [3, 1, 2, hanchi_blog_visitor_hash($token)], '访客状态批量查询仅使用 HMAC');
check(str_contains($wpdb->queries[0], 'custom_hanchi_comment_votes'), '兼容自定义 WordPress 表前缀');
$wpdb->queries = [];
$anonymous = hanchi_blog_vote_summaries(range(1, 100), 'invalid');
check(count($wpdb->queries) === 1 && count($anonymous) === 100, '100 条评论无有效 token 时只查询一次');
check(array_unique(array_column($anonymous, 'viewerVote')) === [''], '无效 token 不读取个性化投票');
$wpdb->queries = [];
hanchi_blog_vote_summaries(range(1, 100), $token);
check(count($wpdb->queries) === 2, '100 条评论有 token 时仍然只有两次 SQL');
check(hanchi_blog_vote_summaries([0, 1, 1], $token) === [hanchi_blog_vote_summary(1, $token)], '去重并保留单条查询包装的返回结构');
$actions['graphql_register_types']();
$wpdb->queries = [];
$resolved = $fields['hanchiCommentVotes']['resolve']((object) ['databaseId' => 7], ['visitorToken' => $token]);
check($GLOBALS['comment_args'] === ['post_id' => 7, 'status' => 'approve', 'fields' => 'ids', 'number' => 100], 'GraphQL resolver 保持仅公开评论及原有数量限制');
check(count($wpdb->queries) === 2 && $resolved === $result, 'GraphQL 接口接入批量实现且返回格式不变');
