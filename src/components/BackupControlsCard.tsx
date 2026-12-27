import React, { useRef, useState } from 'react';
import { soundService } from '../services/soundService';
import { storageService } from '../services/storageService';
import { IconDownload, IconUpload } from './Icons';

interface BackupControlsCardProps {
  compact?: boolean;
}

export const BackupControlsCard: React.FC<BackupControlsCardProps> = ({ compact = false }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const handleExport = async () => {
    if (busy) return;
    soundService.tap();
    setBusy('export');
    setFeedback(null);
    try {
      const { filename, jsonText, includesServerSignature } = await storageService.exportFullBackup();
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      setFeedback({
        type: 'ok',
        text: includesServerSignature
          ? `Copia firmada descargada (${filename}). Incluye Xoins, cartas, mochila y récords.`
          : `Copia local descargada (${filename}). Conéctate antes para firmar Xoins y cartas.`,
      });
    } catch {
      soundService.error();
      setFeedback({ type: 'error', text: 'No se pudo generar la copia de seguridad.' });
    } finally {
      setBusy(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      soundService.error();
      setFeedback({ type: 'error', text: 'El archivo supera el tamaño máximo de 2 MB.' });
      return;
    }

    setBusy('import');
    setFeedback(null);
    try {
      const text = await file.text();
      const res = await storageService.importFullBackup(text);
      if (!res.ok) {
        soundService.error();
        setFeedback({ type: 'error', text: res.error });
        return;
      }
      soundService.win();
      setFeedback({
        type: 'ok',
        text: `Datos restaurados: ${res.xoins.toLocaleString('es-ES')} Xoin y ${res.unlockedCards}/40 cartas.`,
      });
    } catch {
      soundService.error();
      setFeedback({ type: 'error', text: 'No se pudo leer el archivo seleccionado.' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className={`rounded-[24px] border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)] ${
        compact ? 'p-3.5 space-y-2.5' : 'p-4 sm:p-5 space-y-3.5'
      }`}
    >
      <div className="space-y-1">
        <div className="text-xs font-bold text-[var(--md-on-surface)]">
          Copia de seguridad y traslado
        </div>
        <p className="text-[11px] text-[var(--md-on-surface-variant)] leading-relaxed">
          Tus récords locales se guardan en IndexedDB y tu cartera Xoin, cartas y mochila en el servidor. Exporta o importa tu archivo si cambias de dispositivo o borras datos del navegador.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void handleExport()}
          className="md-transition min-h-[44px] px-3 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:opacity-92 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
        >
          <IconDownload className="w-4 h-4 shrink-0" />
          <span className="truncate">{busy === 'export' ? 'Exportando...' : 'Exportar'}</span>
        </button>

        <button
          type="button"
          disabled={busy !== null}
          onClick={() => {
            soundService.tap();
            fileInputRef.current?.click();
          }}
          className="md-transition min-h-[44px] px-3 rounded-full border border-[var(--md-outline-variant)]/70 bg-[var(--md-surface-container-low)] hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
        >
          <IconUpload className="w-4 h-4 shrink-0" />
          <span className="truncate">{busy === 'import' ? 'Importando...' : 'Importar'}</span>
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
        aria-hidden="true"
      />

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl px-3 py-2 text-[11px] font-semibold leading-snug ${
            feedback.type === 'ok'
              ? 'bg-[var(--md-success-container)] text-[var(--md-on-success-container)] border border-[var(--md-success)]/25'
              : 'bg-[var(--md-error-container)] text-[var(--md-on-error-container)] border border-[var(--md-error)]/25'
          }`}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
};
