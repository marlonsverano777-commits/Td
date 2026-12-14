import React, { useState } from 'react';
import {
  Sprout,
  Settings,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  Layers,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import {
  isFirebaseConfigured,
  signInWithEmail,
  signInWithGooglePopup,
  signUpWithEmail,
} from '../services/firebaseClient';
import { FirebaseConfigModal } from './FirebaseConfigModal';

interface Props {
  onGuestLogin: () => void;
  authError: string | null;
  loading: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export const AuthScreen: React.FC<Props> = ({
  onGuestLogin,
  authError,
  loading,
  isFullscreen,
  onToggleFullscreen,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [configOpen, setConfigOpen] = useState(false);

  const configured = isFirebaseConfigured();

  const handleGoogle = async () => {
    setLocalError(null);
    setBusy(true);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!email.trim() || !password.trim()) {
      setLocalError('Enter email and password.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email.trim(), password);
      } else {
        await signUpWithEmail(email.trim(), password, displayName.trim() || 'Warden');
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Authentication error.');
    } finally {
      setBusy(false);
    }
  };

  const errMsg = localError || authError;

  return (
    <div className="w-dvw h-dvh overflow-hidden bg-[#F8F7F2] text-[#0F172A] flex items-center justify-center p-2.5 sm:p-5 relative">
      {/* Soft Sunlit Botanical corner washes */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-emerald-200/45" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-amber-200/40" />

      <div className="relative z-10 w-full max-w-4xl h-full max-h-[370px] sm:max-h-[470px] grid grid-cols-12 gap-2.5 sm:gap-4 items-stretch">
        {/* Left Hero Bento Card */}
        <div className="col-span-5 bento-card rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between bg-gradient-to-br from-white via-emerald-50/50 to-amber-50/40">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                <Sprout className="w-3.5 h-3.5 text-emerald-600" />
                <span>3D GARDEN 1V1</span>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-mono-num font-bold">
                v6
              </span>
            </div>

            <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight leading-tight text-[#0F172A]">
              Verdant Clash: <span className="text-emerald-600">Root &amp; Swarm</span>
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-600 leading-snug">
              Stylized 3D top-down 1v1 arena. Cultivate Dewdrop Farms, deploy 3-layer Plant Defenders, and swarm your rival&apos;s Mother Tree.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-2">
            <div className="rounded-xl bg-white border border-slate-200 p-2 flex items-center gap-2">
              <Layers className="w-4 h-4 text-sky-600 shrink-0" />
              <div className="leading-tight">
                <div className="text-[11px] font-bold">40 3D Units</div>
                <div className="text-[10px] text-slate-500">GND • AIR • SUB</div>
              </div>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 p-2 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              <div className="leading-tight">
                <div className="text-[11px] font-bold">Seed Gacha</div>
                <div className="text-[10px] text-slate-500">Lv.1–5 Upgrades</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sign-In Bento Card */}
        <div className="col-span-7 bento-card rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                Warden Sign-In
              </h2>
              <p className="text-[11px] text-slate-500">
                Cloud save via Firebase or instant local guest duel
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 flex items-center justify-center active:scale-95"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setConfigOpen(true)}
                aria-label="Open Firebase Config Setup"
                className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 active:scale-95"
              >
                <Settings className="w-4 h-4" />
                <span className="hidden sm:inline">Config</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy || !configured}
                onClick={handleGoogle}
                className="min-h-[44px] px-3 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50 active:scale-95 transition-transform"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Google Sign-In</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={onGuestLogin}
                className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 active:scale-95 transition-transform shadow-sm"
              >
                <span>Quick Guest Play</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-1.5 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-600">
                  {mode === 'signin' ? 'Email Login' : 'Create Account'}
                </span>
                <button
                  type="button"
                  onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
                  className="text-[11px] font-bold text-sky-700 hover:underline px-1.5 py-0.5"
                >
                  {mode === 'signin' ? 'Need account? Sign Up' : 'Have account? Sign In'}
                </button>
              </div>

              <div className={`grid ${mode === 'signup' ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5`}>
                {mode === 'signup' && (
                  <input
                    type="text"
                    placeholder="Warden Name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="h-[44px] px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#0F172A] focus:outline-none focus:border-emerald-500"
                  />
                )}
                <input
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-[44px] px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#0F172A] focus:outline-none focus:border-emerald-500"
                />
                <input
                  type="password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-[44px] px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#0F172A] focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={busy || !configured}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-[#0F172A] font-bold text-xs disabled:opacity-50 active:scale-95 transition-transform"
              >
                {loading
                  ? 'Connecting...'
                  : mode === 'signin'
                  ? 'Sign In with Email'
                  : 'Create Cloud Account'}
              </button>
            </form>
          </div>

          {errMsg ? (
            <p className="text-[11px] font-semibold text-rose-600 truncate" title={errMsg}>
              {errMsg}
            </p>
          ) : (
            <div className="text-[10px] text-slate-400 flex items-center justify-between">
              <span>Landscape Mobile &amp; Desktop Ready</span>
              <span className="font-mono-num">1,000 HP • 15 DEF • 5+ SUM</span>
            </div>
          )}
        </div>
      </div>

      <FirebaseConfigModal open={configOpen} onClose={() => setConfigOpen(false)} />
    </div>
  );
};
