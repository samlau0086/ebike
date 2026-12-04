<?php
/**
 * Plugin Name: Hanchi Blog Votes
 * Description: 为公开 Blog 评论提供匿名 up/down vote GraphQL 接口。
 * Version: 1.1.0
 */

defined('ABSPATH') || exit;

const HANCHI_BLOG_VOTE_DB_VERSION = '1';

function hanchi_blog_vote_table() {
    global $wpdb;
    return $wpdb->prefix . 'hanchi_comment_votes';
}

function hanchi_blog_install_vote_table() {
    if (get_option('hanchi_blog_vote_db_version') === HANCHI_BLOG_VOTE_DB_VERSION) return;
    global $wpdb;
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    $table = hanchi_blog_vote_table();
    dbDelta("CREATE TABLE {$table} (
        id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
        comment_id bigint(20) unsigned NOT NULL,
        visitor_hash char(64) NOT NULL,
        vote tinyint(2) NOT NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY  (id),
        UNIQUE KEY comment_visitor (comment_id, visitor_hash),
        KEY comment_vote (comment_id, vote)
    ) {$wpdb->get_charset_collate()};");
    if ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $wpdb->esc_like($table))) === $table) {
        update_option('hanchi_blog_vote_db_version', HANCHI_BLOG_VOTE_DB_VERSION, false);
    }
}
add_action('init', 'hanchi_blog_install_vote_table', 5);

function hanchi_blog_visitor_hash($token) {
    if (!is_string($token) || !preg_match('/^[A-Za-z0-9_-]{32,128}$/', $token)) return '';
    return hash_hmac('sha256', $token, wp_salt('auth'));
}

function hanchi_blog_public_comment($id) {
    $comment = get_comment(absint($id));
    $post = $comment ? get_post($comment->comment_post_ID) : null;
    return $comment instanceof WP_Comment && (string) $comment->comment_approved === '1'
        && $post instanceof WP_Post && $post->post_status === 'publish'
        && $post->post_password === '' && $post->post_type === 'post';
}

function hanchi_blog_vote_summary($comment_id, $token = '') {
    $summaries = hanchi_blog_vote_summaries([$comment_id], $token);
    return $summaries[0];
}

/** 批量汇总票数及访客状态，避免每条评论各执行两次 SQL。 */
function hanchi_blog_vote_summaries($comment_ids, $token = '') {
    global $wpdb;
    $ids = array_values(array_unique(array_filter(array_map('absint', $comment_ids))));
    if (!$ids) return [];
    $table = hanchi_blog_vote_table();
    $placeholders = implode(', ', array_fill(0, count($ids), '%d'));
    $rows = $wpdb->get_results($wpdb->prepare("SELECT comment_id, SUM(vote = 1) up, SUM(vote = -1) down FROM {$table} WHERE comment_id IN ({$placeholders}) GROUP BY comment_id", ...$ids), ARRAY_A);
    $summaries = [];
    foreach ($ids as $id) $summaries[$id] = ['commentId' => $id, 'up' => 0, 'down' => 0, 'viewerVote' => ''];
    foreach ($rows as $row) {
        $id = (int) $row['comment_id'];
        if (isset($summaries[$id])) {
            $summaries[$id]['up'] = absint($row['up']);
            $summaries[$id]['down'] = absint($row['down']);
        }
    }
    $hash = hanchi_blog_visitor_hash($token);
    if ($hash) {
        $mine = $wpdb->get_results($wpdb->prepare("SELECT comment_id, vote FROM {$table} WHERE comment_id IN ({$placeholders}) AND visitor_hash = %s", ...array_merge($ids, [$hash])), ARRAY_A);
        foreach ($mine as $row) {
            $id = (int) $row['comment_id'];
            if (isset($summaries[$id])) $summaries[$id]['viewerVote'] = (int) $row['vote'] === 1 ? 'up' : ((int) $row['vote'] === -1 ? 'down' : '');
        }
    }
    return array_values($summaries);
}

add_action('graphql_register_types', static function () {
    register_graphql_object_type('HanchiCommentVoteSummary', ['fields' => [
        'commentId' => ['type' => 'Int'], 'up' => ['type' => 'Int'], 'down' => ['type' => 'Int'], 'viewerVote' => ['type' => 'String'],
    ]]);
    register_graphql_field('Post', 'hanchiCommentVotes', [
        'type' => ['list_of' => 'HanchiCommentVoteSummary'],
        'args' => ['visitorToken' => ['type' => 'String']],
        'resolve' => static function ($post, $args) {
            $id = (int) ($post->databaseId ?? $post->ID ?? 0);
            $comments = get_comments(['post_id' => $id, 'status' => 'approve', 'fields' => 'ids', 'number' => 100]);
            return hanchi_blog_vote_summaries($comments, $args['visitorToken'] ?? '');
        },
    ]);
    register_graphql_mutation('hanchiVoteComment', [
        'inputFields' => ['commentId' => ['type' => ['non_null' => 'Int']], 'direction' => ['type' => ['non_null' => 'String']], 'visitorToken' => ['type' => ['non_null' => 'String']]],
        'outputFields' => ['up' => ['type' => 'Int', 'resolve' => static fn($payload) => $payload['up']], 'down' => ['type' => 'Int', 'resolve' => static fn($payload) => $payload['down']], 'viewerVote' => ['type' => 'String', 'resolve' => static fn($payload) => $payload['viewerVote']],],
        'mutateAndGetPayload' => static function ($input) {
            global $wpdb;
            $id = absint($input['commentId'] ?? 0); $direction = sanitize_key($input['direction'] ?? '');
            $token = $input['visitorToken'] ?? ''; $hash = hanchi_blog_visitor_hash($token);
            if (!hanchi_blog_public_comment($id) || !in_array($direction, ['up', 'down', 'clear'], true) || !$hash) {
                throw new GraphQL\Error\UserError(__('Invalid or unavailable comment vote.', 'hanchi'));
            }
            $table = hanchi_blog_vote_table();
            if ($direction === 'clear') $wpdb->delete($table, ['comment_id' => $id, 'visitor_hash' => $hash], ['%d', '%s']);
            else $wpdb->query($wpdb->prepare("INSERT INTO {$table} (comment_id, visitor_hash, vote) VALUES (%d, %s, %d) ON DUPLICATE KEY UPDATE vote = VALUES(vote), updated_at = CURRENT_TIMESTAMP", $id, $hash, $direction === 'up' ? 1 : -1));
            return hanchi_blog_vote_summary($id, $token);
        },
    ]);
});

add_action('delete_comment', static function ($comment_id) {
    global $wpdb;
    $wpdb->delete(hanchi_blog_vote_table(), ['comment_id' => absint($comment_id)], ['%d']);
});
