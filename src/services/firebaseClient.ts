import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  onAuthStateChanged,
  User,
  Auth,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  serverTimestamp,
  Firestore,
} from 'firebase/firestore';
import defaultFirebaseConfig from '../../firebase-applet-config.json';
import { DEFAULT_STARTER_DECK } from '../data/roster';
import { PlayerProfile } from '../types/game';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface FirebaseConfigShape {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

const CUSTOM_CONFIG_KEY = 'vc_custom_firebase_config';
const GUEST_PROFILE_KEY = 'vc_guest_profile_v1';

export function getActiveFirebaseConfig(): FirebaseConfigShape {
  try {
    const raw = localStorage.getItem(CUSTOM_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FirebaseConfigShape;
      if (parsed && parsed.apiKey && parsed.projectId) {
        return parsed;
      }
    }
  } catch {
    // ignore invalid local override
  }
  return defaultFirebaseConfig as FirebaseConfigShape;
}

export function saveCustomFirebaseConfig(cfg: FirebaseConfigShape) {
  localStorage.setItem(CUSTOM_CONFIG_KEY, JSON.stringify(cfg));
}

export function clearCustomFirebaseConfig() {
  localStorage.removeItem(CUSTOM_CONFIG_KEY);
}

export function isFirebaseConfigured(): boolean {
  const cfg = getActiveFirebaseConfig();
  return Boolean(cfg && cfg.apiKey && cfg.projectId && cfg.appId);
}

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

function ensureFirebase(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  if (!isFirebaseConfigured()) return null;
  if (!app) {
    const cfg = getActiveFirebaseConfig();
    app = getApps().length > 0 ? getApps()[0] : initializeApp(cfg);
    authInstance = getAuth(app);
    dbInstance = cfg.firestoreDatabaseId
      ? getFirestore(app, cfg.firestoreDatabaseId)
      : getFirestore(app);
  }
  return { app, auth: authInstance!, db: dbInstance! };
}

export function getFirebaseAuth(): Auth | null {
  return ensureFirebase()?.auth ?? null;
}

export function getFirebaseDb(): Firestore | null {
  return ensureFirebase()?.db ?? null;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const auth = getFirebaseAuth();
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

export function createStarterProfile(
  uid: string,
  displayName: string,
  email: string,
  role: 'player' | 'admin',
  isGuest = false
): PlayerProfile {
  const unlockedUnits: Record<string, number> = {};
  for (const id of DEFAULT_STARTER_DECK) {
    unlockedUnits[String(id)] = 1;
  }
  return {
    uid,
    displayName: displayName.slice(0, 60) || 'Garden Warden',
    email: email.slice(0, 160),
    role,
    goldenNectar: 500,
    unlockedUnits,
    unlockedPets: ['dewdrop_slime'],
    unlockedTraits: {},
    equippedDeck: [...DEFAULT_STARTER_DECK],
    equippedPet: 'dewdrop_slime',
    equippedTrait: '',
    wins: 0,
    losses: 0,
    isGuest,
  };
}

export function loadGuestProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(GUEST_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PlayerProfile;
      if (parsed && parsed.uid && Array.isArray(parsed.equippedDeck)) {
        return {
          ...parsed,
          unlockedTraits: parsed.unlockedTraits || {},
          equippedTrait: parsed.equippedTrait || '',
          role: 'player',
          isGuest: true,
        };
      }
    }
  } catch {
    // fallback to starter
  }
  const starter = createStarterProfile('guest_warden', 'Guest Warden', 'guest@local.arena', 'player', true);
  saveGuestProfile(starter);
  return starter;
}

export function saveGuestProfile(profile: PlayerProfile): void {
  try {
    const clean: PlayerProfile = { ...profile, role: 'player', isGuest: true };
    localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage limits
  }
}

export function resetGuestProfile(): PlayerProfile {
  const starter = createStarterProfile('guest_warden', 'Guest Warden', 'guest@local.arena', 'player', true);
  saveGuestProfile(starter);
  return starter;
}

function sanitizeProfileForFirestore(p: PlayerProfile) {
  const unlockedUnits: Record<string, number> = {};
  const entries = Object.entries(p.unlockedUnits || {}).slice(0, 40);
  for (const [k, v] of entries) {
    unlockedUnits[String(k)] = Math.max(1, Math.min(5, Math.floor(v || 1)));
  }
  const unlockedTraits: Record<string, number> = {};
  const traitEntries = Object.entries(p.unlockedTraits || {}).slice(0, 20);
  for (const [k, v] of traitEntries) {
    unlockedTraits[String(k).slice(0, 64)] = Math.max(1, Math.min(5, Math.floor(v || 1)));
  }
  const equippedDeck = (p.equippedDeck && p.equippedDeck.length > 0 ? p.equippedDeck : DEFAULT_STARTER_DECK)
    .slice(0, 6)
    .map((id) => Math.floor(id));

  return {
    uid: p.uid.slice(0, 128),
    displayName: (p.displayName || 'Garden Warden').slice(0, 60),
    email: (p.email || '').slice(0, 160),
    role: p.role === 'admin' ? 'admin' : 'player',
    goldenNectar: Math.max(0, Math.min(10000000, Math.floor(p.goldenNectar || 0))),
    unlockedUnits,
    unlockedPets: (p.unlockedPets || ['dewdrop_slime']).slice(0, 6),
    unlockedTraits,
    equippedDeck,
    equippedPet: (p.equippedPet || 'dewdrop_slime').slice(0, 64),
    equippedTrait: (p.equippedTrait || '').slice(0, 64),
    wins: Math.max(0, Math.min(1000000, Math.floor(p.wins || 0))),
    losses: Math.max(0, Math.min(1000000, Math.floor(p.losses || 0))),
  };
}

export async function loadOrCreateUserProfile(user: User): Promise<PlayerProfile> {
  const db = getFirebaseDb();
  const emailLower = (user.email || '').trim().toLowerCase();
  const isBootAdmin =
    user.emailVerified &&
    (emailLower === 'marlonsverano777@gmail.com' || emailLower === 'sullenshades@gmail.com');
  const defaultRole: 'player' | 'admin' = isBootAdmin ? 'admin' : 'player';

  if (!db) {
    return createStarterProfile(
      user.uid,
      user.displayName || user.email?.split('@')[0] || 'Warden',
      user.email || '',
      defaultRole,
      true
    );
  }

  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as PlayerProfile;
      return {
        ...data,
        unlockedTraits: data.unlockedTraits || {},
        equippedTrait: data.equippedTrait || '',
        role: isBootAdmin ? 'admin' : 'player',
        isGuest: false,
      };
    }

    const starter = createStarterProfile(
      user.uid,
      user.displayName || user.email?.split('@')[0] || 'Warden',
      user.email || '',
      defaultRole,
      false
    );
    const payload = sanitizeProfileForFirestore(starter);
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return starter;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistUserProfile(profile: PlayerProfile): Promise<void> {
  if (profile.isGuest) {
    saveGuestProfile(profile);
    return;
  }
  const db = getFirebaseDb();
  if (!db) {
    saveGuestProfile(profile);
    return;
  }
  const path = `users/${profile.uid}`;
  const ref = doc(db, 'users', profile.uid);
  const clean = sanitizeProfileForFirestore(profile);
  try {
    await updateDoc(ref, {
      displayName: clean.displayName,
      goldenNectar: clean.goldenNectar,
      unlockedUnits: clean.unlockedUnits,
      unlockedPets: clean.unlockedPets,
      unlockedTraits: clean.unlockedTraits,
      equippedDeck: clean.equippedDeck,
      equippedPet: clean.equippedPet,
      equippedTrait: clean.equippedTrait,
      wins: clean.wins,
      losses: clean.losses,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function signInWithGooglePopup(): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase is not configured.');
  const provider = new GoogleAuthProvider();
  const res = await signInWithPopup(auth, provider);
  return res.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase is not configured.');
  const res = await signInWithEmailAndPassword(auth, email, password);
  return res.user;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase is not configured.');
  const res = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName.trim()) {
    await updateProfile(res.user, { displayName: displayName.trim().slice(0, 60) });
  }
  return res.user;
}

export async function signOutFirebase(): Promise<void> {
  const auth = getFirebaseAuth();
  if (auth) {
    await signOut(auth);
  }
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(auth, cb);
}
