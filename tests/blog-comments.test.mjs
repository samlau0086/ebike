import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlogCommentsLoader } from '../src/scripts/blog-comment-loader.mjs';
import { initBlogComments } from '../src/scripts/blog-comments.mjs';

const comment = (id = 1, content = '公开评论') => ({ databaseId: id, content, date: '', parentDatabaseId: 0, author: { node: { name: '访客' } } });
const vote = (id = 1, up = 2) => ({ commentId: id, up, down: 0, viewerVote: '' });
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const flush = () => new Promise(resolve => setImmediate(resolve));
function memoryStorage() {
  const entries = new Map();
  return { entries, getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key) };
}
function setup(overrides = {}) {
  const store = memoryStorage();
  let time = 100_000;
  const options = { endpoint: 'https://example.test/graphql', postId: 1, fetchComments: async () => [comment()], fetchVotes: async () => [vote()], storage: () => store, now: () => time, ...overrides };
  return { store, options, create: changes => createBlogCommentsLoader({ ...options, ...changes }), advance: ms => { time += ms; } };
}

test('冷启动并行请求，评论先展示，不等待投票', async () => {
  const comments = deferred(), votes = deferred(), calls = [];
  const env = setup({ fetchComments: () => { calls.push('comments'); return comments.promise; }, fetchVotes: () => { calls.push('votes'); return votes.promise; } });
  const loader = env.create(), pending = loader.load();
  assert.deepEqual(calls, ['comments', 'votes']);
  comments.resolve([comment()]); await flush();
  assert.equal(loader.state.comments[0].content, '公开评论');
  assert.equal(loader.state.votesLoading, true);
  votes.resolve([vote()]); await pending;
  assert.equal(loader.state.votes.get(1).up, 2);
});

test('投票先返回也能保留，评论随后展示', async () => {
  const comments = deferred();
  const env = setup({ fetchComments: () => comments.promise });
  const loader = env.create(), pending = loader.load(); await flush();
  assert.equal(loader.state.comments, null);
  assert.equal(loader.state.votes.get(1).up, 2);
  comments.resolve([comment()]); await pending;
  assert.equal(loader.state.comments.length, 1);
});

test('60 秒内复用评论快照，每次仍独立读取访客投票', async () => {
  let comments = 0, votes = 0;
  const env = setup({ fetchComments: async () => { comments++; return [comment()]; }, fetchVotes: async () => { votes++; return [vote()]; } });
  await env.create().load(); env.advance(59_999);
  const loader = env.create(), pending = loader.load();
  assert.equal(loader.state.comments.length, 1);
  await pending;
  assert.equal(comments, 1); assert.equal(votes, 2);
});

test('到期立即展示旧快照，后台成功后替换并重新计时', async () => {
  const env = setup(); await env.create().load(); env.advance(60_000);
  const fresh = deferred();
  const loader = env.create({ fetchComments: () => fresh.promise }), pending = loader.load();
  assert.equal(loader.state.comments[0].content, '公开评论'); assert.equal(loader.state.refreshing, true);
  fresh.resolve([comment(2, '新评论')]); await pending;
  assert.equal(loader.state.comments[0].databaseId, 2); assert.equal(loader.state.refreshing, false);
  await env.create({ fetchComments: () => { throw new Error('不应回源'); } }).load();
});

test('过期快照刷新失败保留旧评论，下一次访问仍会重试', async () => {
  const env = setup(); await env.create().load(); env.advance(60_000);
  const loader = env.create({ fetchComments: async () => { throw new Error('离线'); } }); await loader.load();
  assert.equal(loader.state.comments.length, 1); assert.equal(loader.state.commentsError, true);
  const next = env.create({ fetchComments: async () => [] }); await next.load();
  assert.deepEqual(next.state.comments, []); assert.equal(next.state.commentsError, false);
});

test('冷启动失败不写缓存，投票失败不阻塞评论', async () => {
  const env = setup({ fetchComments: async () => { throw new Error('失败'); }, fetchVotes: async () => { throw new Error('未配置'); } });
  const loader = env.create(); await loader.load();
  assert.equal(loader.state.comments, null); assert.equal(loader.state.commentsError, true); assert.equal(env.store.entries.size, 0);
  const next = env.create({ fetchComments: async () => [comment()] }); await next.load();
  assert.equal(next.state.comments.length, 1); assert.equal(next.state.votesError, true);
});

test('不同端点和文章隔离，缓存只含公开字段', async () => {
  const env = setup({ fetchComments: async () => [{ ...comment(), email: 'secret', viewerVote: 'up', author: { node: { name: '访客', email: 'secret' } } }] });
  await env.create().load();
  assert.doesNotMatch([...env.store.entries.values()][0], /secret|viewerVote|token/);
  let calls = 0;
  const fetchComments = async () => { calls++; return []; };
  await env.create({ endpoint: 'other', fetchComments }).load();
  await env.create({ postId: 2, fetchComments }).load();
  assert.equal(calls, 2);
});

test('损坏、未来时间、超过 24 小时和无效评论缓存都回源', async () => {
  for (const cached of ['{', JSON.stringify({ savedAt: 100_001, comments: [comment()] }), JSON.stringify({ savedAt: 100_000 - 86_400_000, comments: [comment()] }), JSON.stringify({ savedAt: 100_000, comments: [null] })]) {
    const env = setup(); await env.create().load();
    const [key] = env.store.entries.keys(); env.store.setItem(key, cached);
    let calls = 0;
    const loader = env.create({ fetchComments: async () => { calls++; return []; } }); await loader.load();
    assert.equal(calls, 1); assert.deepEqual(loader.state.comments, []);
  }
});

test('存储访问或配额异常时退化为正常网络请求', async () => {
  for (const storage of [() => { throw new Error('禁止访问'); }, () => ({ getItem: () => null, setItem: () => { throw new Error('配额不足'); }, removeItem() {} })]) {
    const loader = setup({ storage }).create(); await loader.load();
    assert.equal(loader.state.comments.length, 1); assert.equal(loader.state.commentsError, false);
  }
});

test('提交后强制失效，不复用有效期内缓存，刷新失败不冒充提交失败', async () => {
  const env = setup(); const loader = env.create(); await loader.load();
  env.options.fetchComments = async () => { throw new Error('失败'); };
  const next = env.create(); await next.load();
  assert.equal(next.state.comments.length, 1);
  await next.load({ force: true });
  assert.equal(next.state.commentsError, true); assert.equal(next.state.comments.length, 1); assert.equal(env.store.entries.size, 0);
});

test('强制刷新后旧请求不能覆盖评论或重新写入缓存', async () => {
  const old = deferred(); let calls = 0;
  const env = setup({ fetchComments: () => ++calls === 1 ? old.promise : Promise.resolve([comment(2)]) });
  const loader = env.create(), first = loader.load();
  await loader.load({ force: true }); old.resolve([comment(1)]); await first;
  assert.equal(loader.state.comments[0].databaseId, 2);
  assert.equal(JSON.parse([...env.store.entries.values()][0]).comments[0].databaseId, 2);
});

test('投票成功局部更新内存，较晚查询不能覆盖新投票，也不写入评论缓存', async () => {
  const votes = deferred(); const env = setup({ fetchVotes: () => votes.promise });
  const loader = env.create(), pending = loader.load(); await flush();
  loader.updateVote(1, { ...vote(), up: 3, viewerVote: 'up' });
  votes.resolve([vote()]); await pending;
  assert.equal(loader.state.votes.get(1).up, 3); assert.equal(loader.state.votes.get(1).viewerVote, 'up');
  assert.doesNotMatch([...env.store.entries.values()][0], /viewerVote/);
});

test('无访客 token 时仍能显示评论，不发送投票请求', async () => {
  const loader = setup({ fetchVotes: null }).create(); await loader.load();
  assert.equal(loader.state.comments.length, 1); assert.equal(loader.state.votes, null); assert.equal(loader.state.votesError, false);
});

// 轻量 DOM 替身验证真实入口、按钮复用和提交状态，不引入浏览器依赖。
function element() {
  return { children: [], textContent: '', disabled: false, hidden: false, attributes: {},
    append(...children) { this.children.push(...children); }, replaceChildren(...children) { this.children = children; },
    setAttribute(key, value) { this.attributes[key] = value; }, addEventListener(name, handler) { this[name] = handler; },
    focus() {}, scrollIntoView() {},
  };
}
test('真实入口独立渲染、局部投票更新、回复及成功提交后的刷新失败提示', async () => {
  const names = ['document', 'fetch', 'localStorage', 'sessionStorage', 'FormData'];
  const saved = new Map(names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  try {
    const list = element(), status = element(), formStatus = element(), replyStatus = element(), button = element(), form = element();
    let resets = 0;
    form.reset = () => { resets++; };
    form.querySelector = () => button;
    const selectors = { '[data-comments-list]': list, '[data-comments-status]': status, '[data-comment-form]': form, '[data-form-status]': formStatus, '[data-reply-status]': replyStatus };
    const root = { dataset: { endpoint: 'test', postId: '1' }, querySelector: key => selectors[key] };
    const comments = deferred(), votes = deferred(), reads = [], mutations = [];
    Object.defineProperties(globalThis, {
      document: { configurable: true, value: { querySelector: () => root, createElement: element } },
      localStorage: { configurable: true, value: { getItem: () => 'a'.repeat(64) } },
      sessionStorage: { configurable: true, value: memoryStorage() },
      FormData: { configurable: true, value: class { get(key) { return { author: '访客', authorEmail: 'test@example.test', content: '新评论' }[key]; } } },
      fetch: { configurable: true, value: async (_endpoint, options) => {
        assert.equal(options.credentials, 'omit');
        const { query, variables } = JSON.parse(options.body);
        let data;
        if (query.includes('query BlogComments')) {
          assert.match(query, /status: "approve"/); reads.push('comments');
          if (reads.filter(value => value === 'comments').length > 1) throw new Error('刷新失败');
          data = await comments.promise;
        } else if (query.includes('query BlogVotes')) { reads.push('votes'); data = await votes.promise; }
        else if (query.includes('mutation Vote')) { mutations.push(variables); data = { hanchiVoteComment: { up: 3, down: 0, viewerVote: 'up' } }; }
        else { mutations.push(variables); data = { createComment: { success: true } }; }
        return { ok: true, json: async () => ({ data }) };
      } },
    });
    initBlogComments(); initBlogComments();
    assert.deepEqual(reads, ['comments', 'votes']);
    comments.resolve({ post: { comments: { nodes: [comment()] } } }); await flush();
    assert.equal(list.children.length, 1);
    const item = list.children[0], [reply, up, down] = item.children[2].children;
    assert.equal(up.disabled, true);
    votes.resolve({ post: { hanchiCommentVotes: [vote()] } }); await flush();
    assert.equal(list.children[0], item); assert.equal(up.disabled, false);
    const voting = up.click(); assert.equal(up.disabled, true); assert.equal(down.disabled, true); await voting;
    assert.equal(up.textContent, '↑ 3'); assert.equal(up.attributes['aria-pressed'], 'true'); assert.equal(list.children[0], item);
    assert.deepEqual(reads, ['comments', 'votes']);
    reply.click(); assert.match(replyStatus.textContent, /Replying/);
    await form.submit({ preventDefault() {} }); await flush();
    assert.equal(mutations.at(-1).input.parent, 1);
    assert.equal(resets, 1); assert.equal(replyStatus.textContent, '');
    assert.match(formStatus.textContent, /Comment submitted/); assert.match(status.textContent, /refresh failed/);
    assert.equal(button.disabled, false);
  } finally {
    for (const [name, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; }
  }
});
