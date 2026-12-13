export function panelPage() {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#fafafa" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#111111" media="(prefers-color-scheme: dark)">
<meta name="robots" content="noindex, nofollow">
<title>Accès mobile · Nod</title>
<style>
:root{color-scheme:light dark;--bg:#fafafa;--card:#ffffff;--ink:#111111;--muted:#6b6b6b;--line:#e6e6e6;--accent:#ff91ac;--ok:#14804a;--warn:#a15c00;--danger:#c0363a}
@media (prefers-color-scheme:dark){:root{--bg:#111111;--card:#1a1a1a;--ink:#f5f5f5;--muted:#a3a3a3;--line:#2a2a2a;--ok:#4ade80;--warn:#fbbf24;--danger:#ff7b7f}}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
body{padding:28px 20px 48px}
html.embed,html.embed body{background:transparent}html.embed{overflow:hidden}body.embed{padding:0;background:transparent}
body.embed .card{background:transparent;border:0;border-top:1px solid var(--line);border-radius:0;padding:18px 0}
body.embed .card:first-of-type{border-top:0;padding-top:0}
body.embed .url{background:transparent}
body.embed header{display:none}
body.embed .wrap{max-width:none}
.wrap{max-width:760px;margin:0 auto}
header{display:flex;align-items:center;gap:12px;margin-bottom:22px}
.mark{width:34px;height:34px;flex:none}
header h1{font-size:19px;margin:0;letter-spacing:-.02em}
header p{margin:0;font-size:13px;color:var(--muted)}
.grid{display:grid;gap:16px;grid-template-columns:1fr}
@media (min-width:720px){.grid{grid-template-columns:1.15fr .85fr}}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:20px}
.card h2{font-size:14px;font-weight:650;margin:0 0 14px;display:flex;align-items:center;justify-content:space-between;gap:10px}
.pill{font-size:12px;font-weight:600;padding:4px 10px;border-radius:999px;border:1px solid var(--line);color:var(--muted);display:inline-flex;align-items:center;gap:6px}
.pill .dot{width:7px;height:7px;border-radius:50%;background:var(--muted)}
.pill.open{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 35%,var(--line))}
.pill.open .dot{background:var(--ok)}
.pill.error{color:var(--danger);border-color:color-mix(in srgb,var(--danger) 35%,var(--line))}
.pill.error .dot{background:var(--danger)}
.pill.starting{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 35%,var(--line))}
.pill.starting .dot{background:var(--warn)}
.url{font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;word-break:break-all;color:var(--muted);background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:10px 12px;min-height:38px}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
button{font:600 14px/1 ui-sans-serif,system-ui,sans-serif;padding:11px 15px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer}
button.primary{background:var(--accent);border-color:transparent;color:#111}
button.ghost{background:transparent}
button.danger{color:var(--danger);border-color:color-mix(in srgb,var(--danger) 30%,var(--line));background:transparent}
button:disabled{opacity:.5;cursor:default}
.pairing{display:flex;gap:20px;align-items:center;flex-wrap:wrap}
.qr{background:#fff;border-radius:16px;padding:10px;line-height:0;border:1px solid var(--line)}
.qr svg{width:168px;height:168px;display:block}
.pin{font:700 34px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.22em;margin:0 0 6px}
.countdown{font-size:12px;color:var(--muted)}
.devices{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
.devices li{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border:1px solid var(--line);border-radius:12px}
.devices .name{font-weight:600;font-size:14px}
.devices .meta{font-size:12px;color:var(--muted)}
.empty{color:var(--muted);font-size:14px}
.note{margin-top:16px;font-size:12px;color:var(--muted);line-height:1.6}
.note b{color:var(--ink)}
.error-text{color:var(--danger);font-size:13px;margin-top:10px;word-break:break-word}
.hidden{display:none !important}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <svg class="mark" viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#111111"/><circle cx="16" cy="17" r="8" stroke="#ffffff" stroke-width="3.2"/><circle cx="23.5" cy="8.5" r="3" fill="#ff91ac"/></svg>
    <div><h1>Accès mobile</h1><p>Nod Remote · tunnel OpenTunnel, appairage QR + code PIN</p></div>
  </header>

  <div class="grid">
    <section class="card">
      <h2>Tunnel <span class="pill starting" id="tunnel-pill"><span class="dot"></span><span id="tunnel-label">Démarrage…</span></span></h2>
      <div class="url" id="tunnel-url">—</div>
      <div class="row" style="margin-top:12px">
        <button class="ghost" id="copy">Copier l’adresse</button>
        <button class="ghost" id="reconnect">Reconnecter</button>
      </div>
      <div class="error-text hidden" id="tunnel-error"></div>
      <div class="note">Tunnel sortant chiffré : aucun port n’est ouvert sur votre réseau. Seuls les appareils appairés entrent, un code d’appairage expire en 5 minutes, et quitter Nod ferme le tunnel.</div>
    </section>

    <section class="card">
      <h2>Appairage</h2>
      <div id="pairing-idle">
        <p class="empty" style="margin:0 0 14px">Générez un code, puis scannez le QR avec le téléphone. Le code affiché ici devra y être saisi.</p>
        <button class="primary" id="pair">Générer un code d’appairage</button>
      </div>
      <div id="pairing-active" class="hidden">
        <div class="pairing">
          <div class="qr" id="qr"></div>
          <div>
            <div class="pin" id="pin">000000</div>
            <div class="countdown" id="countdown">Expire dans 5:00</div>
          </div>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="ghost" id="cancel">Annuler</button>
        </div>
      </div>
    </section>

    <section class="card" style="grid-column:1/-1">
      <h2>Appareils appairés <span class="pill" id="device-count">0</span></h2>
      <ul class="devices" id="devices"></ul>
      <p class="empty hidden" id="devices-empty">Aucun appareil. Scannez un QR code d’appairage depuis le téléphone.</p>
      <div class="note">Chaque appareil reçoit un jeton propre, stocké sous forme de condensat. Révoquer un appareil coupe son accès immédiatement.</div>
    </section>
  </div>
</div>
<script>
if(new URLSearchParams(location.search).get('embed')==='1'){document.documentElement.classList.add('embed');document.body.classList.add('embed');const post=()=>parent.postMessage({type:'nod:mobile-panel-height',height:document.body.scrollHeight},'*');new ResizeObserver(post).observe(document.body);addEventListener('load',post);post()}
const $ = (id) => document.getElementById(id);
const call = async (path, options = {}) => {
  const response = await fetch(path, {
    ...options,
    headers: { 'x-nod-panel': '1', 'content-type': 'application/json', ...(options.headers || {}) }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'La requête a échoué.');
  return body;
};
const fmtDate = (value) => value ? new Date(value).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : 'jamais';
let current = null;

const renderTunnel = (tunnel) => {
  const pill = $('tunnel-pill');
  pill.className = 'pill ' + (tunnel.status === 'open' ? 'open' : tunnel.status === 'error' ? 'error' : 'starting');
  $('tunnel-label').textContent = tunnel.status === 'open' ? 'Actif' : tunnel.status === 'error' ? 'Erreur' : tunnel.status === 'disabled' ? 'Arrêté' : 'Démarrage…';
  $('tunnel-url').textContent = tunnel.url || '—';
  $('tunnel-error').classList.toggle('hidden', !tunnel.error);
  $('tunnel-error').textContent = tunnel.error || '';
  $('copy').disabled = !tunnel.url;
  $('reconnect').disabled = tunnel.status === 'open';
};

const renderPairing = (pairing) => {
  $('pairing-idle').classList.toggle('hidden', Boolean(pairing));
  $('pairing-active').classList.toggle('hidden', !pairing);
  if (!pairing) return;
  $('qr').innerHTML = pairing.qrSvg || '';
  $('pin').textContent = pairing.pin;
  const left = Math.max(0, Math.round((pairing.expiresAt - Date.now()) / 1000));
  $('countdown').textContent = 'Expire dans ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
};

const renderDevices = (devices) => {
  const list = $('devices');
  list.innerHTML = '';
  $('device-count').textContent = String(devices.length);
  $('devices-empty').classList.toggle('hidden', devices.length > 0);
  for (const device of devices) {
    const item = document.createElement('li');
    const text = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = device.name;
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = 'Appairé le ' + fmtDate(device.createdAt) + ' · dernière activité ' + fmtDate(device.lastSeenAt);
    text.append(name, meta);
    const remove = document.createElement('button');
    remove.className = 'danger';
    remove.textContent = 'Révoquer';
    remove.addEventListener('click', async () => {
      if (!confirm('Révoquer « ' + device.name + ' » ? Cet appareil devra être appairé à nouveau.')) return;
      remove.disabled = true;
      try { await call('/_nod/panel/devices/' + encodeURIComponent(device.id), { method: 'DELETE' }); await refresh(); }
      catch (error) { alert(error.message); remove.disabled = false; }
    });
    item.append(text, remove);
    list.append(item);
  }
};

const render = (state) => {
  current = state;
  renderTunnel(state.tunnel);
  renderPairing(state.pairing);
  renderDevices(state.devices);
};

const refresh = async () => {
  try { render(await call('/_nod/panel/state')); }
  catch { $('tunnel-label').textContent = 'Hors ligne'; $('tunnel-pill').className = 'pill error'; }
};

$('pair').addEventListener('click', async () => {
  $('pair').disabled = true;
  try { render(await call('/_nod/panel/pairing', { method: 'POST' })); }
  catch (error) { alert(error.message); }
  finally { $('pair').disabled = false; }
});
$('cancel').addEventListener('click', async () => {
  try { render(await call('/_nod/panel/pairing', { method: 'DELETE' })); } catch (error) { alert(error.message); }
});
$('copy').addEventListener('click', async () => {
  if (!current?.tunnel?.url) return;
  try { await navigator.clipboard.writeText(current.tunnel.url); $('copy').textContent = 'Copié'; setTimeout(() => { $('copy').textContent = 'Copier l’adresse'; }, 1500); }
  catch { alert('Copie impossible. Sélectionnez l’adresse à la main.'); }
});
$('reconnect').addEventListener('click', async () => {
  $('reconnect').disabled = true;
  try { await call('/_nod/panel/tunnel/reconnect', { method: 'POST' }); await refresh(); } catch (error) { alert(error.message); }
  finally { $('reconnect').disabled = false; }
});
refresh();
setInterval(() => { if (!document.hidden) refresh(); }, 4000);
setInterval(() => { if (current?.pairing) renderPairing(current.pairing); }, 1000);
</script>
</body>
</html>`;
}
