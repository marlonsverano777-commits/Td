import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AdminPanelDrawer } from './components/AdminPanelDrawer';
import { ArenaView } from './components/ArenaView';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GachaStage } from './components/GachaStage';
import { MainHub } from './components/MainHub';
import { PortraitBlocker } from './components/PortraitBlocker';
import { PETS, TRAITS, UNITS } from './data/roster';
import {
  isAuthorizedAdminProfile,
  performGachaPull,
  performTraitGachaPull,
} from './game/rules';
import { MatchConfig, ThreeArenaEngine } from './game/three/ThreeArenaEngine';
import { soundEngine } from './audio/soundEngine';
import { useFullscreen } from './utils/fullscreen';
import {
  isFirebaseConfigured,
  loadGuestProfile,
  loadOrCreateUserProfile,
  persistUserProfile,
  resetGuestProfile,
  saveGuestProfile,
  signOutFirebase,
  subscribeAuth,
  testConnection,
} from './services/firebaseClient';
import {
  AdminSettings,
  CameraMode,
  Difficulty,
  GachaBanner,
  GachaPullResult,
  GameMode,
  MapId,
  PlayerProfile,
  TraitGachaPullResult,
} from './types/game';

const CAMERA_PREF_KEY = 'vc_camera_mode_v2';
const MAP_PREF_KEY = 'vc_map_id_v2';

function AppInner() {
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [matchConfig, setMatchConfig] = useState<MatchConfig | null>(null);
  const [gachaOpen, setGachaOpen] = useState(false);
  const [gachaBanner, setGachaBanner] = useState<GachaBanner>('units');
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const { isFullscreen, toggleFullscreen } = useFullscreen();

  const [mapId, setMapId] = useState<MapId>(() => {
    try {
      const saved = localStorage.getItem(MAP_PREF_KEY);
      return saved === 'twilight_cavern' ? 'twilight_cavern' : 'sunlit_meadow';
    } catch {
      return 'sunlit_meadow';
    }
  });

  const [cameraMode, setCameraMode] = useState<CameraMode>(() => {
    try {
      const saved = localStorage.getItem(CAMERA_PREF_KEY);
      return saved === 'top_2d' ? 'top_2d' : 'angled_25d';
    } catch {
      return 'angled_25d';
    }
  });

  const engineRef = useRef<ThreeArenaEngine | null>(null);

  const [adminSettings, setAdminSettings] = useState<AdminSettings>({
    gameSpeed: 1,
    dewMultiplier: 1,
    vfxIntensity: 'high',
    instantCooldowns: false,
  });
  const adminSettingsRef = useRef<AdminSettings>(adminSettings);
  adminSettingsRef.current = adminSettings;

  useEffect(() => {
    if (!matchConfig) {
      soundEngine.setMusicScene('lobby');
    }
  }, [matchConfig]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    if (isFirebaseConfigured()) {
      testConnection();
    }

    if (autostart) {
      const guest = loadGuestProfile();
      setProfile(guest);
      setMatchConfig({
        mapId: 'sunlit_meadow',
        mode: 'ai',
        difficulty: 'normal',
        p1Deck: guest.equippedDeck,
        p1UnitStars: guest.unlockedUnits,
        p1PetId: guest.equippedPet,
        p1TraitId: guest.equippedTrait,
        p1TraitStar: guest.unlockedTraits?.[guest.equippedTrait] || 1,
      });
      setAuthLoading(false);
      document.body.dataset.state = 'playing';
      return;
    }

    const unsub = subscribeAuth(async (user) => {
      if (!user) {
        setProfile(null);
        setAuthLoading(false);
        document.body.dataset.state = 'title';
        return;
      }
      setAuthLoading(true);
      try {
        const loaded = await loadOrCreateUserProfile(user);
        setProfile(loaded);
        setAuthError(null);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to load profile');
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const handleChangeMap = (next: MapId) => {
    setMapId(next);
    try {
      localStorage.setItem(MAP_PREF_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleChangeCamera = (next: CameraMode) => {
    setCameraMode(next);
    try {
      localStorage.setItem(CAMERA_PREF_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleToggleMute = () => {
    const next = !soundEngine.isMuted();
    soundEngine.setMuted(next);
    setMuted(next);
    if (!next) {
      soundEngine.playUiTap();
    }
  };

  const handleGuestLogin = () => {
    const guest = loadGuestProfile();
    setProfile(guest);
    document.body.dataset.state = 'title';
  };

  const handleUpdateProfile = useCallback((next: PlayerProfile) => {
    setProfile(next);
    if (next.isGuest) {
      saveGuestProfile(next);
    } else {
      persistUserProfile(next).catch((err) => {
        console.error('Failed to persist profile:', err);
      });
    }
  }, []);

  const handleSignOut = async () => {
    setMatchConfig(null);
    setGachaOpen(false);
    setAdminDrawerOpen(false);
    if (profile && !profile.isGuest) {
      await signOutFirebase();
    }
    setProfile(null);
    document.body.dataset.state = 'title';
  };

  const handleStartMatch = useCallback(
    (chosenMap: MapId, mode: GameMode, difficulty: Difficulty) => {
      if (!profile) return;
      document.body.dataset.state = 'playing';
      setMatchConfig({
        mapId: chosenMap,
        mode,
        difficulty,
        p1Deck: profile.equippedDeck,
        p1UnitStars: profile.unlockedUnits,
        p1PetId: profile.equippedPet,
        p1TraitId: profile.equippedTrait,
        p1TraitStar: profile.unlockedTraits?.[profile.equippedTrait] || 1,
      });
    },
    [profile]
  );

  const handleMatchFinish = useCallback((won: boolean, nectarReward: number) => {
    setProfile((curr) => {
      if (!curr) return curr;
      const next: PlayerProfile = {
        ...curr,
        goldenNectar: curr.goldenNectar + nectarReward,
        wins: curr.wins + (won ? 1 : 0),
        losses: curr.losses + (won ? 0 : 1),
      };
      if (next.isGuest) {
        saveGuestProfile(next);
      } else {
        persistUserProfile(next).catch(() => {});
      }
      return next;
    });
  }, []);

  const handleGachaPull = (count: 1 | 10): GachaPullResult[] | null => {
    if (!profile) return null;
    const cost = count === 1 ? 100 : 900;
    if (profile.goldenNectar < cost) return null;

    const { results, updatedUnlocked, bonusNectar } = performGachaPull(
      count,
      profile.unlockedUnits
    );
    handleUpdateProfile({
      ...profile,
      goldenNectar: profile.goldenNectar - cost + bonusNectar,
      unlockedUnits: updatedUnlocked,
    });
    return results;
  };

  const handleTraitGachaPull = (count: 1 | 10): TraitGachaPullResult[] | null => {
    if (!profile) return null;
    const cost = count === 1 ? 120 : 1080;
    if (profile.goldenNectar < cost) return null;

    const { results, updatedUnlockedTraits, bonusNectar } = performTraitGachaPull(
      count,
      profile.unlockedTraits || {}
    );
    handleUpdateProfile({
      ...profile,
      goldenNectar: profile.goldenNectar - cost + bonusNectar,
      unlockedTraits: updatedUnlockedTraits,
    });
    return results;
  };

  // Authorized Admin handlers
  const adminAuthorized = isAuthorizedAdminProfile(profile);

  const handleGrantNectar = () => {
    if (!profile || !adminAuthorized) return;
    handleUpdateProfile({
      ...profile,
      goldenNectar: profile.goldenNectar + 50000,
    });
  };

  const handleUnlockAllUnits = () => {
    if (!profile || !adminAuthorized) return;
    const allUnits: Record<string, number> = {};
    for (const u of UNITS) {
      allUnits[String(u.id)] = 5;
    }
    const allTraits: Record<string, number> = {};
    for (const t of TRAITS) {
      allTraits[t.id] = 5;
    }
    handleUpdateProfile({
      ...profile,
      unlockedUnits: allUnits,
      unlockedPets: PETS.map((p) => p.id),
      unlockedTraits: allTraits,
    });
  };

  const handleResetAccount = () => {
    if (!profile || !adminAuthorized) return;
    if (profile.isGuest) {
      setProfile(resetGuestProfile());
    } else {
      handleUpdateProfile({
        ...profile,
        goldenNectar: 500,
        unlockedUnits: { '1': 1, '3': 1, '5': 1, '6': 1, '21': 1, '22': 1 },
        unlockedPets: ['dewdrop_slime'],
        unlockedTraits: {},
        equippedDeck: [1, 3, 5, 6, 21, 22],
        equippedPet: 'dewdrop_slime',
        equippedTrait: '',
        wins: 0,
        losses: 0,
      });
    }
  };

  return (
    <>
      <PortraitBlocker />

      {!profile ? (
        <AuthScreen
          onGuestLogin={handleGuestLogin}
          authError={authError}
          loading={authLoading}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
        />
      ) : matchConfig ? (
        <ArenaView
          config={matchConfig}
          cameraMode={cameraMode}
          onChangeCamera={handleChangeCamera}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          muted={muted}
          onToggleMute={handleToggleMute}
          adminSettingsRef={adminSettingsRef}
          onMatchFinish={handleMatchFinish}
          onExitHub={() => {
            setMatchConfig(null);
            document.body.dataset.state = 'title';
          }}
          onRegisterEngine={(eng) => {
            engineRef.current = eng;
          }}
        />
      ) : gachaOpen ? (
        <GachaStage
          goldenNectar={profile.goldenNectar}
          ownedCount={Object.keys(profile.unlockedUnits || {}).length}
          ownedTraitsCount={Object.keys(profile.unlockedTraits || {}).length}
          initialBanner={gachaBanner}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          onPullUnits={handleGachaPull}
          onPullTraits={handleTraitGachaPull}
          onClose={() => setGachaOpen(false)}
        />
      ) : (
        <MainHub
          profile={profile}
          mapId={mapId}
          cameraMode={cameraMode}
          muted={muted}
          isFullscreen={isFullscreen}
          onChangeMap={handleChangeMap}
          onChangeCamera={handleChangeCamera}
          onToggleMute={handleToggleMute}
          onToggleFullscreen={toggleFullscreen}
          onOpenAdmin={() => setAdminDrawerOpen(true)}
          onOpenGacha={(banner = 'units') => {
            setGachaBanner(banner);
            setGachaOpen(true);
          }}
          onUpdateProfile={handleUpdateProfile}
          onStartMatch={handleStartMatch}
          onSignOut={handleSignOut}
        />
      )}

      {profile && adminAuthorized && (
        <AdminPanelDrawer
          authorized={adminAuthorized}
          adminSettings={adminSettings}
          onUpdateSettings={(partial) =>
            setAdminSettings((prev) => ({ ...prev, ...partial }))
          }
          isInMatch={Boolean(matchConfig)}
          externalOpen={!matchConfig ? adminDrawerOpen : undefined}
          onExternalClose={() => setAdminDrawerOpen(false)}
          onGrantNectar={handleGrantNectar}
          onUnlockAllUnits={handleUnlockAllUnits}
          onResetAccount={handleResetAccount}
          onAddDewdrops={() => engineRef.current?.adminAddDewdrops(10000)}
          onHealTree={() => engineRef.current?.adminHealMotherTree()}
          onKillEnemyBugs={() => engineRef.current?.adminKillEnemyBugs()}
          onSpawnBossWave={() => engineRef.current?.adminSpawnTestBossWave()}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
