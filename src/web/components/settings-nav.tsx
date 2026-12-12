import { useEffect, useRef, type MouseEvent } from 'react';
import { settingsSections } from '../lib/settings-sections';
import type { AccountControls } from './account-menu';
import { Gauge, Vault } from './icons';
import { usePageData } from '../hooks/use-page-data';
import { useT } from '../lib/i18n';
import { modelsNeedAttention, type ModelsResponse } from '../../shared/models';

const plain = (event: MouseEvent) =>
  !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0);

const settingsPages = [
  { path: '/usage', label: 'Usage', icon: Gauge },
  { path: '/vault', label: 'Vault', icon: Vault },
] as const;

export function SettingsNav({
  path,
  account,
  onNavigate,
}: {
  path: string;
  account?: AccountControls;
  onNavigate(path: string): void;
}) {
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const container = navRef.current;
    const active = container?.querySelector<HTMLElement>('.settings-nav-item[aria-current="page"]');
    if (!container || !active || container.scrollWidth <= container.clientWidth) return;
    const box = container.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    container.scrollLeft += item.left - box.left - (box.width - item.width) / 2;
  }, [path]);
  const models = usePageData<ModelsResponse>('/api/models').data;
  const modelsAttention = !!models && modelsNeedAttention(models.connections);
  const t = useT();
  return (
    <nav className="settings-nav" aria-label={t('Settings sections')} ref={navRef}>
      <div className="settings-nav-links">
        {account && (
          <ul>
            {settingsSections.map((item) => (
              <li key={item.id}>
                <a
                  href={item.path}
                  className="settings-nav-item"
                  aria-current={path === item.path ? 'page' : undefined}
                  onClick={(event) => {
                    if (!plain(event)) return;
                    event.preventDefault();
                    account.onSettings(item.label, event.currentTarget);
                  }}
                >
                  <item.icon size={16} aria-hidden="true" />
                  <span>{t(item.label)}</span>
                  {item.id === 'models' && modelsAttention && (
                    <span className="settings-nav-attention">
                      <span className="sr-only">{t('Needs attention')}</span>
                    </span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        )}
        <ul className="settings-nav-ruled">
          {settingsPages.map((item) => (
            <li key={item.path}>
              <a
                href={item.path}
                className="settings-nav-item"
                aria-current={path === item.path ? 'page' : undefined}
                onClick={(event) => {
                  if (!plain(event)) return;
                  event.preventDefault();
                  onNavigate(item.path);
                }}
              >
                <item.icon size={16} aria-hidden="true" />
                <span>{t(item.label)}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
