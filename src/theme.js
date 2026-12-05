// Theme toggle — dark/light mode with localStorage persistence
const THEME_KEY = 'digibouquet-theme';

function getStoredTheme() {
  return localStorage.getItem(THEME_KEY) || 'dark';
}

export function applyTheme(theme) {
  document.body.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);
}

export function toggleTheme() {
  const current = document.body.getAttribute('data-theme') || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  return next;
}

export function initThemeToggle() {
  applyTheme(getStoredTheme());
}
