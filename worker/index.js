// Gorey Apps Worker. Everything is served as static files except POST /api/contact, which
// validates a contact form submission and emails it via Resend. Adapted from goreymedia.com's
// /api/contact.
//
// Secrets (set in Cloudflare, never in this public repo):
//   RESEND_API_KEY  Resend API key
//   CONTACT_TO      the address that receives messages

const URL_PATTERN = /https?:\/\/[^\s]+/i;
const EMAIL_PATTERN = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

// goreyhistory.com is the verified Resend domain, so mail is sent from there with the display
// name branded.
const FROM = 'Gorey Apps <noreply@goreyhistory.com>';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Secrets pasted into the dashboard can carry quotes, spaces or line breaks. Accept one or more
// addresses separated by commas, with any of those stripped.
export function recipients(value) {
  return String(value ?? '')
    .split(',')
    .map((v) => v.trim().replace(/^["'<]+|["'>]+$/g, '').trim())
    .filter((v) => EMAIL_PATTERN.test(v));
}

function spamCheck(name, message) {
  if (message.length < 10) return 'Message too short.';
  if (message.length > 8000) return 'Message too long.';
  if ((message.match(new RegExp(URL_PATTERN, 'gi')) ?? []).length > 2) {
    return 'Too many links in message.';
  }
  if (URL_PATTERN.test(name)) return 'Invalid name.';
  return null;
}

const json = (body, status) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export async function handleContact(request, env, fetchImpl = fetch) {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
  }

  // Only accept submissions from this site's own pages.
  const origin = request.headers.get('Origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return json({ error: 'Invalid request.' }, 403);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request.' }, 400);
  }

  const name = String(body?.name ?? '').trim();
  const email = String(body?.email ?? '').trim();
  const message = String(body?.message ?? '').trim();
  const website = String(body?.website ?? '').trim();

  // Report success so bots can't tell the honeypot caught them and adapt.
  if (website !== '') {
    console.warn('Contact spam blocked (honeypot)');
    return json({ ok: true }, 200);
  }

  if (!name || !email || !message) return json({ error: 'Please fill in all fields.' }, 400);
  if (name.length > 200) return json({ error: 'Name is too long.' }, 400);
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return json({ error: 'Please enter a valid email address.' }, 400);
  }

  const spamReason = spamCheck(name, message);
  if (spamReason) {
    console.warn('Contact spam blocked (heuristics):', spamReason);
    return json({ error: spamReason }, 400);
  }

  const to = recipients(env.CONTACT_TO);
  const apiKey = String(env.RESEND_API_KEY ?? '').trim().replace(/^["']|["']$/g, '');
  if (!apiKey || to.length === 0) {
    console.error('RESEND_API_KEY or a valid CONTACT_TO not set: contact submission not delivered');
    return json({ error: 'The contact form is not configured yet.' }, 500);
  }

  try {
    const r = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM,
        to,
        reply_to: email,
        subject: `Contact via goreyapps.com — ${name.replace(/[\r\n]+/g, ' ')}`,
        html: `
          <p style="font-family:sans-serif">
            A contact form submission has been received on Gorey Apps.
          </p>
          <table style="font-family:sans-serif;border-collapse:collapse;margin:1rem 0">
            <tr><td style="padding:4px 12px 4px 0;font-weight:bold;color:#555">Name</td>
                <td style="padding:4px 0">${esc(name)}</td></tr>
            <tr><td style="padding:4px 12px 4px 0;font-weight:bold;color:#555">Email</td>
                <td style="padding:4px 0"><a href="mailto:${esc(email)}">${esc(email)}</a></td></tr>
            <tr><td style="padding:4px 12px 4px 0;font-weight:bold;color:#555;vertical-align:top">Message</td>
                <td style="padding:4px 0;white-space:pre-wrap">${esc(message)}</td></tr>
          </table>
        `,
      }),
    });

    if (!r.ok) {
      console.error('Resend error:', r.status, await r.text());
      return json({ error: 'Email send failed.' }, 502);
    }
    return json({ ok: true }, 200);
  } catch (e) {
    console.error('Contact error:', e);
    return json({ error: 'Email send failed.' }, 502);
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/contact') return handleContact(request, env);
    // Anything else under /api/ that reaches the Worker: not found.
    if (pathname.startsWith('/api/')) return json({ error: 'Not found.' }, 404);
    return env.ASSETS.fetch(request);
  },
};
