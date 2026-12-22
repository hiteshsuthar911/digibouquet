import { navigate } from '../router.js';
import {
  getProfile,
  hasAdminAllowlistConfigured,
  isAdminUser,
  logout,
} from '../utils/auth.js';
import {
  subscribeVisits,
  fetchAllVisits,
  deleteVisitRecord,
  triggerTestVisitRecord,
} from '../utils/visitorTracker.js';

let activeUnsubscribe = null;
let cachedVisits = [];
let activeFilter = 'all';
let searchTerm = '';
let selectedVisitId = '';
let currentSource = 'loading';
let firestoreError = null;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getSafePhotoUrl(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return `${m}m ${rem}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function formatRelativeTime(iso) {
  if (!iso) return '—';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '—';
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function formatFullTimestamp(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function isVisitActiveNow(visit) {
  const ts = new Date(visit.lastActiveAt || visit.visitedAt || 0).getTime();
  return Number.isFinite(ts) && Date.now() - ts <= 5 * 60 * 1000;
}

function isVisitToday(visit) {
  const d = new Date(visit.visitedAt || 0);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function getLocationCoordinates(visit) {
  if (Number.isFinite(Number(visit.gpsLatitude)) && Number.isFinite(Number(visit.gpsLongitude)) && visit.gpsLatitude !== null && visit.gpsLongitude !== null) {
    return {
      lat: Number(visit.gpsLatitude),
      lng: Number(visit.gpsLongitude),
      exact: true,
      accuracy: visit.gpsAccuracy,
    };
  }
  if (Number.isFinite(Number(visit.ipLatitude)) && Number.isFinite(Number(visit.ipLongitude)) && visit.ipLatitude !== null && visit.ipLongitude !== null) {
    return {
      lat: Number(visit.ipLatitude),
      lng: Number(visit.ipLongitude),
      exact: false,
      accuracy: null,
    };
  }
  return null;
}

function formatLocationLabel(visit) {
  const parts = [visit.city, visit.region, visit.country].filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  if (visit.timezone) return `TZ: ${visit.timezone}`;
  return 'Unknown Location';
}

function cleanupSubscription() {
  if (activeUnsubscribe) {
    activeUnsubscribe();
    activeUnsubscribe = null;
  }
}

window.addEventListener('digibouquet:route-change', (e) => {
  if (e.detail?.path !== '/admin') {
    cleanupSubscription();
  }
});

function buildFirestoreRulesSnippet(adminEmail) {
  const safeEmail = (adminEmail || 'your-email@gmail.com').trim().toLowerCase();
  return `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /site_visits/{visitId} {
      allow create, update: if request.resource.data.keys().hasAll(['visitId', 'visitedAt']);
      allow read, delete: if request.auth != null && request.auth.token.email.lower() == "${safeEmail}";
    }
  }
}`;
}

async function copyText(text, btnEl, defaultLabel = 'Copy') {
  try {
    await navigator.clipboard.writeText(text);
    if (btnEl) {
      btnEl.textContent = 'Copied!';
      setTimeout(() => {
        btnEl.textContent = defaultLabel;
      }, 1500);
    }
  } catch {
    // Fallback ignored
  }
}

function renderSignInGate(app) {
  app.innerHTML = `
    <div class="page-frame">
      <div class="admin-page">
        <div class="admin-gate-card animate-in">
          <div class="admin-gate-icon">🛡️</div>
          <h1 class="admin-title">Admin Portal</h1>
          <p class="admin-subtitle">
            Sign in with your authorized Google account to view visitor locations, Google IDs, and live website traffic.
          </p>
          <a href="/login?redirect=%2Fadmin" class="btn btn-primary">Sign In with Google</a>
          <div style="margin-top: 1rem;">
            <a href="/" class="btn-link">← Back to Digibouquet</a>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderSetupRequired(app, profile) {
  const rulesSnippet = buildFirestoreRulesSnippet(profile.email);
  app.innerHTML = `
    <div class="page-frame">
      <div class="admin-page">
        <div class="admin-gate-card admin-setup-card animate-in">
          <div class="admin-gate-icon">🔐</div>
          <h1 class="admin-title">Complete Admin Setup</h1>
          <p class="admin-subtitle">
            Admin allowlist is not configured yet. For security, visitor logs stay locked until your Google email or UID is added to environment variables.
          </p>

          <div class="admin-id-box">
            <div class="admin-id-row">
              <span>Your Signed-in Email</span>
              <code>${escapeHtml(profile.email || '—')}</code>
              <button type="button" class="btn btn-secondary btn-small" id="copy-admin-email">Copy</button>
            </div>
            <div class="admin-id-row">
              <span>Your Firebase UID</span>
              <code>${escapeHtml(profile.uid || '—')}</code>
              <button type="button" class="btn btn-secondary btn-small" id="copy-admin-uid">Copy</button>
            </div>
          </div>

          <div class="admin-instructions">
            <p><strong>1.</strong> Add this to your <code>.env</code> and Vercel Project Environment Variables, then redeploy:</p>
            <pre class="admin-code-block">VITE_ADMIN_EMAILS=${escapeHtml(profile.email || 'your-email@gmail.com')}</pre>
            <p><strong>2.</strong> In Firebase Console → <strong>Firestore Database</strong> → <strong>Rules</strong>, paste:</p>
            <pre class="admin-code-block">${escapeHtml(rulesSnippet)}</pre>
          </div>

          <div class="admin-gate-actions">
            <a href="/" class="btn btn-secondary">← Back Home</a>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('copy-admin-email')?.addEventListener('click', (e) => {
    copyText(profile.email || '', e.currentTarget);
  });
  document.getElementById('copy-admin-uid')?.addEventListener('click', (e) => {
    copyText(profile.uid || '', e.currentTarget);
  });
}

function renderAccessDenied(app, profile) {
  app.innerHTML = `
    <div class="page-frame">
      <div class="admin-page">
        <div class="admin-gate-card animate-in">
          <div class="admin-gate-icon">⛔</div>
          <h1 class="admin-title">Access Denied</h1>
          <p class="admin-subtitle">
            Signed in as <strong>${escapeHtml(profile.email || profile.name)}</strong>, which is not in the authorized admin list.
          </p>
          <div class="admin-gate-actions">
            <button type="button" class="btn btn-secondary" id="admin-switch-btn">Switch Google Account</button>
            <a href="/" class="btn btn-primary">Return Home</a>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('admin-switch-btn')?.addEventListener('click', async () => {
    await logout();
    navigate('/login?redirect=%2Fadmin');
  });
}

function getFilteredVisits() {
  const q = searchTerm.trim().toLowerCase();
  return cachedVisits.filter((v) => {
    if (activeFilter === 'signed-in' && !v.isSignedIn) return false;
    if (activeFilter === 'guests' && v.isSignedIn) return false;
    if (activeFilter === 'gps' && v.locationSource !== 'GPS Exact') return false;
    if (activeFilter === 'today' && !isVisitToday(v)) return false;

    if (!q) return true;
    const haystack = [
      v.name,
      v.email,
      v.googleId,
      v.firebaseUid,
      v.city,
      v.region,
      v.country,
      v.ip,
      v.entryPath,
      v.lastPath,
      v.os,
      v.browser,
      v.timezone,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function exportVisitsCsv(visits) {
  const headers = [
    'Visited At',
    'Visitor Name',
    'Email',
    'Google ID',
    'Firebase UID',
    'Auth Provider',
    'Location',
    'Location Source',
    'Latitude',
    'Longitude',
    'IP',
    'Timezone',
    'Visitor Local Time',
    'Duration (s)',
    'Entry Path',
    'Last Path',
    'Device',
    'OS',
    'Browser',
    'Referrer',
  ];

  const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = visits.map((v) => {
    const coords = getLocationCoordinates(v);
    return [
      v.visitedAt || '',
      v.name || '',
      v.email || '',
      v.googleId || '',
      v.firebaseUid || '',
      v.provider || 'guest',
      formatLocationLabel(v),
      v.locationSource || '',
      coords ? coords.lat : '',
      coords ? coords.lng : '',
      v.ip || '',
      v.timezone || '',
      v.visitorLocalTime || '',
      v.durationSeconds || 0,
      v.entryPath || '',
      v.lastPath || '',
      v.deviceType || '',
      v.os || '',
      v.browser || '',
      v.referrer || '',
    ].map(csvCell).join(',');
  });

  const csv = [headers.map(csvCell).join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `digibouquet-visitors-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function computeInsights(visits) {
  const uniqueVisitors = new Set(visits.map((v) => v.visitorId).filter(Boolean)).size;
  const signedInKeys = new Set(
    visits
      .filter((v) => v.isSignedIn)
      .map((v) => v.firebaseUid || v.googleId || v.email)
      .filter(Boolean)
  );
  const activeNowCount = visits.filter(isVisitActiveNow).length;
  const todayCount = visits.filter(isVisitToday).length;

  const locMap = new Map();
  const pageMap = new Map();

  visits.forEach((v) => {
    const loc = formatLocationLabel(v);
    locMap.set(loc, (locMap.get(loc) || 0) + 1);
    const page = v.entryPath || '/';
    pageMap.set(page, (pageMap.get(page) || 0) + 1);
  });

  const topLocations = [...locMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topPages = [...pageMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  return {
    totalOpens: visits.length,
    uniqueVisitors,
    signedInCount: signedInKeys.size,
    activeNowCount,
    todayCount,
    topLocations,
    topPages,
  };
}

function renderDashboardBody(profile) {
  const root = document.getElementById('admin-dashboard-root');
  if (!root) return;

  const stats = computeInsights(cachedVisits);
  const filtered = getFilteredVisits();
  const selectedVisit = filtered.find((v) => v.visitId === selectedVisitId) ||
    cachedVisits.find((v) => v.visitId === selectedVisitId) ||
    null;

  const statusBadge =
    currentSource === 'firestore'
      ? '<span class="admin-source-pill live">● Live Firestore</span>'
      : currentSource === 'loading'
        ? '<span class="admin-source-pill">Connecting…</span>'
        : currentSource === 'local'
          ? '<span class="admin-source-pill fallback">⚠ Firebase Not Configured</span>'
          : '<span class="admin-source-pill fallback">⚠ Firestore Permission / Rules Needed</span>';

  const errorBanner = firestoreError
    ? `
      <div class="admin-alert-box">
        <strong>Firestore Read Notice (${escapeHtml(firestoreError.code || 'error')}):</strong> ${escapeHtml(firestoreError.message || 'Unable to read site_visits from Firestore.')}
        <span>Your Firestore database is likely still in locked Production Mode (<code>allow read, write: if false</code>). Open <strong>⚙ Firestore Rules</strong> below, copy the rules, and publish them in <a href="https://console.firebase.google.com/project/digibouquet-e45c4/firestore/databases/-default-/rules" target="_blank" rel="noopener noreferrer" class="about-link">Firebase Console Rules ↗</a>.</span>
      </div>
    `
    : (currentSource === 'local-fallback'
      ? `
        <div class="admin-alert-box">
          <strong>Local Fallback Active:</strong> Unable to connect to Cloud Firestore yet. Click <strong>⚙ Firestore Rules</strong> and publish the security rules for <code>${escapeHtml(profile.email)}</code>.
        </div>
      `
      : '');

  const rowsHtml = filtered.length > 0
    ? filtered.map((v) => {
        const coords = getLocationCoordinates(v);
        const safePhoto = getSafePhotoUrl(v.photoURL);
        const activeNow = isVisitActiveNow(v);
        const isSelected = selectedVisitId === v.visitId;
        const avatarHtml = safePhoto
          ? `<img src="${escapeHtml(safePhoto)}" alt="" class="admin-avatar-img" referrerpolicy="no-referrer" />`
          : `<span class="admin-avatar-fallback">${v.isSignedIn ? '🌸' : '👤'}</span>`;

        const mapUrl = coords
          ? `https://www.google.com/maps?q=${encodeURIComponent(`${coords.lat},${coords.lng}`)}`
          : '';

        return `
          <tr class="admin-row ${isSelected ? 'selected' : ''}" data-visit-id="${escapeHtml(v.visitId)}">
            <td>
              <div class="admin-visitor-cell">
                ${avatarHtml}
                <div class="admin-visitor-meta">
                  <div class="admin-visitor-name">
                    <strong>${escapeHtml(v.name || 'Guest Visitor')}</strong>
                    ${activeNow ? '<span class="admin-live-dot" title="Active in last 5 minutes">LIVE</span>' : ''}
                  </div>
                  <div class="admin-visitor-sub">${escapeHtml(v.email || 'Anonymous guest')}</div>
                </div>
              </div>
            </td>
            <td>
              <div class="admin-id-cell">
                ${v.googleId ? `<div><span class="admin-mini-label">Google ID:</span> <code>${escapeHtml(v.googleId)}</code></div>` : '<span class="admin-muted">No Google ID</span>'}
                ${v.firebaseUid ? `<div class="admin-uid-sub"><span class="admin-mini-label">UID:</span> <code>${escapeHtml(v.firebaseUid.slice(0, 12))}…</code></div>` : ''}
              </div>
            </td>
            <td>
              <div class="admin-loc-cell">
                <strong>${escapeHtml(formatLocationLabel(v))}</strong>
                <div class="admin-loc-meta">
                  <span class="admin-loc-badge ${coords?.exact ? 'exact' : ''}">${escapeHtml(v.locationSource || 'Timezone')}</span>
                  ${v.ip ? `<span>IP: ${escapeHtml(v.ip)}</span>` : ''}
                </div>
                ${coords ? `
                  <div class="admin-coords-row">
                    <span>${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}${coords.accuracy ? ` (±${coords.accuracy}m)` : ''}</span>
                    <a href="${mapUrl}" target="_blank" rel="noopener noreferrer" class="about-link">Map ↗</a>
                  </div>
                ` : ''}
              </div>
            </td>
            <td>
              <div class="admin-time-cell">
                <strong>${escapeHtml(formatRelativeTime(v.visitedAt))}</strong>
                <div class="admin-time-sub">${escapeHtml(formatFullTimestamp(v.visitedAt))}</div>
                <div class="admin-time-sub">Active: ${escapeHtml(formatDuration(v.durationSeconds))} · ${escapeHtml(v.timezone || 'UTC')}</div>
              </div>
            </td>
            <td>
              <div class="admin-device-cell">
                <code>${escapeHtml(v.entryPath || '/')}${v.lastPath && v.lastPath !== v.entryPath ? ` → ${escapeHtml(v.lastPath)}` : ''}</code>
                <div class="admin-time-sub">${escapeHtml([v.deviceType, v.os, v.browser].filter(Boolean).join(' · '))}</div>
              </div>
            </td>
            <td>
              <div class="admin-row-actions">
                <button type="button" class="btn btn-secondary btn-small admin-inspect-btn" data-inspect-id="${escapeHtml(v.visitId)}">Details</button>
              </div>
            </td>
          </tr>
        `;
      }).join('')
    : `
      <tr>
        <td colspan="6" class="admin-empty-cell">No matching visitor records yet.</td>
      </tr>
    `;

  const inspectorHtml = selectedVisit
    ? (() => {
        const coords = getLocationCoordinates(selectedVisit);
        const mapUrl = coords
          ? `https://www.google.com/maps?q=${encodeURIComponent(`${coords.lat},${coords.lng}`)}`
          : '';
        return `
          <section class="admin-inspector-card animate-in" aria-label="Selected visitor details">
            <div class="admin-inspector-head">
              <div>
                <h3>${escapeHtml(selectedVisit.name || 'Guest Visitor')}</h3>
                <p>${escapeHtml(selectedVisit.email || 'Not signed in')} · Visit ID: <code>${escapeHtml(selectedVisit.visitId)}</code></p>
              </div>
              <div class="admin-inspector-actions">
                <button type="button" class="btn btn-secondary btn-small" id="admin-delete-visit" data-delete-id="${escapeHtml(selectedVisit.visitId)}">Delete Record</button>
                <button type="button" class="btn btn-secondary btn-small" id="admin-close-inspector">Close ×</button>
              </div>
            </div>
            <div class="admin-inspector-grid">
              <div><span>Google Provider ID</span><strong>${escapeHtml(selectedVisit.googleId || '—')}</strong></div>
              <div><span>Firebase UID</span><strong>${escapeHtml(selectedVisit.firebaseUid || '—')}</strong></div>
              <div><span>Location</span><strong>${escapeHtml(formatLocationLabel(selectedVisit))}</strong></div>
              <div><span>Coordinates</span><strong>${coords ? `${coords.lat}, ${coords.lng}` : '—'} ${mapUrl ? `<a href="${mapUrl}" target="_blank" rel="noopener noreferrer" class="about-link">(Open Maps ↗)</a>` : ''}</strong></div>
              <div><span>IP / ISP</span><strong>${escapeHtml([selectedVisit.ip, selectedVisit.isp].filter(Boolean).join(' · ') || '—')}</strong></div>
              <div><span>Opened At</span><strong>${escapeHtml(formatFullTimestamp(selectedVisit.visitedAt))}</strong></div>
              <div><span>Visitor Local Time</span><strong>${escapeHtml(selectedVisit.visitorLocalTime || '—')} (${escapeHtml(selectedVisit.timezone || '—')})</strong></div>
              <div><span>Last Active / Duration</span><strong>${escapeHtml(formatRelativeTime(selectedVisit.lastActiveAt))} · ${escapeHtml(formatDuration(selectedVisit.durationSeconds))}</strong></div>
              <div><span>Pages Visited</span><strong>${escapeHtml((selectedVisit.pathsVisited || [selectedVisit.entryPath || '/']).join(' → '))}</strong></div>
              <div><span>Referrer</span><strong>${escapeHtml(selectedVisit.referrer || 'Direct')}</strong></div>
              <div><span>Device &amp; Screen</span><strong>${escapeHtml([selectedVisit.deviceType, selectedVisit.os, selectedVisit.browser, selectedVisit.screen].filter(Boolean).join(' · '))}</strong></div>
              <div><span>Language</span><strong>${escapeHtml(selectedVisit.language || '—')}</strong></div>
            </div>
          </section>
        `;
      })()
    : '';

  root.innerHTML = `
    <div class="admin-topbar">
      <div>
        <div class="admin-title-row">
          <h1 class="admin-title">Admin Visitor Portal</h1>
          ${statusBadge}
        </div>
        <p class="admin-subtitle">Signed in as <strong>${escapeHtml(profile.name)}</strong> (${escapeHtml(profile.email)})</p>
      </div>
      <div class="admin-topbar-actions">
        <button type="button" class="btn btn-secondary btn-small" id="admin-test-visit-btn">🧪 Log Test Visit</button>
        <button type="button" class="btn btn-secondary btn-small" id="admin-refresh-btn">↻ Refresh</button>
        <button type="button" class="btn btn-secondary btn-small" id="admin-export-btn">⬇ Export CSV</button>
        <button type="button" class="btn btn-secondary btn-small" id="admin-rules-toggle">⚙ Firestore Rules</button>
        <button type="button" class="btn btn-secondary btn-small admin-logout-btn" id="admin-logout-btn">Logout</button>
      </div>
    </div>

    ${errorBanner}

    <div id="admin-rules-panel" class="admin-rules-panel" hidden>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap;">
        <p style="margin:0;">Paste these rules in <strong>Firebase Console → Firestore Database → Rules</strong> (or open <a href="https://console.firebase.google.com/project/digibouquet-e45c4/firestore/databases/-default-/rules" target="_blank" rel="noopener noreferrer" class="about-link">Rules directly ↗</a>) and click <strong>Publish</strong>:</p>
        <button type="button" class="btn btn-secondary btn-small" id="admin-copy-rules-btn">Copy Rules</button>
      </div>
      <pre class="admin-code-block">${escapeHtml(buildFirestoreRulesSnippet(profile.email))}</pre>
    </div>

    <div class="admin-kpi-grid">
      <div class="admin-kpi-card">
        <span class="admin-kpi-label">Total Website Opens</span>
        <strong class="admin-kpi-value">${stats.totalOpens}</strong>
        <small>${stats.todayCount} today</small>
      </div>
      <div class="admin-kpi-card">
        <span class="admin-kpi-label">Unique Visitors</span>
        <strong class="admin-kpi-value">${stats.uniqueVisitors}</strong>
        <small>Distinct browsers/devices</small>
      </div>
      <div class="admin-kpi-card">
        <span class="admin-kpi-label">Google Signed-In Users</span>
        <strong class="admin-kpi-value">${stats.signedInCount}</strong>
        <small>With name &amp; Google ID</small>
      </div>
      <div class="admin-kpi-card">
        <span class="admin-kpi-label">Active Now (5m)</span>
        <strong class="admin-kpi-value">${stats.activeNowCount}</strong>
        <small>Live open sessions</small>
      </div>
    </div>

    <div class="admin-insights-grid">
      <div class="admin-insight-card">
        <h3>Top Locations</h3>
        ${stats.topLocations.length > 0 ? stats.topLocations.map(([label, count]) => `
          <div class="admin-bar-row">
            <span>${escapeHtml(label)}</span>
            <strong>${count}</strong>
          </div>
        `).join('') : '<p class="admin-muted">No location data yet</p>'}
      </div>
      <div class="admin-insight-card">
        <h3>Top Entry Pages</h3>
        ${stats.topPages.length > 0 ? stats.topPages.map(([label, count]) => `
          <div class="admin-bar-row">
            <code>${escapeHtml(label)}</code>
            <strong>${count}</strong>
          </div>
        `).join('') : '<p class="admin-muted">No page data yet</p>'}
      </div>
    </div>

    <div class="admin-toolbar">
      <input
        type="search"
        id="admin-search-input"
        class="admin-search-input"
        placeholder="Search by name, email, Google ID, city, IP, or path…"
        value="${escapeHtml(searchTerm)}"
      />
      <div class="admin-filter-pills">
        ${[
          ['all', 'All'],
          ['signed-in', 'Google Signed-In'],
          ['guests', 'Guests'],
          ['gps', 'Exact GPS'],
          ['today', 'Today'],
        ].map(([key, label]) => `
          <button type="button" class="admin-filter-pill ${activeFilter === key ? 'active' : ''}" data-filter="${key}">${label}</button>
        `).join('')}
      </div>
    </div>

    ${inspectorHtml}

    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th>Visitor</th>
            <th>Google ID &amp; UID</th>
            <th>Location</th>
            <th>Visit Time</th>
            <th>Page &amp; Device</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('admin-test-visit-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Logging…';
    const result = await triggerTestVisitRecord();
    if (result?.writeError) {
      firestoreError = result.writeError;
    }
    const res = await fetchAllVisits();
    cachedVisits = res.visits;
    currentSource = res.source;
    if (res.error) firestoreError = res.error;
    renderDashboardBody(profile);
  });

  document.getElementById('admin-refresh-btn')?.addEventListener('click', async () => {
    const res = await fetchAllVisits();
    cachedVisits = res.visits;
    currentSource = res.source;
    firestoreError = res.error;
    renderDashboardBody(profile);
  });

  document.getElementById('admin-export-btn')?.addEventListener('click', () => {
    exportVisitsCsv(filtered);
  });

  document.getElementById('admin-rules-toggle')?.addEventListener('click', () => {
    const panel = document.getElementById('admin-rules-panel');
    if (panel) panel.hidden = !panel.hidden;
  });

  document.getElementById('admin-copy-rules-btn')?.addEventListener('click', (e) => {
    copyText(buildFirestoreRulesSnippet(profile.email), e.currentTarget, 'Copy Rules');
  });

  document.getElementById('admin-logout-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Logging out…';
    cleanupSubscription();
    cachedVisits = [];
    selectedVisitId = '';
    firestoreError = null;
    await logout();
    navigate('/login?redirect=%2Fadmin', { replace: true });
  });

  const searchInput = document.getElementById('admin-search-input');
  searchInput?.addEventListener('input', (e) => {
    searchTerm = e.target.value;
    const cursorPos = e.target.selectionStart;
    renderDashboardBody(profile);
    const nextInput = document.getElementById('admin-search-input');
    if (nextInput) {
      nextInput.focus();
      if (cursorPos !== null) nextInput.setSelectionRange(cursorPos, cursorPos);
    }
  });

  root.querySelectorAll('.admin-filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter || 'all';
      renderDashboardBody(profile);
    });
  });

  root.querySelectorAll('.admin-inspect-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.inspectId || '';
      selectedVisitId = selectedVisitId === id ? '' : id;
      renderDashboardBody(profile);
    });
  });

  document.getElementById('admin-close-inspector')?.addEventListener('click', () => {
    selectedVisitId = '';
    renderDashboardBody(profile);
  });

  document.getElementById('admin-delete-visit')?.addEventListener('click', async (e) => {
    const id = e.currentTarget.dataset.deleteId;
    if (!id) return;
    await deleteVisitRecord(id);
    cachedVisits = cachedVisits.filter((v) => v.visitId !== id);
    if (selectedVisitId === id) selectedVisitId = '';
    renderDashboardBody(profile);
  });
}

export function renderAdmin(app) {
  cleanupSubscription();
  const profile = getProfile();

  if (!profile) {
    renderSignInGate(app);
    return;
  }

  if (!hasAdminAllowlistConfigured()) {
    renderSetupRequired(app, profile);
    return;
  }

  if (!isAdminUser(profile)) {
    renderAccessDenied(app, profile);
    return;
  }

  app.innerHTML = `
    <div class="page-frame">
      <div class="admin-page">
        <div id="admin-dashboard-root"></div>
      </div>
    </div>
  `;

  currentSource = 'loading';
  firestoreError = null;
  renderDashboardBody(profile);

  activeUnsubscribe = subscribeVisits(
    (visits, source) => {
      cachedVisits = visits;
      currentSource = source;
      if (source === 'firestore') {
        firestoreError = null;
      }
      renderDashboardBody(profile);
    },
    (err) => {
      firestoreError = err;
    }
  );
}
