import { create, OpenTunnelStorage } from '@opentunnel/client';

export function createTunnel({ stateDir, port, route = 'nod' }) {
  let client;
  let connection;
  let current = { status: 'idle', url: null, error: null };

  const describe = (status) => {
    if (status.state === 'connected')
      return { status: 'open', url: connection?.urls[route] || current.url, error: null };
    if (status.state === 'stopped')
      return { status: 'error', url: null, error: status.lastError || 'Le tunnel est arrêté.' };
    if (status.state === 'reconnecting')
      return { status: 'starting', url: current.url, error: 'Reconnexion au relais…' };
    return { status: 'starting', url: current.url, error: null };
  };

  const connect = async (onChange) => {
    if (client) await close();
    current = { status: 'starting', url: null, error: null };
    onChange(current);
    client = create({
      store: OpenTunnelStorage.xdg({ env: { ...process.env, XDG_DATA_HOME: stateDir } }),
    });
    try {
      connection = await client.tunnel.connect({
        profile: 'nod',
        routes: { [route]: `127.0.0.1:${port}` },
        onEvent: (event) => {
          if (event?.type === 'route-conflict') {
            current = {
              status: 'error',
              url: null,
              error: 'Un autre tunnel utilise déjà cette route. Arrêtez l’autre instance.',
            };
            onChange(current);
          }
        },
      });
      let opened = connection.urls[route] || null;
      const status = connection.status();
      current = {
        status: opened ? 'open' : 'starting',
        url: opened,
        error: status.lastError || null,
      };
      onChange(current);
      connection.closed.then(() => {
        if (current.status === 'disabled') return;
        const settled = connection?.status();
        current = {
          status: 'error',
          url: null,
          error: settled?.lastError || 'Le tunnel s’est interrompu.',
        };
        onChange(current);
      });
      return current;
    } catch (error) {
      current = {
        status: 'error',
        url: null,
        error: error?.message ? `Tunnel indisponible : ${error.message}` : 'Tunnel indisponible.',
      };
      onChange(current);
      await client?.dispose().catch(() => {});
      client = undefined;
      return current;
    }
  };

  const close = async () => {
    current = { status: 'disabled', url: null, error: null };
    await connection?.close().catch(() => {});
    await client?.dispose().catch(() => {});
    connection = undefined;
    client = undefined;
  };

  return { connect, close, status: () => current, describe };
}
