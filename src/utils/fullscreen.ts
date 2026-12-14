import { useCallback, useEffect, useRef, useState } from 'react';

const AUTO_FS_KEY = 'vc_auto_fs_v3';

interface WebKitDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebKitElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as WebKitDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebKitDocument;
  const root = document.documentElement as WebKitElement;
  return Boolean(
    doc.fullscreenEnabled ||
      doc.webkitFullscreenEnabled ||
      typeof root.requestFullscreen === 'function' ||
      typeof root.webkitRequestFullscreen === 'function'
  );
}

export async function requestAppFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (getFullscreenElement()) return true;
  const root = document.documentElement as WebKitElement;
  try {
    if (typeof root.requestFullscreen === 'function') {
      await root.requestFullscreen();
      return true;
    }
    if (typeof root.webkitRequestFullscreen === 'function') {
      await root.webkitRequestFullscreen();
      return true;
    }
  } catch {
    // Browsers may block fullscreen without a direct user gesture or inside restricted iframes
  }
  return false;
}

export async function exitAppFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  if (!getFullscreenElement()) return;
  const doc = document as WebKitDocument;
  try {
    if (typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore exit failures
  }
}

export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => Boolean(getFullscreenElement()));
  const [autoOnLandscape, setAutoOnLandscape] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(AUTO_FS_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  const supported = isFullscreenSupported();
  const wasPortraitRef = useRef<boolean>(
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );
  const manualExitRef = useRef<boolean>(false);
  const pendingTapFsRef = useRef<boolean>(false);

  useEffect(() => {
    const syncState = () => {
      setIsFullscreen(Boolean(getFullscreenElement()));
    };
    document.addEventListener('fullscreenchange', syncState);
    document.addEventListener('webkitfullscreenchange', syncState);
    return () => {
      document.removeEventListener('fullscreenchange', syncState);
      document.removeEventListener('webkitfullscreenchange', syncState);
    };
  }, []);

  // Automatically enter fullscreen when rotating to landscape (or on first tap after rotating if gesture-gated)
  useEffect(() => {
    if (!supported || !autoOnLandscape) return;

    const tryEnter = () => {
      if (getFullscreenElement() || manualExitRef.current) return;
      void requestAppFullscreen().then((ok) => {
        if (!ok) {
          pendingTapFsRef.current = true;
        } else {
          pendingTapFsRef.current = false;
        }
      });
    };

    const onViewportChange = () => {
      const portrait = window.innerHeight > window.innerWidth;
      if (portrait) {
        wasPortraitRef.current = true;
        manualExitRef.current = false;
        pendingTapFsRef.current = false;
      } else if (wasPortraitRef.current) {
        wasPortraitRef.current = false;
        tryEnter();
      }
    };

    const onFirstLandscapeGesture = () => {
      if (!pendingTapFsRef.current || manualExitRef.current) return;
      if (window.innerWidth > window.innerHeight && !getFullscreenElement()) {
        pendingTapFsRef.current = false;
        void requestAppFullscreen();
      }
    };

    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', onViewportChange);
    window.addEventListener('pointerdown', onFirstLandscapeGesture, { passive: true });
    return () => {
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('orientationchange', onViewportChange);
      window.removeEventListener('pointerdown', onFirstLandscapeGesture);
    };
  }, [supported, autoOnLandscape]);

  const toggleFullscreen = useCallback(async () => {
    if (getFullscreenElement()) {
      manualExitRef.current = true;
      pendingTapFsRef.current = false;
      await exitAppFullscreen();
    } else {
      manualExitRef.current = false;
      pendingTapFsRef.current = false;
      await requestAppFullscreen();
    }
  }, []);

  const toggleAutoOnLandscape = useCallback(() => {
    setAutoOnLandscape((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(AUTO_FS_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  return {
    isFullscreen,
    supported,
    autoOnLandscape,
    toggleFullscreen,
    toggleAutoOnLandscape,
  };
}
