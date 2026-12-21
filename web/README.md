# Duvenmar web

Next.js (App Router) site and app. Locales: en, zh, ko, ja (`src/i18n/messages`).

```bash
npm install
npm run dev          # http://localhost:3000, /api proxied to GATEWAY_URL (default http://127.0.0.1:8787)
npm run build
```

Set `NEXT_PUBLIC_SITE_URL` at deploy for canonical URLs, sitemap and OG tags.
