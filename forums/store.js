// Data layer. Two interchangeable stores with the same methods:
//   LocalStore  - demo mode, saves to this browser only
//   SupaStore   - real mode, shared database via Supabase
(function () {
  const cfg = window.SITE_CONFIG || {};

  function hot(score, createdAt) {
    const order = Math.log10(Math.max(Math.abs(score), 1));
    const sign = score > 0 ? 1 : score < 0 ? -1 : 0;
    const secs = new Date(createdAt).getTime() / 1000 - 1134028003;
    return sign * order + secs / 45000;
  }
  function sortPosts(posts, sort) {
    if (sort === 'new') return posts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    if (sort === 'top') return posts.sort((a, b) => b.score - a.score);
    return posts.sort((a, b) => hot(b.score, b.created_at) - hot(a.score, a.created_at));
  }
  const validName = s => /^[A-Za-z0-9_]{3,21}$/.test(s);

  /* ---------------- LOCAL (demo) ---------------- */
  const KEY = 'forums-data-v1';
  const ago = h => new Date(Date.now() - h * 3600e3).toISOString();

  function seed() {
    const subs = [
      ['askanything', 'Ask Anything', 'Ask a question, get answers from strangers.'],
      ['pics', 'Pics', 'Pictures and images.'],
      ['science', 'Science', 'News and discussion about science.'],
      ['programming', 'Programming', 'Computer programming links and talk.'],
      ['todayilearned', 'Today I Learned', 'Interesting facts you just found out.'],
      ['nyc', 'New York City', 'All things NYC.']
    ].map(([name, title, description]) => ({ name, title, description, created_at: ago(900) }));
    const P = (id, sub, author, title, h, score, extra = {}) =>
      ({ id, sub, author, title, url: '', body: '', created_at: ago(h), score, ...extra });
    const posts = [
      P(1, 'askanything', 'curious_carl', "What's a skill that took you way too long to learn?", 3, 412, { body: 'For me it was cooking rice without burning the bottom. Took me until I was 30.' }),
      P(2, 'todayilearned', 'factfinder', 'TIL octopuses have three hearts and blue blood', 6, 1893, { url: 'https://en.wikipedia.org/wiki/Octopus' }),
      P(3, 'programming', 'tabs_not_spaces', 'You probably don\'t need a framework for your next small website', 9, 655, { url: 'https://developer.mozilla.org/en-US/docs/Web/HTML' }),
      P(4, 'science', 'labcoat_lou', 'Why does ice float? A quick explainer on hydrogen bonds', 14, 231, { body: 'Water molecules form a hexagonal lattice when frozen, which takes up **more** space than liquid water. Less dense = floats.' }),
      P(5, 'nyc', 'uptown_ana', 'Best bagel north of 155th St? Go.', 2, 88, { body: 'Settle this once and for all.' }),
      P(6, 'pics', 'shutterbug', 'Sunset over the Hudson from Fort Tryon Park', 20, 3021, { url: 'https://en.wikipedia.org/wiki/Fort_Tryon_Park' }),
      P(7, 'askanything', 'night_owl', 'Teachers of the site: what is the funniest excuse a student has given you?', 30, 977, { body: '' })
    ];
    const C = (id, post_id, parent_id, author, body, h, score) => ({ id, post_id, parent_id, author, body, created_at: ago(h), score });
    const comments = [
      C(1, 1, null, 'grumpy_gus', 'Parallel parking. I just avoided it for a decade.', 2.5, 120),
      C(2, 1, 1, 'curious_carl', 'Honestly respect the commitment.', 2.2, 45),
      C(3, 1, null, 'labcoat_lou', 'Saying "I don\'t know" in meetings.', 2, 88),
      C(4, 2, null, 'oceanfan', 'And they taste with their arms!', 5, 301),
      C(5, 2, 4, 'factfinder', 'Suckers, technically. Still wild.', 4.5, 97),
      C(6, 7, null, 'mr_rivera', '"My dog logged into my account and submitted the wrong homework."', 28, 640),
      C(7, 7, 6, 'night_owl', 'The dog has a login now?', 27, 210),
      C(8, 5, null, 'grumpy_gus', 'There is only one answer and you all know it.', 1, 12)
    ];
    return { subs, posts, comments, users: [], votes: {}, session: null, nextId: 100 };
  }

  const LocalStore = {
    mode: 'local',
    async init() {
      try { this.d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { this.d = null; }
      if (!this.d) { this.d = seed(); this.save(); }
    },
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch (e) {} },
    id() { return this.d.nextId++; },
    user() { return this.d.session ? { id: this.d.session, username: this.d.session } : null; },
    async signUp({ username, password }) {
      if (!validName(username)) throw new Error('Username must be 3-21 letters, numbers or _');
      if (!password || password.length < 4) throw new Error('Password must be at least 4 characters');
      if (this.d.users.some(u => u.username.toLowerCase() === username.toLowerCase())) throw new Error('That username is taken');
      this.d.users.push({ username, password });
      this.d.session = username; this.save();
    },
    async signIn({ username, password }) {
      const u = this.d.users.find(u => u.username.toLowerCase() === (username || '').toLowerCase());
      if (!u || u.password !== password) throw new Error('Wrong username or password');
      this.d.session = u.username; this.save();
    },
    async signOut() { this.d.session = null; this.save(); },
    myVote(kind, id) { const u = this.d.session; return u ? (this.d.votes[`${u}:${kind}:${id}`] || 0) : 0; },
    decoratePost(p) {
      return { ...p, comments: this.d.comments.filter(c => c.post_id === p.id).length, myVote: this.myVote('post', p.id) };
    },
    async listSubs() { return [...this.d.subs].sort((a, b) => a.name.localeCompare(b.name)); },
    async getSub(name) { return this.d.subs.find(s => s.name.toLowerCase() === name.toLowerCase()) || null; },
    async createSub({ name, title, description }) {
      if (!this.user()) throw new Error('Log in first');
      if (!validName(name)) throw new Error('Name must be 3-21 letters, numbers or _');
      if (await this.getSub(name)) throw new Error('That community already exists');
      this.d.subs.push({ name, title: title || name, description: description || '', created_at: new Date().toISOString() });
      this.save();
    },
    async listPosts({ sub, sort, author, q } = {}) {
      let ps = this.d.posts;
      if (sub) ps = ps.filter(p => p.sub.toLowerCase() === sub.toLowerCase());
      if (author) ps = ps.filter(p => p.author.toLowerCase() === author.toLowerCase());
      if (q) ps = ps.filter(p => (p.title + ' ' + p.body).toLowerCase().includes(q.toLowerCase()));
      return sortPosts(ps.map(p => this.decoratePost(p)), sort);
    },
    async getPost(id) { const p = this.d.posts.find(p => p.id === Number(id)); return p ? this.decoratePost(p) : null; },
    async createPost({ sub, title, url, body }) {
      const u = this.user(); if (!u) throw new Error('Log in first');
      const p = { id: this.id(), sub, author: u.username, title, url: url || '', body: body || '', created_at: new Date().toISOString(), score: 1 };
      this.d.posts.push(p); this.d.votes[`${u.username}:post:${p.id}`] = 1; this.save();
      return p.id;
    },
    async deletePost(id) {
      const u = this.user();
      this.d.posts = this.d.posts.filter(p => !(p.id === id && p.author === u.username));
      this.d.comments = this.d.comments.filter(c => c.post_id !== id || this.d.posts.some(p => p.id === id));
      this.save();
    },
    async listComments(postId) {
      return this.d.comments.filter(c => c.post_id === Number(postId)).map(c => ({ ...c, myVote: this.myVote('comment', c.id) }));
    },
    async listUserComments(author) {
      return this.d.comments.filter(c => c.author.toLowerCase() === author.toLowerCase())
        .map(c => ({ ...c, myVote: this.myVote('comment', c.id) }))
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    },
    async createComment({ post_id, parent_id, body }) {
      const u = this.user(); if (!u) throw new Error('Log in first');
      const c = { id: this.id(), post_id: Number(post_id), parent_id: parent_id || null, author: u.username, body, created_at: new Date().toISOString(), score: 1 };
      this.d.comments.push(c); this.d.votes[`${u.username}:comment:${c.id}`] = 1; this.save();
    },
    async deleteComment(id) {
      const u = this.user();
      const c = this.d.comments.find(c => c.id === id && c.author === u.username);
      if (c) { c.body = '[deleted]'; c.author = '[deleted]'; this.save(); }
    },
    async vote(kind, id, value) {
      const u = this.user(); if (!u) throw new Error('Log in to vote');
      const k = `${u.username}:${kind}:${id}`, old = this.d.votes[k] || 0;
      const list = kind === 'post' ? this.d.posts : this.d.comments;
      const t = list.find(x => x.id === id); if (!t) return;
      t.score += value - old;
      if (value) this.d.votes[k] = value; else delete this.d.votes[k];
      this.save();
    }
  };

  /* ---------------- SUPABASE (real) ---------------- */
  const SupaStore = {
    mode: 'supabase',
    async init() {
      this.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      const { data, error } = await this.sb.auth.getSession();
      if (error) throw error;
      await this.loadProfile(data.session);
      // setTimeout avoids a known Supabase deadlock when calling the database inside this callback
      this.sb.auth.onAuthStateChange((_e, session) => { setTimeout(() => this.loadProfile(session), 0); });
    },
    async loadProfile(session) {
      if (!session) { this.me = null; return; }
      const { data } = await this.sb.from('profiles').select('id, username').eq('id', session.user.id).maybeSingle();
      this.me = data || { id: session.user.id, username: session.user.user_metadata?.username || 'user' };
    },
    user() { return this.me || null; },
    chk({ data, error }) { if (error) throw new Error(error.message); return data; },
    async signUp({ username, email, password }) {
      if (!validName(username)) throw new Error('Username must be 3-21 letters, numbers or _');
      const { data: taken } = await this.sb.from('profiles').select('id').ilike('username', username).maybeSingle();
      if (taken) throw new Error('That username is taken');
      const data = this.chk(await this.sb.auth.signUp({ email, password, options: { data: { username } } }));
      if (!data.session) throw new Error('Check your email to confirm your account, then log in.');
      await this.loadProfile(data.session);
    },
    async signIn({ email, password }) {
      const data = this.chk(await this.sb.auth.signInWithPassword({ email, password }));
      await this.loadProfile(data.session);
    },
    async signOut() { await this.sb.auth.signOut(); this.me = null; },
    async myVotes(kind, ids) {
      if (!this.me || !ids.length) return {};
      const rows = this.chk(await this.sb.from('votes').select('target_id, value').eq('user_id', this.me.id).eq('kind', kind).in('target_id', ids));
      return Object.fromEntries(rows.map(r => [r.target_id, r.value]));
    },
    async withVotes(kind, rows) {
      const mv = await this.myVotes(kind, rows.map(r => r.id));
      return rows.map(r => ({ ...r, myVote: mv[r.id] || 0 }));
    },
    async listSubs() { return this.chk(await this.sb.from('subreddits').select('*').order('name')); },
    async getSub(name) { return this.chk(await this.sb.from('subreddits').select('*').ilike('name', name).maybeSingle()); },
    async createSub({ name, title, description }) {
      if (!this.me) throw new Error('Log in first');
      if (!validName(name)) throw new Error('Name must be 3-21 letters, numbers or _');
      if (await this.getSub(name)) throw new Error('That community already exists');
      this.chk(await this.sb.from('subreddits').insert({ name, title: title || name, description: description || '' }));
    },
    async listPosts({ sub, sort, author, q } = {}) {
      let query = this.sb.from('posts').select('*').limit(100);
      if (sub) query = query.ilike('sub', sub);
      if (author) query = query.ilike('author', author);
      if (q) query = query.ilike('title', `%${q}%`);
      query = sort === 'top' ? query.order('score', { ascending: false }) : query.order('created_at', { ascending: false });
      return sortPosts(await this.withVotes('post', this.chk(await query)), sort);
    },
    async getPost(id) {
      const p = this.chk(await this.sb.from('posts').select('*').eq('id', id).maybeSingle());
      return p ? (await this.withVotes('post', [p]))[0] : null;
    },
    async createPost({ sub, title, url, body }) {
      if (!this.me) throw new Error('Log in first');
      const p = this.chk(await this.sb.from('posts').insert({ sub, title, url: url || '', body: body || '' }).select('id').single());
      await this.vote('post', p.id, 1);
      return p.id;
    },
    async deletePost(id) { this.chk(await this.sb.from('posts').delete().eq('id', id)); },
    async listComments(postId) {
      return this.withVotes('comment', this.chk(await this.sb.from('comments').select('*').eq('post_id', postId).order('created_at')));
    },
    async listUserComments(author) {
      return this.withVotes('comment', this.chk(await this.sb.from('comments').select('*').ilike('author', author).order('created_at', { ascending: false }).limit(100)));
    },
    async createComment({ post_id, parent_id, body }) {
      if (!this.me) throw new Error('Log in first');
      const c = this.chk(await this.sb.from('comments').insert({ post_id: Number(post_id), parent_id: parent_id || null, body }).select('id').single());
      await this.vote('comment', c.id, 1);
    },
    async deleteComment(id) { this.chk(await this.sb.from('comments').update({ body: '[deleted]' }).eq('id', id)); },
    async vote(kind, id, value) {
      if (!this.me) throw new Error('Log in to vote');
      if (value) this.chk(await this.sb.from('votes').upsert({ user_id: this.me.id, kind, target_id: id, value }));
      else this.chk(await this.sb.from('votes').delete().eq('user_id', this.me.id).eq('kind', kind).eq('target_id', id));
    }
  };

  const useSupa = cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase;
  window.Store = useSupa ? SupaStore : LocalStore;
})();
