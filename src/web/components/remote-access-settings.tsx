import { useEffect, useId, useState } from 'react';
import { useT } from '../lib/i18n';
import { usePageData } from '../hooks/use-page-data';

const localHosts = ['localhost', '127.0.0.1', '::1'];

export function MobileAccessSettings({ headingId }: { headingId?: string }) {
  const t = useT();
  const fallbackId = useId();
  const id = headingId ?? `${fallbackId}-mobile`;
  const local = typeof window !== 'undefined' && localHosts.includes(window.location.hostname);
  const { data } = usePageData<{ available: boolean; panel: string }>('/api/mobile-access');
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    if (!data?.panel) return;
    const origin = new URL(data.panel).origin;
    const receive = (event: MessageEvent) => {
      if (event.origin !== origin) return;
      const message = event.data as { type?: string; height?: number } | undefined;
      if (message?.type !== 'nod:mobile-panel-height' || typeof message.height !== 'number') return;
      setHeight(Math.max(320, Math.min(4000, Math.round(message.height))));
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [data?.panel]);
  return (
    <section className="settings-category" aria-labelledby={id}>
      <h2 id={id} tabIndex={-1}>
        {t('Mobile access')}
      </h2>
      <section className="account-region">
        <p className="field-hint">
          {t(
            'Nod Remote opens a public HTTPS tunnel to this computer. Pair your phone by scanning the QR code, then enter the 6-digit PIN shown on the computer. No account or sign-in is needed.',
          )}
        </p>
        {!local ? (
          <p className="field-hint">
            {t(
              'This page is not open on the computer. Open the panel on the computer itself, then scan the QR code from the PC screen.',
            )}
          </p>
        ) : data?.available ? (
          <iframe
            className="mobile-panel-frame"
            src={`${data.panel}?embed=1`}
            title={t('Mobile access')}
            style={height ? { height } : undefined}
          />
        ) : (
          <p className="field-hint">{t('Nod Remote is not running. Start it to pair a phone.')}</p>
        )}
      </section>
    </section>
  );
}
