import { useEffect, useId, useRef, useState } from 'react';
import { Download, Monitor, Moon, RotateCcw, Sun, Upload, X } from 'lucide-react';
import type { UserProgressStore } from '../types/quiz';
import { exportProgressJson, importProgressJson } from '../services/storageService';

type ThemePref = 'system' | 'light' | 'dark';

interface SyncSettingsDialogProps {
  open: boolean;
  onClose: () => void;
  progress: UserProgressStore;
  onProgressChange: (next: UserProgressStore) => void;
  onResetAll: () => void;
}

function readStoredTheme(): ThemePref {
  try {
    const val = localStorage.getItem('color-scheme');
    if (val === 'light' || val === 'dark') return val;
  } catch {
    // Ignore
  }
  return 'system';
}

function applyThemePreference(pref: ThemePref): void {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (pref === 'system') {
    try {
      localStorage.removeItem('color-scheme');
    } catch {
      // Ignore
    }
    if (meta) meta.setAttribute('content', 'light dark');
  } else {
    try {
      localStorage.setItem('color-scheme', pref);
    } catch {
      // Ignore
    }
    if (meta) meta.setAttribute('content', pref);
  }
}

export function SyncSettingsDialog({
  open,
  onClose,
  progress,
  onProgressChange,
  onResetAll,
}: SyncSettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [themePref, setThemePref] = useState<ThemePref>(() => readStoredTheme());
  const [osDark, setOsDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [confirmReset, setConfirmReset] = useState<boolean>(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMqChange = (e: MediaQueryListEvent) => setOsDark(e.matches);
    mq.addEventListener('change', onMqChange);

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        const next = readStoredTheme();
        setThemePref(next);
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) {
          meta.setAttribute('content', next === 'system' ? 'light dark' : next);
        }
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      mq.removeEventListener('change', onMqChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      setStatusMsg('');
      setConfirmReset(false);
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    let handleFallbackClick: ((event: MouseEvent) => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      handleFallbackClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const isDialogContent =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (isDialogContent) return;
        dialog.close();
      };
      dialog.addEventListener('click', handleFallbackClick);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      if (handleFallbackClick) dialog.removeEventListener('click', handleFallbackClick);
    };
  }, [onClose]);

  const handleSelectTheme = (next: ThemePref) => {
    setThemePref(next);
    applyThemePreference(next);
  };

  const handleDownloadBackup = () => {
    const json = exportProgressJson(progress);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ccna2-srwe-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Progress exported! Send this file to sync on mobile or PC.');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importProgressJson(text);
      onProgressChange(imported);
      setStatusMsg('Progress imported successfully!');
    } catch {
      setStatusMsg('Invalid JSON file. Please select a valid CCNA2 backup file.');
    }
    e.target.value = '';
  };

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="settings-shell">
        <header className="settings-header">
          <h1 id={titleId} className="settings-title">
            Appearance &amp; Device Sync
          </h1>
          <form method="dialog">
            <button
              type="submit"
              value="close"
              autoFocus
              className="icon-btn"
              aria-label="Close settings"
            >
              <X size={18} />
            </button>
          </form>
        </header>

        <section className="settings-section">
          <h2 className="settings-subtitle">Color Scheme</h2>
          <p className="settings-desc">
            Follows your device theme automatically or pins Light/Dark mode.
          </p>
          <div className="theme-grid" role="radiogroup" aria-label="Color scheme">
            <button
              type="button"
              role="radio"
              aria-checked={themePref === 'system'}
              className={`theme-choice ${themePref === 'system' ? 'active' : ''}`}
              onClick={() => handleSelectTheme('system')}
            >
              <Monitor size={18} />
              <span>System ({osDark ? 'Currently dark' : 'Currently light'})</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={themePref === 'light'}
              className={`theme-choice ${themePref === 'light' ? 'active' : ''}`}
              onClick={() => handleSelectTheme('light')}
            >
              <Sun size={18} />
              <span>Light</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={themePref === 'dark'}
              className={`theme-choice ${themePref === 'dark' ? 'active' : ''}`}
              onClick={() => handleSelectTheme('dark')}
            >
              <Moon size={18} />
              <span>Dark</span>
            </button>
          </div>
        </section>

        <section className="settings-section">
          <h2 className="settings-subtitle">Cross-Device Progress Backup</h2>
          <p className="settings-desc">
            Since GitHub Pages is 100% serverless, your stats and failed questions are saved locally in your browser. Export/import JSON to move progress between your phone and PC.
          </p>
          <div className="sync-actions">
            <button type="button" className="btn btn-secondary" onClick={handleDownloadBackup}>
              <Download size={16} />
              <span>Export Progress (.json)</span>
            </button>
            <label className="btn btn-secondary file-label">
              <Upload size={16} />
              <span>Import Progress (.json)</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleImportBackup}
                hidden
              />
            </label>
          </div>
          {statusMsg && <p className="settings-feedback">{statusMsg}</p>}
        </section>

        <section className="settings-section danger-zone">
          <h2 className="settings-subtitle">Reset Statistics</h2>
          {!confirmReset ? (
            <button
              type="button"
              className="btn btn-danger-outline"
              onClick={() => setConfirmReset(true)}
            >
              <RotateCcw size={16} />
              <span>Reset All Local Stats &amp; History</span>
            </button>
          ) : (
            <div className="confirm-row">
              <span>Delete all local study stats?</span>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onResetAll();
                  setConfirmReset(false);
                  setStatusMsg('All statistics have been reset.');
                }}
              >
                Confirm Reset
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmReset(false)}
              >
                Cancel
              </button>
            </div>
          )}
        </section>
      </div>
    </dialog>
  );
}
