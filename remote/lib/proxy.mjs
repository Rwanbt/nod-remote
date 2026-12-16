import http from 'node:http';
import net from 'node:net';
import zlib from 'node:zlib';
import { injectIntoHtml } from './pwa.mjs';

const hopByHop = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

const compressible =
  /^(?:application\/(?:json|javascript|manifest\+json|wasm)|text\/(?!event-stream)|image\/svg\+xml)/i;

function pickEncoding(accept) {
  const value = String(accept || '').toLowerCase();
  if (/\bbr\b(?!;q=0(?:\.0*)?\b)/.test(value)) return 'br';
  if (/\bgzip\b(?!;q=0(?:\.0*)?\b)/.test(value)) return 'gzip';
  return null;
}

function encoder(encoding) {
  return encoding === 'br'
    ? zlib.createBrotliCompress({
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 },
        flush: zlib.constants.BROTLI_OPERATION_FLUSH,
      })
    : zlib.createGzip({ level: 6, flush: zlib.constants.Z_SYNC_FLUSH });
}

export function createProxy({ port, resolveAccessKey, resolvePublicOrigin }) {
  const agent = new http.Agent({ keepAlive: true, maxSockets: 64 });
  const upstreamOrigin = `http://127.0.0.1:${port}`;
  const cookieName = `nod-access-${port}`;

  const withAccessCookie = (cookieHeader, key) => {
    const kept = String(cookieHeader || '')
      .split(';')
      .map((part) => part.trim())
      .filter((part) => part && !part.startsWith(`${cookieName}=`));
    kept.push(`${cookieName}=${key}`);
    return kept.join('; ');
  };

  const headersFor = async (request) => {
    const key = await resolveAccessKey();
    const publicOrigin = resolvePublicOrigin() || '';
    const headers = {};
    for (const [name, value] of Object.entries(request.headers)) {
      if (hopByHop.has(name) || name === 'accept-encoding' || name === 'cookie') continue;
      headers[name] = value;
    }
    headers.host = `127.0.0.1:${port}`;
    if (headers.origin) headers.origin = upstreamOrigin;
    if (headers.referer && publicOrigin)
      headers.referer = headers.referer.replace(publicOrigin, upstreamOrigin);
    headers.cookie = withAccessCookie(request.headers.cookie, key);
    return headers;
  };

  const rewriteLocation = (value) => {
    if (!value) return value;
    const publicOrigin = resolvePublicOrigin() || '';
    if (value.startsWith(upstreamOrigin))
      return `${publicOrigin}${value.slice(upstreamOrigin.length)}`;
    return value;
  };

  const failure = (response, error) => {
    const message = `Nod ne répond pas sur 127.0.0.1:${port}. ${error?.message || ''}`.trim();
    const payload = Buffer.from(
      `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nod injoignable</title><body style="font:16px/1.6 system-ui;padding:32px;max-width:560px;margin:auto;background:#fafafa;color:#111"><h1 style="font-size:20px">Nod n’est pas démarré</h1><p>Le serveur Nod ne répond pas. Lancez <code>pnpm dev</code> dans le dossier Nod, puis rechargez cette page.</p><p style="color:#6b6b6b;font-size:13px">${message.replaceAll('<', '&lt;')}</p></body></html>`,
    );
    response.writeHead(502, {
      'content-type': 'text/html; charset=utf-8',
      'content-length': String(payload.length),
      'cache-control': 'no-store',
    });
    response.end(payload);
  };

  const handle = async (request, response) => {
    let headers;
    try {
      headers = await headersFor(request);
    } catch (error) {
      return failure(response, error);
    }
    const upstream = http.request(
      {
        host: '127.0.0.1',
        port,
        method: request.method,
        path: request.url,
        headers,
        agent,
      },
      (answer) => {
        const outgoing = {};
        for (const [name, value] of Object.entries(answer.headers)) {
          if (name === 'set-cookie' || hopByHop.has(name)) continue;
          if (name === 'location') {
            outgoing.location = rewriteLocation(value);
            continue;
          }
          outgoing[name] = value;
        }
        const type = String(answer.headers['content-type'] || '');
        if (type.startsWith('text/event-stream')) upstream.setTimeout(0);
        const encoding =
          request.method !== 'HEAD' &&
          !answer.headers['content-encoding'] &&
          !answer.headers['content-range'] &&
          answer.statusCode !== 204 &&
          answer.statusCode !== 304 &&
          compressible.test(type)
            ? pickEncoding(request.headers['accept-encoding'])
            : null;
        if (encoding) {
          delete outgoing['content-length'];
          outgoing['content-encoding'] = encoding;
          outgoing.vary = outgoing.vary ? `${outgoing.vary}, Accept-Encoding` : 'Accept-Encoding';
        }
        if (!type.startsWith('text/html') || request.method === 'HEAD') {
          response.writeHead(answer.statusCode || 502, outgoing);
          if (!encoding) {
            answer.pipe(response);
            return;
          }
          const compressor = encoder(encoding);
          compressor.on('error', () => response.destroy());
          answer.pipe(compressor).pipe(response);
          return;
        }
        const chunks = [];
        answer.on('data', (chunk) => chunks.push(chunk));
        answer.on('end', () => {
          const html = injectIntoHtml(Buffer.concat(chunks).toString('utf8'));
          const payload = encoding
            ? encoding === 'br'
              ? zlib.brotliCompressSync(html, {
                  params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 },
                })
              : zlib.gzipSync(html)
            : Buffer.from(html);
          outgoing['content-length'] = String(payload.length);
          response.writeHead(answer.statusCode || 502, outgoing);
          response.end(payload);
        });
        answer.on('error', () => response.destroy());
      },
    );
    upstream.setTimeout(120_000, () => upstream.destroy(new Error('Délai dépassé.')));
    upstream.on('error', (error) => {
      if (response.headersSent) response.destroy();
      else failure(response, error);
    });
    request.pipe(upstream);
    request.on('error', () => upstream.destroy());
  };

  const upgrade = async (request, socket, head) => {
    let headers;
    try {
      headers = await headersFor(request);
    } catch {
      socket.destroy();
      return;
    }
    const upstream = net.connect(port, '127.0.0.1', () => {
      const lines = [`${request.method} ${request.url} HTTP/1.1`];
      for (const [name, value] of Object.entries(headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) for (const item of value) lines.push(`${name}: ${item}`);
        else lines.push(`${name}: ${value}`);
      }
      upstream.write(`${lines.join('\r\n')}\r\n\r\n`);
      if (head?.length) upstream.write(head);
      upstream.pipe(socket);
      socket.pipe(upstream);
    });
    upstream.setKeepAlive(true, 30_000);
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  };

  return { handle, upgrade, close: () => agent.destroy() };
}
