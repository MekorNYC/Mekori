# Forums

An old-Reddit-style forum with a modern finish: communities, link and text posts, up/down votes, hot/new/top sorting, threaded comments, user pages and search. Plain HTML/CSS/JS, no build step.

Shares its Supabase database with the original clone (old-test). Settings live in `config.js`; database setup is in `schema.sql` and `fix-permissions.sql`.

- `index.html` – page shell
- `style.css` – the look (light and dark mode)
- `app.js` – pages and routing
- `store.js` – data (Supabase, or browser-only demo mode if config is blank)
