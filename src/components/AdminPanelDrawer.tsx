import React, { useState } from 'react';
import {
  ShieldAlert,
  X,
  Coins,
  Sparkles,
  RotateCcw,
  Droplets,
  Heart,
  Skull,
  Zap,
  Bug,
} from 'lucide-react';
import { AdminSettings, VfxIntensity } from '../types/game';

interface Props {
  authorized: boolean;
  adminSettings: AdminSettings;
  onUpdateSettings: (next: Partial<AdminSettings>) => void;
  isInMatch: boolean;
  externalOpen?: boolean;
  onExternalClose?: () => void;
  onGrantNectar: () => void;
  onUnlockAllUnits: () => void;
  onResetAccount: () => void;
  onAddDewdrops?: () => void;
  onHealTree?: () => void;
  onKillEnemyBugs?: () => void;
  onSpawnBossWave?: () => void;
}

export const AdminPanelDrawer: React.FC<Props> = ({
  authorized,
  adminSettings,
  onUpdateSettings,
  isInMatch,
  externalOpen,
  onExternalClose,
  onGrantNectar,
  onUnlockAllUnits,
  onResetAccount,
  onAddDewdrops,
  onHealTree,
  onKillEnemyBugs,
  onSpawnBossWave,
}) => {
  const [internalOpen, setInternalOpen] = useState(false);

  // Strictly hidden for all non-authorized accounts and guests
  if (!authorized) return null;

  const isOpen = externalOpen !== undefined ? externalOpen : internalOpen;
  const closeDrawer = () => {
    setInternalOpen(false);
    onExternalClose?.();
  };

  return (
    <>
      {isInMatch && (
        <button
          type="button"
          onClick={() => setInternalOpen(true)}
          aria-label="Open Admin Control Panel"
          className="fixed top-12 right-2 z-40 min-h-[36px] px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] shadow-md flex items-center gap-1 active:scale-95"
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>ADMIN</span>
        </button>
      )}

      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Admin Control Panel"
        >
          <div className="w-[88vw] max-w-sm h-full bg-white border-l-2 border-amber-400 p-3.5 flex flex-col justify-between gap-2 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2 shrink-0">
              <div className="flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <h2 className="text-sm font-extrabold text-[#0F172A]">Admin Control Panel v2</h2>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close Admin Panel"
                className="min-w-[44px] min-h-[44px] rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center active:scale-95"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 gap-1.5 content-start">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onGrantNectar}
                  className="min-h-[44px] px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold flex items-center gap-1.5 active:scale-95"
                >
                  <Coins className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>+50,000 Nectar</span>
                </button>
                <button
                  type="button"
                  onClick={onUnlockAllUnits}
                  className="min-h-[44px] px-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-300 text-purple-900 text-[11px] font-bold flex items-center gap-1.5 active:scale-95"
                >
                  <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                  <span>Unlock All + Traits</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={!isInMatch}
                  onClick={onAddDewdrops}
                  className="min-h-[44px] px-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-300 text-sky-900 text-[11px] font-bold flex items-center gap-1.5 disabled:opacity-40 active:scale-95"
                >
                  <Droplets className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>+10,000 Dew</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ instantCooldowns: !adminSettings.instantCooldowns })
                  }
                  className={`min-h-[44px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-between active:scale-95 ${
                    adminSettings.instantCooldowns
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" />
                    Zero CD
                  </span>
                  <span>{adminSettings.instantCooldowns ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={!isInMatch}
                  onClick={onHealTree}
                  className="min-h-[44px] px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-[11px] font-bold flex items-center gap-1.5 disabled:opacity-40 active:scale-95"
                >
                  <Heart className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Heal Tree</span>
                </button>
                <button
                  type="button"
                  disabled={!isInMatch}
                  onClick={onKillEnemyBugs}
                  className="min-h-[44px] px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-900 text-[11px] font-bold flex items-center gap-1.5 disabled:opacity-40 active:scale-95"
                >
                  <Skull className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>Clear Enemy Bugs</span>
                </button>
              </div>

              <button
                type="button"
                disabled={!isInMatch}
                onClick={onSpawnBossWave}
                className="min-h-[44px] px-3 rounded-xl bg-fuchsia-50 hover:bg-fuchsia-100 border border-fuchsia-300 text-fuchsia-900 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 active:scale-95"
              >
                <Bug className="w-3.5 h-3.5 text-fuchsia-600" />
                <span>Spawn Test Boss Wave (Ground + Air + Sub)</span>
              </button>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>Speed</span>
                  <div className="flex gap-1">
                    {([1, 2, 4] as const).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onUpdateSettings({ gameSpeed: spd })}
                        className={`px-2.5 py-1 rounded-lg font-mono-num text-[11px] font-bold ${
                          adminSettings.gameSpeed === spd
                            ? 'bg-amber-500 text-white'
                            : 'bg-white border border-slate-200 text-slate-700'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>VFX</span>
                  <div className="flex gap-1">
                    {(['low', 'high', 'overdrive'] as VfxIntensity[]).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => onUpdateSettings({ vfxIntensity: lvl })}
                        className={`px-2 py-1 rounded-lg capitalize text-[11px] font-bold ${
                          adminSettings.vfxIntensity === lvl
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white border border-slate-200 text-slate-700'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onResetAccount}
              className="min-h-[44px] w-full rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 active:scale-95"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Account Data</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
