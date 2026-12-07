(function () {
  const cfg = window.SITE_CONFIG || {};
  const S = window.Store;
  const $ = s => document.querySelector(s);
  const SITE = cfg.siteName || 'Forums';

  /* ---------- helpers ---------- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';
  function md(text) {
    const blocks = esc(text).split(/\n{2,}/).map(b => {
      let h = b
        .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener nofollow">$1</a>')
        .replace(/(^|[\s(])(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener nofollow">$2</a>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\n/g, '<br>');
      if (h.startsWith('&gt;')) return `<blockquote>${h.replace(/^&gt;\s?/, '')}</blockquote>`;
      return `<p>${h}</p>`;
    });
    return blocks.join('');
  }
  function ago(iso) {
    const s = Math.max(1, (Date.now() - new Date(iso)) / 1000);
    const units = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute'], [1, 'second']];
    for (const [n, w] of units) if (s >= n) { const v = Math.floor(s / n); return `${v} ${w}${v > 1 ? 's' : ''} ago`; }
  }
  const domainOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const isImage = u => /\.(jpe?g|png|gif|webp)(\?.*)?$/i.test(u || '');
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  function parseHash() {
    const raw = location.hash.replace(/^#/, '') || '/';
    const [path, qs] = raw.split('?');
    return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(qs || '') };
  }
  const go = h => { location.hash = h; };
  function flash(msg) { alert(msg); }

  /* ---------- chrome: sub bar, header, sidebar ---------- */
  let subsCache = [];
  async function renderChrome(ctx) {
    subsCache = await S.listSubs();
    document.title = ctx.title ? `${ctx.title} : ${SITE}` : `${SITE}: ${cfg.tagline || ''}`;
    $('#logo-text').textContent = SITE;
    $('#sr-bar').innerHTML =
      `<a href="#/subreddits" class="more">more &raquo;</a>` +
      `<a href="#/">front</a><span class="sep">-</span><a href="#/all">all</a><span class="sep"> | </span>` +
      subsCache.slice(0, 30).map(s => `<a href="#/r/${esc(s.name)}">${esc(s.name)}</a>`).join('<span class="sep">-</span>');

    $('#page-name').innerHTML = ctx.pageName ? `<a href="${ctx.pageHref || '#'}">${esc(ctx.pageName)}</a>` : '';

    const tabs = ctx.tabs || [];
    $('#tabs').innerHTML = tabs.map(t => `<li class="${t.on ? 'selected' : ''}"><a href="${t.href}">${t.label}</a></li>`).join('');

    const u = S.user();
    $('#header-bottom-right').innerHTML = u
      ? `<span class="user"><a href="#/user/${esc(u.username)}">${esc(u.username)}</a></span><span class="sep">|</span><a href="#" id="logout">logout</a>`
      : `want to join? <a href="#/login">log in or sign up</a> in seconds.`;
    const lo = $('#logout');
    if (lo) lo.onclick = async e => { e.preventDefault(); await S.signOut(); route(); };

    if (S.mode === 'local') {
      const b = $('#demo-banner'); b.hidden = false;
      b.textContent = 'Demo mode: posts, accounts and votes are saved only in this browser. Connect Supabase in config.js to make it shared (see README).';
    }

    // sidebar
    const sub = ctx.sub;
    const submitQs = sub ? `?sr=${encodeURIComponent(sub.name)}` : '';
    let side = `
      <div class="side-box search-box"><form id="search-form"><input name="q" placeholder="search" value="${esc(ctx.q || '')}"></form></div>
      <div class="side-box">
        <a class="big-btn" href="#/submit${submitQs}${submitQs ? '&' : '?'}kind=link">Submit a new link</a>
        <a class="big-btn" href="#/submit${submitQs}${submitQs ? '&' : '?'}kind=text">Submit a new text post</a>
      </div>`;
    if (sub) {
      side += `<div class="side-box titlebox"><h2><a href="#/r/${esc(sub.name)}">f/${esc(sub.name)}</a></h2>
        <div class="subs">${esc(sub.title || '')}</div><div>${md(sub.description || '')}</div>
        <div class="subs mt">a community since ${new Date(sub.created_at).toLocaleDateString()}</div></div>`;
    } else {
      side += `<div class="side-box titlebox"><h2>${esc(SITE)}</h2><div>${esc(cfg.tagline || '')}</div>
        <div class="mt"><a href="#/subreddits/create">+ create your own community</a></div></div>`;
    }
    if (!u) side += loginBox();
    $('#side').innerHTML = side;
    $('#search-form').onsubmit = e => { e.preventDefault(); const q = e.target.q.value.trim(); if (q) go(`#/search?q=${encodeURIComponent(q)}`); };
    wireLogin($('#side'));
  }

  function loginBox() {
    const supa = S.mode === 'supabase';
    return `<div class="side-box login-form">
      <h3>log in</h3>
      <form data-auth="in">
        ${supa ? '<input name="email" type="email" placeholder="email" required>' : '<input name="username" placeholder="username" required>'}
        <input name="password" type="password" placeholder="password" required>
        <button type="submit">login</button> <span class="err"></span>
      </form>
      <h3 class="mt">create account</h3>
      <form data-auth="up">
        <input name="username" placeholder="choose a username" required>
        ${supa ? '<input name="email" type="email" placeholder="email" required>' : ''}
        <input name="password" type="password" placeholder="password" required>
        <button type="submit">sign up</button> <span class="err"></span>
      </form></div>`;
  }
  function wireLogin(root) {
    root.querySelectorAll('form[data-auth]').forEach(f => {
      f.onsubmit = async e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f));
        v.username = (v.username || '').trim();
        try {
          if (f.dataset.auth === 'in') await S.signIn(v); else await S.signUp(v);
          const back = sessionStorage.getItem('afterLogin');
          sessionStorage.removeItem('afterLogin');
          if (back && back !== location.hash) go(back); else route();
        } catch (err) { f.querySelector('.err').textContent = err.message; }
      };
    });
  }
  function requireLogin() {
    if (S.user()) return true;
    sessionStorage.setItem('afterLogin', location.hash);
    go('#/login');
    return false;
  }

  /* ---------- voting ---------- */
  function voteCol(kind, item, showScore = true) {
    const base = item.score - (item.myVote || 0);
    const cls = item.myVote > 0 ? 'likes' : item.myVote < 0 ? 'dislikes' : '';
    return `<div class="midcol" data-kind="${kind}" data-id="${item.id}" data-base="${base}" data-vote="${item.myVote || 0}">
      <button class="arrow up ${item.myVote > 0 ? 'on' : ''}" title="upvote" aria-label="upvote"></button>
      ${showScore ? `<div class="score ${cls}">${item.score}</div>` : ''}
      <button class="arrow down ${item.myVote < 0 ? 'on' : ''}" title="downvote" aria-label="downvote"></button>
    </div>`;
  }
  document.addEventListener('click', async e => {
    const a = e.target.closest('.arrow'); if (!a) return;
    const col = a.closest('.midcol');
    if (!S.user()) { requireLogin(); return; }
    const cur = Number(col.dataset.vote), dir = a.classList.contains('up') ? 1 : -1;
    const next = cur === dir ? 0 : dir;
    const apply = v => {
      col.dataset.vote = v;
      col.querySelector('.up').classList.toggle('on', v > 0);
      col.querySelector('.down').classList.toggle('on', v < 0);
      const sc = col.querySelector('.score') || col.closest('.comment')?.querySelector(':scope > .entry .points');
      if (sc) {
        const n = Number(col.dataset.base) + v;
        sc.textContent = sc.classList.contains('points') ? plural(n, 'point') : n;
        sc.classList.toggle('likes', v > 0); sc.classList.toggle('dislikes', v < 0);
      }
    };
    apply(next);
    try { await S.vote(col.dataset.kind, Number(col.dataset.id), next); }
    catch (err) { apply(cur); flash(err.message); }
  });

  /* ---------- post list ---------- */
  function postThing(p, rank, opts = {}) {
    const url = safeUrl(p.url);
    const permalink = `#/r/${encodeURIComponent(p.sub)}/comments/${p.id}`;
    const href = url || permalink;
    const ext = url ? ' target="_blank" rel="noopener nofollow"' : '';
    const thumb = url && isImage(url)
      ? `<a class="thumb" href="${esc(url)}"${ext}><img src="${esc(url)}" alt="" loading="lazy" onerror="this.parentNode.className='thumb link';this.replaceWith('↗')"></a>`
      : url ? `<a class="thumb link" href="${esc(url)}"${ext}>↗</a>` : `<a class="thumb self" href="${permalink}">≡</a>`;
    const dom = url ? `<span class="domain">(<a href="${esc(url)}"${ext}>${esc(domainOf(url))}</a>)</span>` : `<span class="domain">(self.${esc(p.sub)})</span>`;
    const me = S.user();
    const mine = me && me.username === p.author;
    return `<div class="thing" data-post="${p.id}">
      ${rank ? `<span class="rank">${rank}</span>` : ''}
      ${voteCol('post', p)}
      ${thumb}
      <div class="entry">
        <a class="title" href="${esc(href)}"${ext}>${esc(p.title)}</a> ${dom}
        <div class="tagline">submitted ${ago(p.created_at)} by <a class="author" href="#/user/${esc(p.author)}">${esc(p.author)}</a>
          to <a href="#/r/${esc(p.sub)}">f/${esc(p.sub)}</a></div>
        ${opts.full && p.body ? `<div class="selftext">${md(p.body)}</div>` : ''}
        ${opts.full && url && isImage(url) ? `<div style="margin:6px 0"><img src="${esc(url)}" alt="" style="max-width:100%;max-height:500px"></div>` : ''}
        <ul class="buttons">
          <li><a href="${permalink}">${plural(p.comments || 0, 'comment')}</a></li>
          <li><button data-share="${permalink}">share</button></li>
          ${mine ? `<li><button data-delpost="${p.id}">delete</button></li>` : ''}
        </ul>
      </div></div>`;
  }
  document.addEventListener('click', async e => {
    const sh = e.target.closest('[data-share]');
    if (sh) {
      const link = location.href.split('#')[0] + sh.dataset.share;
      try { await navigator.clipboard.writeText(link); sh.textContent = 'copied!'; } catch (_) { prompt('Copy this link:', link); }
      return;
    }
    const dp = e.target.closest('[data-delpost]');
    if (dp && confirm('Delete this post?')) {
      try { await S.deletePost(Number(dp.dataset.delpost)); go('#/'); route(); } catch (err) { flash(err.message); }
    }
  });

  const PAGE = 25;
  function listHtml(posts, page, baseHref) {
    if (!posts.length) return `<div class="empty">there doesn't seem to be anything here</div>`;
    const slice = posts.slice(page * PAGE, page * PAGE + PAGE);
    let h = slice.map((p, i) => postThing(p, page * PAGE + i + 1)).join('');
    const nav = [];
    const sep = baseHref.includes('?') ? '&' : '?';
    if (page > 0) nav.push(`<a href="${baseHref}${sep}page=${page - 1}">&lsaquo; prev</a>`);
    if ((page + 1) * PAGE < posts.length) nav.push(`<a href="${baseHref}${sep}page=${page + 1}">next &rsaquo;</a>`);
    if (nav.length) h += `<div class="nav-buttons">view more: ${nav.join(' <span class="sep">|</span> ')}</div>`;
    return h;
  }
  const sortTabs = (prefix, sort) => ['hot', 'new', 'top'].map(s => ({ label: s, href: `${prefix}/${s}`, on: s === sort }));

  async function viewListing(sub, sort, query) {
    sort = ['hot', 'new', 'top'].includes(sort) ? sort : 'hot';
    const page = Number(query.get('page') || 0);
    let subObj = null;
    if (sub) {
      subObj = await S.getSub(sub);
      if (!subObj) {
        await renderChrome({ pageName: 'not found' });
        $('#content').innerHTML = `<div class="empty">f/${esc(sub)} doesn't exist yet. <a href="#/subreddits/create?name=${encodeURIComponent(sub)}">Create it?</a></div>`;
        return;
      }
    }
    const prefix = sub ? `#/r/${encodeURIComponent(subObj.name)}` : '#';
    await renderChrome({ sub: subObj, title: sub ? subObj.title : null, pageName: sub ? subObj.name : null, pageHref: prefix + '/', tabs: sortTabs(prefix, sort) });
    const posts = await S.listPosts({ sub: subObj?.name, sort });
    $('#content').innerHTML = listHtml(posts, page, `${prefix}/${sort}`);
  }

  async function viewSearch(query) {
    const q = query.get('q') || '';
    await renderChrome({ pageName: 'search', q, title: `search: ${q}` });
    const posts = await S.listPosts({ q, sort: 'top' });
    $('#content').innerHTML = `<div class="results-for">results for "<b>${esc(q)}</b>"</div>` + listHtml(posts, Number(query.get('page') || 0), `#/search?q=${encodeURIComponent(q)}`);
  }

  /* ---------- comments page ---------- */
  function commentTree(list, post) {
    const kids = {};
    list.forEach(c => (kids[c.parent_id || 0] ||= []).push(c));
    Object.values(kids).forEach(arr => arr.sort((a, b) => b.score - a.score || new Date(a.created_at) - new Date(b.created_at)));
    const me = S.user();
    const one = c => {
      const isOp = c.author === post.author;
      const mine = me && me.username === c.author && c.author !== '[deleted]';
      return `<div class="comment" data-cid="${c.id}">
        ${voteCol('comment', c, false)}
        <div class="entry">
          <div class="ctag"><span class="expand">[–]</span>
            <a class="author ${isOp ? 'op' : ''}" href="#/user/${esc(c.author)}">${esc(c.author)}</a>
            <span class="points">${plural(c.score, 'point')}</span> ${ago(c.created_at)}</div>
          <div class="md">${md(c.body)}</div>
          <ul class="buttons">
            <li><button data-reply="${c.id}">reply</button></li>
            ${mine ? `<li><button data-delc="${c.id}">delete</button></li>` : ''}
          </ul>
          <div class="reply-slot"></div>
          <div class="children">${(kids[c.id] || []).map(one).join('')}</div>
        </div></div>`;
    };
    return (kids[0] || []).map(one).join('');
  }
  function replyForm(parentId) {
    return `<form class="reply-form" data-parent="${parentId || ''}">
      <textarea name="body" placeholder="what are your thoughts?" required></textarea><br>
      <button type="submit">save</button> ${parentId ? '<button type="button" data-cancel>cancel</button>' : ''}
      <span class="err"></span></form>`;
  }

  let currentPost = null;
  async function viewPost(subName, id) {
    const post = await S.getPost(id);
    const subObj = post ? await S.getSub(post.sub) : null;
    await renderChrome({ sub: subObj, title: post?.title, pageName: subObj?.name, pageHref: subObj ? `#/r/${encodeURIComponent(subObj.name)}/` : '#',
      tabs: [{ label: 'comments', href: location.hash, on: true }] });
    if (!post) { $('#content').innerHTML = `<div class="empty">That post doesn't exist (maybe it was deleted).</div>`; return; }
    currentPost = post;
    const comments = await S.listComments(post.id);
    $('#content').innerHTML = postThing({ ...post, comments: comments.length }, null, { full: true }) +
      `<div class="commentarea"><h3>${comments.length ? `all ${plural(comments.length, 'comment')}` : 'no comments (yet)'}</h3>
       ${S.user() ? replyForm(null) : `<div style="margin:8px 0"><a href="#/login" data-needlogin>log in</a> to comment</div>`}
       <div id="comment-list">${commentTree(comments, post)}</div></div>`;
  }
  document.addEventListener('click', async e => {
    const ex = e.target.closest('.expand');
    if (ex) { const c = ex.closest('.comment'); c.classList.toggle('collapsed'); ex.textContent = c.classList.contains('collapsed') ? '[+]' : '[–]'; return; }
    if (e.target.closest('[data-needlogin]')) { sessionStorage.setItem('afterLogin', location.hash); return; }
    const r = e.target.closest('[data-reply]');
    if (r) {
      if (!requireLogin()) return;
      const slot = r.closest('.entry').querySelector('.reply-slot');
      slot.innerHTML = slot.innerHTML ? '' : replyForm(r.dataset.reply);
      slot.querySelector('textarea')?.focus();
      return;
    }
    if (e.target.closest('[data-cancel]')) { e.target.closest('.reply-slot').innerHTML = ''; return; }
    const d = e.target.closest('[data-delc]');
    if (d && confirm('Delete this comment?')) { await S.deleteComment(Number(d.dataset.delc)); route(); }
  });
  document.addEventListener('submit', async e => {
    const f = e.target.closest('.reply-form'); if (!f) return;
    e.preventDefault();
    const body = f.body.value.trim(); if (!body) return;
    f.querySelector('button[type=submit]').disabled = true;
    try { await S.createComment({ post_id: currentPost.id, parent_id: f.dataset.parent ? Number(f.dataset.parent) : null, body }); route(); }
    catch (err) { f.querySelector('.err').textContent = err.message; f.querySelector('button[type=submit]').disabled = false; }
  });

  /* ---------- submit ---------- */
  async function viewSubmit(query) {
    if (!requireLogin()) return;
    await renderChrome({ pageName: 'submit', title: 'submit' });
    let kind = query.get('kind') === 'text' ? 'text' : 'link';
    const sr = query.get('sr') || '';
    const draw = () => {
      $('#content').innerHTML = `<div class="form">
        <div class="form-tabs"><button data-k="link" class="${kind === 'link' ? 'on' : ''}">link</button><button data-k="text" class="${kind === 'text' ? 'on' : ''}">text</button></div>
        <form id="submit-form">
          <div class="field"><label>title</label><input type="text" name="title" maxlength="300" required></div>
          ${kind === 'link'
            ? `<div class="field"><label>url</label><input type="url" name="url" placeholder="https://" required><div class="hint">image links (.jpg .png .gif) show a picture</div></div>`
            : `<div class="field"><label>text <span class="hint">(optional)</span></label><textarea name="body"></textarea><div class="hint">**bold**, *italic*, [link](https://...), &gt; quote</div></div>`}
          <div class="field"><label>choose where to post</label>
            <select name="sub" required><option value="">-- pick a community --</option>
            ${subsCache.map(s => `<option ${s.name.toLowerCase() === sr.toLowerCase() ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
            <div class="hint">don't see one you like? <a href="#/subreddits/create">create a community</a></div></div>
          <div class="err"></div>
          <button class="save" type="submit">submit</button>
        </form></div>`;
      $('#content').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { kind = b.dataset.k; draw(); });
      $('#submit-form').onsubmit = async e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.target));
        if (v.url && !safeUrl(v.url)) { $('.form .err').textContent = 'URL must start with http:// or https://'; return; }
        try { const id = await S.createPost({ sub: v.sub, title: v.title.trim(), url: v.url, body: v.body }); go(`#/r/${encodeURIComponent(v.sub)}/comments/${id}`); }
        catch (err) { $('.form .err').textContent = err.message; }
      };
    };
    draw();
  }

  /* ---------- communities ---------- */
  async function viewSubs() {
    await renderChrome({ pageName: 'communities', title: 'communities' });
    $('#content').innerHTML = `<div style="margin-bottom:10px"><a class="big-btn" style="display:inline-block;padding:4px 12px" href="#/subreddits/create">+ create a community</a></div>
      <div class="sub-list">${subsCache.map(s => `<div class="sub-row"><a class="name" href="#/r/${esc(s.name)}">f/${esc(s.name)}</a>: ${esc(s.title || '')}
      <div class="desc">${esc(s.description || '')}</div></div>`).join('')}</div>`;
  }
  async function viewCreateSub(query) {
    if (!requireLogin()) return;
    await renderChrome({ pageName: 'create community', title: 'create a community' });
    $('#content').innerHTML = `<div class="form"><form id="sub-form">
      <div class="field"><label>name</label><input type="text" name="name" value="${esc(query.get('name') || '')}" required><div class="hint">3-21 characters: letters, numbers, underscore. Can't be changed later.</div></div>
      <div class="field"><label>title</label><input type="text" name="title" maxlength="100"></div>
      <div class="field"><label>description</label><textarea name="description"></textarea></div>
      <div class="err"></div><button class="save" type="submit">create</button></form></div>`;
    $('#sub-form').onsubmit = async e => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(e.target));
      try { await S.createSub({ name: v.name.trim(), title: v.title.trim(), description: v.description.trim() }); go(`#/r/${encodeURIComponent(v.name.trim())}`); }
      catch (err) { $('.form .err').textContent = err.message; }
    };
  }

  /* ---------- user page ---------- */
  async function viewUser(name, tab) {
    tab = tab === 'comments' ? 'comments' : 'submitted';
    const base = `#/user/${encodeURIComponent(name)}`;
    await renderChrome({ pageName: name, pageHref: base, title: `overview for ${name}`,
      tabs: [{ label: 'submitted', href: base + '/submitted', on: tab === 'submitted' }, { label: 'comments', href: base + '/comments', on: tab === 'comments' }] });
    if (tab === 'submitted') {
      const posts = await S.listPosts({ author: name, sort: 'new' });
      $('#content').innerHTML = listHtml(posts, 0, base + '/submitted');
    } else {
      const cs = await S.listUserComments(name);
      $('#content').innerHTML = cs.length ? cs.map(c => `<div style="margin:0 0 12px 10px">
        <div class="tagline"><a href="#/user/${esc(c.author)}" class="author">${esc(c.author)}</a> ${plural(c.score, 'point')} ${ago(c.created_at)}
        &middot; <a href="#/r/x/comments/${c.post_id}">view thread</a></div><div style="font-size:14px">${md(c.body)}</div></div>`).join('')
        : `<div class="empty">no comments yet</div>`;
    }
  }

  async function viewLogin() {
    if (S.user()) { go('#/'); return; }
    await renderChrome({ pageName: 'sign in or create an account', title: 'login' });
    $('#side').innerHTML = '';
    $('#content').innerHTML = `<div style="max-width:320px">${loginBox()}</div>`;
    wireLogin($('#content'));
  }

  /* ---------- router ---------- */
  async function route() {
    const { parts, query } = parseHash();
    window.scrollTo(0, 0);
    try {
      const [a, b, c, d] = parts;
      return await (async () => {
      if (!a || ['hot', 'new', 'top', 'all'].includes(a)) return viewListing(null, a === 'all' ? b : a, query);
      if (a === 'r' && c === 'comments') return viewPost(b, d);
      if (a === 'r') return viewListing(b, c, query);
      if (a === 'submit') return viewSubmit(query);
      if (a === 'subreddits' && b === 'create') return viewCreateSub(query);
      if (a === 'subreddits') return viewSubs();
      if (a === 'user') return viewUser(b, c);
      if (a === 'login') return viewLogin();
      if (a === 'search') return viewSearch(query);
      await renderChrome({ pageName: 'page not found' });
      $('#content').innerHTML = `<div class="empty">page not found. <a href="#/">go home</a></div>`;
      })();
    } catch (err) {
      console.error(err);
      $('#content').innerHTML = `<div class="empty error">Something went wrong: ${esc(err.message)}</div>`;
    }
  }

  $('#footer').innerHTML = `${esc(SITE)} &middot; built with plain HTML, hosted on GitHub Pages`;
  window.addEventListener('hashchange', route);
  const showFatal = err => {
    console.error(err);
    $('#content').innerHTML = `<div class="empty error">Couldn't connect to the database: ${esc(err.message || err)}</div>`;
  };
  Promise.race([S.init(), new Promise((_, rej) => setTimeout(() => rej(new Error('timed out after 15 seconds')), 15000))])
    .then(route, showFatal);
})();
