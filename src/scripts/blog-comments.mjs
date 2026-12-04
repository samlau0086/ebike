import { createBlogCommentsLoader } from './blog-comment-loader.mjs';

const commentsQuery = `query BlogComments($id: ID!) { post(id: $id, idType: DATABASE_ID) { comments(first: 100, where: { status: "approve" }) { nodes { databaseId content date parentDatabaseId author { node { name } } } } } }`;
const voteQuery = `query BlogVotes($id: ID!, $token: String!) { post(id: $id, idType: DATABASE_ID) { hanchiCommentVotes(visitorToken: $token) { commentId up down viewerVote } } }`;
const createMutation = `mutation AddComment($input: CreateCommentInput!) { createComment(input: $input) { success } }`;
const voteMutation = `mutation Vote($input: HanchiVoteCommentInput!) { hanchiVoteComment(input: $input) { up down viewerVote } }`;

async function request(endpoint, query, variables) {
  const response = await fetch(endpoint, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const result = await response.json();
  if (result.errors?.length) throw new Error(result.errors.map(error => error.message).join(' '));
  return result.data;
}

function visitorToken() {
  const key = 'hanchi.blog.visitor';
  try {
    let token = localStorage.getItem(key);
    if (!token || !/^[A-Za-z0-9_-]{32,128}$/.test(token)) {
      token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(key, token);
    }
    return token;
  } catch { return ''; }
}

export function initBlogComments() {
  const root = document.querySelector('[data-blog-comments]');
  if (!root || root.dataset.initialized) return;
  root.dataset.initialized = 'true';
  const { endpoint, postId } = root.dataset;
  const status = root.querySelector('[data-comments-status]');
  const list = root.querySelector('[data-comments-list]');
  const form = root.querySelector('[data-comment-form]');
  const formStatus = root.querySelector('[data-form-status]');
  const replyStatus = root.querySelector('[data-reply-status]');
  const token = visitorToken();
  const voteButtons = new Map();
  const pendingVotes = new Set();
  let renderedComments = null;
  let replyTo = null;
  const buildTree = comments => {
    const byId = new Map(comments.map(comment => [Number(comment.databaseId), { ...comment, children: [] }]));
    const roots = [];
    for (const comment of byId.values()) {
      const parent = byId.get(Number(comment.parentDatabaseId));
      if (parent && parent !== comment) parent.children.push(comment); else roots.push(comment);
    }
    return roots;
  };
  const syncVotes = () => {
    for (const [id, buttons] of voteButtons) {
      const vote = loader.state.votes?.get(id);
      for (const [direction, button] of Object.entries(buttons)) {
        button.hidden = loader.state.votesError || !token;
        button.disabled = loader.state.votesLoading || !vote || pendingVotes.has(id);
        button.textContent = `${direction === 'up' ? '↑' : '↓'} ${vote ? vote[direction] || 0 : '…'}`;
        button.setAttribute('aria-pressed', String(vote?.viewerVote === direction));
      }
    }
  };
  const render = comments => {
    voteButtons.clear();
    const nodeFor = comment => {
      const item = document.createElement('article'); item.className = 'blog-comment';
      const heading = document.createElement('strong'); heading.textContent = comment.author?.node?.name || 'Anonymous'; item.append(heading);
      const body = document.createElement('p'); body.textContent = String(comment.content || '').replace(/<[^>]*>/g, ' ').trim(); item.append(body);
      const actions = document.createElement('div'); actions.className = 'blog-comment-actions';
      const reply = document.createElement('button');
      reply.type = 'button'; reply.className = 'blog-comment-action blog-comment-reply'; reply.textContent = '↩';
      reply.setAttribute('aria-label', `Reply to ${comment.author?.node?.name || 'Anonymous'}`);
      reply.title = 'Reply';
      reply.addEventListener('click', () => {
        replyTo = comment;
        if (replyStatus) replyStatus.textContent = `Replying to ${comment.author?.node?.name || 'Anonymous'}`;
        form?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        form?.querySelector('[name="content"]')?.focus();
      });
      actions.append(reply);
      if (token) {
        const id = Number(comment.databaseId);
        const buttons = {};
        voteButtons.set(id, buttons);
        for (const direction of ['up', 'down']) {
          const button = document.createElement('button'); button.type = 'button'; button.className = `blog-comment-action blog-comment-${direction}`;
          buttons[direction] = button;
          button.title = direction === 'up' ? 'Up vote' : 'Down vote';
          button.setAttribute('aria-label', `${direction}vote comment`);
          button.addEventListener('click', async () => {
            const vote = loader.state.votes?.get(id);
            if (!vote || pendingVotes.has(id) || loader.state.votesLoading) return;
            pendingVotes.add(id); syncVotes();
            try {
              const result = await request(endpoint, voteMutation, { input: { commentId: Number(comment.databaseId), direction: vote.viewerVote === direction ? 'clear' : direction, visitorToken: token } });
              const updated = result?.hanchiVoteComment;
              if (!updated || !Number.isInteger(updated.up) || !Number.isInteger(updated.down)) throw new Error('投票响应无效');
              loader.updateVote(id, updated);
            } catch { status.textContent = 'Voting is unavailable right now.'; }
            finally { pendingVotes.delete(id); syncVotes(); }
          });
          actions.append(button);
        }
      }
      item.append(actions);
      for (const child of comment.children) item.append(nodeFor(child));
      return item;
    };
    list.replaceChildren(...buildTree(comments).map(nodeFor));
  };
  const loader = createBlogCommentsLoader({
    endpoint, postId,
    fetchComments: async () => (await request(endpoint, commentsQuery, { id: String(postId) }))?.post?.comments?.nodes,
    fetchVotes: token ? async () => (await request(endpoint, voteQuery, { id: String(postId), token }))?.post?.hanchiCommentVotes : null,
    onChange(state) {
      if (state.comments !== renderedComments && state.comments !== null) {
        renderedComments = state.comments; render(state.comments);
      }
      syncVotes();
      if (state.comments === null) {
        status.textContent = state.commentsError ? 'Comments could not be loaded. The article is still available.' : 'Loading comments…';
        return;
      }
      const count = state.comments.length ? `${state.comments.length} comments` : 'No comments yet.';
      const refresh = state.commentsError ? ' Showing previously loaded comments; refresh failed.' : state.refreshing ? ' Updating comments…' : '';
      const votes = state.votesError ? ' Voting is unavailable right now.' : '';
      status.textContent = count + refresh + votes;
    },
  });
  void loader.load();
  form?.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    if (button.disabled) return;
    button.disabled = true; formStatus.textContent = 'Submitting…';
    const fields = new FormData(form);
    try {
      const input = { commentOn: Number(postId), author: fields.get('author').trim(), authorEmail: fields.get('authorEmail').trim(), content: fields.get('content').trim() };
      if (replyTo) input.parent = Number(replyTo.databaseId);
      const data = await request(endpoint, createMutation, { input });
      if (!data?.createComment?.success) throw new Error('Comment rejected');
      form.reset(); replyTo = null; if (replyStatus) replyStatus.textContent = ''; formStatus.textContent = 'Comment submitted; it may appear after moderation.';
      // 刷新失败仅影响列表状态，不把已成功提交误报为失败。
      void loader.load({ force: true });
    } catch { formStatus.textContent = 'Comment submission failed. Please try again.'; }
    finally { button.disabled = false; }
  });
}
