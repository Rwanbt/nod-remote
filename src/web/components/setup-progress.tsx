import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Progress } from '@base-ui/react/progress';
import { NodGlyph } from './motion';
import { desktopRuntimeAvailable } from '../lib/desktop';
import { useT } from '../lib/i18n';

function useUnchanged(value: number | undefined, milliseconds: number) {
  const [unchanged, setUnchanged] = useState<number>();
  useEffect(() => {
    setUnchanged(undefined);
    if (value === undefined) return;
    const timer = setTimeout(() => setUnchanged(value), milliseconds);
    return () => clearTimeout(timer);
  }, [value, milliseconds]);
  return value !== undefined && unchanged === value;
}

function downloadLine(
  fraction: number,
  secondsLeft: number | undefined,
  waiting: boolean,
  t: (text: string, values?: Record<string, string | number>) => string,
) {
  const percent = `${Math.floor(fraction * 100)}%`;
  if (waiting) return `${percent} · ${t('Waiting for the network…')}`;
  if (fraction >= 1 || secondsLeft === undefined || !Number.isFinite(secondsLeft)) return percent;
  if (secondsLeft < 45) return `${percent} · ${t('Less than a minute left')}`;
  const minutes = Math.round(secondsLeft / 60);
  const hours = Math.floor(minutes / 60);
  const left =
    hours > 0 ? `${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`;
  return `${percent} · ${t('About {time} left', { time: left })}`;
}

export function SetupProgress({
  title,
  description,
  error,
  details,
  progress,
  secondsLeft,
  children,
  footer,
  local = desktopRuntimeAvailable(),
}: {
  title: string;
  description?: string;
  error?: string;
  details?: string;
  progress?: number;
  secondsLeft?: number;
  children?: ReactNode;
  footer?: ReactNode;
  local?: boolean;
}) {
  const panel = useRef<HTMLElement>(null);
  const t = useT();
  const fraction =
    typeof progress === 'number' && Number.isFinite(progress) && !error
      ? Math.max(0, Math.min(1, progress))
      : undefined;
  const waiting = useUnchanged(fraction, 5000) && fraction! < 1;
  const line = fraction === undefined ? undefined : downloadLine(fraction, secondsLeft, waiting, t);

  useEffect(() => {
    panel.current?.focus();
  }, []);

  return (
    <main className="setup-progress" ref={panel} tabIndex={-1} aria-label={title}>
      <div className="setup-progress-content">
        <NodGlyph
          size={112}
          mode={error ? 'still' : 'bounce'}
          progress={fraction}
          waiting={waiting}
          className="setup-progress-mark"
        />
        <div className="setup-progress-message">
          <div
            className="setup-progress-status"
            data-analytics-private
            role={error ? 'alert' : 'status'}
          >
            <h1>{title}</h1>
            {description && <p>{description}</p>}
            {error && <p data-analytics-private>{error}</p>}
          </div>
          {line && <p className="setup-progress-meta">{line}</p>}
        </div>
        {error && details && (
          <details className="setup-progress-details" data-analytics-private>
            <summary>{t('Details')}</summary>
            <pre>{details}</pre>
          </details>
        )}
        {fraction !== undefined && (
          <Progress.Root
            className="setup-progress-download"
            aria-label={t('Download progress')}
            getAriaValueText={line ? () => line : undefined}
            max={1}
            value={fraction}
          />
        )}
        {children && <div className="setup-progress-actions">{children}</div>}
      </div>
      <footer className="setup-progress-footer">
        <p className="setup-progress-note">
          {t(
            'Your workspace, browser and data stay on {place}. Your chosen AI providers process requests; browsing and connected apps contact external services.',
            { place: local ? t('this computer') : t('your server') },
          )}
        </p>
        {footer}
      </footer>
    </main>
  );
}
