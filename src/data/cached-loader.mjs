// 构建共享完整快照；开发环境短暂复用，避免后台改动必须重启才能生效。
export function createCachedLoader(load, { maxAge = import.meta.env?.DEV ? 30000 : Infinity, now = Date.now } = {}) {
  const cache = new Map();
  return function get(key) {
    const cached = cache.get(key);
    if (cached && (cached.pending || now() < cached.expiresAt)) return cached.promise;
    const entry = { pending: true, expiresAt: Infinity, promise: null };
    entry.promise = Promise.resolve().then(() => load(key)).then(value => {
      entry.pending = false;
      entry.expiresAt = now() + maxAge;
      return value;
    }, error => {
      // 不缓存失败，也不删除后续请求已经写入的新数据。
      if (cache.get(key) === entry) cache.delete(key);
      throw error;
    });
    cache.set(key, entry);
    return entry.promise;
  };
}
