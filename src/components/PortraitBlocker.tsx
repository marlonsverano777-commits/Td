import React, { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

export const PortraitBlocker: React.FC = () => {
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  useEffect(() => {
    const check = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!isPortrait) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-[#F8F7F2] text-[#0F172A] flex flex-col items-center justify-center p-6 text-center"
      role="alertdialog"
      aria-modal="true"
      aria-label="Rotate phone to landscape to play"
    >
      <div className="bento-card rounded-3xl p-8 max-w-xs w-full flex flex-col items-center gap-5">
        <div className="w-20 h-20 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
          <Smartphone className="w-11 h-11 text-emerald-600 animate-rotate-phone" />
        </div>
        <div className="space-y-2">
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold tracking-wide">
            VERDANT CLASH v6
          </span>
          <h2 className="text-lg font-extrabold tracking-tight text-[#0F172A]">
            ROTATE PHONE TO LANDSCAPE TO PLAY
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            This 3D 1v1 arena is built for wide landscape play and expands into fullscreen automatically.
          </p>
        </div>
      </div>
    </div>
  );
};
