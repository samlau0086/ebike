const FRESH_MS = 60_000;
const MAX_STALE_MS = 24 * 60 * 60_000;

// 仅保留公开展示字段，不缓存邮箱、表单内容或访客投票状态。
function publicComments(comments) {
  if (!Array.isArray(comments) || comments.length > 100) throw new Error('评论数据无效');
  return comments.map(comment => {
    if (!Number.isSafeInteger(comment?.databaseId) || comment.databaseId <= 0
      || typeof comment.content !== 'string') throw new Error('评论数据无效');
    return {
      databaseId: comment.databaseId, content: comment.content,
      date: typeof comment.date === 'string' ? comment.date : '',
      parentDatabaseId: Number.isSafeInteger(comment.parentDatabaseId) ? comment.parentDatabaseId : 0,
      author: { node: { name: typeof comment.author?.node?.name === 'string' ? comment.author.node.name : '' } },
    };
  });
}

export function createBlogCommentsLoader({ endpoint, postId, fetchComments, fetchVotes,
  storage = () => sessionStorage, now = Date.now, onChange = () => {} }) {
  const key = `hanchi.blog.comments.v1:${JSON.stringify([endpoint, String(postId)])}`;
  const state = { comments: null, votes: null, refreshing: false, commentsError: false, votesError: false, votesLoading: false };
  let generation = 0;
  const voteRevisions = new Map();
  const notify = () => onChange(state);
  const removeCache = () => { try { storage().removeItem(key); } catch { /* 禁用存储时仍可实时加载。 */ } };
  const readCache = () => {
    try {
      const entry = JSON.parse(storage().getItem(key));
      if (!entry) return null;
      const age = now() - entry.savedAt;
      if (!Number.isFinite(entry.savedAt) || age < 0 || age >= MAX_STALE_MS) { removeCache(); return null; }
      return { comments: publicComments(entry.comments), fresh: age < FRESH_MS };
    } catch { removeCache(); return null; }
  };

  async function load({ force = false } = {}) {
    const current = ++generation;
    if (force) removeCache();
    const cached = force ? null : readCache();
    if (cached) state.comments = cached.comments;
    state.commentsError = false;
    state.votesError = false;
    state.refreshing = !cached?.fresh;
    state.votesLoading = Boolean(fetchVotes);
    notify();

    // 两条链路独立完成并通知视图，评论无需等待投票。
    const commentsTask = (async () => {
      if (cached?.fresh) return;
      try {
        const comments = publicComments(await fetchComments());
        if (current !== generation) return;
        state.comments = comments;
        try { storage().setItem(key, JSON.stringify({ savedAt: now(), comments })); } catch { /* 配额不足不影响展示。 */ }
      } catch {
        if (current === generation) state.commentsError = true;
      } finally {
        if (current === generation) { state.refreshing = false; notify(); }
      }
    })();
    const revisions = new Map(voteRevisions);
    const votesTask = (async () => {
      if (!fetchVotes) { state.votes = null; return; }
      try {
        const votes = await fetchVotes();
        if (!Array.isArray(votes)) throw new Error('投票数据无效');
        if (current !== generation) return;
        const merged = new Map(votes.map(vote => [Number(vote.commentId), vote]));
        // 较晚返回的读取不能覆盖读取期间已经成功的投票。
        for (const [id, revision] of voteRevisions) {
          if (revision !== revisions.get(id) && state.votes?.has(id)) merged.set(id, state.votes.get(id));
        }
        state.votes = merged;
      } catch {
        if (current === generation) { state.votes = null; state.votesError = true; }
      } finally {
        if (current === generation) { state.votesLoading = false; notify(); }
      }
    })();
    await Promise.all([commentsTask, votesTask]);
    return state;
  }

  return {
    state, load,
    updateVote(commentId, vote) {
      const id = Number(commentId);
      voteRevisions.set(id, (voteRevisions.get(id) || 0) + 1);
      if (!state.votes) state.votes = new Map();
      state.votes.set(id, { commentId: id, ...vote });
      notify();
    },
  };
}
