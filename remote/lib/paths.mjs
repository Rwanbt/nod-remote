import { resolve } from 'node:path';

export function resolvePaths(env = process.env, cwd = process.cwd()) {
  const dataRoot = resolve(cwd, env.NOD_DATA_ROOT || '.local');
  const remoteRoot = resolve(dataRoot, 'remote');
  return {
    root: cwd,
    dataRoot,
    remoteRoot,
    devices: resolve(remoteRoot, 'devices.json'),
    tunnel: resolve(remoteRoot, 'opentunnel'),
    accessKey: resolve(dataRoot, 'access-key'),
    port: Number(env.PORT || 4310),
    remotePort: Number(env.NOD_REMOTE_PORT || 4311),
  };
}
