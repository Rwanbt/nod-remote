import { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { IntegrationCard } from './integration-card';
import { RefreshCw, Settings, Smartphone, Unlink } from './icons';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/date-format';
import { useT } from '../lib/i18n';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Notice } from './ui';

type MobileDevice = { id: string; name: string; createdAt: string; lastSeenAt: string | null };
type MobileAccessState = {
  available: boolean;
  error?: string;
  tunnel?: { status: string; url: string | null; error: string | null };
  pairing?: { id: string; pin: string; expiresAt: number; url: string } | null;
  devices?: MobileDevice[];
  nod?: { reachable: boolean };
};

const localHosts = ['localhost', '127.0.0.1', '::1'];
const pollInterval = 2_000;

export const mobileAccessAvailableHere = () =>
  typeof window !== 'undefined' &&
  localHosts.includes(window.location.hostname) &&
  !('nodNative' in window);

function useMobileAccess(watching: boolean) {
  const [state, setState] = useState<MobileAccessState | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setState(await api<MobileAccessState>('/api/mobile-access/state'));
    } catch (failure) {
      setState({ available: false });
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }, []);
  const run = useCallback(async (method: string, path: string) => {
    setBusy(true);
    setError('');
    try {
      setState(await api<MobileAccessState>(`/api/mobile-access${path}`, { method }));
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), watching ? pollInterval : 15_000);
    return () => window.clearInterval(timer);
  }, [load, watching]);
  return { state, error, busy, run, load };
}

function remaining(expiresAt: number, now: number) {
  const seconds = Math.max(0, Math.round((expiresAt - now) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function MobileAccessChannel() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const { state, error, busy, run } = useMobileAccess(open);
  const requested = useRef(false);
  const devices = state?.devices ?? [];
  const tunnelOpen = state?.tunnel?.status === 'open';
  const pairing = state?.pairing && state.pairing.expiresAt > now ? state.pairing : null;

  useEffect(() => {
    if (!open) {
      requested.current = false;
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !tunnelOpen || pairing || busy || requested.current) return;
    requested.current = true;
    void run('POST', '/pairing');
  }, [open, tunnelOpen, pairing, busy, run]);

  const status = !state
    ? null
    : !state.available
      ? 'needs-setup'
      : !tunnelOpen
        ? state.tunnel?.status === 'error'
          ? 'connection-failed'
          : 'connecting'
        : null;
  const statusLabel = {
    'needs-setup': t('Not running'),
    'connection-failed': t('Connection failed'),
    connecting: t('Connecting…'),
  };

  function close() {
    setOpen(false);
    if (pairing) void run('DELETE', '/pairing');
  }

  return (
    <>
      <IntegrationCard
        id="channel-mobile"
        className="channel-option"
        name={t('Mobile access')}
        logo={<Smartphone size={24} aria-hidden="true" />}
        description={t('Use Nod from the Android app, wherever you are.')}
        detail={
          devices.length
            ? t('{count} paired phone(s).', { count: String(devices.length) })
            : undefined
        }
        badge={
          status && (
            <span className="channel-chip" data-status={status}>
              {statusLabel[status as keyof typeof statusLabel]}
            </span>
          )
        }
        actions={
          devices.length ? (
            <div className="channel-account-actions">
              <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
                {t('Pair a phone')}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                title={t('Manage {name}', { name: t('Mobile access') })}
                aria-label={t('Manage {name}', { name: t('Mobile access') })}
                onClick={() => setOpen(true)}
              >
                <Settings size={16} aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="channel-connect"
              data-connect-channel="mobile"
              aria-label={t('Connect {name}', { name: t('Mobile access') })}
              onClick={() => setOpen(true)}
            >
              {t('Connect')}
            </Button>
          )
        }
      />
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!value) close();
        }}
      >
        <DialogContent className="channel-wizard mobile-access-dialog">
          <DialogTitle className="channel-wizard-title">
            <Smartphone size={24} aria-hidden="true" />
            {t('Connect your phone')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'Scan the QR code with the Nod Android app, then enter the 6-digit PIN. The code works for 5 minutes and only once.',
            )}
          </DialogDescription>
          {error && <Notice>{error}</Notice>}
          {state && !state.available ? (
            <Notice>
              {t('Nod Remote is not running. Start it with pnpm remote, then try again.')}
            </Notice>
          ) : !tunnelOpen ? (
            <div className="mobile-access-waiting">
              <p>
                {state?.tunnel?.status === 'error'
                  ? state.tunnel.error || t('The tunnel could not open.')
                  : t('Opening the secure tunnel…')}
              </p>
              {state?.tunnel?.status === 'error' && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void run('POST', '/reconnect')}
                >
                  <RefreshCw size={16} aria-hidden="true" />
                  {t('Retry connection')}
                </Button>
              )}
            </div>
          ) : pairing ? (
            <div className="telegram-setup-link mobile-access-pairing">
              <div className="telegram-setup-qr" data-analytics-private>
                <QRCodeSVG
                  value={pairing.url}
                  size={176}
                  marginSize={4}
                  level="M"
                  title={t('Scan with the Nod app')}
                />
              </div>
              <div>
                <span className="channel-identity-label">{t('PIN code')}</span>
                <strong className="mobile-access-pin" data-analytics-private>
                  {pairing.pin.replace(/(\d{3})(\d{3})/, '$1 $2')}
                </strong>
                <span className="field-hint">
                  {t('Expires in {time}', { time: remaining(pairing.expiresAt, now) })}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => void run('POST', '/pairing')}
                >
                  {t('New code')}
                </Button>
              </div>
            </div>
          ) : (
            <Button disabled={busy} onClick={() => void run('POST', '/pairing')}>
              {t('Generate a pairing code')}
            </Button>
          )}
          {devices.length > 0 && (
            <section className="mobile-access-devices" aria-label={t('Paired phones')}>
              <h3>{t('Paired phones')}</h3>
              {devices.map((device) => (
                <div className="compact-account" key={device.id} data-analytics-private>
                  <span className="app-account-avatar" aria-hidden="true">
                    <Smartphone size={18} />
                  </span>
                  <div className="compact-account-details">
                    <span className="compact-account-name">{device.name}</span>
                    <span className="compact-account-email">
                      {device.lastSeenAt
                        ? t('Last seen {date}', { date: formatDateTime(device.lastSeenAt) })
                        : t('Paired {date}', { date: formatDateTime(device.createdAt) })}
                    </span>
                  </div>
                  <div className="app-account-actions">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="account-disconnect"
                      title={t('Revoke {name}', { name: device.name })}
                      aria-label={t('Revoke {name}', { name: device.name })}
                      disabled={busy}
                      onClick={() =>
                        void run('DELETE', `/devices/${encodeURIComponent(device.id)}`)
                      }
                    >
                      <Unlink size={16} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </section>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
