import { getCurrentPath, navigate } from '../router.js';
import { getProfile, subscribeAuth } from '../utils/auth.js';
import { toggleTheme } from '../theme.js';
import { toggleMute, isAudioMuted } from '../utils/audio.js';

const MOON_SVG = `<svg class="icon-moon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
const SUN_SVG = `<svg class="icon-sun" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
const SOUND_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`;
const MUTE_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;

const NAV_ITEMS = [
  { path: '/', label: 'Home', subtitle: 'Start fresh' },
  { path: '/bouquet', href: '/bouquet?mode=color', label: 'Build', subtitle: 'Craft a bouquet' },
  { path: '/garden', label: 'Garden', subtitle: 'Community & saved' },
  { path: '/about', label: 'About', subtitle: 'Tips & meanings' },
];

let isMenuOpen = false;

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

function setFullscreenMenuOpen(open) {
  isMenuOpen = Boolean(open);
  const overlay = document.getElementById('fullscreen-nav-overlay');
  const toggleBtn = document.getElementById('nav-menu-toggle');
  if (!overlay || !toggleBtn) return;

  overlay.classList.toggle('open', isMenuOpen);
  overlay.setAttribute('aria-hidden', String(!isMenuOpen));
  toggleBtn.classList.toggle('open', isMenuOpen);
  toggleBtn.setAttribute('aria-expanded', String(isMenuOpen));
  toggleBtn.setAttribute('aria-label', isMenuOpen ? 'Close menu' : 'Open menu');
  document.body.classList.toggle('nav-menu-locked', isMenuOpen);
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
          ><span>${item.label}</span></a>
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
        <button
          id="nav-menu-toggle"
          class="nav-menu-toggle"
          type="button"
          aria-label="Open menu"
          aria-expanded="false"
          aria-controls="fullscreen-nav-overlay"
        >
          <span class="hamburger-line"></span>
          <span class="hamburger-line"></span>
          <span class="hamburger-line"></span>
        </button>
      </div>
    </div>
  `;

  const overlay = document.createElement('div');
  overlay.id = 'fullscreen-nav-overlay';
  overlay.className = 'fullscreen-nav-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML = `
    <div class="fullscreen-nav-backdrop"></div>
    <div class="fullscreen-nav-content" role="dialog" aria-modal="true" aria-label="Navigation menu">
      <nav class="fullscreen-nav-links" aria-label="Full screen navigation">
        ${NAV_ITEMS.map((item, idx) => `
          <a
            href="${item.href || item.path}"
            class="fullscreen-nav-link"
            data-nav-path="${item.path}"
            style="--nav-idx: ${idx};"
          >
            <span class="fullscreen-nav-index">0${idx + 1}</span>
            <span class="fullscreen-nav-text">
              <strong>${item.label}</strong>
              <small>${item.subtitle}</small>
            </span>
            <span class="fullscreen-nav-arrow">→</span>
          </a>
        `).join('')}
        <a
          href="/profile"
          id="fullscreen-auth-link"
          class="fullscreen-nav-link"
          data-nav-path="/profile"
          style="--nav-idx: ${NAV_ITEMS.length};"
        >
          <span class="fullscreen-nav-index">0${NAV_ITEMS.length + 1}</span>
          <span class="fullscreen-nav-text">
            <strong id="fullscreen-auth-title">Sign In</strong>
            <small id="fullscreen-auth-sub">Google or Apple account</small>
          </span>
          <span class="fullscreen-nav-arrow">→</span>
        </a>
      </nav>
      <div class="fullscreen-nav-footer">
        <button id="fullscreen-mute-btn" class="btn btn-secondary btn-small" type="button">
          ${isAudioMuted() ? '🔇 Sound Off' : '🔊 Sound On'}
        </button>
        <button id="fullscreen-theme-btn" class="btn btn-secondary btn-small" type="button">
          🌓 Toggle Theme
        </button>
      </div>
    </div>
  `;

  document.body.prepend(overlay);
  document.body.prepend(nav);

  function syncMuteButtons() {
    const muted = isAudioMuted();
    const topBtn = document.getElementById('mute-toggle');
    const fsBtn = document.getElementById('fullscreen-mute-btn');
    if (topBtn) topBtn.innerHTML = muted ? MUTE_SVG : SOUND_SVG;
    if (fsBtn) fsBtn.textContent = muted ? '🔇 Sound Off' : '🔊 Sound On';
  }

  document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
  document.getElementById('fullscreen-theme-btn').addEventListener('click', toggleTheme);

  document.getElementById('mute-toggle').addEventListener('click', () => {
    toggleMute();
    syncMuteButtons();
  });
  document.getElementById('fullscreen-mute-btn').addEventListener('click', () => {
    toggleMute();
    syncMuteButtons();
  });

  document.getElementById('profile-btn').addEventListener('click', () => {
    setFullscreenMenuOpen(false);
    const profile = getProfile();
    navigate(profile ? '/profile' : '/login');
  });

  document.getElementById('nav-menu-toggle').addEventListener('click', () => {
    setFullscreenMenuOpen(!isMenuOpen);
  });

  overlay.querySelector('.fullscreen-nav-backdrop').addEventListener('click', () => {
    setFullscreenMenuOpen(false);
  });

  overlay.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      setFullscreenMenuOpen(false);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isMenuOpen) {
      setFullscreenMenuOpen(false);
    }
  });

  window.addEventListener('scroll', () => {
    nav.classList.toggle('scrolled', window.scrollY > 12);
  }, { passive: true });

  window.addEventListener('digibouquet:route-change', () => {
    setFullscreenMenuOpen(false);
    updateActiveNavLink();
  });

  subscribeAuth(() => updateNavbarAuth());

  updateActiveNavLink();
  updateNavbarAuth();
}

export function updateActiveNavLink() {
  const current = getCurrentPath();
  document.querySelectorAll('.site-nav-link, .fullscreen-nav-link').forEach((link) => {
    const navPath = link.getAttribute('data-nav-path');
    const isActive =
      navPath === current ||
      (navPath === '/profile' && (current === '/login' || current === '/signin'));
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
  const fsAuthLink = document.getElementById('fullscreen-auth-link');
  const fsTitle = document.getElementById('fullscreen-auth-title');
  const fsSub = document.getElementById('fullscreen-auth-sub');
  const profile = getProfile();

  if (fsAuthLink && fsTitle && fsSub) {
    if (profile) {
      fsAuthLink.setAttribute('href', '/profile');
      fsTitle.textContent = profile.name || 'My Profile';
      fsSub.textContent = profile.email || 'View saved bouquets';
    } else {
      fsAuthLink.setAttribute('href', '/login');
      fsTitle.textContent = 'Sign In';
      fsSub.textContent = 'Google or Apple account';
    }
  }

  if (!btn) return;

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
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
        <circle cx="12" cy="7" r="4"/>
      </svg>
      <span>Sign in</span>
    `;
    btn.setAttribute('aria-label', 'Sign in with Google or Apple');
    btn.title = 'Sign in with Google or Apple';
  }
}
