import './style.css';

const CHAPTERS = [
  {
    index: '01',
    tag: 'Memories & Regret',
    title: 'Every talk, every meeting stays with me.',
    body: 'Whatever conversations we shared and every moment we met — I will never forget a single piece of it. I carry the guilt and regret of my mistakes with me, and everything we went through taught me more than I can put into words.',
  },
  {
    index: '02',
    tag: 'Beyond Attachment',
    title: 'It was never just attachment.',
    body: 'I know it felt like I was holding on too tightly or couldn’t leave you alone, and that you saw it as mere attachment. I understand why it looked that way to you — yet beneath all my flaws, what I felt for you was always genuine love.',
  },
  {
    index: '03',
    tag: 'Respecting Your Decision',
    title: 'Walking away to honor your word.',
    body: 'You told me that if I truly loved you, I would respect your decision and let go. So today I am stepping back — not because my feelings faded, but to prove that my love respects your choice and your peace.',
  },
  {
    index: '04',
    tag: 'A Quiet Promise',
    title: 'No future with anyone else.',
    body: 'I won’t ever see a future with any other girl. I miss you endlessly, and I am truly sorry for every way I fell short. Even from afar, I will keep waiting for you — for my whole life, if you ever choose to return.',
  },
];

const app = document.getElementById('app');

app.innerHTML = `
  <div class="ambient-bg" aria-hidden="true">
    <div class="noise-layer"></div>
    <div class="grid-veil"></div>
    <div class="ambient-orb orb-rose"></div>
    <div class="ambient-orb orb-gold"></div>
    <div class="ambient-orb orb-indigo"></div>
    <canvas id="ember-canvas"></canvas>
    <div class="cursor-glow" id="cursor-glow"></div>
  </div>

  <div class="scroll-progress-track" aria-hidden="true">
    <div class="scroll-progress-bar" id="scroll-progress-bar"></div>
  </div>

  <header class="floating-dock" id="floating-dock" aria-label="Story navigation">
    <button type="button" class="dock-brand" id="dock-top-btn">
      <span class="pulse-dot" aria-hidden="true"></span>
      <span>For Vii</span>
    </button>
    <nav class="dock-steps" aria-label="Chapters">
      ${CHAPTERS.map(
        (ch) => `
        <button
          type="button"
          class="dock-step-btn"
          data-target="chapter-${ch.index}"
          aria-label="Jump to ${ch.index} ${ch.tag}"
        >${ch.index}</button>
      `
      ).join('')}
      <button type="button" class="dock-step-btn" data-target="closing-section" aria-label="Jump to closing">End</button>
    </nav>
    <button type="button" class="dock-play-btn" id="story-play-btn" aria-pressed="false" title="Auto-glide through note">
      <span class="play-icon" aria-hidden="true">▶</span>
      <span class="play-label">Auto Read</span>
    </button>
  </header>

  <main class="page-shell">
    <section class="hero-section" id="hero-section">
      <div class="hero-orbit" aria-hidden="true">
        <svg viewBox="0 0 420 420" fill="none">
          <circle cx="210" cy="210" r="196" stroke="url(#orbitGrad1)" stroke-width="0.75" stroke-dasharray="4 8" />
          <circle cx="210" cy="210" r="148" stroke="url(#orbitGrad2)" stroke-width="0.6" stroke-dasharray="2 10" />
          <circle cx="210" cy="14" r="3" fill="#e5a5b8" opacity="0.85" />
          <circle cx="358" cy="210" r="2.5" fill="#d8b280" opacity="0.8" />
          <defs>
            <linearGradient id="orbitGrad1" x1="0" y1="0" x2="420" y2="420">
              <stop offset="0%" stop-color="#e5a5b8" stop-opacity="0.38" />
              <stop offset="50%" stop-color="#d8b280" stop-opacity="0.12" />
              <stop offset="100%" stop-color="#e5a5b8" stop-opacity="0.02" />
            </linearGradient>
            <linearGradient id="orbitGrad2" x1="420" y1="0" x2="0" y2="420">
              <stop offset="0%" stop-color="#d8b280" stop-opacity="0.3" />
              <stop offset="100%" stop-color="#e5a5b8" stop-opacity="0.05" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      <div class="hero-badge reveal-hero" style="--d: 40ms;">
        <span class="pulse-dot" aria-hidden="true"></span>
        <span>In Quiet Respect</span>
      </div>

      <h1 class="hero-title" aria-label="Dear Vii,">
        <span class="mask-line"><span class="mask-inner" style="--d: 140ms;">Dear <em>Vii</em>,</span></span>
      </h1>

      <p class="hero-lead reveal-hero" style="--d: 290ms;">
        Words I needed to leave with honesty, clarity, and love — before stepping back as you asked.
      </p>

      <div class="hero-actions reveal-hero" style="--d: 400ms;">
        <div class="hero-signature-pill">
          <span>From</span>
          <strong>Your Fruity (Hitesh)</strong>
        </div>
        <button type="button" class="hero-cta-btn" id="scroll-to-chapters">
          <span>Begin Reading</span>
          <span class="hero-cta-arrow" aria-hidden="true">↓</span>
        </button>
      </div>
    </section>

    <section class="chapters-section" id="chapters-section" aria-label="Message chapters">
      <div class="chapters-rail" aria-hidden="true">
        <div class="chapters-rail-fill" id="chapters-rail-fill"></div>
      </div>

      ${CHAPTERS.map(
        (item, idx) => `
        <article
          class="chapter-card interactive-card reveal-on-scroll ${idx % 2 === 1 ? 'card-right' : 'card-left'}"
          id="chapter-${item.index}"
          data-chapter-id="chapter-${item.index}"
          style="--stagger: ${idx * 80}ms;"
        >
          <div class="card-spotlight" aria-hidden="true"></div>
          <div class="chapter-node" aria-hidden="true"></div>
          <div class="chapter-meta">
            <span class="chapter-num">${item.index}</span>
            <span class="chapter-tag">${item.tag}</span>
          </div>
          <h2 class="chapter-title">${item.title}</h2>
          <p class="chapter-body">${item.body}</p>
        </article>
      `
      ).join('')}
    </section>

    <section class="closing-section reveal-on-scroll" id="closing-section" data-chapter-id="closing-section" aria-label="Closing dedication">
      <div class="closing-card interactive-card" id="closing-card">
        <div class="card-spotlight" aria-hidden="true"></div>
        <div class="ripple-stage" id="ripple-stage" aria-hidden="true"></div>

        <div class="closing-line" aria-hidden="true"></div>
        <p class="closing-quote">
          “I love you so much, Vii. Sorry for everything — I miss you deeply, and I’ll always wait for you.”
        </p>

        <div class="closing-signoff">
          <span class="signoff-label">Always yours,</span>
          <strong class="signoff-name">Your Fruity · Hitesh</strong>
          <svg class="signature-flourish" viewBox="0 0 180 18" fill="none" aria-hidden="true">
            <path d="M8 12C48 4 112 3 172 11" stroke="url(#sigGrad)" stroke-width="1.5" stroke-linecap="round" />
            <defs>
              <linearGradient id="sigGrad" x1="8" y1="12" x2="172" y2="11" gradientUnits="userSpaceOnUse">
                <stop stop-color="#e5a5b8" stop-opacity="0.9" />
                <stop offset="1" stop-color="#d8b280" stop-opacity="0.9" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <div class="closing-controls">
          <button type="button" class="pulse-btn" id="send-pulse-btn">
            <span class="pulse-btn-ring" aria-hidden="true"></span>
            <span>✦ Quiet Heartbeat</span>
          </button>
          <button type="button" class="replay-btn" id="replay-motion-btn">
            ↻ Replay from top
          </button>
        </div>
      </div>
    </section>
  </main>
`;

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(pointer: fine)').matches;

// Scroll & Navigation helpers
function scrollToTarget(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
}

document.getElementById('scroll-to-chapters')?.addEventListener('click', () => {
  scrollToTarget('chapter-01');
});

document.getElementById('dock-top-btn')?.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
});

document.getElementById('replay-motion-btn')?.addEventListener('click', () => {
  stopAutoRead();
  window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
});

document.querySelectorAll('.dock-step-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    stopAutoRead();
    scrollToTarget(btn.dataset.target);
  });
});

// Auto-read guided story mode
const playBtn = document.getElementById('story-play-btn');
let autoReadTimer = null;
let isAutoReading = false;
const STORY_TARGETS = ['chapter-01', 'chapter-02', 'chapter-03', 'chapter-04', 'closing-section'];

function stopAutoRead() {
  if (autoReadTimer) {
    clearTimeout(autoReadTimer);
    autoReadTimer = null;
  }
  isAutoReading = false;
  if (playBtn) {
    playBtn.classList.remove('active');
    playBtn.setAttribute('aria-pressed', 'false');
    playBtn.querySelector('.play-icon').textContent = '▶';
    playBtn.querySelector('.play-label').textContent = 'Auto Read';
  }
}

function runAutoReadStep(stepIdx) {
  if (!isAutoReading || stepIdx >= STORY_TARGETS.length) {
    stopAutoRead();
    return;
  }
  scrollToTarget(STORY_TARGETS[stepIdx]);
  autoReadTimer = setTimeout(() => {
    runAutoReadStep(stepIdx + 1);
  }, 4600);
}

playBtn?.addEventListener('click', () => {
  if (isAutoReading) {
    stopAutoRead();
    return;
  }
  isAutoReading = true;
  playBtn.classList.add('active');
  playBtn.setAttribute('aria-pressed', 'true');
  playBtn.querySelector('.play-icon').textContent = '⏸';
  playBtn.querySelector('.play-label').textContent = 'Reading';
  runAutoReadStep(0);
});

// Interrupt auto-read cleanly if user scrolls manually with wheel/touch
window.addEventListener('wheel', () => {
  if (isAutoReading) stopAutoRead();
}, { passive: true });
window.addEventListener('touchstart', () => {
  if (isAutoReading) stopAutoRead();
}, { passive: true });

// Reading progress bar + floating dock + rail fill
const progressBar = document.getElementById('scroll-progress-bar');
const railFill = document.getElementById('chapters-rail-fill');
const chaptersSection = document.getElementById('chapters-section');
const floatingDock = document.getElementById('floating-dock');

function updateScrollMetrics() {
  const scrollY = window.scrollY;
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;

  if (progressBar) {
    progressBar.style.transform = `scaleX(${ratio})`;
  }
  if (floatingDock) {
    floatingDock.classList.toggle('scrolled', scrollY > 60);
  }
  if (railFill && chaptersSection) {
    const rect = chaptersSection.getBoundingClientRect();
    const viewMid = window.innerHeight * 0.58;
    const progress = rect.height > 0 ? Math.min(1, Math.max(0, (viewMid - rect.top) / rect.height)) : 0;
    railFill.style.transform = `scaleY(${progress})`;
  }
}

window.addEventListener('scroll', updateScrollMetrics, { passive: true });
updateScrollMetrics();

// Scroll reveal + active dock highlight observer
const revealEls = document.querySelectorAll('.reveal-on-scroll');
const dockStepBtns = document.querySelectorAll('.dock-step-btn');

function setActiveDockStep(targetId) {
  dockStepBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.target === targetId);
  });
}

if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
        }
      });
    },
    { threshold: 0.16, rootMargin: '0px 0px -30px 0px' }
  );
  revealEls.forEach((el) => revealObserver.observe(el));

  const activeObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const id = entry.target.dataset.chapterId || entry.target.id;
          if (id) setActiveDockStep(id);
        }
      });
    },
    { threshold: 0.45 }
  );
  document.querySelectorAll('[data-chapter-id]').forEach((el) => activeObserver.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add('in-view'));
}

// 3D Magnetic Tilt + Spotlight Glow on interactive cards
if (finePointer && !prefersReducedMotion) {
  const cursorGlow = document.getElementById('cursor-glow');
  window.addEventListener(
    'pointermove',
    (e) => {
      if (cursorGlow) {
        cursorGlow.style.opacity = '1';
        cursorGlow.style.transform = `translate3d(${e.clientX - 250}px, ${e.clientY - 250}px, 0)`;
      }
    },
    { passive: true }
  );

  document.querySelectorAll('.interactive-card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const rx = ((y / rect.height) - 0.5) * -5.5;
      const ry = ((x / rect.width) - 0.5) * 6.5;
      card.style.setProperty('--mx', `${x}px`);
      card.style.setProperty('--my', `${y}px`);
      card.style.transform = `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px)`;
    });

    card.addEventListener('pointerleave', () => {
      card.style.transform = '';
    });
  });
}

// Quiet Heartbeat interactive ripple on closing card
const rippleStage = document.getElementById('ripple-stage');
document.getElementById('send-pulse-btn')?.addEventListener('click', () => {
  if (!rippleStage) return;
  const ring = document.createElement('span');
  ring.className = 'heart-ripple';
  rippleStage.appendChild(ring);
  ring.addEventListener('animationend', () => ring.remove());
});

// Floating embers & constellation lines canvas
const canvas = document.getElementById('ember-canvas');
if (canvas && !prefersReducedMotion) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let particles = [];
  let pointer = { x: -9999, y: -9999 };

  const COLORS = [
    'rgba(229, 165, 184, 0.55)',
    'rgba(216, 178, 128, 0.45)',
    'rgba(255, 255, 255, 0.28)',
  ];

  if (finePointer) {
    window.addEventListener(
      'pointermove',
      (e) => {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
      },
      { passive: true }
    );
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function createParticles() {
    const count = width < 640 ? 28 : 54;
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.9 + 0.7,
      vy: -(Math.random() * 0.34 + 0.12),
      vx: (Math.random() - 0.5) * 0.22,
      drift: Math.random() * Math.PI * 2,
      driftSpeed: Math.random() * 0.015 + 0.005,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    }));
  }

  function animateParticles() {
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.drift += p.driftSpeed;
      p.x += p.vx + Math.sin(p.drift) * 0.2;
      p.y += p.vy;

      // Subtle repulsion near pointer
      const dxp = p.x - pointer.x;
      const dyp = p.y - pointer.y;
      const distSq = dxp * dxp + dyp * dyp;
      if (distSq < 14400 && distSq > 1) {
        const dist = Math.sqrt(distSq);
        p.x += (dxp / dist) * 0.75;
        p.y += (dyp / dist) * 0.75;
      }

      if (p.y < -14) {
        p.y = height + 14;
        p.x = Math.random() * width;
      }
      if (p.x < -14) p.x = width + 14;
      if (p.x > width + 14) p.x = -14;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();

      // Delicate constellation links between nearby particles
      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j];
        const dx = p.x - q.x;
        const dy = p.y - q.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 8500) {
          const alpha = (1 - d2 / 8500) * 0.09;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = `rgba(229, 165, 184, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 0.7;
          ctx.stroke();
        }
      }
    }

    requestAnimationFrame(animateParticles);
  }

  resizeCanvas();
  createParticles();
  animateParticles();

  window.addEventListener('resize', () => {
    resizeCanvas();
    createParticles();
  });
}
