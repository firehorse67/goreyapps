# Gorey Apps

The home page for [goreyapps.com](https://goreyapps.com): a showcase of personal web apps built with Claude Code, each linked to its own subdomain.

It's plain HTML and CSS with system fonts, with no framework. One small script keeps the search files up to date (see [Search and AI files](#search-and-ai-files)). The only scripts are the contact form's and Google Tag Manager (`GTM-T686C64L`, set up in `gtag-init.js`; `_headers` allows Google's tag and analytics addresses). The only server code is the contact form's handler.

| File | Purpose |
|---|---|
| `index.html`, `about.html`, `contact.html`, `404.html` | The pages |
| `contact.js` | Sends the contact form to `/api/contact` |
| `worker/index.js` | The contact form handler: validates, filters spam and emails the message via Resend |
| `scripts/generate-discovery.mjs` | Writes `sitemap.xml`, `llms.txt` and the structured data in each page |
| `robots.txt` | Lets crawlers in and points them to the sitemap |
| `styles.css` | Shared styles, modelled on www.gorey.com.au (green `#00361f`) |
| `img/` | App screenshots, 960×600 WebP, and `social-preview.png`, the 1200×630 image shown when a page is shared |
| `_headers` | Security headers and image caching on Cloudflare |
| `wrangler.jsonc`, `.assetsignore` | Cloudflare settings; the ignore file keeps non-site files off the site |

## Contact form

Adapted from goreymedia.com's form: name, email and message, a hidden honeypot field, and spam checks (length, links). The Worker runs only for `/api/*` (`run_worker_first`), so every other request stays a free static-asset request. Messages are sent from `noreply@goreyhistory.com`, the verified Resend domain, with the reply-to set to the sender.

It needs two secrets on the `goreyapps` Worker in Cloudflare (**Settings**, then **Variables and Secrets**, type **Secret**). Keep them out of this public repository:

- `RESEND_API_KEY`: the Resend API key
- `CONTACT_TO`: the address that receives messages

To test locally with `npx wrangler dev`, put the same two values in `.dev.vars`, which git ignores.

## Preview locally

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open http://127.0.0.1:8000. Extensionless links such as `/about` only work on Cloudflare (or with `npx wrangler dev`).

## Adding an app

Copy one `<li>` in the `apps` list in `index.html`, change the link, title and text, and add a 960×600 screenshot to `img/`.

## Search and AI files

`sitemap.xml`, `llms.txt` and the structured data in each page are written by a script that reads the app list and the pages, so don't edit them by hand. `npx wrangler deploy` runs it automatically. To update the committed copies, run:

```bash
node scripts/generate-discovery.mjs
```

A new app or blog post is picked up from the HTML. Pages need a canonical link, a description, an `<h1>` and an empty `<script type="application/ld+json" id="structured-data"></script>` in the head. Blog posts also need an `og:image` and a `<time datetime="…">`. The simplest way to start a page is to copy an existing one.
