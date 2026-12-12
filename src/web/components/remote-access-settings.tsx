import { useId } from 'react';
import { ExternalLink } from './icons';
import { Button } from './ui';
import { useT } from '../lib/i18n';
import { openMobileAccessPanel } from '../lib/desktop';

const panelUrl = 'http://127.0.0.1:4311/_nod/panel';
const localHosts = ['localhost', '127.0.0.1', '::1'];

export function MobileAccessSettings({ headingId }: { headingId?: string }) {
  const t = useT();
  const fallbackId = useId();
  const id = headingId ?? `${fallbackId}-mobile`;
  const local = typeof window !== 'undefined' && localHosts.includes(window.location.hostname);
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
        <div className="account-preference-row">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void openMobileAccessPanel(panelUrl)}
          >
            {t('Open mobile access panel')}
            <ExternalLink size={16} aria-hidden="true" />
          </Button>
        </div>
        {!local && (
          <p className="field-hint">
            {t(
              'This page is not open on the computer. Open the panel on the computer itself, then scan the QR code from the PC screen.',
            )}
          </p>
        )}
      </section>
    </section>
  );
}
