// Clean History-API SPA router with legacy hash migration and safe page transitions
let activeRouter = null;

export function sanitizeInternalPath(target, fallback = '/') {
  if (typeof target !== 'string') return fallback;
  const trimmed = target.trim();
  // Reject protocol-relative (//evil.com), backslash (/\evil.com), and external schemes
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.origin !== window.location.origin) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return fallback;
  }
}

export class Router {
  constructor(routes) {
    this.routes = routes;
    this.currentPath = null;
    this.transitionTimer = null;
    activeRouter = this;

    window.addEventListener('popstate', () => this.handleRoute());
    window.addEventListener('hashchange', () => {
      if (this.migrateLegacyHash()) {
        this.handleRoute();
      }
    });

    // Intercept internal <a href="/..."> clicks for SPA navigation
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const anchor = e.target.closest('a[href]');
      if (!anchor) return;
      if (anchor.hasAttribute('download') || anchor.getAttribute('target') === '_blank') return;

      const href = anchor.getAttribute('href');
      if (!href || !href.startsWith('/') || href.startsWith('//') || href.startsWith('/\\')) {
        return;
      }

      e.preventDefault();
      navigate(href);
    });
  }

  migrateLegacyHash() {
    const hash = window.location.hash;
    if (hash && hash.startsWith('#/')) {
      const target = hash.slice(1); // "/garden" or "/view?f=..."
      window.history.replaceState(null, '', target);
      return true;
    }
    return false;
  }

  normalizePath(pathname) {
    if (!pathname || pathname === '/') return '/';
    const clean = pathname.replace(/\/+$/, '');
    return clean || '/';
  }

  handleRoute() {
    this.migrateLegacyHash();

    const path = this.normalizePath(window.location.pathname);
    const params = new URLSearchParams(window.location.search);
    this.currentPath = path;

    const route = this.routes[path] || this.routes['*'] || this.routes['/'];

    window.dispatchEvent(new CustomEvent('digibouquet:route-change', {
      detail: { path, params },
    }));

    if (route) {
      this.transitionTo(() => {
        window.scrollTo(0, 0);
        route.render(params, path);
      });
    }
  }

  transitionTo(renderFn) {
    const app = document.getElementById('app');
    if (!app) {
      renderFn();
      return;
    }

    if (this.transitionTimer) {
      clearTimeout(this.transitionTimer);
      this.transitionTimer = null;
    }

    // First render (empty app) skips fade-out transition
    if (!app.innerHTML.trim()) {
      renderFn();
      app.classList.remove('page-exit', 'page-enter');
      app.classList.add('page-visible');
      return;
    }

    app.classList.add('page-exit');
    app.classList.remove('page-visible', 'page-enter');

    this.transitionTimer = setTimeout(() => {
      this.transitionTimer = null;
      renderFn();
      app.classList.remove('page-exit');
      app.classList.add('page-enter');

      requestAnimationFrame(() => {
        app.classList.remove('page-enter');
        app.classList.add('page-visible');
      });
    }, 180);
  }

  start() {
    this.handleRoute();
  }
}

export function getCurrentPath() {
  if (!window.location.pathname || window.location.pathname === '/') return '/';
  return window.location.pathname.replace(/\/+$/, '') || '/';
}

export function navigate(path, { replace = false, force = false } = {}) {
  const raw = path.startsWith('/') ? path : `/${path}`;
  const target = sanitizeInternalPath(raw, '/');
  const current = `${window.location.pathname}${window.location.search}`;

  if (!force && current === target) {
    return;
  }

  if (replace) {
    window.history.replaceState(null, '', target);
  } else {
    window.history.pushState(null, '', target);
  }

  if (activeRouter) {
    activeRouter.handleRoute();
  }
}
