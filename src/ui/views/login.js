(function () {
  const form = document.getElementById('form');
  const submit = document.getElementById('submit');
  const err = document.getElementById('err');
  let token = '';
  fetch('/api/auth/csrf').then(r => r.json()).then(d => { token = d.token; }).catch(() => {});
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    err.classList.remove('show');
    submit.disabled = true;
    submit.textContent = 'Signing in...';
    try {
      const r = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
        body: JSON.stringify({
          username: document.getElementById('username').value,
          password: document.getElementById('password').value,
        }),
      });
      if (r.ok) {
        window.location.href = '/';
        return;
      }
      const retryAfter = r.headers.get('Retry-After');
      let msg = 'Sign-in failed';
      try {
        const j = await r.json();
        msg = j.error || msg;
      } catch (_) {}
      if (r.status === 429 && retryAfter) {
        msg = 'Too many attempts. Try again in ' + retryAfter + 's.';
      }
      err.textContent = msg;
      err.classList.add('show');
      // Refresh CSRF if server rotated it on the 4xx response.
      try {
        const j = await fetch('/api/auth/csrf').then(x => x.json());
        token = j.token;
      } catch (_) {}
    } catch (e) {
      err.textContent = 'Network error: ' + e.message;
      err.classList.add('show');
    } finally {
      submit.disabled = false;
      submit.textContent = 'Sign in';
    }
  });
})();
