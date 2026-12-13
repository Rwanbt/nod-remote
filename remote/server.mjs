import http from 'node:http';
import net from 'node:net';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import QRCode from 'qrcode';
import { resolvePaths } from './lib/paths.mjs';
import { DeviceStore, PairingService } from './lib/store.mjs';
import { createProxy } from './lib/proxy.mjs';
import { createTunnel } from './lib/tunnel.mjs';
import { manifest, serviceWorker } from './lib/pwa.mjs';
import { pairPage } from './lib/pair-page.mjs';
import { panelPage } from './lib/panel-page.mjs';
import {
  deviceLabel,
  isLoopbackAddress,
  isLoopbackHost,
  parseCookies,
  readJson,
  redirect,
  sendHtml,
  sendJson,
} from './lib/util.mjs';

const paths = resolvePaths();
const store = await new DeviceStore(paths.devices).load();
const pairing = new PairingService();
const startedAt = new Date();

let accessKey = '';
let lastKeyRead = 0;
let lastProbe = { at: 0, reachable: false };
const lastDeviceTouch = new Map();
const pairAttempts = new Map();

const tunnel = createTunnel({ stateDir: paths.tunnel, port: paths.remotePort, route: 'nod' });

const proxy = createProxy({
  port: paths.port,
  resolveAccessKey: readAccessKey,
  resolvePublicOrigin: () => tunnel.status().url || '',
});

const secureCookie = (request) => {
  if (request?.headers['x-forwarded-proto'] === 'https') return true;
  return !isLoopbackHost(request?.headers.host);
};

const deviceCookie = (token, request) =>
  [
    `nod-device=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=31536000',
    ...(secureCookie(request) ? ['Secure'] : []),
  ].join('; ');

async function readAccessKey() {
  if (Date.now() - lastKeyRead < 5_000 && accessKey) return accessKey;
  lastKeyRead = Date.now();
  const key = await readFile(paths.accessKey, 'utf8').catch(() => '');
  if (key.trim()) accessKey = key.trim();
  return accessKey;
}

function nodReachable() {
  if (Date.now() - lastProbe.at < 5_000) return Promise.resolve(lastProbe.reachable);
  return new Promise((done) => {
    const socket = net.connect(paths.port, '127.0.0.1');
    const finish = (reachable) => {
      lastProbe = { at: Date.now(), reachable };
      socket.destroy();
      done(reachable);
    };
    socket.setTimeout(600, () => finish(false));
    socket.on('connect', () => finish(true));
    socket.on('error', () => finish(false));
  });
}

function deviceFrom(request) {
  const cookies = parseCookies(request.headers.cookie);
  const device = store.find(cookies.get('nod-device'));
  if (!device) return undefined;
  if ((lastDeviceTouch.get(device.id) || 0) < 60_000) {
    lastDeviceTouch.set(device.id, Date.now());
    store.touch(device);
  }
  return device;
}

const wantsDocument = (request) =>
  request.headers['sec-fetch-dest'] === 'document' ||
  (request.method === 'GET' && String(request.headers.accept || '').includes('text/html'));

function isPanelRequest(request) {
  if (!isLoopbackAddress(request.socket.remoteAddress)) return false;
  if (!isLoopbackHost(request.headers.host)) return false;
  if (!request.headers.origin) return true;
  try {
    return isLoopbackHost(new URL(request.headers.origin).host);
  } catch {
    return false;
  }
}

async function pairingState() {
  const active = pairing.current();
  if (!active) return null;
  const base = tunnel.status().url;
  if (!base) return null;
  const url = `${base}/_nod/pair#${active.id}`;
  const qrSvg = await QRCode.toString(url, {
    type: 'svg',
    margin: 1,
    width: 336,
    errorCorrectionLevel: 'M',
    color: { dark: '#111111', light: '#ffffff' },
  });
  return { id: active.id, pin: active.pin, expiresAt: active.expiresAt, url, qrSvg };
}

async function state() {
  return {
    tunnel: tunnel.status(),
    pairing: await pairingState(),
    devices: store.list(),
    nod: { reachable: await nodReachable() },
    panel: `http://127.0.0.1:${paths.remotePort}/_nod/panel`,
    startedAt: startedAt.toISOString(),
  };
}

function allowPairAttempt(request) {
  const key = request.socket.remoteAddress || 'unknown';
  const entry = pairAttempts.get(key) || { count: 0, resetAt: Date.now() + 10 * 60_000 };
  if (Date.now() > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = Date.now() + 10 * 60_000;
  }
  entry.count += 1;
  pairAttempts.set(key, entry);
  return entry.count <= 30;
}

const pagePolicy =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'";

async function handlePair(request, response) {
  if (request.method === 'GET') {
    if (deviceFrom(request)) return redirect(response, '/');
    return sendHtml(response, 200, pairPage({ target: '/' }), {
      'content-security-policy': pagePolicy,
    });
  }
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'method_not_allowed' });
  if (!allowPairAttempt(request)) return sendJson(response, 429, { error: 'rate_limited' });
  let body;
  try {
    body = await readJson(request);
  } catch (error) {
    return sendJson(response, 400, { error: 'invalid_body', message: error.message });
  }
  const id = typeof body.id === 'string' ? body.id : '';
  const pin = typeof body.pin === 'string' ? body.pin : '';
  const result = pairing.verify(id, pin);
  if (result.status !== 'ok') {
    const status =
      result.status === 'locked' || result.status === 'expired'
        ? 410
        : result.status === 'missing'
          ? 404
          : 401;
    return sendJson(response, status, { error: result.status, attemptsLeft: result.attemptsLeft });
  }
  const { device, token } = await store.create(deviceLabel(request.headers['user-agent']));
  return sendJson(
    response,
    200,
    { ok: true, device: { id: device.id, name: device.name } },
    { 'set-cookie': deviceCookie(token, request) },
  );
}

async function handlePanelApi(request, response, path) {
  if (!request.headers['x-nod-panel']) return sendJson(response, 403, { error: 'panel_required' });
  if (path === '/_nod/panel/state' && request.method === 'GET') {
    return sendJson(response, 200, await state());
  }
  if (path === '/_nod/panel/pairing' && request.method === 'POST') {
    if (tunnel.status().status !== 'open')
      return sendJson(response, 503, { error: 'Le tunnel n’est pas encore ouvert.' });
    pairing.clear();
    pairing.create();
    return sendJson(response, 200, await state());
  }
  if (path === '/_nod/panel/pairing' && request.method === 'DELETE') {
    pairing.clear();
    return sendJson(response, 200, await state());
  }
  if (path.startsWith('/_nod/panel/devices/') && request.method === 'DELETE') {
    const removed = await store.revoke(decodeURIComponent(path.split('/').at(-1)));
    return sendJson(response, removed ? 200 : 404, await state());
  }
  if (path === '/_nod/panel/tunnel/reconnect' && request.method === 'POST') {
    await tunnel.connect(() => {});
    return sendJson(response, 200, await state());
  }
  return sendJson(response, 404, { error: 'not_found' });
}

async function handleStatic(request, response, path) {
  if (path === '/_nod/manifest.webmanifest') {
    const payload = Buffer.from(JSON.stringify(manifest));
    response.writeHead(200, {
      'content-type': 'application/manifest+json',
      'content-length': String(payload.length),
      'cache-control': 'public, max-age=3600',
    });
    response.end(payload);
    return true;
  }
  if (path === '/_nod/sw.js') {
    const payload = Buffer.from(serviceWorker);
    response.writeHead(200, {
      'content-type': 'text/javascript; charset=utf-8',
      'content-length': String(payload.length),
      'cache-control': 'no-cache',
      'service-worker-allowed': '/',
    });
    response.end(payload);
    return true;
  }
  if (path.startsWith('/_nod/icons/')) {
    const name = path.slice('/_nod/icons/'.length);
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.png$/.test(name)) return false;
    const root = resolve(paths.root, 'remote', 'assets');
    const file = resolve(root, name);
    if (!file.startsWith(`${root}${sep}`)) return false;
    const payload = await readFile(file).catch(() => undefined);
    if (!payload) return false;
    response.writeHead(200, {
      'content-type': 'image/png',
      'content-length': String(payload.length),
      'cache-control': 'public, max-age=86400',
    });
    response.end(payload);
    return true;
  }
  return false;
}

async function handle(request, response) {
  const path = new URL(request.url, 'http://localhost').pathname;

  if (path === '/_nod/pair') return handlePair(request, response);

  if (path === '/_nod/panel') {
    if (!isPanelRequest(request)) return sendJson(response, 404, { error: 'not_found' });
    return sendHtml(response, 200, panelPage(), {
      'content-security-policy': `${pagePolicy}; frame-ancestors http://127.0.0.1:${paths.port} http://localhost:${paths.port}`,
    });
  }

  if (path.startsWith('/_nod/panel/')) {
    if (!isPanelRequest(request)) return sendJson(response, 404, { error: 'not_found' });
    return handlePanelApi(request, response, path);
  }

  if (path.startsWith('/_nod/')) {
    if (await handleStatic(request, response, path)) return;
    return sendJson(response, 404, { error: 'not_found' });
  }

  if (!deviceFrom(request)) {
    if (path.startsWith('/api/') || !wantsDocument(request)) {
      return sendJson(response, 401, { error: 'Appairez cet appareil avec le QR code de Nod.' });
    }
    return redirect(response, '/_nod/pair');
  }

  const key = await readAccessKey();
  if (!key) {
    return sendJson(response, 503, {
      error: 'Nod ne s’est pas encore initialisé. Lancez pnpm dev.',
    });
  }
  return proxy.handle(request, response);
}

const server = http.createServer((request, response) => {
  handle(request, response).catch((error) => {
    if (response.headersSent) {
      response.destroy();
      return;
    }
    sendJson(response, 500, { error: error?.message || 'Erreur interne.' });
  });
});

server.on('upgrade', (request, socket, head) => {
  if (!deviceFrom(request)) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  proxy.upgrade(request, socket, head);
});

server.listen(paths.remotePort, '127.0.0.1', async () => {
  console.log(`Nod Remote — panneau : http://127.0.0.1:${paths.remotePort}/_nod/panel`);
  const status = await tunnel.connect(() => {});
  if (status.status === 'open') console.log(`Nod Remote — tunnel : ${status.url}`);
  else console.error(`Nod Remote — tunnel indisponible : ${status.error || 'raison inconnue'}`);
});

async function shutdown() {
  await tunnel.close().catch(() => {});
  proxy.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1_500).unref();
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
