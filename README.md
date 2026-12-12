# Gorey Apps

The home page for [goreyapps.com](https://goreyapps.com): a showcase of personal web apps built with Claude Code, each linked to its own subdomain.

It's plain HTML and CSS with system fonts, with no build step. The only scripts are the contact form's and Google Tag Manager (`GTM-T686C64L`, set up in `gtag-init.js`; `_headers` allows Google's tag and analytics addresses). The only server code is the contact form's handler.

| File | Purpose |
|---|---|
| `index.html`, `about.html`, `contact.html`, `404.html` | The pages |
| `contact.js` | Sends the contact form to `/api/contact` |
| `worker/index.js` | The contact form handler: validates, filters spam and emails the message via Resend |
| `styles.css` | Shared styles, modelled on www.gorey.com.au (green `#00361f`) |
| `img/` | App screenshots, 960×600 WebP |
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
