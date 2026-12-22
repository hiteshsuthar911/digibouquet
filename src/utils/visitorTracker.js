import {
  collection,
  doc,
  setDoc,
  getDocs,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { getFirebaseDb } from './firebase.js';
import { getProfile, subscribeAuth } from './auth.js';
import { getCurrentPath } from '../router.js';

const VISITOR_ID_KEY = 'digibouquet-visitor-id';
const SESSION_ID_KEY = 'digibouquet-session-id';
const LOCAL_VISITS_KEY = 'digibouquet-local-visits-v1';
const COLLECTION_NAME = 'site_visits';

let initialized = false;
let activeVisitId = '';
let activeVisitData = null;
let startedAtMs = Date.now();
let heartbeatTimer = null;
let gpsRequested = false;

function generateId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function getOrCreateVisitorId() {
  try {
    let id = localStorage.getItem(VISITOR_ID_KEY);
    if (!id) {
      id = generateId('vis');
      localStorage.setItem(VISITOR_ID_KEY, id);
    }
    return id;
  } catch {
    return generateId('vis');
  }
}

function getOrCreateSessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_ID_KEY);
    if (!id) {
      id = generateId('ses');
      sessionStorage.setItem(SESSION_ID_KEY, id);
    }
    return id;
  } catch {
    return generateId('ses');
  }
}

function parseDeviceInfo() {
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';

  let deviceType = 'Desktop';
  if (/Mobi|Android.*Mobile|iPhone|iPod/i.test(ua)) {
    deviceType = 'Mobile';
  } else if (/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)) {
    deviceType = 'Tablet';
  }

  let os = 'Unknown OS';
  if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(ua) || /Mac/i.test(platform)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Unknown';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';

  return {
    deviceType,
    os,
    browser,
    screen: `${window.screen?.width || 0}x${window.screen?.height || 0}`,
    language: navigator.language || 'en',
    userAgent: ua.slice(0, 320),
  };
}

function getIdentityFields(profile = getProfile()) {
  if (!profile) {
    return {
      isSignedIn: false,
      name: 'Guest Visitor',
      email: '',
      googleId: '',
      firebaseUid: '',
      provider: 'guest',
      photoURL: '',
    };
  }
  return {
    isSignedIn: true,
    name: profile.name || 'Signed-in User',
    email: profile.email || '',
    googleId: profile.googleId || '',
    firebaseUid: profile.uid || '',
    provider: profile.provider || 'google',
    photoURL: profile.photoURL || '',
  };
}

function saveLocalVisit(visitObj) {
  try {
    const raw = localStorage.getItem(LOCAL_VISITS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    const idx = safeList.findIndex((item) => item && item.visitId === visitObj.visitId);
    if (idx >= 0) {
      safeList[idx] = { ...safeList[idx], ...visitObj };
    } else {
      safeList.unshift(visitObj);
    }
    localStorage.setItem(LOCAL_VISITS_KEY, JSON.stringify(safeList.slice(0, 120)));
  } catch {
    // Ignore storage quota issues
  }
}

export function getLocalVisits() {
  try {
    const raw = localStorage.getItem(LOCAL_VISITS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function fetchIpGeo() {
  const result = {
    ip: '',
    city: '',
    region: '',
    country: '',
    isp: '',
    ipLatitude: null,
    ipLongitude: null,
    locationSource: 'Timezone Only',
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch('/api/visitor-info', { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timer);
    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        result.ip = data.ip || '';
        result.city = data.city || '';
        result.region = data.region || '';
        result.country = data.country || '';
        result.ipLatitude = typeof data.latitude === 'number' ? data.latitude : null;
        result.ipLongitude = typeof data.longitude === 'number' ? data.longitude : null;
        if (result.city || result.country) {
          result.locationSource = 'IP / Network';
          return result;
        }
      }
    }
  } catch {
    // Fallback to public IP geo lookup below (useful on localhost or non-Vercel)
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('https://ipwho.is/', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && data.success !== false) {
        result.ip = data.ip || result.ip;
        result.city = data.city || result.city;
        result.region = data.region || result.region;
        result.country = data.country_code || data.country || result.country;
        result.isp = data.connection?.isp || '';
        result.ipLatitude = typeof data.latitude === 'number' ? data.latitude : result.ipLatitude;
        result.ipLongitude = typeof data.longitude === 'number' ? data.longitude : result.ipLongitude;
        if (result.city || result.country) {
          result.locationSource = 'IP / Network';
          return result;
        }
      }
    }
  } catch {
    // Try secondary fallback below
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('https://ipapi.co/json/', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && !data.error) {
        result.ip = data.ip || result.ip;
        result.city = data.city || result.city;
        result.region = data.region || result.region;
        result.country = data.country_code || data.country_name || result.country;
        result.isp = data.org || '';
        result.ipLatitude = typeof data.latitude === 'number' ? data.latitude : result.ipLatitude;
        result.ipLongitude = typeof data.longitude === 'number' ? data.longitude : result.ipLongitude;
        if (result.city || result.country) {
          result.locationSource = 'IP / Network';
        }
      }
    }
  } catch {
    // Keep timezone-only fallback if IP geo lookup is blocked
  }

  return result;
}

async function persistVisitPatch(patch) {
  if (!activeVisitId || !activeVisitData) return;
  activeVisitData = { ...activeVisitData, ...patch };
  saveLocalVisit(activeVisitData);

  const db = getFirebaseDb();
  if (!db) return;

  try {
    await setDoc(
      doc(db, COLLECTION_NAME, activeVisitId),
      {
        ...activeVisitData,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Firestore visit update failed:', err?.code || err?.message);
  }
}

function requestExactGpsLocation() {
  if (gpsRequested || typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return;
  }
  gpsRequested = true;

  try {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy || 0);
        persistVisitPatch({
          gpsLatitude: lat,
          gpsLongitude: lng,
          gpsAccuracy: accuracy,
          locationSource: 'GPS Exact',
        });
      },
      () => {
        // Permission denied or unavailable — keep IP / Timezone location
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 300000,
      }
    );
  } catch {
    // Ignore geolocation errors
  }
}

async function recordInitialVisit({ force = false, customPath = null } = {}) {
  const path = customPath || getCurrentPath();
  if (!force && path === '/admin') return { skipped: true };

  startedAtMs = Date.now();
  activeVisitId = generateId('visit');

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const visitorLocalTime = new Date().toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  });
  const device = parseDeviceInfo();
  const identity = getIdentityFields();

  let safeReferrer = '';
  if (document.referrer) {
    try {
      const parsedRef = new URL(document.referrer);
      if (parsedRef.origin !== window.location.origin) {
        safeReferrer = `${parsedRef.origin}${parsedRef.pathname}`.slice(0, 200);
      }
    } catch {
      safeReferrer = '';
    }
  }

  const basePayload = {
    visitId: activeVisitId,
    visitorId: getOrCreateVisitorId(),
    sessionId: getOrCreateSessionId(),
    ...identity,
    entryPath: path,
    lastPath: path,
    pathsVisited: [path],
    referrer: safeReferrer || 'Direct',
    visitedAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
    durationSeconds: 0,
    visitorLocalTime,
    timezone,
    ip: '',
    city: '',
    region: '',
    country: '',
    isp: '',
    ipLatitude: null,
    ipLongitude: null,
    gpsLatitude: null,
    gpsLongitude: null,
    gpsAccuracy: null,
    locationSource: 'Timezone Only',
    ...device,
  };

  activeVisitData = basePayload;
  saveLocalVisit(basePayload);

  let writeError = null;
  const db = getFirebaseDb();
  if (db) {
    try {
      await setDoc(
        doc(db, COLLECTION_NAME, activeVisitId),
        {
          ...basePayload,
          serverCreatedAt: serverTimestamp(),
          serverUpdatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      writeError = err;
      console.warn('Firestore initial visit write failed:', err?.code || err?.message);
    }
  } else {
    writeError = new Error('Firebase Firestore is not configured.');
  }

  // Enrich asynchronously with IP geo and optional GPS coordinates
  const geo = await fetchIpGeo();
  await persistVisitPatch({
    ip: geo.ip,
    city: geo.city,
    region: geo.region,
    country: geo.country,
    isp: geo.isp,
    ipLatitude: geo.ipLatitude,
    ipLongitude: geo.ipLongitude,
    locationSource: activeVisitData?.gpsLatitude != null ? 'GPS Exact' : geo.locationSource,
  });

  requestExactGpsLocation();
  return { visitId: activeVisitId, writeError };
}

export function triggerTestVisitRecord() {
  return recordInitialVisit({ force: true, customPath: '/ (admin test)' });
}

export function initVisitorTracker() {
  if (initialized) return;
  initialized = true;

  recordInitialVisit();

  // Sync identity immediately when a visitor signs in with Google
  subscribeAuth((profile) => {
    if (!activeVisitId) return;
    persistVisitPatch(getIdentityFields(profile));
  });

  // Track SPA route navigation within the same visit (or start if initial route was /admin)
  window.addEventListener('digibouquet:route-change', (e) => {
    const nextPath = e.detail?.path || getCurrentPath();
    if (nextPath === '/admin') return;
    if (!activeVisitData) {
      recordInitialVisit({ customPath: nextPath });
      return;
    }
    const prevPaths = Array.isArray(activeVisitData.pathsVisited) ? activeVisitData.pathsVisited : [];
    const pathsVisited = prevPaths.includes(nextPath)
      ? prevPaths
      : [...prevPaths, nextPath].slice(0, 25);
    persistVisitPatch({
      lastPath: nextPath,
      pathsVisited,
      lastActiveAt: new Date().toISOString(),
      durationSeconds: Math.max(0, Math.round((Date.now() - startedAtMs) / 1000)),
    });
  });

  // Heartbeat every 30s while tab is visible
  heartbeatTimer = setInterval(() => {
    if (document.visibilityState !== 'visible' || !activeVisitData) return;
    persistVisitPatch({
      lastActiveAt: new Date().toISOString(),
      durationSeconds: Math.max(0, Math.round((Date.now() - startedAtMs) / 1000)),
    });
  }, 30000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && activeVisitData) {
      persistVisitPatch({
        lastActiveAt: new Date().toISOString(),
        durationSeconds: Math.max(0, Math.round((Date.now() - startedAtMs) / 1000)),
      });
    }
  });
}

function normalizeDoc(docSnap) {
  const data = docSnap.data() || {};
  return {
    ...data,
    visitId: data.visitId || docSnap.id,
  };
}

export async function fetchAllVisits(maxRows = 250) {
  const db = getFirebaseDb();
  if (!db) {
    return { visits: getLocalVisits(), source: 'local', error: null };
  }

  try {
    const q = query(
      collection(db, COLLECTION_NAME),
      orderBy('visitedAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return {
      visits: snap.docs.map(normalizeDoc),
      source: 'firestore',
      error: null,
    };
  } catch (err) {
    return {
      visits: getLocalVisits(),
      source: 'local-fallback',
      error: err,
    };
  }
}

export function subscribeVisits(onData, onError, maxRows = 250) {
  const db = getFirebaseDb();
  if (!db) {
    onData(getLocalVisits(), 'local');
    return () => {};
  }

  try {
    const q = query(
      collection(db, COLLECTION_NAME),
      orderBy('visitedAt', 'desc'),
      limit(maxRows)
    );
    return onSnapshot(
      q,
      (snap) => {
        onData(snap.docs.map(normalizeDoc), 'firestore');
      },
      (err) => {
        if (onError) onError(err);
        onData(getLocalVisits(), 'local-fallback');
      }
    );
  } catch (err) {
    if (onError) onError(err);
    onData(getLocalVisits(), 'local-fallback');
    return () => {};
  }
}

export async function deleteVisitRecord(visitId) {
  const db = getFirebaseDb();
  if (db && visitId) {
    await deleteDoc(doc(db, COLLECTION_NAME, visitId));
  }
  try {
    const list = getLocalVisits().filter((v) => v.visitId !== visitId);
    localStorage.setItem(LOCAL_VISITS_KEY, JSON.stringify(list));
  } catch {
    // Ignore local cleanup error
  }
}
