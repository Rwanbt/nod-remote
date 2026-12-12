import { useState } from 'react';
import { RotateCcw } from './icons';
import {
  AlertDialog,
  AlertDialogTrigger,
  Button,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Notice,
} from './ui';
import { Tooltip } from './tooltip';
import { errorMessage } from '../lib/api';
import { useT } from '../lib/i18n';

export function ResetChat({ onReset }: { onReset(): Promise<unknown> }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function reset() {
    setBusy(true);
    setError('');
    try {
      await onReset();
      setOpen(false);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AlertDialog open={open} onOpenChange={(value) => !busy && setOpen(value)}>
      <Tooltip content={t('Reset chat')}>
        <AlertDialogTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('Reset chat')}
              onClick={() => setError('')}
            />
          }
        >
          <RotateCcw size={16} />
        </AlertDialogTrigger>
      </Tooltip>
      <DialogContent className="delete-plan-dialog">
        <DialogTitle>{t('Reset chat?')}</DialogTitle>
        <DialogDescription>
          {t('Starts an empty chat and forgets every memory note and learned skill.')}
          <span>
            {t(
              'Running work stops. Past tasks, files, connected accounts, schedules and settings stay. Dev mode only.',
            )}
          </span>
        </DialogDescription>
        {error && <Notice kind="error">{error}</Notice>}
        <div className="delete-plan-actions">
          <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
            {t('Cancel')}
          </Button>
          <Button variant="destructive" disabled={busy} onClick={() => void reset()}>
            {busy ? t('Resetting…') : t('Reset chat')}
          </Button>
        </div>
      </DialogContent>
    </AlertDialog>
  );
}
