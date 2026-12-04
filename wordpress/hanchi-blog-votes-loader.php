<?php
/**
 * 将此文件放入 wp-content/mu-plugins/ 根目录，
 * 并将 hanchi-blog-votes 目录放在同一目录下。
 * WordPress 默认不会递归加载 MU 插件子目录。
 *
 * Plugin Name: Hanchi Blog Votes Loader
 */

defined('ABSPATH') || exit;

require_once WPMU_PLUGIN_DIR . '/hanchi-blog-votes/hanchi-blog-votes.php';
