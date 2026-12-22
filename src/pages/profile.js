import { navigate, sanitizeInternalPath } from '../router.js';
import {
  getProfile,
  logout,
  getAvatarEmojis,
  signInWithGoogle,
  signInWithApple,
  updateProfileBadge,
  formatAuthError,
  isAdminUser,
} from '../utils/auth.js';
import {
  isFirebaseConfigured,
  hasEnvFirebaseConfig,
  saveFirebaseConfig,
  clearStoredFirebaseConfig,
  getFirebaseConfig,
} from '../utils/firebase.js';
import { getSavedBouquets, getBouquetCount, deleteSavedBouquet, buildViewUrl, buildBuilderUrl } from './bouquet.js';
import { updateNavbarAuth } from '../components/navbar.js';

const GOOGLE_G_SVG = `
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.25-.97 2.31-2.06 3.02l3.33 2.58c1.94-1.79 3.06-4.43 3.06-7.55 0-.72-.06-1.41-.19-2.08H12z"/>
    <path fill="#34A853" d="M12 22c2.78 0 5.11-.92 6.81-2.49l-3.33-2.58c-.92.62-2.1.99-3.48.99-2.67 0-4.94-1.8-5.75-4.23H2.8v2.66C4.49 19.72 7.97 22 12 22z"/>
    <path fill="#FBBC05" d="M6.25 13.69c-.21-.62-.33-1.29-.33-1.99s.12-1.37.33-1.99V7.05H2.8A9.98 9.98 0 0 0 1.75 11.7c0 1.61.39 3.14 1.05 4.65l3.45-2.66z"/>
    <path fill="#4285F4" d="M12 5.48c1.51 0 2.86.52 3.93 1.54l2.95-2.95C17.1 2.41 14.78 1.5 12 1.5 7.97 1.5 4.49 3.78 2.8 7.05l3.45 2.66c.81-2.43 3.08-4.23 5.75-4.23z"/>
  </svg>
`;

const APPLE_SVG = `
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"/>
  </svg>
`;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseFirebaseSnippet(raw) {
  const text = raw.trim();
  if (!text) return null;

  // Try strict JSON first
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    // Fall through to JS object literal extraction
  }

  const keys = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
  const result = {};
  keys.forEach((key) => {
    const match = text.match(new RegExp(`${key}\\s*:\\s*["']([^"']+)["']`));
    if (match) result[key] = match[1];
  });
  return Object.keys(result).length > 0 ? result : null;
}

function showDevModeNotification(text) {
  const existing = document.getElementById('dev-mode-toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'dev-mode-toast';
  toast.className = 'share-toast dev-mode-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.textContent = text;
  document.body.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add('visible'));
  setTimeout(() => {
    toast.classList.remove('visible');
    setTimeout(() => toast.remove(), 300);
  }, 3200);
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

export function renderLogin(app, params = new URLSearchParams()) {
  const profile = getProfile();
  const redirectTarget = sanitizeInternalPath(params.get('redirect'), '/profile');
  const reason = params.get('reason') || '';
  if (profile) {
    navigate(redirectTarget, { replace: true });
    return;
  }

  renderSignIn(app, redirectTarget, reason);
}

export function renderProfile(app, params = new URLSearchParams()) {
  const profile = getProfile();
  if (profile) {
    renderProfileView(app, profile);
  } else {
    const redirectTarget = sanitizeInternalPath(params.get('redirect'), '/profile');
    const reason = params.get('reason') || '';
    renderSignIn(app, redirectTarget, reason);
  }
}

function renderSignIn(app, redirectTarget = '/profile', reason = '') {
  const configured = isFirebaseConfigured();
  const existingCfg = getFirebaseConfig();
  const requiresLoginForCreate = reason === 'create' || redirectTarget.startsWith('/bouquet');

  app.innerHTML = `
    <div class="page-frame">
      <div class="profile-page">
        <div class="builder-header">
          <a href="/" class="logo logo-small">Digibouquet</a>
        </div>

        <div class="signin-card animate-in">
          <div class="signin-avatar-preview">💐</div>
          <h1 class="signin-title">Sign In to Digibouquet</h1>
          <p class="signin-subtitle">
            Continue with Google or Apple to create bouquets, save them to your garden, and like community creations.
          </p>

          ${requiresLoginForCreate ? `
            <div class="auth-notice-box" role="status">
              🌸 Please sign in with Google or Apple first to create and arrange a bouquet.
            </div>
          ` : ''}

          <div id="auth-error-box" class="auth-error-box" hidden></div>

          <div class="signin-providers-stack">
            <button type="button" class="google-signin-btn" id="btn-google-signin">
              ${GOOGLE_G_SVG}
              <span id="google-btn-label">Continue with Google</span>
            </button>
            <button type="button" class="apple-signin-btn" id="btn-apple-signin">
              ${APPLE_SVG}
              <span id="apple-btn-label">Continue with Apple</span>
            </button>
          </div>

          ${!hasEnvFirebaseConfig() ? `
            <div class="firebase-setup-wrap">
              <button type="button" class="btn-link firebase-setup-toggle" id="btn-toggle-fb-setup">
                ${configured ? '⚙️ Update Firebase Config' : '⚙️ Configure Firebase Google Auth'}
              </button>

              <div class="firebase-setup-panel" id="firebase-setup-panel" ${configured ? 'hidden' : ''}>
                <p class="firebase-setup-hint">
                  Paste your Firebase Web App config (from Firebase Console → Project Settings) or add <code>VITE_FIREBASE_*</code> variables to <code>.env</code>. Make sure <strong>Google</strong> is enabled under Authentication → Sign-in method.
                </p>

                <div class="signin-field">
                  <label for="fb-snippet">Quick Paste (firebaseConfig JSON or JS snippet)</label>
                  <textarea
                    id="fb-snippet"
                    class="signin-input firebase-snippet-input"
                    rows="3"
                    placeholder='{ "apiKey": "...", "authDomain": "...", "projectId": "...", "appId": "..." }'
                  ></textarea>
                </div>

                <form id="firebase-config-form" class="firebase-config-form">
                  <div class="signin-field">
                    <label for="fb-api-key">API Key</label>
                    <input id="fb-api-key" class="signin-input" type="text" value="${escapeHtml(existingCfg.apiKey)}" placeholder="AIza..." required />
                  </div>
                  <div class="signin-field">
                    <label for="fb-auth-domain">Auth Domain</label>
                    <input id="fb-auth-domain" class="signin-input" type="text" value="${escapeHtml(existingCfg.authDomain)}" placeholder="your-app.firebaseapp.com" required />
                  </div>
                  <div class="signin-field">
                    <label for="fb-project-id">Project ID</label>
                    <input id="fb-project-id" class="signin-input" type="text" value="${escapeHtml(existingCfg.projectId)}" placeholder="your-project-id" required />
                  </div>
                  <div class="signin-field">
                    <label for="fb-app-id">App ID</label>
                    <input id="fb-app-id" class="signin-input" type="text" value="${escapeHtml(existingCfg.appId)}" placeholder="1:123456:web:abcdef" required />
                  </div>
                  <div class="firebase-config-actions">
                    <button type="submit" class="btn btn-secondary btn-small">Save Firebase Config</button>
                    ${configured ? '<button type="button" class="btn-link" id="btn-clear-fb-cfg">Reset</button>' : ''}
                  </div>
                </form>
              </div>
            </div>
          ` : ''}

          <div class="signin-footer-links">
            <a href="/garden" class="btn-link">Explore Garden as Guest</a>
          </div>
        </div>
      </div>
    </div>
  `;

  const errorBox = document.getElementById('auth-error-box');
  const googleBtn = document.getElementById('btn-google-signin');
  const googleLabel = document.getElementById('google-btn-label');
  const appleBtn = document.getElementById('btn-apple-signin');
  const appleLabel = document.getElementById('apple-btn-label');

  function showError(msg, isDevNotice = false) {
    errorBox.textContent = msg;
    errorBox.className = isDevNotice ? 'auth-notice-box' : 'auth-error-box';
    errorBox.hidden = false;
  }

  function clearError() {
    errorBox.textContent = '';
    errorBox.hidden = true;
  }

  function bindProviderButton({ button, labelEl, signInFn, busyText, defaultText }) {
    button.addEventListener('click', async () => {
      clearError();
      if (!isFirebaseConfigured()) {
        const panel = document.getElementById('firebase-setup-panel');
        if (panel) panel.hidden = false;
        showError('Please configure your Firebase Web App credentials first.');
        return;
      }

      googleBtn.disabled = true;
      appleBtn.disabled = true;
      labelEl.textContent = busyText;

      try {
        const profile = await signInFn();
        if (profile) {
          updateNavbarAuth();
          const safeTarget = sanitizeInternalPath(redirectTarget, '/profile');
          navigate(safeTarget === '/login' ? '/profile' : safeTarget, { replace: true });
        }
      } catch (err) {
        const isDev = err?.code === 'auth/apple-dev-mode';
        const message = formatAuthError(err);
        showError(message, isDev);
        if (isDev) {
          showDevModeNotification(`🍎 ${message}`);
        }
        googleBtn.disabled = false;
        appleBtn.disabled = false;
        labelEl.textContent = defaultText;
      }
    });
  }

  bindProviderButton({
    button: googleBtn,
    labelEl: googleLabel,
    signInFn: signInWithGoogle,
    busyText: 'Connecting to Google...',
    defaultText: 'Continue with Google',
  });

  bindProviderButton({
    button: appleBtn,
    labelEl: appleLabel,
    signInFn: signInWithApple,
    busyText: 'Connecting to Apple...',
    defaultText: 'Continue with Apple',
  });

  const toggleBtn = document.getElementById('btn-toggle-fb-setup');
  const panel = document.getElementById('firebase-setup-panel');
  if (toggleBtn && panel) {
    toggleBtn.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
    });
  }

  const snippetInput = document.getElementById('fb-snippet');
  if (snippetInput) {
    snippetInput.addEventListener('input', () => {
      const parsed = parseFirebaseSnippet(snippetInput.value);
      if (!parsed) return;
      if (parsed.apiKey) document.getElementById('fb-api-key').value = parsed.apiKey;
      if (parsed.authDomain) document.getElementById('fb-auth-domain').value = parsed.authDomain;
      if (parsed.projectId) document.getElementById('fb-project-id').value = parsed.projectId;
      if (parsed.appId) document.getElementById('fb-app-id').value = parsed.appId;
    });
  }

  const cfgForm = document.getElementById('firebase-config-form');
  if (cfgForm) {
    cfgForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearError();
      const snippetParsed = parseFirebaseSnippet(snippetInput?.value || '') || {};
      try {
        await saveFirebaseConfig({
          ...snippetParsed,
          apiKey: document.getElementById('fb-api-key').value,
          authDomain: document.getElementById('fb-auth-domain').value,
          projectId: document.getElementById('fb-project-id').value,
          appId: document.getElementById('fb-app-id').value,
        });
        renderSignIn(app, redirectTarget);
      } catch (err) {
        showError(err.message || 'Invalid Firebase configuration.');
      }
    });
  }

  const clearBtn = document.getElementById('btn-clear-fb-cfg');
  if (clearBtn) {
    clearBtn.addEventListener('click', async () => {
      await clearStoredFirebaseConfig();
      renderSignIn(app, redirectTarget);
    });
  }
}

function renderProfileView(app, profile) {
  const savedBouquets = getSavedBouquets();
  const bouquetCount = Math.max(getBouquetCount(), savedBouquets.length);
  const likeCount = countLikes();
  const emojis = getAvatarEmojis();
  const memberSince = new Date(profile.createdAt || Date.now()).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const safePhoto = getSafePhotoUrl(profile.photoURL);
  const avatarVisual = safePhoto
    ? `<div class="profile-avatar-wrap">
         <img src="${escapeHtml(safePhoto)}" alt="${escapeHtml(profile.name)}" class="profile-avatar-img" referrerpolicy="no-referrer" />
         <span class="profile-avatar-badge" title="Your floral badge">${escapeHtml(profile.avatar || '🌸')}</span>
       </div>`
    : `<div class="profile-avatar-large">${escapeHtml(profile.avatar || '🌸')}</div>`;

  app.innerHTML = `
    <div class="page-frame">
      <div class="profile-page">
        <div class="builder-header">
          <a href="/" class="logo logo-small">Digibouquet</a>
        </div>

        <div class="profile-card animate-in">
          ${avatarVisual}
          <h1 class="profile-name">${escapeHtml(profile.name)}</h1>
          ${profile.email ? `<p class="profile-email">${escapeHtml(profile.email)}</p>` : ''}
          <div class="profile-provider-pill">
            ${profile.provider === 'apple' ? APPLE_SVG : GOOGLE_G_SVG}
            <span>Signed in with ${profile.provider === 'apple' ? 'Apple' : 'Google'}</span>
          </div>
          <p class="profile-member-since">Member since ${escapeHtml(memberSince)}</p>
          ${isAdminUser(profile) ? `
            <div style="margin: 0.75rem 0 0.25rem;">
              <a href="/admin" class="btn btn-secondary btn-small">🛡️ Open Admin Portal</a>
            </div>
          ` : ''}

          <div class="profile-stats">
            <div class="profile-stat">
              <span class="profile-stat-value">${bouquetCount}</span>
              <span class="profile-stat-label">Bouquets</span>
            </div>
            <div class="profile-stat">
              <span class="profile-stat-value">${savedBouquets.length}</span>
              <span class="profile-stat-label">Saved</span>
            </div>
            <div class="profile-stat">
              <span class="profile-stat-value">${likeCount}</span>
              <span class="profile-stat-label">Likes</span>
            </div>
          </div>

          <div class="profile-badge-picker">
            <span class="profile-badge-label">Floral Badge</span>
            <div class="avatar-grid avatar-grid-compact">
              ${emojis.slice(0, 12).map((emoji) => `
                <button
                  type="button"
                  class="avatar-option ${emoji === profile.avatar ? 'selected' : ''}"
                  data-avatar="${emoji}"
                  aria-label="Select ${emoji} badge"
                >${emoji}</button>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="profile-history animate-in" style="animation-delay: 0.12s;">
          <h2 class="section-title" style="margin-bottom: 1rem;">My Bouquet History (${savedBouquets.length})</h2>
          ${savedBouquets.length > 0 ? `
            <div class="profile-history-list">
              ${savedBouquets.map((b) => {
    const date = new Date(b.date).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
    });
    const flowerNames = [...new Set(b.flowers || [])].map((id) => id.charAt(0).toUpperCase() + id.slice(1));
    const viewHref = buildViewUrl(b);
    const editHref = buildBuilderUrl(b);
    const recipientPart = b.to ? `To ${b.to} · ` : '';
    const msgPart = b.message ? ` · "${b.message}"` : '';
    return `
                <div class="history-item">
                  <div class="history-item-icon">${escapeHtml(profile.avatar || '💐')}</div>
                  <div class="history-item-details">
                    <span class="history-item-flowers">${escapeHtml(recipientPart)}${escapeHtml(flowerNames.join(', '))}</span>
                    <span class="history-item-date">${escapeHtml(date)}${escapeHtml(msgPart)}</span>
                  </div>
                  <div class="history-item-actions">
                    <a href="${escapeHtml(editHref)}" class="history-link">Edit</a>
                    <a href="${escapeHtml(viewHref)}" class="history-link">Open</a>
                    <button type="button" class="history-link history-delete-btn" data-delete-id="${b.id}" title="Delete bouquet">×</button>
                  </div>
                </div>
              `;
  }).join('')}
            </div>
          ` : `
            <p class="signin-subtitle" style="margin-bottom: 0;">
              No bouquets saved yet—build your first bouquet and it will automatically appear here!
            </p>
          `}
        </div>

        <div class="profile-actions animate-in" style="animation-delay: 0.2s;">
          <a href="/bouquet?mode=color" class="btn btn-primary">Build a Bouquet</a>
          <a href="/garden?tab=my" class="btn btn-secondary">My Garden</a>
          <button class="btn btn-secondary btn-logout" id="btn-logout" type="button">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -2px; margin-right: 4px;"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            Sign Out
          </button>
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll('.avatar-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      const updated = updateProfileBadge(btn.dataset.avatar);
      if (updated) {
        updateNavbarAuth();
        renderProfileView(app, updated);
      }
    });
  });

  document.querySelectorAll('.history-delete-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.deleteId);
      if (Number.isFinite(id)) {
        deleteSavedBouquet(id);
        renderProfileView(app, getProfile() || profile);
      }
    });
  });

  document.getElementById('btn-logout').addEventListener('click', async () => {
    await logout();
    updateNavbarAuth();
    navigate('/login', { replace: true });
  });
}

function countLikes() {
  let count = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('liked_bouquet_') && localStorage.getItem(key) === 'true') {
      count++;
    }
  }
  return count;
}

export function initProfileButton() {
  updateNavbarAuth();
}

export function updateHeaderProfileButton() {
  updateNavbarAuth();
}

// Login prompt modal with Google & Apple Sign-In
export function showLoginPrompt(message, onSuccess) {
  const existing = document.getElementById('login-prompt');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'login-prompt';
  modal.className = 'login-prompt-overlay';
  modal.innerHTML = `
    <div class="login-prompt-card" role="dialog" aria-modal="true" aria-label="Sign in">
      <button class="login-prompt-close" id="prompt-close" type="button" aria-label="Close">×</button>
      <div class="login-prompt-icon">🌸</div>
      <p class="login-prompt-text">${escapeHtml(message || 'Sign in with Google or Apple to save your bouquets and like others!')}</p>
      <div id="prompt-error" class="auth-error-box" hidden></div>
      <div class="signin-providers-stack">
        <button class="google-signin-btn" id="prompt-google-signin" type="button">
          ${GOOGLE_G_SVG}
          <span>Continue with Google</span>
        </button>
        <button class="apple-signin-btn" id="prompt-apple-signin" type="button">
          ${APPLE_SVG}
          <span>Continue with Apple</span>
        </button>
      </div>
      <button class="btn-link" id="prompt-cancel" type="button" style="margin-top: 0.75rem;">Maybe Later</button>
    </div>
  `;
  document.body.appendChild(modal);

  requestAnimationFrame(() => modal.classList.add('visible'));

  const closePrompt = () => {
    modal.classList.remove('visible');
    setTimeout(() => modal.remove(), 220);
  };

  const gBtn = document.getElementById('prompt-google-signin');
  const aBtn = document.getElementById('prompt-apple-signin');
  const errBox = document.getElementById('prompt-error');

  function bindModalProvider(btn, signInFn, defaultLabel) {
    btn.addEventListener('click', async () => {
      if (!isFirebaseConfigured()) {
        closePrompt();
        const redirect = encodeURIComponent(window.location.pathname + window.location.search);
        navigate(`/login?redirect=${redirect}`);
        return;
      }

      gBtn.disabled = true;
      aBtn.disabled = true;
      btn.querySelector('span').textContent = 'Signing in...';
      errBox.hidden = true;

      try {
        const profile = await signInFn();
        if (profile) {
          updateNavbarAuth();
          closePrompt();
          if (typeof onSuccess === 'function') {
            onSuccess(profile);
          }
        }
      } catch (err) {
        const isDev = err?.code === 'auth/apple-dev-mode';
        const msg = formatAuthError(err);
        errBox.className = isDev ? 'auth-notice-box' : 'auth-error-box';
        errBox.textContent = msg;
        errBox.hidden = false;
        if (isDev) {
          showDevModeNotification(`🍎 ${msg}`);
        }
        gBtn.disabled = false;
        aBtn.disabled = false;
        btn.querySelector('span').textContent = defaultLabel;
      }
    });
  }

  bindModalProvider(gBtn, signInWithGoogle, 'Continue with Google');
  bindModalProvider(aBtn, signInWithApple, 'Continue with Apple');

  document.getElementById('prompt-close').addEventListener('click', closePrompt);
  document.getElementById('prompt-cancel').addEventListener('click', closePrompt);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closePrompt();
  });
}
