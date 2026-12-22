import { flowers, getFlowerById, greeneryImages, monoGreeneryImages, greeneryTopImages, monoGreeneryTopImages } from '../data/flowers.js';
import { navigate, getCurrentPath } from '../router.js';
import html2canvas from 'html2canvas';
import { initAudio, playPlopSound, playChimeSound, playRustleSound } from '../utils/audio.js';
import { celebrate } from '../utils/confetti.js';
import { isLoggedIn, getProfile, isAuthReady, waitForAuthReady, subscribeAuth } from '../utils/auth.js';
import { showLoginPrompt } from './profile.js';

let selectedFlowers = {}; // { flowerId: count }
let undoStack = [];
let redoStack = [];

let currentStep = 'pick'; // 'pick' | 'arrange' | 'finish'
let currentMode = 'color';
let arrangementSeed = generateNewSeed();
let greeneryIndex = 0;
let bouquetMessage = '';
let bouquetTo = '';
let bouquetFrom = '';
let cardStyle = 'classic'; // 'classic' | 'rose' | 'gold' | 'sage'
let wrappingPaperClass = 'wrap-classic';
let currentPositions = null;
let hasCustomDragPositions = false;
let currentBouquetId = null;
let hasCountedCurrentBouquet = false;
let isBuilderActiveOnRoute = false;

const CARD_STYLES = [
  { id: 'classic', label: 'Classic Cream' },
  { id: 'rose', label: 'Romantic Rose' },
  { id: 'gold', label: 'Gold Luxury' },
  { id: 'sage', label: 'Botanical Sage' },
];

const INSPIRE_NOTES = [
  'Picked these blooms just for you—may they brighten your day long after they arrive.',
  'Here is a little bouquet that will never wilt, just like my appreciation for you.',
  'Sending you a bundle of sunshine, soft petals, and warm wishes today.',
  'Every bloom in this bouquet carries a wish for your happiness and peace.',
  'No occasion needed—you simply deserve something beautiful today.',
  'Thinking of you and sending a garden of good vibes your way.',
];

// Drag state
let dragTarget = null;
let dragOffsetX = 0;
let dragOffsetY = 0;

// Keyboard shortcut handler ref
let keyboardHandler = null;

const WRAPPING_OPTIONS = [
  { class: 'wrap-classic', label: 'Classic Cream' },
  { class: 'wrap-rose', label: 'Blushing Rose' },
  { class: 'wrap-sage', label: 'Sage Garden' },
  { class: 'wrap-slate', label: 'Midnight Slate' },
  { class: 'vase-glass', label: 'Glass Vase' },
  { class: 'vase-ceramic', label: 'Ceramic Pot' },
];

export const TEMPLATES = [
  {
    id: 'birthday',
    name: '🎂 Birthday',
    flowers: { sunflower: 3, daisy: 3, dahlia: 2 },
    wrap: 'wrap-sage',
  },
  {
    id: 'thinking',
    name: '💭 Thinking of You',
    flowers: { anemone: 2, orchid: 2, ranunculus: 3 },
    wrap: 'wrap-classic',
  },
  {
    id: 'sympathy',
    name: '🕊️ Sympathy',
    flowers: { lily: 3, daisy: 3, carnation: 2 },
    wrap: 'wrap-slate',
  },
  {
    id: 'anniversary',
    name: '💕 Anniversary',
    flowers: { rose: 4, peony: 2, tulip: 2 },
    wrap: 'wrap-rose',
  },
];

// Reset builder when leaving /bouquet
window.addEventListener('digibouquet:route-change', (e) => {
  if (e.detail?.path !== '/bouquet') {
    isBuilderActiveOnRoute = false;
  }
});

// Redirect away from /bouquet immediately if user signs out
subscribeAuth((profile) => {
  if (!profile && getCurrentPath() === '/bouquet') {
    resetBuilder();
    isBuilderActiveOnRoute = false;
    navigate('/login?redirect=%2Fbouquet%3Fmode%3Dcolor&reason=create', { replace: true });
  }
});

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function generateNewSeed() {
  return Math.floor(Math.random() * 900000) + 100000;
}

function normalizeSeed(rawSeed) {
  const num = Number(rawSeed);
  if (!Number.isFinite(num) || num === 0) return 12345;
  if (num > 0 && num < 1) return Math.floor(num * 100000) || 12345;
  return Math.abs(Math.floor(num)) || 12345;
}

export function buildViewUrl(bouquet) {
  const params = new URLSearchParams();
  if (bouquet.mode === 'mono') {
    params.set('mode', 'mono');
  }
  params.set('f', (bouquet.flowers || []).join(','));
  params.set('s', String(normalizeSeed(bouquet.seed ?? bouquet.id ?? 12345)));
  params.set('g', String(bouquet.greeneryIndex || 0));

  const wrapIndex = typeof bouquet.wrap === 'string'
    ? WRAPPING_OPTIONS.findIndex((o) => o.class === bouquet.wrap)
    : Number(bouquet.w || 0);
  if (wrapIndex > 0) {
    params.set('w', String(wrapIndex));
  }
  if (bouquet.message) {
    params.set('msg', bouquet.message);
  }
  if (bouquet.to) {
    params.set('to', bouquet.to);
  }
  if (bouquet.from) {
    params.set('from', bouquet.from);
  }
  if (bouquet.cardStyle && bouquet.cardStyle !== 'classic') {
    params.set('cs', bouquet.cardStyle);
  }
  if (Array.isArray(bouquet.customPositions) && bouquet.customPositions.length > 0) {
    params.set(
      'pos',
      bouquet.customPositions.map((p) => `${Math.round(p.x)}.${Math.round(p.y)}`).join(',')
    );
  }
  return `/view?${params.toString()}`;
}

export function buildBuilderUrl(bouquet) {
  const params = new URLSearchParams();
  params.set('mode', bouquet.mode === 'mono' ? 'mono' : 'color');
  params.set('template', (bouquet.flowers || []).join(','));
  params.set('seed', String(normalizeSeed(bouquet.seed ?? bouquet.id ?? 12345)));
  params.set('g', String(bouquet.greeneryIndex || 0));
  if (bouquet.wrap) {
    const wrapIndex = WRAPPING_OPTIONS.findIndex((o) => o.class === bouquet.wrap);
    if (wrapIndex >= 0) params.set('w', String(wrapIndex));
  }
  return `/bouquet?${params.toString()}`;
}

function getGreeneryImage(index) {
  if (currentMode === 'mono') {
    return monoGreeneryImages[index % monoGreeneryImages.length];
  }
  return greeneryImages[index % greeneryImages.length];
}

function getGreeneryTopImage(index) {
  if (currentMode === 'mono') {
    return monoGreeneryTopImages[index % monoGreeneryTopImages.length];
  }
  return greeneryTopImages[index % greeneryTopImages.length];
}

function getTotalCount() {
  return Object.values(selectedFlowers).reduce((sum, c) => sum + c, 0);
}

function getSelectedFlowerList() {
  const list = [];
  for (const [id, count] of Object.entries(selectedFlowers)) {
    for (let i = 0; i < count; i++) {
      list.push(id);
    }
  }
  return list;
}

function seededRandom(seed) {
  let s = normalizeSeed(seed) % 2147483647;
  if (s <= 0) s = 12345;
  return function () {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function generateArrangement(flowerList, seed) {
  const rand = seededRandom(seed);
  const positions = [];
  const canvasWidth = 520;
  const canvasHeight = 580;
  const centerX = canvasWidth / 2;
  const centerY = canvasHeight * 0.42;

  flowerList.forEach((flowerId, i) => {
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const angle = i * goldenAngle + rand() * 0.8;
    const t = i / Math.max(flowerList.length - 1, 1);
    const radius = 25 + t * 120 + rand() * 35;
    const x = centerX + Math.cos(angle) * radius * 0.9 - 60;
    const y = centerY + Math.sin(angle) * radius * 0.7 - 60;
    const rotation = (rand() - 0.5) * 30;
    const scale = 0.7 + rand() * 0.4;
    const zIndex = 3 + Math.floor(rand() * 12);

    positions.push({
      flowerId,
      x: Math.max(canvasWidth * 0.05, Math.min(canvasWidth * 0.75, x)),
      y: Math.max(canvasHeight * 0.05, Math.min(canvasHeight * 0.62, y)),
      rotation,
      scale,
      zIndex,
    });
  });

  positions.sort((a, b) => a.y - b.y);
  return positions;
}

// --- Keyboard shortcuts ---
function attachKeyboardShortcuts(app) {
  if (keyboardHandler) {
    document.removeEventListener('keydown', keyboardHandler);
  }
  keyboardHandler = (e) => {
    if (getCurrentPath() !== '/bouquet') return;
    if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) {
      return;
    }

    const isCtrl = e.ctrlKey || e.metaKey;

    if (currentStep === 'pick' && isCtrl && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      if (undoStack.length > 0) {
        redoStack.push({ ...selectedFlowers });
        selectedFlowers = undoStack.pop();
        renderPicker(app);
      }
    }
    if (currentStep === 'pick' && isCtrl && ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y')) {
      e.preventDefault();
      if (redoStack.length > 0) {
        undoStack.push({ ...selectedFlowers });
        selectedFlowers = redoStack.pop();
        renderPicker(app);
      }
    }

    if (e.key === 'Escape') {
      if (currentStep === 'arrange') {
        currentStep = 'pick';
        renderPicker(app);
      } else if (currentStep === 'finish') {
        currentStep = 'arrange';
        renderArrangement(app);
      }
    }
  };
  document.addEventListener('keydown', keyboardHandler);
}

// --- Bouquet counter ---
function incrementBouquetCounter() {
  const key = 'digibouquet-created-count';
  const count = parseInt(localStorage.getItem(key) || '0', 10);
  localStorage.setItem(key, String(count + 1));
}

export function getBouquetCount() {
  return parseInt(localStorage.getItem('digibouquet-created-count') || '0', 10);
}

// --- Save to My Garden & Profile History ---
function saveBouquetToGarden() {
  const profile = getProfile();
  const key = 'digibouquet-my-bouquets';
  const saved = getSavedBouquets();
  const isNew = !currentBouquetId;
  if (!currentBouquetId) {
    currentBouquetId = Date.now();
  }

  const existingIdx = saved.findIndex((b) => b.id === currentBouquetId);
  const bouquet = {
    id: currentBouquetId,
    flowers: getSelectedFlowerList(),
    seed: normalizeSeed(arrangementSeed),
    greeneryIndex,
    wrap: wrappingPaperClass,
    mode: currentMode,
    message: bouquetMessage,
    to: bouquetTo,
    from: bouquetFrom,
    cardStyle,
    customPositions: hasCustomDragPositions ? currentPositions : null,
    date: existingIdx >= 0 ? saved[existingIdx].date : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    creatorUid: profile?.uid || '',
    creatorName: profile ? profile.name : 'Anonymous',
    creatorAvatar: profile ? profile.avatar : '🌸',
    creatorPhotoURL: profile?.photoURL || '',
  };

  if (existingIdx >= 0) {
    saved[existingIdx] = bouquet;
  } else {
    saved.unshift(bouquet);
  }

  if (saved.length > 30) saved.length = 30;
  localStorage.setItem(key, JSON.stringify(saved));

  if ((isNew || !hasCountedCurrentBouquet) && !hasCountedCurrentBouquet) {
    hasCountedCurrentBouquet = true;
    incrementBouquetCounter();
  }

  return bouquet;
}

export function getSavedBouquets() {
  try {
    const parsed = JSON.parse(localStorage.getItem('digibouquet-my-bouquets') || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function deleteSavedBouquet(id) {
  const key = 'digibouquet-my-bouquets';
  const saved = getSavedBouquets();
  const filtered = saved.filter((b) => b.id !== id);
  localStorage.setItem(key, JSON.stringify(filtered));
  if (id === currentBouquetId) {
    currentBouquetId = null;
    hasCountedCurrentBouquet = false;
  }
}

// --- Surprise Me ---
function surpriseMe(app) {
  const count = 6 + Math.floor(Math.random() * 5);
  const newSelection = {};
  for (let i = 0; i < count; i++) {
    const randomFlower = flowers[Math.floor(Math.random() * flowers.length)];
    newSelection[randomFlower.id] = (newSelection[randomFlower.id] || 0) + 1;
  }
  undoStack.push({ ...selectedFlowers });
  redoStack = [];
  selectedFlowers = newSelection;
  wrappingPaperClass = WRAPPING_OPTIONS[Math.floor(Math.random() * WRAPPING_OPTIONS.length)].class;
  currentStep = 'arrange';
  arrangementSeed = generateNewSeed();
  currentPositions = null;
  initAudio();
  playChimeSound();
  renderArrangement(app);
}

// --- Drag & Drop in arrangement ---
function setupDragAndDrop() {
  const canvas = document.getElementById('bouquet-canvas');
  if (!canvas) return;

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }

  function onStart(e) {
    if (e.target.classList.contains('bouquet-flower')) {
      e.preventDefault();
      dragTarget = e.target;
      dragTarget.style.animation = 'none';
      dragTarget.style.opacity = '1';
      const pos = getPos(e);
      dragOffsetX = pos.x - dragTarget.offsetLeft;
      dragOffsetY = pos.y - dragTarget.offsetTop;
      dragTarget.style.zIndex = '100';
      dragTarget.style.cursor = 'grabbing';
      dragTarget.style.transition = 'none';
      dragTarget.style.filter = 'drop-shadow(0 12px 24px rgba(232, 160, 180, 0.5))';
    }
  }

  function onMove(e) {
    if (!dragTarget) return;
    e.preventDefault();
    const pos = getPos(e);
    const canvasW = canvas.offsetWidth || 520;
    const canvasH = canvas.offsetHeight || 580;
    const flowerW = dragTarget.offsetWidth || 80;
    const flowerH = dragTarget.offsetHeight || 80;
    const newX = Math.max(0, Math.min(canvasW - flowerW, pos.x - dragOffsetX));
    const newY = Math.max(0, Math.min(canvasH - flowerH, pos.y - dragOffsetY));
    dragTarget.style.left = `${(newX / canvasW) * 100}%`;
    dragTarget.style.top = `${(newY / canvasH) * 100}%`;
  }

  function onEnd() {
    if (dragTarget) {
      const idxStr = dragTarget.getAttribute('data-index');
      if (idxStr !== null && currentPositions) {
        const idx = parseInt(idxStr, 10);
        if (currentPositions[idx]) {
          const canvasW = canvas.offsetWidth || 520;
          const canvasH = canvas.offsetHeight || 580;
          currentPositions[idx].x = Math.round((dragTarget.offsetLeft / canvasW) * 520);
          currentPositions[idx].y = Math.round((dragTarget.offsetTop / canvasH) * 580);
          hasCustomDragPositions = true;
          if (isLoggedIn() && currentBouquetId) {
            saveBouquetToGarden();
          }
        }
      }
      dragTarget.style.cursor = 'grab';
      dragTarget.style.transition = '';
      dragTarget.style.filter = '';
      dragTarget = null;
    }
  }

  canvas.addEventListener('mousedown', onStart);
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('mouseup', onEnd);
  canvas.addEventListener('mouseleave', onEnd);

  canvas.addEventListener('touchstart', onStart, { passive: false });
  canvas.addEventListener('touchmove', onMove, { passive: false });
  canvas.addEventListener('touchend', onEnd);
}

function redirectToLoginForBouquet() {
  const target = `${window.location.pathname}${window.location.search}` || '/bouquet?mode=color';
  navigate(`/login?redirect=${encodeURIComponent(target)}&reason=create`, { replace: true });
}

export async function renderBouquet(app, params = new URLSearchParams()) {
  if (!isLoggedIn()) {
    if (!isAuthReady()) {
      app.innerHTML = `
        <div class="page-frame">
          <div class="profile-page">
            <div class="signin-card">
              <div class="signin-avatar-preview">🌸</div>
              <p class="signin-subtitle" style="margin-bottom: 0;">Checking your Google session...</p>
            </div>
          </div>
        </div>
      `;
      await waitForAuthReady();
    }

    if (!isLoggedIn() || getCurrentPath() !== '/bouquet') {
      if (!isLoggedIn() && getCurrentPath() === '/bouquet') {
        redirectToLoginForBouquet();
      }
      return;
    }
  }

  const nextMode = params.get('mode') === 'mono' ? 'mono' : 'color';
  const templateParam = params.get('template') || params.get('f');
  const presetParam = params.get('preset');
  const forceNew = params.get('new') === '1';

  if (!isBuilderActiveOnRoute || forceNew || nextMode !== currentMode) {
    resetBuilder();
    currentMode = nextMode;
  } else {
    currentMode = nextMode;
  }

  isBuilderActiveOnRoute = true;

  // Load template flowers from URL (?template=... or ?f=...)
  if (templateParam) {
    const list = templateParam.split(',').map((s) => s.trim()).filter((id) => Boolean(getFlowerById(id)));
    if (list.length > 0) {
      selectedFlowers = {};
      list.forEach((id) => {
        selectedFlowers[id] = (selectedFlowers[id] || 0) + 1;
      });
      undoStack = [];
      redoStack = [];
      const rawSeed = params.get('seed') || params.get('s');
      arrangementSeed = rawSeed ? normalizeSeed(rawSeed) : generateNewSeed();
      const gParam = params.get('g');
      greeneryIndex = gParam ? Math.max(0, parseInt(gParam, 10) || 0) : 0;
      const wParam = params.get('w');
      if (wParam !== null) {
        const wIdx = parseInt(wParam, 10);
        if (WRAPPING_OPTIONS[wIdx]) wrappingPaperClass = WRAPPING_OPTIONS[wIdx].class;
      }
      currentPositions = null;
      currentStep = 'arrange';
    }
  } else if (presetParam) {
    const preset = TEMPLATES.find((t) => t.id === presetParam);
    if (preset) {
      selectedFlowers = { ...preset.flowers };
      wrappingPaperClass = preset.wrap;
      undoStack = [];
      redoStack = [];
      arrangementSeed = generateNewSeed();
      currentPositions = null;
      currentStep = 'arrange';
    }
  }

  attachKeyboardShortcuts(app);

  if (currentStep === 'arrange' && getTotalCount() > 0) {
    renderArrangement(app);
  } else if (currentStep === 'finish' && getTotalCount() > 0) {
    renderFinish(app);
  } else {
    currentStep = 'pick';
    renderPicker(app);
  }
}

function renderPicker(app) {
  const total = getTotalCount();
  const monoClass = currentMode === 'mono' ? 'mono-mode' : '';

  app.innerHTML = `
    <div class="page-frame ${monoClass}">
      <div class="builder-page">
        <div class="builder-header">
          <a href="/" class="logo logo-small" id="logo-home">Digibouquet</a>
          <p class="section-title" style="margin-top: 1.5rem;">Pick 6 to 10 blooms</p>

          <div class="mode-switch-pills" style="margin-top: 0.75rem; display: flex; gap: 0.5rem; justify-content: center;">
            <a href="/bouquet?mode=color" class="btn btn-small ${currentMode === 'color' ? 'btn-primary' : 'btn-secondary'}">Color</a>
            <a href="/bouquet?mode=mono" class="btn btn-small ${currentMode === 'mono' ? 'btn-primary' : 'btn-secondary'}">Black & White</a>
          </div>

          <div class="template-controls" style="margin-top: 1rem; display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap;">
            ${TEMPLATES.map((t) => `
              <button class="btn btn-secondary btn-small btn-template" data-template="${t.id}" title="Auto-fill flowers">
                ${t.name}
              </button>
            `).join('')}
            <button class="btn btn-primary btn-small btn-surprise" id="btn-surprise" title="Random bouquet!">
              🎲 Surprise Me!
            </button>
          </div>

          <p class="shortcut-hint" style="margin-top: 0.5rem; font-size: 0.65rem; color: var(--text-muted); letter-spacing: 0.05em;">
            Ctrl+Z to undo · Ctrl+Shift+Z to redo · Esc to go back
          </p>
        </div>
        <div class="flower-grid" id="flower-grid">
          ${flowers.map((f) => {
    const count = selectedFlowers[f.id] || 0;
    const imgSrc = currentMode === 'mono' ? f.monoImage : f.image;
    return `
              <div class="flower-card ${count > 0 ? 'selected' : ''}" data-id="${f.id}" tabindex="0" role="button" aria-label="Add ${f.name} to bouquet. Currently selected: ${count}.">
                ${count > 0 ? `<button class="flower-card-remove" data-remove-id="${f.id}" title="Remove one" aria-label="Remove one ${f.name}">−</button>` : ''}
                ${count > 0 ? `<span class="flower-card-badge" aria-hidden="true">${count}</span>` : ''}
                <img src="${imgSrc}" alt="" class="flower-card-img" onload="this.classList.add('loaded')" aria-hidden="true" />
                <span class="flower-card-name" aria-hidden="true">${f.name}</span>
                <span class="flower-card-meaning" aria-hidden="true">${f.meaning}</span>
              </div>
            `;
  }).join('')}
        </div>
        <div class="selection-bar ${total > 0 || undoStack.length > 0 ? 'visible' : ''}" id="selection-bar">
          <div class="undo-redo-controls" style="display: flex; gap: 0.5rem; margin-right: auto;">
            <button class="btn btn-secondary btn-small" id="btn-undo" title="Undo (Ctrl+Z)" ${undoStack.length === 0 ? 'disabled' : ''}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 00-9-9 9 9 0 00-6 2.3L3 13"/></svg>
            </button>
            <button class="btn btn-secondary btn-small" id="btn-redo" title="Redo (Ctrl+Shift+Z)" ${redoStack.length === 0 ? 'disabled' : ''}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 019-9 9 9 0 016 2.3l3 2.7"/></svg>
            </button>
          </div>
          <span class="selection-count">${total} bloom${total !== 1 ? 's' : ''} selected</span>
          <button class="btn btn-primary btn-small" id="btn-arrange" ${total < 6 ? 'disabled' : ''}>
            ${total < 6 ? `Pick ${6 - total} more` : 'Arrange Bouquet'}
          </button>
          <button class="btn btn-secondary btn-small" id="btn-clear">
            Clear
          </button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('logo-home').addEventListener('click', (e) => {
    e.preventDefault();
    resetBuilder();
    navigate('/');
  });

  document.querySelectorAll('.flower-card-remove').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-remove-id');
      if (selectedFlowers[id] > 0) {
        undoStack.push({ ...selectedFlowers });
        redoStack = [];

        selectedFlowers[id]--;
        if (selectedFlowers[id] === 0) {
          delete selectedFlowers[id];
        }
        initAudio();
        playPlopSound();
        renderPicker(app);
      }
    });
  });

  document.querySelectorAll('.flower-card').forEach((card) => {
    const addFlower = () => {
      const id = card.getAttribute('data-id');
      if (getTotalCount() >= 10) return;

      undoStack.push({ ...selectedFlowers });
      redoStack = [];

      selectedFlowers[id] = (selectedFlowers[id] || 0) + 1;
      initAudio();
      playPlopSound();
      renderPicker(app);
    };

    card.addEventListener('click', (e) => {
      if (e.target.closest('.flower-card-remove')) return;
      addFlower();
    });

    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (e.target.closest('.flower-card-remove')) return;
        addFlower();
      }
    });
  });

  const btnArrange = document.getElementById('btn-arrange');
  if (btnArrange) {
    btnArrange.addEventListener('click', () => {
      if (getTotalCount() >= 6) {
        currentStep = 'arrange';
        arrangementSeed = generateNewSeed();
        currentPositions = null;
        initAudio();
        playChimeSound();
        renderArrangement(app);
      }
    });
  }

  const btnClear = document.getElementById('btn-clear');
  if (btnClear) {
    btnClear.addEventListener('click', () => {
      if (Object.keys(selectedFlowers).length > 0) {
        undoStack.push({ ...selectedFlowers });
        redoStack = [];
      }
      selectedFlowers = {};
      renderPicker(app);
    });
  }

  const btnUndo = document.getElementById('btn-undo');
  if (btnUndo) {
    btnUndo.addEventListener('click', () => {
      if (undoStack.length > 0) {
        redoStack.push({ ...selectedFlowers });
        selectedFlowers = undoStack.pop();
        renderPicker(app);
      }
    });
  }

  const btnRedo = document.getElementById('btn-redo');
  if (btnRedo) {
    btnRedo.addEventListener('click', () => {
      if (redoStack.length > 0) {
        undoStack.push({ ...selectedFlowers });
        selectedFlowers = redoStack.pop();
        renderPicker(app);
      }
    });
  }

  document.querySelectorAll('.btn-template').forEach((btn) => {
    btn.addEventListener('click', () => {
      const templateId = btn.getAttribute('data-template');
      const template = TEMPLATES.find((t) => t.id === templateId);
      if (template) {
        undoStack.push({ ...selectedFlowers });
        redoStack = [];
        selectedFlowers = { ...template.flowers };
        wrappingPaperClass = template.wrap;
        currentStep = 'arrange';
        arrangementSeed = generateNewSeed();
        currentPositions = null;
        initAudio();
        playChimeSound();
        renderArrangement(app);
      }
    });
  });

  const btnSurprise = document.getElementById('btn-surprise');
  if (btnSurprise) {
    btnSurprise.addEventListener('click', () => surpriseMe(app));
  }
}

function renderArrangement(app) {
  const flowerList = getSelectedFlowerList();
  if (!currentPositions || currentPositions.length !== flowerList.length) {
    currentPositions = generateArrangement(flowerList, arrangementSeed);
  }
  const positions = currentPositions;
  const monoClass = currentMode === 'mono' ? 'mono-mode' : '';

  if (isLoggedIn() && flowerList.length > 0) {
    saveBouquetToGarden();
  }

  app.innerHTML = `
    <div class="page-frame ${monoClass}">
      <div class="arrangement-page">
        <div class="builder-header">
          <a href="/" class="logo logo-small" id="logo-home">Digibouquet</a>
          <p class="drag-hint" style="margin-top: 0.5rem; font-size: 0.7rem; color: var(--text-muted); font-style: italic; letter-spacing: 0.03em;">
            ✨ Drag flowers to reposition them
          </p>
        </div>
        <div class="arrangement-controls">
          <button class="btn btn-primary btn-small" id="btn-rearrange">
            Try a New Arrangement
          </button>
          <button class="btn btn-secondary btn-small" id="btn-greenery">
            Change Greenery
          </button>
        </div>

        <div class="wrap-controls" style="margin-top: 1rem; display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap;">
          ${WRAPPING_OPTIONS.map((opt) => `
            <button class="btn btn-small ${wrappingPaperClass === opt.class ? 'btn-primary' : 'btn-secondary'} btn-wrap" data-wrap="${opt.class}">
              ${opt.label}
            </button>
          `).join('')}
        </div>

        <div class="bouquet-canvas" id="bouquet-canvas">
          <div class="bouquet-wrap ${wrappingPaperClass}"></div>
          <div class="bouquet-ribbon">
            <div class="bouquet-ribbon-center"></div>
          </div>
          <img
            src="${getGreeneryImage(greeneryIndex)}"
            alt="Greenery"
            class="bouquet-greenery"
            onload="this.classList.add('loaded')"
          />
          ${positions.map((p, i) => {
    const flower = getFlowerById(p.flowerId);
    if (!flower) return '';
    const flowerImg = currentMode === 'mono' ? flower.monoImage : flower.image;
    return `
              <img
                src="${flowerImg}"
                alt="${flower.name}"
                class="bouquet-flower"
                data-index="${i}"
                onload="this.classList.add('loaded')"
                style="
                  left: ${(p.x / 520) * 100}%;
                  top: ${(p.y / 580) * 100}%;
                  transform: rotate(${p.rotation}deg) scale(${p.scale});
                  z-index: ${p.zIndex};
                  animation: fadeInBloom 0.45s ease ${i * 0.05}s forwards;
                  opacity: 0;
                "
              />
            `;
  }).join('')}
          <img
            src="${getGreeneryTopImage(greeneryIndex)}"
            alt=""
            class="bouquet-greenery-top"
            onload="this.classList.add('loaded')"
          />
        </div>

        <div class="arrangement-nav">
          <button class="btn btn-secondary btn-small" id="btn-back">Back</button>
          <button class="btn btn-primary btn-small" id="btn-next">Next</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('logo-home').addEventListener('click', (e) => {
    e.preventDefault();
    resetBuilder();
    navigate('/');
  });

  document.getElementById('btn-rearrange').addEventListener('click', () => {
    arrangementSeed = generateNewSeed();
    currentPositions = null;
    hasCustomDragPositions = false;
    renderArrangement(app);
  });

  document.getElementById('btn-greenery').addEventListener('click', () => {
    const greeneryPool = currentMode === 'mono' ? monoGreeneryImages : greeneryImages;
    greeneryIndex = (greeneryIndex + 1) % greeneryPool.length;
    renderArrangement(app);
  });

  document.getElementById('btn-back').addEventListener('click', () => {
    currentStep = 'pick';
    renderPicker(app);
  });

  document.getElementById('btn-next').addEventListener('click', () => {
    currentStep = 'finish';
    initAudio();
    playChimeSound();
    renderFinish(app);
  });

  document.querySelectorAll('.btn-wrap').forEach((btn) => {
    btn.addEventListener('click', () => {
      wrappingPaperClass = btn.dataset.wrap;
      renderArrangement(app);
    });
  });

  setTimeout(() => setupDragAndDrop(), 400);
}

function renderFinish(app) {
  const flowerList = getSelectedFlowerList();
  if (!currentPositions || currentPositions.length !== flowerList.length) {
    currentPositions = generateArrangement(flowerList, arrangementSeed);
  }
  const positions = currentPositions;
  const monoClass = currentMode === 'mono' ? 'mono-mode' : '';

  if (isLoggedIn() && flowerList.length > 0) {
    saveBouquetToGarden();
  }
  const profile = getProfile();
  if (!bouquetFrom && profile?.name) {
    bouquetFrom = profile.name;
  }
  const initialShareUrl = generateShareUrl();
  const initialPreviewPath = buildViewUrl({
    mode: currentMode,
    flowers: flowerList,
    seed: arrangementSeed,
    greeneryIndex,
    wrap: wrappingPaperClass,
    message: bouquetMessage,
    to: bouquetTo,
    from: bouquetFrom,
    cardStyle,
    customPositions: hasCustomDragPositions ? positions : null,
  });

  app.innerHTML = `
    <div class="page-frame ${monoClass}">
      <div class="finish-page">
        <div class="builder-header">
          <a href="/" class="logo logo-small" id="logo-home">Digibouquet</a>
          <p class="section-title" style="margin-top: 1.5rem;">Your Bouquet</p>
        </div>

        <div class="finish-preview ${monoClass}" id="finish-preview">
          <div class="finish-preview-inner">
            <div class="bouquet-wrap ${wrappingPaperClass}"></div>
            <div class="bouquet-ribbon">
              <div class="bouquet-ribbon-center"></div>
            </div>
            <img
              src="${getGreeneryImage(greeneryIndex)}"
              alt="Greenery"
              class="bouquet-greenery"
              onload="this.classList.add('loaded')"
            />
            ${positions.map((p) => {
    const flower = getFlowerById(p.flowerId);
    if (!flower) return '';
    const flowerImg = currentMode === 'mono' ? flower.monoImage : flower.image;
    return `
                <img
                  src="${flowerImg}"
                  alt="${flower.name}"
                  class="bouquet-flower"
                  onload="this.classList.add('loaded')"
                  style="
                    left: ${(p.x / 520) * 100}%;
                    top: ${(p.y / 580) * 100}%;
                    transform: rotate(${p.rotation}deg) scale(${p.scale});
                    z-index: ${p.zIndex};
                  "
                />
              `;
  }).join('')}
            <img
              src="${getGreeneryTopImage(greeneryIndex)}"
              alt=""
              class="bouquet-greenery-top"
              onload="this.classList.add('loaded')"
            />
          </div>
        </div>

        <!-- Note & Greeting Card Builder -->
        <div class="note-builder-card">
          <div class="note-builder-header">
            <h2 class="note-builder-title">Personalize Your Gift Note</h2>
            <button type="button" class="btn-link note-inspire-btn" id="btn-inspire-note">✨ Inspire Me</button>
          </div>

          <div class="occasion-tags">
            <button type="button" class="occasion-tag" data-msg="Happy Birthday! 🎂 Wishing you a wonderful day filled with joy!">🎂 Birthday</button>
            <button type="button" class="occasion-tag" data-msg="You are so loved 💕 Sending all my love your way.">💕 Love</button>
            <button type="button" class="occasion-tag" data-msg="Happy Anniversary! 💍 Here's to many more memories together.">💍 Anniversary</button>
            <button type="button" class="occasion-tag" data-msg="Thank you so much 🙏 Your kindness means the world.">🙏 Thank You</button>
            <button type="button" class="occasion-tag" data-msg="Get well soon! 💛 Sending warm thoughts your way.">🤒 Get Well</button>
            <button type="button" class="occasion-tag" data-msg="Congratulations! 🎓 So proud of everything you've achieved.">🎓 Congrats</button>
            <button type="button" class="occasion-tag" data-msg="Just because ✨ You deserve something beautiful today.">✨ Just Because</button>
          </div>

          <div class="note-meta-row">
            <div class="note-field">
              <label for="bouquet-to">To (optional)</label>
              <input
                id="bouquet-to"
                class="signin-input"
                type="text"
                maxlength="40"
                placeholder="Recipient's name"
                value="${escapeHtml(bouquetTo)}"
              />
            </div>
            <div class="note-field">
              <label for="bouquet-from">From (optional)</label>
              <input
                id="bouquet-from"
                class="signin-input"
                type="text"
                maxlength="40"
                placeholder="Your name"
                value="${escapeHtml(bouquetFrom)}"
              />
            </div>
          </div>

          <div class="message-input-wrap" style="margin-top: 0.75rem;">
            <div class="note-label-row">
              <label for="bouquet-message">Your Message</label>
              <span class="note-char-count" id="note-char-count">${bouquetMessage.length}/300</span>
            </div>
            <textarea
              class="message-input"
              id="bouquet-message"
              placeholder="Write something heartfelt to accompany your flowers..."
              maxlength="300"
            >${escapeHtml(bouquetMessage)}</textarea>
          </div>

          <div class="note-card-style-row">
            <span class="note-style-label">Card Style</span>
            <div class="note-style-pills">
              ${CARD_STYLES.map((s) => `
                <button
                  type="button"
                  class="note-style-pill ${cardStyle === s.id ? 'active' : ''}"
                  data-card-style="${s.id}"
                >${s.label}</button>
              `).join('')}
            </div>
          </div>

          <!-- Live Greeting Card Preview -->
          <div class="greeting-card greeting-card-preview card-style-${cardStyle}" id="live-card-preview">
            <p class="greeting-card-to" id="preview-to" ${bouquetTo ? '' : 'hidden'}>To ${escapeHtml(bouquetTo)},</p>
            <div class="greeting-card-inner">
              <span class="greeting-card-quote">"</span>
              <p class="greeting-card-text" id="preview-msg">${escapeHtml(bouquetMessage || 'Your personal note will appear here...')}</p>
              <span class="greeting-card-quote greeting-card-quote-end">"</span>
            </div>
            <p class="greeting-card-from" id="preview-from" ${bouquetFrom ? '' : 'hidden'}>— ${escapeHtml(bouquetFrom)}</p>
          </div>
        </div>

        <!-- Visible Shareable Link Panel -->
        <div class="share-link-panel" id="share-link-panel">
          <div class="share-link-header">
            <span class="share-link-title">🔗 Shareable Bouquet Link</span>
            <a href="${escapeHtml(initialPreviewPath)}" target="_blank" rel="noopener noreferrer" class="btn-link share-preview-link" id="btn-preview-link">
              Preview Gift ↗
            </a>
          </div>
          <div class="share-link-row">
            <input
              id="share-url-input"
              class="share-url-input"
              type="text"
              readonly
              value="${escapeHtml(initialShareUrl)}"
              aria-label="Shareable bouquet link"
            />
            <button type="button" class="btn btn-primary btn-small" id="btn-copy-link">Copy Link</button>
          </div>
          <div class="share-channel-row">
            <a id="btn-share-whatsapp" href="#" target="_blank" rel="noopener noreferrer" class="share-channel-btn">WhatsApp</a>
            <a id="btn-share-email" href="#" class="share-channel-btn">Email</a>
            <button type="button" id="btn-toggle-qr" class="share-channel-btn">QR Code</button>
          </div>
          <div id="share-qr-box" class="share-qr-box" hidden>
            <img id="share-qr-img" src="" alt="QR code for bouquet link" class="share-qr-img" />
            <p class="share-qr-caption">Scan to unwrap this bouquet on another device</p>
          </div>
        </div>

        <div class="finish-actions">
          <button class="btn btn-secondary btn-small" id="btn-back-arrange">Back</button>
          <button class="btn btn-primary btn-small" id="btn-download">Download</button>
          <button class="btn btn-primary btn-small btn-share" id="btn-share">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -2px; margin-right: 6px;"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>Share
          </button>
          <button class="btn btn-secondary btn-small btn-copy-img" id="btn-copy-img">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -2px; margin-right: 4px;"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>Copy Image
          </button>
          <button class="btn btn-secondary btn-small btn-save-garden" id="btn-save-garden">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -2px; margin-right: 4px;"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>Save
          </button>
          <button class="btn btn-secondary btn-small" id="btn-new">Start Over</button>
        </div>

        <div class="share-toast" id="share-toast">Link copied to clipboard!</div>
        <div class="share-toast" id="save-toast">Saved to My Garden!</div>
        <div class="share-toast" id="copy-toast">Image copied to clipboard!</div>
      </div>
    </div>
  `;

  setTimeout(() => celebrate(), 300);

  // Automatically record finished bouquet in Profile & My Garden history
  if (isLoggedIn()) {
    saveBouquetToGarden();
  }

  const finishFlowers = document.querySelectorAll('#finish-preview .bouquet-flower');
  finishFlowers.forEach((flower, i) => {
    flower.style.opacity = '0';
    flower.style.transform += ' scale(0.5)';
    flower.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
    setTimeout(() => {
      flower.style.opacity = '1';
      flower.style.transform = flower.style.transform.replace('scale(0.5)', 'scale(1)');
    }, 200 + i * 120);
  });

  const shareInput = document.getElementById('share-url-input');
  const previewLink = document.getElementById('btn-preview-link');
  const whatsappLink = document.getElementById('btn-share-whatsapp');
  const emailLink = document.getElementById('btn-share-email');
  const qrBox = document.getElementById('share-qr-box');
  const qrImg = document.getElementById('share-qr-img');
  const liveCard = document.getElementById('live-card-preview');
  const previewTo = document.getElementById('preview-to');
  const previewMsg = document.getElementById('preview-msg');
  const previewFrom = document.getElementById('preview-from');
  const charCountEl = document.getElementById('note-char-count');

  function syncShareAndCardPreview() {
    const url = generateShareUrl();
    const path = buildViewUrl({
      mode: currentMode,
      flowers: flowerList,
      seed: arrangementSeed,
      greeneryIndex,
      wrap: wrappingPaperClass,
      message: bouquetMessage,
      to: bouquetTo,
      from: bouquetFrom,
      cardStyle,
      customPositions: hasCustomDragPositions ? positions : null,
    });

    if (shareInput) shareInput.value = url;
    if (previewLink) previewLink.setAttribute('href', path);

    const shareText = bouquetTo
      ? `I made a digital flower bouquet for ${bouquetTo}! Open your gift:`
      : 'I made a digital flower bouquet for you! Open your gift:';
    if (whatsappLink) {
      whatsappLink.href = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${url}`)}`;
    }
    if (emailLink) {
      const subject = bouquetTo ? `A Digital Bouquet for ${bouquetTo} 💐` : 'A Digital Bouquet For You 💐';
      const body = `${shareText}\n${url}${bouquetMessage ? `\n\n"${bouquetMessage}"` : ''}`;
      emailLink.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    }
    if (qrBox && !qrBox.hidden && qrImg) {
      qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=8&data=${encodeURIComponent(url)}`;
    }

    if (previewTo) {
      previewTo.hidden = !bouquetTo.trim();
      previewTo.textContent = bouquetTo.trim() ? `To ${bouquetTo.trim()},` : '';
    }
    if (previewMsg) {
      previewMsg.textContent = bouquetMessage || 'Your personal note will appear here...';
    }
    if (previewFrom) {
      previewFrom.hidden = !bouquetFrom.trim();
      previewFrom.textContent = bouquetFrom.trim() ? `— ${bouquetFrom.trim()}` : '';
    }
    if (charCountEl) {
      charCountEl.textContent = `${bouquetMessage.length}/300`;
    }
    if (liveCard) {
      liveCard.className = `greeting-card greeting-card-preview card-style-${cardStyle}`;
    }

    if (isLoggedIn() && currentBouquetId) {
      saveBouquetToGarden();
    }
  }

  syncShareAndCardPreview();

  let inspireIndex = 0;
  document.getElementById('btn-inspire-note').addEventListener('click', () => {
    const note = INSPIRE_NOTES[inspireIndex % INSPIRE_NOTES.length];
    inspireIndex += 1;
    bouquetMessage = note;
    const msgEl = document.getElementById('bouquet-message');
    if (msgEl) msgEl.value = note;
    document.querySelectorAll('.occasion-tag').forEach((b) => b.classList.remove('active'));
    syncShareAndCardPreview();
  });

  document.querySelectorAll('.occasion-tag').forEach((btn) => {
    btn.addEventListener('click', () => {
      const msgInput = document.getElementById('bouquet-message');
      if (msgInput) {
        msgInput.value = btn.dataset.msg;
        bouquetMessage = btn.dataset.msg;
      }
      document.querySelectorAll('.occasion-tag').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      syncShareAndCardPreview();
    });
  });

  document.querySelectorAll('.note-style-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      cardStyle = btn.dataset.cardStyle;
      document.querySelectorAll('.note-style-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      syncShareAndCardPreview();
    });
  });

  document.getElementById('bouquet-to').addEventListener('input', (e) => {
    bouquetTo = e.target.value;
    syncShareAndCardPreview();
  });

  document.getElementById('bouquet-from').addEventListener('input', (e) => {
    bouquetFrom = e.target.value;
    syncShareAndCardPreview();
  });

  document.getElementById('logo-home').addEventListener('click', (e) => {
    e.preventDefault();
    resetBuilder();
    navigate('/');
  });

  document.getElementById('bouquet-message').addEventListener('input', (e) => {
    bouquetMessage = e.target.value;
    syncShareAndCardPreview();
  });

  if (shareInput) {
    shareInput.addEventListener('click', () => {
      shareInput.select();
    });
  }

  async function copyShareLink(triggerBtn) {
    const url = generateShareUrl();
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && shareInput) {
      shareInput.focus();
      shareInput.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
    }

    if (triggerBtn) {
      const orig = triggerBtn.textContent;
      triggerBtn.textContent = copied ? 'Copied!' : 'Select & Copy';
      setTimeout(() => {
        triggerBtn.textContent = orig;
      }, 1600);
    }
    showShareToast();
  }

  document.getElementById('btn-copy-link').addEventListener('click', (e) => {
    copyShareLink(e.currentTarget);
  });

  document.getElementById('btn-toggle-qr').addEventListener('click', () => {
    qrBox.hidden = !qrBox.hidden;
    if (!qrBox.hidden) {
      syncShareAndCardPreview();
    }
  });

  document.getElementById('btn-back-arrange').addEventListener('click', () => {
    currentStep = 'arrange';
    renderArrangement(app);
  });

  document.getElementById('btn-download').addEventListener('click', () => {
    downloadBouquet();
  });

  document.getElementById('btn-share').addEventListener('click', () => {
    shareBouquet();
    const panel = document.getElementById('share-link-panel');
    if (panel) {
      panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      panel.classList.add('highlight');
      setTimeout(() => panel.classList.remove('highlight'), 1400);
    }
  });

  const completeSave = () => {
    saveBouquetToGarden();
    const toast = document.getElementById('save-toast');
    if (toast) {
      toast.classList.add('visible');
      setTimeout(() => {
        toast.classList.remove('visible');
        navigate('/garden?tab=my');
      }, 1200);
    } else {
      navigate('/garden?tab=my');
    }
  };

  document.getElementById('btn-save-garden').addEventListener('click', () => {
    if (!isLoggedIn()) {
      showLoginPrompt('Sign in with Google to save bouquets to your garden!', completeSave);
      return;
    }
    completeSave();
  });

  document.getElementById('btn-copy-img').addEventListener('click', async () => {
    const preview = document.getElementById('finish-preview');
    if (!preview) return;
    const btn = document.getElementById('btn-copy-img');
    const origText = btn.innerHTML;
    btn.innerHTML = 'Copying...';
    btn.disabled = true;
    try {
      const capturedCanvas = await html2canvas(preview, {
        backgroundColor: null,
        scale: 2,
        useCORS: true,
        logging: false,
      });
      const blob = await new Promise((r) => capturedCanvas.toBlob(r, 'image/png'));
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob }),
      ]);
      const toast = document.getElementById('copy-toast');
      if (toast) {
        toast.classList.add('visible');
        setTimeout(() => toast.classList.remove('visible'), 2500);
      }
    } catch (err) {
      console.error('Copy image failed:', err);
    } finally {
      btn.innerHTML = origText;
      btn.disabled = false;
    }
  });

  document.getElementById('btn-new').addEventListener('click', () => {
    resetBuilder();
    renderPicker(app);
  });
}

async function downloadBouquet() {
  const preview = document.getElementById('finish-preview');
  if (!preview) return;

  const btn = document.getElementById('btn-download');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Preparing...';
  }

  try {
    const capturedCanvas = await html2canvas(preview, {
      backgroundColor: null,
      scale: 2,
      useCORS: true,
      logging: false,
    });

    const pad = 60;
    const finalW = capturedCanvas.width + pad * 2;
    const finalH = capturedCanvas.height + pad * 2 + 120;
    const canvas = document.createElement('canvas');
    canvas.width = finalW;
    canvas.height = finalH;
    const ctx = canvas.getContext('2d');

    const isDark = document.body.getAttribute('data-theme') !== 'light';
    ctx.fillStyle = isDark ? '#0D0D0D' : '#F5F0EB';
    ctx.fillRect(0, 0, finalW, finalH);

    ctx.fillStyle = isDark ? '#D4A574' : '#B8864A';
    ctx.font = 'italic 36px "Playfair Display", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Digibouquet', finalW / 2, 50);

    ctx.drawImage(capturedCanvas, pad, 70);

    if (bouquetMessage) {
      ctx.fillStyle = isDark ? '#A39E98' : '#6B6058';
      ctx.font = 'italic 20px "Playfair Display", Georgia, serif';
      ctx.textAlign = 'center';
      const msgY = 70 + capturedCanvas.height + 30;
      ctx.fillText(bouquetMessage, finalW / 2, msgY);
    }

    const now = new Date();
    const dateStr = `${now.getMonth() + 1}/${now.getDate()}/${now.getFullYear()}`;
    ctx.fillStyle = isDark ? '#6B6560' : '#9E958B';
    ctx.font = '14px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(dateStr, finalW / 2, finalH - 20);

    const link = document.createElement('a');
    link.download = 'my-bouquet.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  } catch (err) {
    console.error('Download failed:', err);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Download';
    }
  }
}

function resetBuilder() {
  selectedFlowers = {};
  undoStack = [];
  redoStack = [];
  currentStep = 'pick';
  arrangementSeed = generateNewSeed();
  greeneryIndex = 0;
  bouquetMessage = '';
  bouquetTo = '';
  bouquetFrom = '';
  cardStyle = 'classic';
  wrappingPaperClass = 'wrap-classic';
  currentPositions = null;
  hasCustomDragPositions = false;
  currentBouquetId = null;
  hasCountedCurrentBouquet = false;
}

function generateShareUrl() {
  const path = buildViewUrl({
    mode: currentMode,
    flowers: getSelectedFlowerList(),
    seed: arrangementSeed,
    greeneryIndex,
    wrap: wrappingPaperClass,
    message: bouquetMessage,
    to: bouquetTo,
    from: bouquetFrom,
    cardStyle,
    customPositions: hasCustomDragPositions ? currentPositions : null,
  });
  return `${window.location.origin}${path}`;
}

async function shareBouquet() {
  const shareUrl = generateShareUrl();
  const shareText = bouquetTo
    ? `I made a digital bouquet for ${bouquetTo}!`
    : (bouquetMessage || 'Someone made you a beautiful digital bouquet!');
  const shareData = {
    title: 'Digibouquet — A Bouquet For You',
    text: shareText,
    url: shareUrl,
  };

  let shared = false;
  if (navigator.share) {
    try {
      await navigator.share(shareData);
      shared = true;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }

  if (!shared) {
    try {
      await navigator.clipboard.writeText(shareUrl);
      showShareToast();
    } catch {
      const shareInput = document.getElementById('share-url-input');
      if (shareInput) {
        shareInput.focus();
        shareInput.select();
        try {
          document.execCommand('copy');
        } catch {
          // ignore
        }
      }
      showShareToast();
    }
  }
}

function showShareToast() {
  const toast = document.getElementById('share-toast');
  if (!toast) return;
  toast.classList.add('visible');
  setTimeout(() => toast.classList.remove('visible'), 2500);
}

// --- Shared View with Animated Unwrapping Reveal ---
export function renderSharedView(app, params = new URLSearchParams()) {
  const flowerIds = (params.get('f') || params.get('template') || '')
    .split(',')
    .map((s) => s.trim())
    .filter((id) => Boolean(getFlowerById(id)));
  const seed = normalizeSeed(params.get('s') || params.get('seed') || '12345');
  const gIndex = Math.max(0, parseInt(params.get('g') || '0', 10) || 0);
  const wIndex = Math.max(0, parseInt(params.get('w') || '0', 10) || 0);
  const mode = params.get('mode') === 'mono' ? 'mono' : 'color';
  const msg = params.get('msg') || '';
  const to = params.get('to') || '';
  const from = params.get('from') || '';
  const cs = params.get('cs') || 'classic';
  const posParam = params.get('pos') || '';
  const monoClass = mode === 'mono' ? 'mono-mode' : '';
  const wrapClass = WRAPPING_OPTIONS[wIndex] ? WRAPPING_OPTIONS[wIndex].class : 'wrap-classic';
  const validCardStyle = CARD_STYLES.some((s) => s.id === cs) ? cs : 'classic';

  if (flowerIds.length === 0) {
    app.innerHTML = `
      <div class="page-frame">
        <div class="notfound-page">
          <div class="notfound-flower">💐</div>
          <h1 class="notfound-subtitle">No bouquet found in this link</h1>
          <p class="notfound-text">
            This shared bouquet link appears to be empty or incomplete.<br>
            Create your own bouquet or explore the community garden!
          </p>
          <div class="notfound-actions">
            <a href="/bouquet?mode=color" class="btn btn-primary">Build a Bouquet</a>
            <a href="/garden" class="btn btn-secondary">Visit Garden</a>
          </div>
        </div>
      </div>
    `;
    return;
  }

  const positions = generateArrangement(flowerIds, seed);
  if (posParam) {
    const pairs = posParam.split(',');
    positions.forEach((p, idx) => {
      const pair = pairs[idx];
      if (!pair) return;
      const [px, py] = pair.split('.').map(Number);
      if (Number.isFinite(px) && Number.isFinite(py)) {
        p.x = Math.max(0, Math.min(460, px));
        p.y = Math.max(0, Math.min(520, py));
      }
    });
  }
  const hasNoteCard = Boolean(msg || to || from);
  const greenSrc = mode === 'mono'
    ? monoGreeneryImages[gIndex % monoGreeneryImages.length]
    : greeneryImages[gIndex % greeneryImages.length];
  const greenTopSrc = mode === 'mono'
    ? monoGreeneryTopImages[gIndex % monoGreeneryTopImages.length]
    : greeneryTopImages[gIndex % greeneryTopImages.length];

  const now = new Date();
  const dateStr = `${now.getMonth() + 1}/${now.getDate()}/${now.getFullYear()}`;

  app.innerHTML = `
    <div class="page-frame ${monoClass}">
      <div class="finish-page">
        <div class="builder-header">
          <a href="/" class="logo logo-small">Digibouquet</a>
        </div>

        <div class="reveal-wrapper" id="reveal-wrapper">
          <div class="reveal-gift-overlay" id="reveal-overlay">
            <div class="reveal-gift-icon">🎁</div>
            <p class="reveal-gift-text">
              ${to ? `A bouquet for ${escapeHtml(to)}!` : "You've received a bouquet!"}
            </p>
            ${from ? `<p class="reveal-gift-from">From ${escapeHtml(from)}</p>` : ''}
            <button class="btn btn-primary" id="btn-reveal" type="button">Open Your Gift</button>
          </div>

          <div class="finish-preview ${monoClass} reveal-hidden" id="finish-preview">
            <div class="bouquet-wrap ${wrapClass}"></div>
            <div class="bouquet-ribbon">
              <div class="bouquet-ribbon-center"></div>
            </div>
            <img src="${greenSrc}" alt="Greenery" class="bouquet-greenery" onload="this.classList.add('loaded')" />
            ${positions.map((p) => {
    const flower = getFlowerById(p.flowerId);
    if (!flower) return '';
    const flowerImg = mode === 'mono' ? flower.monoImage : flower.image;
    return `
                <img
                  src="${flowerImg}"
                  alt="${flower.name}"
                  class="bouquet-flower reveal-flower"
                  onload="this.classList.add('loaded')"
                  style="
                    left: ${(p.x / 520) * 100}%;
                    top: ${(p.y / 580) * 100}%;
                    transform: rotate(${p.rotation}deg) scale(0);
                    z-index: ${p.zIndex};
                    --final-rotation: ${p.rotation}deg;
                    --final-scale: ${p.scale};
                  "
                />
              `;
  }).join('')}
            <img src="${greenTopSrc}" alt="" class="bouquet-greenery-top" onload="this.classList.add('loaded')" />
          </div>
        </div>

        ${hasNoteCard ? `
        <div class="greeting-card card-style-${validCardStyle} reveal-card-hidden" id="greeting-card">
          ${to ? `<p class="greeting-card-to">To ${escapeHtml(to)},</p>` : ''}
          ${msg ? `
            <div class="greeting-card-inner">
              <span class="greeting-card-quote">"</span>
              <p class="greeting-card-text">${escapeHtml(msg)}</p>
              <span class="greeting-card-quote greeting-card-quote-end">"</span>
            </div>
          ` : ''}
          ${from ? `<p class="greeting-card-from">— ${escapeHtml(from)}</p>` : ''}
          <p class="greeting-card-date">${dateStr}</p>
        </div>
        ` : ''}

        <div class="finish-actions reveal-actions-hidden" id="reveal-actions" style="margin-top: 2rem;">
          <a href="/bouquet?mode=color" class="btn btn-primary">Build Your Own Bouquet</a>
          <a href="/garden" class="btn btn-secondary">Visit Garden</a>
          <button type="button" class="btn btn-secondary" id="btn-copy-view-link">Copy Link</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-reveal').addEventListener('click', () => {
    initAudio();
    playRustleSound();
    setTimeout(() => playChimeSound(), 400);

    const overlay = document.getElementById('reveal-overlay');
    const preview = document.getElementById('finish-preview');
    const card = document.getElementById('greeting-card');
    const actions = document.getElementById('reveal-actions');

    overlay.classList.add('reveal-overlay-hide');

    setTimeout(() => {
      preview.classList.remove('reveal-hidden');
      const flowerEls = preview.querySelectorAll('.reveal-flower');
      flowerEls.forEach((f, i) => {
        setTimeout(() => {
          const rot = f.style.getPropertyValue('--final-rotation');
          const sc = f.style.getPropertyValue('--final-scale');
          f.style.opacity = '1';
          f.style.transform = `rotate(${rot}) scale(${sc})`;
          f.style.transition = 'opacity 0.4s ease, transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
        }, i * 100);
      });
    }, 400);

    setTimeout(() => {
      celebrate();
    }, 600 + positions.length * 80);

    if (card) {
      setTimeout(() => {
        card.classList.remove('reveal-card-hidden');
      }, 800 + positions.length * 100);
    }

    setTimeout(() => {
      actions.classList.remove('reveal-actions-hidden');
    }, 1000 + positions.length * 100);
  });

  const copyViewBtn = document.getElementById('btn-copy-view-link');
  if (copyViewBtn) {
    copyViewBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        copyViewBtn.textContent = 'Copied!';
        setTimeout(() => {
          copyViewBtn.textContent = 'Copy Link';
        }, 1500);
      } catch {
        // ignore
      }
    });
  }
}
