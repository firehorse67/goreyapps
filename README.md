# Gorey Apps

The home page for [goreyapps.com](https://goreyapps.com): a showcase of personal web apps built with Claude Code, each linked to its own subdomain.

It's plain HTML and CSS with system fonts: no build step, no scripts and no outside requests.

| File | Purpose |
|---|---|
| `index.html`, `about.html`, `contact.html`, `404.html` | The pages |
| `styles.css` | Shared styles, modelled on www.gorey.com.au (green `#00361f`) |
| `img/` | App screenshots, 960×600 WebP |
| `_headers` | Security headers and image caching on Cloudflare |
| `wrangler.jsonc`, `.assetsignore` | Cloudflare settings; the ignore file keeps non-site files off the site |

## Preview locally

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open http://127.0.0.1:8000. Extensionless links such as `/about` only work on Cloudflare (or with `npx wrangler dev`).

## Adding an app

Copy one `<li>` in the `apps` list in `index.html`, change the link, title and text, and add a 960×600 screenshot to `img/`.
