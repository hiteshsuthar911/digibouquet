import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
} from 'firebase/auth';
import {
  getFirebaseAuth,
  createGoogleProvider,
  createAppleProvider,
  isFirebaseConfigured,
} from './firebase.js';

const PROFILE_KEY = 'digibouquet-profile';
const AVATAR_EMOJIS = [
  '🌸', '🌺', '🌻', '🌹', '🌷', '💐',
  '🌿', '🍀', '🌵', '🦋', '🐝', '🌈',
  '✨', '💫', '🎨', '🎵', '🦊', '🐱',
  '🐰', '🦄', '🌙', '☀️', '🍄', '🫧',
];

let unsubscribeAuth = null;
let authReady = false;
let authReadyResolvers = [];
const authListeners = new Set();

function notifyAuthChange(profile) {
  authListeners.forEach((cb) => {
    try {
      cb(profile);
    } catch (err) {
      console.error('Auth listener error:', err);
    }
  });
  window.dispatchEvent(new CustomEvent('digibouquet:auth-change', { detail: { profile } }));
}

function mapFirebaseUser(user) {
  if (!user) return null;
  const existing = getProfile();
  const providerData = Array.isArray(user.providerData) ? user.providerData : [];
  const googleEntry = providerData.find((p) => p?.providerId === 'google.com');
  const appleEntry = providerData.find((p) => p?.providerId === 'apple.com');
  const provider = appleEntry && !googleEntry ? 'apple' : 'google';
  return {
    id: user.uid,
    uid: user.uid,
    googleId: googleEntry?.uid || '',
    name: user.displayName || user.email?.split('@')[0] || 'Flower Lover',
    email: user.email || '',
    photoURL: user.photoURL || '',
    avatar: (existing && existing.uid === user.uid && existing.avatar) || '🌸',
    provider,
    createdAt: user.metadata?.creationTime || new Date().toISOString(),
  };
}

function setStoredProfile(profile) {
  if (profile) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } else {
    localStorage.removeItem(PROFILE_KEY);
  }
}

function markAuthReady() {
  authReady = true;
  authReadyResolvers.forEach((resolve) => resolve());
  authReadyResolvers = [];
}

/**
 * Subscribe to auth state changes. Returns an unsubscribe function.
 */
export function subscribeAuth(callback) {
  authListeners.add(callback);
  return () => authListeners.delete(callback);
}

export function isAuthReady() {
  return authReady;
}

export function waitForAuthReady() {
  if (authReady) return Promise.resolve();
  return new Promise((resolve) => {
    authReadyResolvers.push(resolve);
  });
}

/**
 * Initialize Firebase Auth state listener & handle any pending redirect sign-in.
 */
export async function initAuth() {
  if (unsubscribeAuth) {
    unsubscribeAuth();
    unsubscribeAuth = null;
  }

  const auth = getFirebaseAuth();
  if (!auth) {
    // If Firebase isn't configured, keep stored profile clean if it was a stale firebase session
    markAuthReady();
    notifyAuthChange(getProfile());
    return null;
  }

  try {
    const redirectResult = await getRedirectResult(auth);
    if (redirectResult?.user) {
      const profile = mapFirebaseUser(redirectResult.user);
      setStoredProfile(profile);
    }
  } catch (err) {
    console.error('Google redirect sign-in error:', err);
  }

  return new Promise((resolve) => {
    let firstEmission = true;
    unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        const profile = mapFirebaseUser(user);
        setStoredProfile(profile);
        notifyAuthChange(profile);
      } else {
        setStoredProfile(null);
        notifyAuthChange(null);
      }

      if (firstEmission) {
        firstEmission = false;
        markAuthReady();
        resolve(getProfile());
      }
    });
  });
}

async function signInWithOAuthProvider(providerFactory, label) {
  if (!isFirebaseConfigured()) {
    const error = new Error(`Firebase is not configured yet. Add your Firebase project config to sign in with ${label}.`);
    error.code = 'auth/not-configured';
    throw error;
  }

  const auth = getFirebaseAuth();
  if (!auth) {
    const error = new Error('Unable to initialize Firebase Auth.');
    error.code = 'auth/init-failed';
    throw error;
  }

  const provider = providerFactory();
  try {
    const result = await signInWithPopup(auth, provider);
    const profile = mapFirebaseUser(result.user);
    setStoredProfile(profile);
    notifyAuthChange(profile);
    return profile;
  } catch (err) {
    if (err?.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

/**
 * Sign in with Google via Firebase Auth (popup with redirect fallback).
 */
export function signInWithGoogle() {
  return signInWithOAuthProvider(createGoogleProvider, 'Google');
}

export function isAppleAuthEnabled() {
  return import.meta.env.VITE_APPLE_AUTH_ENABLED === 'true';
}

/**
 * Sign in with Apple via Firebase Auth (popup with redirect fallback).
 */
export async function signInWithApple() {
  if (!isAppleAuthEnabled()) {
    const error = new Error('Sign in with Apple is currently in development mode. Please use Continue with Google!');
    error.code = 'auth/apple-dev-mode';
    throw error;
  }
  return signInWithOAuthProvider(createAppleProvider, 'Apple');
}

/**
 * Update the user's decorative flower badge
 */
export function updateProfileBadge(avatar) {
  const profile = getProfile();
  if (!profile) return null;
  const updated = { ...profile, avatar };
  setStoredProfile(updated);
  notifyAuthChange(updated);
  return updated;
}

/**
 * Get the current authenticated profile or null
 */
export function getProfile() {
  try {
    const data = localStorage.getItem(PROFILE_KEY);
    if (!data) return null;
    const parsed = JSON.parse(data);
    // Only consider valid Google or Apple Firebase sessions as authenticated
    if (parsed && parsed.uid && (parsed.provider === 'google' || parsed.provider === 'apple')) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Check if user is logged in
 */
export function isLoggedIn() {
  return getProfile() !== null;
}

/**
 * Sign out from Firebase Auth and clear local session
 */
export async function logout() {
  const auth = getFirebaseAuth();
  if (auth) {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Sign out error:', err);
    }
  }
  setStoredProfile(null);
  notifyAuthChange(null);
}

/**
 * Human-readable Firebase auth error messages
 */
export function formatAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/apple-dev-mode':
      return 'Sign in with Apple is currently in development mode. Please continue with Google for now.';
    case 'auth/not-configured':
      return 'Firebase configuration is missing. Add your Firebase keys in .env or configure them below.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before finishing.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in request was cancelled. Please try again.';
    case 'auth/unauthorized-domain':
      return `Domain "${window.location.hostname}" is not authorized in Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is disabled in your Firebase project. Enable Google or Apple under Authentication → Sign-in method.';
    case 'auth/invalid-api-key':
      return 'Your Firebase API key is invalid. Please double-check your Firebase configuration.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to the sign-in provider. Check your connection and try again.';
    default:
      return err?.message || 'Sign-in failed. Please try again.';
  }
}

export function getAvatarEmojis() {
  return AVATAR_EMOJIS;
}

const OWNER_ADMIN_EMAIL = 'hiteshjagdishsuthar@gmail.com';

export function getAdminEmails() {
  const configured = String(import.meta.env.VITE_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return configured.length > 0 ? configured : [OWNER_ADMIN_EMAIL];
}

export function getAdminUids() {
  return String(import.meta.env.VITE_ADMIN_UIDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

export function hasAdminAllowlistConfigured() {
  return getAdminEmails().length > 0 || getAdminUids().length > 0;
}

export function isAdminUser(profile = getProfile()) {
  if (!profile) return false;
  const allowedEmails = getAdminEmails();
  const allowedUids = getAdminUids();
  const emailMatch = profile.email && allowedEmails.includes(String(profile.email).trim().toLowerCase());
  const uidMatch = profile.uid && allowedUids.includes(String(profile.uid).trim());
  return Boolean(emailMatch || uidMatch);
}
