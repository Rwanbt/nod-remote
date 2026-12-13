import { isIP } from 'node:net';
import { resolve, sep } from 'node:path';

export function isLoopbackAddress(address) {
  if (!address) return false;
  const value = address.startsWith('::ffff:') ? address.slice(7) : address;
  return value === '::1' || value === '127.0.0.1' || value.startsWith('127.');
}

export function isLoopbackHost(host) {
  if (!host) return false;
  const name = host.replace(/:\d+$/, '').toLowerCase();
  return name === 'localhost' || name === '127.0.0.1' || name === '[::1]' || name === '::1';
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function parseCookies(header) {
  const cookies = new Map();
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 1) continue;
    cookies.set(part.slice(0, index).trim(), part.slice(index + 1).trim());
  }
  return cookies;
}

export function readBody(request, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Le corps de la requête est trop volumineux.'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });
}

export async function readJson(request) {
  const text = await readBody(request);
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Le corps de la requête n’est pas un JSON valide.');
  }
}

export function sendJson(response, status, body, headers = {}) {
  const payload = Buffer.from(`${JSON.stringify(body)}\n`);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(payload.length),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...headers,
  });
  response.end(payload);
}

export function sendHtml(response, status, html, headers = {}) {
  const payload = Buffer.from(html);
  response.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'content-length': String(payload.length),
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    ...headers,
  });
  response.end(payload);
}

export function redirect(response, location, headers = {}) {
  response.writeHead(303, { location, 'cache-control': 'no-store', ...headers });
  response.end();
}

export function deviceLabel(userAgent) {
  const agent = String(userAgent || '');
  const device = /Android/i.test(agent)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(agent)
      ? 'iOS'
      : /Windows/i.test(agent)
        ? 'Windows'
        : /Macintosh|Mac OS X/i.test(agent)
          ? 'macOS'
          : /Linux/i.test(agent)
            ? 'Linux'
            : 'Appareil';
  const browser = /EdgA?\//i.test(agent)
    ? 'Edge'
    : /OPR\//i.test(agent)
      ? 'Opera'
      : /SamsungBrowser/i.test(agent)
        ? 'Samsung Internet'
        : /Chrome\//i.test(agent)
          ? 'Chrome'
          : /Firefox\//i.test(agent)
            ? 'Firefox'
            : /Safari\//i.test(agent)
              ? 'Safari'
              : 'Navigateur';
  return `${device} · ${browser}`;
}

export function isAddress(value) {
  return value === 'localhost' || isIP(value) !== 0;
}

export function iconFile(root, name) {
  if (typeof name !== 'string' || !name) return undefined;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.png$/.test(name)) return undefined;
  const base = resolve(root);
  const file = resolve(base, name);
  if (!file.startsWith(`${base}${sep}`)) return undefined;
  return file;
}
