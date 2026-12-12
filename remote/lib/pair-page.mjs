export function pairPage({ target }) {
  const redirect = target ? escapeAttribute(target) : '/';
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#fafafa" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#111111" media="(prefers-color-scheme: dark)">
<meta name="robots" content="noindex, nofollow">
<title>Appairer cet appareil · Nod</title>
<style>
:root{color-scheme:light dark;--bg:#fafafa;--card:#ffffff;--ink:#111111;--muted:#6b6b6b;--line:#e6e6e6;--accent:#ff91ac;--accent-ink:#111111;--danger:#c0363a}
@media (prefers-color-scheme:dark){:root{--bg:#111111;--card:#1a1a1a;--ink:#f5f5f5;--muted:#a3a3a3;--line:#2a2a2a;--danger:#ff7b7f}}
*{box-sizing:border-box}
html,body{margin:0;min-height:100%;background:var(--bg);color:var(--ink);font:16px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
body{display:flex;align-items:center;justify-content:center;padding:24px 18px calc(24px + env(safe-area-inset-bottom))}
main{width:100%;max-width:380px;background:var(--card);border:1px solid var(--line);border-radius:20px;padding:26px 22px 22px;box-shadow:0 1px 2px rgb(0 0 0/.04)}
.brand{display:flex;align-items:center;gap:10px;margin-bottom:18px;font-weight:650;letter-spacing:-.01em}
.mark{width:30px;height:30px;flex:none}
h1{font-size:20px;line-height:1.25;margin:0 0 6px;letter-spacing:-.02em}
p.sub{margin:0 0 20px;color:var(--muted);font-size:14px}
label{display:block;font-size:13px;font-weight:600;margin:0 0 8px}
input[type=text],input[inputmode=numeric]{width:100%;padding:14px 16px;font:600 24px/1.2 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.28em;text-align:center;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:14px;outline:none}
input:focus{border-color:var(--ink);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 35%,transparent)}
button{width:100%;margin-top:14px;padding:14px 16px;font:600 15px/1 ui-sans-serif,system-ui,sans-serif;color:var(--accent-ink);background:var(--accent);border:0;border-radius:14px;cursor:pointer}
button:disabled{opacity:.45;cursor:default}
.status{margin-top:14px;min-height:20px;font-size:13px;color:var(--danger)}
.status.info{color:var(--muted)}
.hint{margin-top:18px;padding-top:16px;border-top:1px solid var(--line);font-size:12px;color:var(--muted)}
.hint b{color:var(--ink);font-weight:600}
</style>
</head>
<body>
<main>
  <div class="brand"><svg class="mark" viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#111111"/><circle cx="16" cy="17" r="8" stroke="#ffffff" stroke-width="3.2"/><circle cx="23.5" cy="8.5" r="3" fill="#ff91ac"/></svg><span>Nod</span></div>
  <h1>Appairer cet appareil</h1>
  <p class="sub">Saisissez le code à 6 chiffres affiché sur l’ordinateur, dans le panneau Accès mobile.</p>
  <form id="pair" novalidate>
    <label for="pin">Code d’appairage</label>
    <input id="pin" name="pin" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-describedby="status" autofocus>
    <button id="submit" type="submit" disabled>Appairer</button>
    <div class="status info" id="status" role="status" aria-live="polite"></div>
  </form>
  <div class="hint">Le code expire après <b>5 minutes</b> et ne sert qu’une fois. Seul l’ordinateur qui exécute Nod peut en générer un nouveau.</div>
</main>
<script>
const target = ${JSON.stringify(redirect)};
const form = document.getElementById('pair');
const input = document.getElementById('pin');
const submit = document.getElementById('submit');
const status = document.getElementById('status');
const handle = () => location.hash.replace(/^#/, '');
if (!handle()) {
  status.className = 'status';
  status.textContent = 'Ce lien d’appairage est incomplet. Scannez à nouveau le QR code.';
  input.disabled = true;
} else {
  status.className = 'status info';
  status.textContent = 'En attente du code.';
}
const setBusy = (busy) => { submit.disabled = busy || input.value.length !== 6; input.readOnly = busy; };
input.addEventListener('input', () => {
  input.value = input.value.replace(/\\D/g, '').slice(0, 6);
  submit.disabled = input.value.length !== 6;
  if (input.value.length === 6) form.requestSubmit();
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (input.value.length !== 6) return;
  setBusy(true);
  status.className = 'status info';
  status.textContent = 'Vérification…';
  try {
    const response = await fetch('/_nod/pair', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: handle(), pin: input.value })
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok && body.ok) {
      status.className = 'status info';
      status.textContent = 'Appareil appairé. Ouverture de Nod…';
      setTimeout(() => location.replace(target), 250);
      return;
    }
    const messages = {
      expired: 'Ce code a expiré. Générez-en un nouveau sur l’ordinateur.',
      locked: 'Trop de tentatives. Générez un nouveau code sur l’ordinateur.',
      missing: 'Ce lien n’est plus valide. Scannez un nouveau QR code.',
      wrong: body.attemptsLeft === undefined ? 'Code incorrect.' : 'Code incorrect. Essais restants : ' + body.attemptsLeft + '.'
    };
    status.className = 'status';
    status.textContent = messages[body.error] || 'L’appairage a échoué. Réessayez.';
    input.value = '';
    input.readOnly = false;
    submit.disabled = true;
    input.focus();
  } catch {
    status.className = 'status';
    status.textContent = 'Impossible de joindre Nod. Vérifiez la connexion.';
    setBusy(false);
  }
});
</script>
</body>
</html>`;
}

function escapeAttribute(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}
