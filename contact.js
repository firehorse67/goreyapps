// Contact form: sends the message to /api/contact and shows the result. Adapted from
// goreymedia.com's contact form.
const GENERIC_ERROR = 'Something went wrong sending your message. Please try again later.';

const form = document.getElementById('contact-form');
const successEl = document.getElementById('contact-form-success');
const errorEl = document.getElementById('contact-form-error');
const submitButton = document.getElementById('contact-form-submit');

function showError(message) {
  errorEl.textContent = message;
  errorEl.hidden = false;
}

if (form) {
  form.hidden = false;
  document.getElementById('contact-noscript')?.remove();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.hidden = true;
    submitButton.disabled = true;
    submitButton.textContent = 'Sending…';

    const data = new FormData(form);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: data.get('name'),
          email: data.get('email'),
          message: data.get('message'),
          website: data.get('website'),
        }),
      });

      if (res.ok) {
        form.hidden = true;
        successEl.hidden = false;
        successEl.focus();
        return;
      }

      const body = await res.json().catch(() => ({}));
      showError(res.status === 400 && body?.error ? body.error : GENERIC_ERROR);
    } catch {
      showError(GENERIC_ERROR);
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Send message';
    }
  });
}
