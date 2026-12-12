import type { FastifyInstance } from 'fastify';

const remotePort = () => Number(process.env.NOD_REMOTE_PORT) || 4311;

export function registerMobileAccessRoutes(app: FastifyInstance) {
  app.get('/api/mobile-access', async () => {
    const base = `http://127.0.0.1:${remotePort()}`;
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
}
