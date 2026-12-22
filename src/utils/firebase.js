import { initializeApp, getApps, deleteApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  setPersistence,
  browserLocalPersistence,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const LOCAL_CONFIG_KEY = 'digibouquet-firebase-config';

function getEnvConfig() {
  return {
    apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || '').trim(),
    authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
    projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim(),
    storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
    messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
    appId: (import.meta.env.VITE_FIREBASE_APP_ID || '').trim(),
    measurementId: (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || '').trim(),
  };
}

function getStoredConfig() {
  try {
    const raw = localStorage.getItem(LOCAL_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return {
        apiKey: String(parsed.apiKey || '').trim(),
        authDomain: String(parsed.authDomain || '').trim(),
        projectId: String(parsed.projectId || '').trim(),
        storageBucket: String(parsed.storageBucket || '').trim(),
        messagingSenderId: String(parsed.messagingSenderId || '').trim(),
        appId: String(parsed.appId || '').trim(),
      };
    }
  } catch {
    // Ignore malformed localStorage config
  }
  return null;
}

export function getFirebaseConfig() {
  const env = getEnvConfig();
  if (env.apiKey && env.authDomain && env.projectId && env.appId) {
    return env;
  }
  return getStoredConfig() || env;
}

export function hasEnvFirebaseConfig() {
  const env = getEnvConfig();
  return Boolean(env.apiKey && env.authDomain && env.projectId && env.appId);
}

export function isFirebaseConfigured() {
  const cfg = getFirebaseConfig();
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
}

let cachedAuth = null;
let cachedDb = null;

export async function saveFirebaseConfig(config) {
  const cleaned = {
    apiKey: String(config.apiKey || '').trim(),
    authDomain: String(config.authDomain || '').trim(),
    projectId: String(config.projectId || '').trim(),
    storageBucket: String(config.storageBucket || '').trim(),
    messagingSenderId: String(config.messagingSenderId || '').trim(),
    appId: String(config.appId || '').trim(),
  };

  if (!cleaned.apiKey || !cleaned.authDomain || !cleaned.projectId || !cleaned.appId) {
    throw new Error('apiKey, authDomain, projectId, and appId are required.');
  }

  localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(cleaned));

  // Reset cached Firebase app so the new config takes effect immediately
  const existingApps = getApps();
  await Promise.all(existingApps.map((app) => deleteApp(app)));
  cachedAuth = null;
  cachedDb = null;
  return getFirebaseAuth();
}

export async function clearStoredFirebaseConfig() {
  localStorage.removeItem(LOCAL_CONFIG_KEY);
  const existingApps = getApps();
  await Promise.all(existingApps.map((app) => deleteApp(app)));
  cachedAuth = null;
  cachedDb = null;
}

export function getFirebaseApp() {
  if (!isFirebaseConfigured()) {
    return null;
  }
  const config = getFirebaseConfig();
  return getApps().length > 0 ? getApps()[0] : initializeApp(config);
}

export function getFirebaseAuth() {
  if (!isFirebaseConfigured()) {
    return null;
  }

  if (cachedAuth) {
    return cachedAuth;
  }

  const app = getFirebaseApp();
  if (!app) return null;
  const auth = getAuth(app);
  setPersistence(auth, browserLocalPersistence).catch(() => {});
  cachedAuth = auth;
  return auth;
}

export function getFirebaseDb() {
  if (!isFirebaseConfigured()) {
    return null;
  }

  if (cachedDb) {
    return cachedDb;
  }

  const app = getFirebaseApp();
  if (!app) return null;
  cachedDb = getFirestore(app);
  return cachedDb;
}

export function createGoogleProvider() {
  const provider = new GoogleAuthProvider();
  provider.addScope('profile');
  provider.addScope('email');
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  return provider;
}

export function createAppleProvider() {
  const provider = new OAuthProvider('apple.com');
  provider.addScope('email');
  provider.addScope('name');
  return provider;
}
