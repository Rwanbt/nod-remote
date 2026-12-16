import type { FastifyInstance, FastifyReply } from 'fastify';

const remotePort = () => Number(process.env.NOD_REMOTE_PORT) || 4311;
const panelBase = () => `http://127.0.0.1:${remotePort()}`;

async function forward(reply: FastifyReply, method: string, path: string) {
  try {
    const response = await fetch(`${panelBase()}/_nod/panel${path}`, {
      method,
      headers: { 'x-nod-panel': '1' },
      signal: AbortSignal.timeout(method === 'GET' ? 2_000 : 20_000),
    });
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    reply.header('cache-control', 'no-store');
    return reply.code(response.status).send({ available: true, ...body });
  } catch (error) {
    reply.header('cache-control', 'no-store');
    return reply.send({
      available: false,
      error: error instanceof Error ? `Nod Remote unreachable: ${error.name}` : undefined,
    });
  }
}

export function registerMobileAccessRoutes(app: FastifyInstance) {
  app.get('/api/mobile-access', async () => {
    const base = panelBase();
    try {
      const response = await fetch(`${base}/_nod/panel/state`, {
        headers: { 'x-nod-panel': '1' },
        signal: AbortSignal.timeout(800),
      });
      return { available: response.ok, panel: `${base}/_nod/panel` };
    } catch {
      return { available: false, panel: `${base}/_nod/panel` };
    }
  });
  app.get('/api/mobile-access/state', (_request, reply) => forward(reply, 'GET', '/state'));
  app.post('/api/mobile-access/pairing', (_request, reply) => forward(reply, 'POST', '/pairing'));
  app.delete('/api/mobile-access/pairing', (_request, reply) =>
    forward(reply, 'DELETE', '/pairing'),
  );
  app.post('/api/mobile-access/reconnect', (_request, reply) =>
    forward(reply, 'POST', '/tunnel/reconnect'),
  );
  app.delete<{ Params: { id: string } }>('/api/mobile-access/devices/:id', (request, reply) =>
    forward(reply, 'DELETE', `/devices/${encodeURIComponent(request.params.id)}`),
  );
}
