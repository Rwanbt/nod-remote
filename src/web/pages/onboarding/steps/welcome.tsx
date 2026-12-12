import { useEffect, type CSSProperties } from 'react';
import { DataSharing } from '../../../components/data-sharing';
import { LockKeyhole, MousePointerClick, ShieldCheck, Sparkles } from '../../../components/icons';
import { NodGlyph } from '../../../components/motion';
import { Button } from '../../../components/ui';
import { appPages } from '../../../../shared/app-links';
import { desktopRuntimeAvailable } from '../../../lib/desktop';
import { useT } from '../../../lib/i18n';
import { legalLinks } from '../../../../shared/onboarding';
import type { StepProps } from '..';

function differentiators(local: boolean) {
  return [
    {
      icon: MousePointerClick,
      title: 'Gets tasks done',
      text: 'Nod uses your apps and its own browser to complete tasks.',
      values: undefined,
    },
    {
      icon: Sparkles,
      title: 'Works proactively',
      text: 'Turn on automatic preparation in {path} to get useful work from app changes, within a monthly allowance.',
      values: { path: appPages['/settings/notifications'] },
    },
    {
      icon: LockKeyhole,
      title: local ? 'Runs on your computer' : 'Runs on your server',
      text: 'Nod works in a private workspace. Sign in with your AI provider or use your own key.',
      values: undefined,
    },
    {
      icon: ShieldCheck,
      title: 'Keeps you in control',
      text: 'Nod asks you before taking potentially dangerous actions.',
      values: undefined,
    },
  ];
}

export function Welcome({
  onNext,
  usageShared,
  traces,
  actionLabel = 'Get started',
  local = desktopRuntimeAvailable() ||
    ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname),
  note = true,
}: Omit<StepProps, 'ownerId'> & { actionLabel?: string; local?: boolean; note?: boolean }) {
  const t = useT();
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const surface =
        event.target === document.body || event.target === document.querySelector('.ob-main');
      if (event.key !== 'Enter' || !surface || event.repeat) return;
      onNext();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [onNext]);

  return (
    <section className="ob-step ob-welcome">
      <div className="ob-welcome-content">
        <h1 className="ob-welcome-wordmark" aria-label="Nod">
          <NodGlyph size={48} mode="bounce" className="ob-welcome-mark" />
          <span aria-hidden="true">Nod</span>
        </h1>
        <p className="ob-welcome-copy">{t('An assistant that takes work off your plate.')}</p>
        <ul className="ob-welcome-points">
          {differentiators(local).map(({ icon: Icon, title, text, values }, index) => (
            <li
              key={title}
              className="ob-welcome-point"
              style={{ '--point-delay': `${200 + index * 90}ms` } as CSSProperties}
            >
              <span className="ob-welcome-point-icon" aria-hidden="true">
                <Icon size={18} />
              </span>
              <span>
                <strong>{t(title)}</strong>
                <span>{t(text, values)}</span>
              </span>
            </li>
          ))}
        </ul>
        {usageShared && (
          <p className="ob-welcome-usage">
            {t('Please keep usage data on so the Nod team can see where I get stuck.')}
            <br />
            <DataSharing className="ob-link" usage traces={traces?.enabled} />
          </p>
        )}
        <Button onClick={onNext}>{t(actionLabel)}</Button>
      </div>
      {note && <WelcomeNote />}
    </section>
  );
}

export function WelcomeNote() {
  const t = useT();
  return (
    <p className="ob-welcome-note">
      {t('This is a preview version of Nod, developed by n8n')}
      <br />
      <a className="ob-link" href={legalLinks.terms} target="_blank" rel="noreferrer">
        {t('Terms of Use')}
      </a>
      {' · '}
      <a className="ob-link" href={legalLinks.privacy} target="_blank" rel="noreferrer">
        {t('Privacy policy')}
      </a>
    </p>
  );
}
