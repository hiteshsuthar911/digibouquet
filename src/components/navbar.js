import { getCurrentPath, navigate } from '../router.js';
import { getProfile, subscribeAuth } from '../utils/auth.js';
import { toggleTheme } from '../theme.js';
import { toggleMute, isAudioMuted } from '../utils/audio.js';

const MOON_SVG = `<svg class="icon-moon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
const SUN_SVG = `<svg class="icon-sun" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
const SOUND_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`;
const MUTE_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;

const NAV_ITEMS = [
  { path: '/', label: 'Home' },
  { path: '/bouquet', href: '/bouquet?mode=color', label: 'Build' },
  { path: '/garden', label: 'Garden' },
  { path: '/about', label: 'About' },
];

function escapeHtml(str) {
  return String(str || '')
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

export function initNavbar() {
  if (document.getElementById('site-nav')) return;

  const nav = document.createElement('header');
  nav.id = 'site-nav';
  nav.className = 'site-nav';
  nav.innerHTML = `
    <div class="site-nav-inner">
      <a href="/" class="site-nav-brand">Digibouquet</a>
      <nav class="site-nav-links" aria-label="Primary navigation">
        ${NAV_ITEMS.map((item) => `
          <a
            href="${item.href || item.path}"
            class="site-nav-link"
            data-nav-path="${item.path}"
          >${item.label}</a>
        `).join('')}
      </nav>
      <div class="site-nav-actions">
        <button id="mute-toggle" class="nav-icon-btn" type="button" aria-label="Toggle sound effects" title="Toggle sound">
          ${isAudioMuted() ? MUTE_SVG : SOUND_SVG}
        </button>
        <button id="theme-toggle" class="nav-icon-btn" type="button" aria-label="Toggle dark/light mode" title="Toggle theme">
          ${MOON_SVG}${SUN_SVG}
        </button>
        <button id="profile-btn" class="nav-auth-btn" type="button"></button>
      </div>
    </div>
  `;

  document.body.prepend(nav);

  document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
  document.getElementById('mute-toggle').addEventListener('click', () => {
    const muted = toggleMute();
    document.getElementById('mute-toggle').innerHTML = muted ? MUTE_SVG : SOUND_SVG;
  });

  document.getElementById('profile-btn').addEventListener('click', () => {
    const profile = getProfile();
    navigate(profile ? '/profile' : '/login');
  });

  window.addEventListener('digibouquet:route-change', updateActiveNavLink);
  subscribeAuth(() => updateNavbarAuth());

  updateActiveNavLink();
  updateNavbarAuth();
}

export function updateActiveNavLink() {
  const current = getCurrentPath();
  document.querySelectorAll('.site-nav-link').forEach((link) => {
    const navPath = link.getAttribute('data-nav-path');
    const isActive = navPath === current || (navPath === '/bouquet' && current === '/bouquet');
    link.classList.toggle('active', isActive);
    if (isActive) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

export function updateNavbarAuth() {
  const btn = document.getElementById('profile-btn');
  if (!btn) return;

  const profile = getProfile();
  if (profile) {
    const firstName = escapeHtml((profile.name || 'Profile').split(' ')[0]);
    const safePhoto = getSafePhotoUrl(profile.photoURL);
    const avatarHtml = safePhoto
      ? `<img src="${escapeHtml(safePhoto)}" alt="${escapeHtml(profile.name)}" class="nav-auth-avatar-img" referrerpolicy="no-referrer" />`
      : `<span class="nav-auth-avatar-emoji">${escapeHtml(profile.avatar || '🌸')}</span>`;

    btn.classList.add('signed-in');
    btn.innerHTML = `${avatarHtml}<span class="nav-auth-name">${firstName}</span>`;
    btn.setAttribute('aria-label', `Profile: ${profile.name}`);
    btn.title = `${profile.name}${profile.email ? ` (${profile.email})` : ''}`;
  } else {
    btn.classList.remove('signed-in');
    btn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.25-.97 2.31-2.06 3.02l3.33 2.58c1.94-1.79 3.06-4.43 3.06-7.55 0-.72-.06-1.41-.19-2.08H12z"/>
        <path fill="#34A853" d="M12 22c2.78 0 5.11-.92 6.81-2.49l-3.33-2.58c-.92.62-2.1.99-3.48.99-2.67 0-4.94-1.8-5.75-4.23H2.8v2.66C4.49 19.72 7.97 22 12 22z"/>
        <path fill="#FBBC05" d="M6.25 13.69c-.21-.62-.33-1.29-.33-1.99s.12-1.37.33-1.99V7.05H2.8A9.98 9.98 0 0 0 1.75 11.7c0 1.61.39 3.14 1.05 4.65l3.45-2.66z"/>
        <path fill="#4285F4" d="M12 5.48c1.51 0 2.86.52 3.93 1.54l2.95-2.95C17.1 2.41 14.78 1.5 12 1.5 7.97 1.5 4.49 3.78 2.8 7.05l3.45 2.66c.81-2.43 3.08-4.23 5.75-4.23z"/>
      </svg>
      <span>Sign in</span>
    `;
    btn.setAttribute('aria-label', 'Sign in with Google');
    btn.title = 'Sign in with Google';
  }
}
