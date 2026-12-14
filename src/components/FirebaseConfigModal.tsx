import React, { useState } from 'react';
import { X, Check, RotateCcw } from 'lucide-react';
import {
  clearCustomFirebaseConfig,
  getActiveFirebaseConfig,
  saveCustomFirebaseConfig,
} from '../services/firebaseClient';

interface Props {
  open: boolean;
  onClose: () => void;
}

export const FirebaseConfigModal: React.FC<Props> = ({ open, onClose }) => {
  const active = getActiveFirebaseConfig();
  const [jsonInput, setJsonInput] = useState(() => JSON.stringify(active, null, 2));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  if (!open) return null;

  const handleSave = () => {
    setError(null);
    try {
      const parsed = JSON.parse(jsonInput);
      if (!parsed.apiKey || !parsed.projectId || !parsed.appId) {
        setError('Config JSON must include apiKey, projectId, and appId.');
        return;
      }
      saveCustomFirebaseConfig(parsed);
      setSaved(true);
      setTimeout(() => {
        window.location.reload();
      }, 400);
    } catch {
      setError('Invalid JSON format. Paste the Firebase config object.');
    }
  };

  const handleReset = () => {
    clearCustomFirebaseConfig();
    window.location.reload();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Firebase Config Setup"
    >
      <div className="w-full max-w-lg bento-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F172A]">Firebase Config Setup</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Firebase Config Setup"
            className="min-w-[44px] min-h-[44px] rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center active:scale-95"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Pre-wired via <code className="text-emerald-700 font-semibold">firebase-applet-config.json</code>.
          Override with a custom Firebase Web App config JSON if needed.
        </p>

        <div>
          <label htmlFor="firebase-json-input" className="block text-xs font-semibold text-slate-700 mb-1">
            Firebase Config JSON
          </label>
          <textarea
            id="firebase-json-input"
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            rows={5}
            className="w-full rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs font-mono-num text-slate-800 focus:outline-none focus:border-emerald-500"
          />
        </div>

        {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
        {saved && <p className="text-xs text-emerald-600 font-semibold">Saved! Reloading...</p>}

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-100 active:scale-95"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Default
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 active:scale-95"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-500 active:scale-95"
            >
              <Check className="w-3.5 h-3.5" />
              Save &amp; Apply
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
