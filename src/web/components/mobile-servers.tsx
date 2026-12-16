import { useEffect, useState } from 'react';
import { IntegrationCard } from './integration-card';
import { CircleCheck, Monitor, Plus } from './icons';
import { useT } from '../lib/i18n';
import { Button } from './ui';

type NativeServer = { name: string; url: string; current: boolean };
type ServerBridge = {
  servers?: () => string;
  openServer?: (url: string) => void;
  addServer?: () => void;
};

const bridge = () => (window as Window & { nodNative?: ServerBridge }).nodNative;

export const nativeServersAvailable = () =>
  typeof window !== 'undefined' && typeof bridge()?.servers === 'function';

function readServers(): NativeServer[] {
  try {
    const parsed = JSON.parse(bridge()?.servers?.() ?? '[]') as unknown;
    return Array.isArray(parsed) ? (parsed as NativeServer[]) : [];
  } catch {
    return [];
  }
}

export function MobileServers() {
  const t = useT();
  const [servers, setServers] = useState(readServers);
  useEffect(() => {
    const refresh = () => setServers(readServers());
    window.addEventListener('nod:native-servers', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('nod:native-servers', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return (
    <section className="channels-group" aria-labelledby="channels-servers">
      <h2 id="channels-servers">{t('Computers')}</h2>
      <div className="channel-options">
        {servers.map((server) => (
          <IntegrationCard
            key={server.url}
            id={`server-${server.url}`}
            className="channel-option"
            name={server.name}
            logo={<Monitor size={24} aria-hidden="true" />}
            description={new URL(server.url).host}
            badge={
              server.current && (
                <span className="channel-chip mobile-server-current">
                  <CircleCheck size={12} aria-hidden="true" />
                  {t('Connected')}
                </span>
              )
            }
            actions={
              !server.current && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => bridge()?.openServer?.(server.url)}
                >
                  {t('Switch')}
                </Button>
              )
            }
          />
        ))}
      </div>
      <Button variant="ghost" size="sm" onClick={() => bridge()?.addServer?.()}>
        <Plus size={16} aria-hidden="true" />
        {t('Add a computer')}
      </Button>
    </section>
  );
}
