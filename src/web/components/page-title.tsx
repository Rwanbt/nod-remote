import { sidebarItems } from '../lib/navigation';
import { useT } from '../lib/i18n';

const subtitles: Record<string, string> = {
  '/tasks': 'Every schedule in one place.',
};

export function PageHeader({ path }: { path: string }) {
  const t = useT();
  const item = sidebarItems.find((entry) => entry.path === path && entry.path !== '/');
  if (!item) return null;
  return (
    <header className="chat-header page-header">
      <div className="chat-header-copy">
        <h1>{t(item.label)}</h1>
        {subtitles[path] && <p>{t(subtitles[path])}</p>}
      </div>
    </header>
  );
}
