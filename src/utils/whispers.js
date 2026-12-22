const WHISPERS_FOR_VII = [
  {
    type: 'still-waiting',
    label: 'Still Waiting',
    icon: '🕰️',
    message: 'Even when the hours drift quietly by, my heart stays right here — still waiting for you, Vii.',
  },
  {
    type: 'saudade',
    label: 'Saudade',
    icon: '🌙',
    message: 'A soft, bittersweet longing for someone woven into every memory — endless saudade for you, Vii.',
  },
  {
    type: 'evermore',
    label: 'Evermore',
    icon: '🌸',
    message: 'Seasons turn and petals fall, yet what blooms for you stays evergreen — yours, evermore, Vii.',
  },
  {
    type: 'unspoken',
    label: 'Unspoken',
    icon: '✨',
    message: 'Some feelings are too gentle for ordinary words, so I planted them in blooms for you, Vii.',
  },
  {
    type: 'still-waiting',
    label: 'Still Waiting',
    icon: '🕯️',
    message: 'Every sunset passes a little slower without your voice — still waiting, softly and patiently, Vii.',
  },
  {
    type: 'saudade',
    label: 'Saudade',
    icon: '🌧️',
    message: 'Distance only shows how deeply you live inside my quietest thoughts — carrying saudade every day, Vii.',
  },
  {
    type: 'evermore',
    label: 'Evermore',
    icon: '💐',
    message: 'Digital flowers never wilt, just like a promise kept quietly in bloom for you — evermore, Vii.',
  },
  {
    type: 'devotion',
    label: 'Quiet Devotion',
    icon: '🌿',
    message: 'Through hurried days and silent nights, a calm corner of my world always belongs to Vii.',
  },
  {
    type: 'moonlit',
    label: 'Moonlit',
    icon: '🌌',
    message: 'Beneath the same night sky, sending a thousand silent wishes and one timeless bouquet to Vii.',
  },
  {
    type: 'forevermore',
    label: 'Always Yours',
    icon: '🥀',
    message: 'No matter how much time passes, you remain my favorite hello and softest thought, Vii.',
  },
];

const INITIAL_DELAY_MS = 1200;
const VISIBLE_DURATION_MS = 6500;
const FIVE_MINUTES_MS = 5 * 60 * 1000;
const LAST_WHISPER_STORAGE_KEY = 'digibouquet_last_whisper';

let containerEl = null;
let showTimer = null;
let hideTimer = null;
let deck = [];
let lastShownMessage = '';
try {
  lastShownMessage = sessionStorage.getItem(LAST_WHISPER_STORAGE_KEY) || '';
} catch {
  lastShownMessage = '';
}
let isPaused = false;
let isHovered = false;
let remainingMs = VISIBLE_DURATION_MS;
let currentStartedAt = 0;
let nextScheduledAt = 0;
let initialized = false;

function refillDeck() {
  const copy = [...WHISPERS_FOR_VII];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (copy.length > 1 && copy[0].message === lastShownMessage) {
    const swapIdx = copy.length - 1;
    [copy[0], copy[swapIdx]] = [copy[swapIdx], copy[0]];
  }
  deck = copy;
}

function getNextWhisper() {
  if (deck.length === 0) {
    refillDeck();
  }
  const item = deck.shift();
  lastShownMessage = item.message;
  try {
    sessionStorage.setItem(LAST_WHISPER_STORAGE_KEY, item.message);
  } catch {
    // Ignore storage errors in restricted environments
  }
  return item;
}

function ensureContainer() {
  if (containerEl && document.body.contains(containerEl)) return containerEl;
  containerEl = document.createElement('aside');
  containerEl.id = 'vii-whisper-stack';
  containerEl.className = 'vii-whisper-stack';
  containerEl.setAttribute('aria-live', 'polite');
  containerEl.setAttribute('aria-label', 'Notifications for Vii');
  document.body.appendChild(containerEl);
  return containerEl;
}

function clearTimers() {
  if (showTimer) {
    clearTimeout(showTimer);
    showTimer = null;
  }
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function scheduleNextFiveMinWhisper(delayMs = FIVE_MINUTES_MS) {
  if (showTimer) clearTimeout(showTimer);
  if (isPaused) return;
  nextScheduledAt = Date.now() + delayMs;
  showTimer = setTimeout(() => {
    if (!isPaused) {
      showNextWhisper();
    }
  }, delayMs);
}

function dismissCurrentToast(scheduleNext = true) {
  clearTimers();
  const stack = ensureContainer();
  const active = stack.querySelector('.vii-whisper-toast');
  if (active) {
    active.classList.remove('visible');
    active.classList.add('leaving');
    setTimeout(() => {
      if (active.parentNode) active.remove();
    }, 360);
  }
  if (scheduleNext && !isPaused) {
    scheduleNextFiveMinWhisper(FIVE_MINUTES_MS);
  }
}

function startHideCountdown(duration) {
  if (hideTimer) clearTimeout(hideTimer);
  remainingMs = Math.max(800, duration);
  currentStartedAt = Date.now();
  hideTimer = setTimeout(() => {
    dismissCurrentToast(true);
  }, remainingMs);
}

function buildToastElement(whisper) {
  const toast = document.createElement('div');
  toast.className = 'vii-whisper-toast';
  toast.dataset.whisperType = whisper.type;
  toast.style.setProperty('--whisper-duration', `${VISIBLE_DURATION_MS}ms`);

  toast.innerHTML = `
    <div class="vii-whisper-header">
      <span class="vii-whisper-badge">
        <span class="vii-whisper-icon" aria-hidden="true">${whisper.icon}</span>
        <span>${whisper.label}</span>
      </span>
      <span class="vii-whisper-recipient">for Vii</span>
      <div class="vii-whisper-controls">
        <button type="button" class="vii-whisper-ctrl-btn" data-action="next" title="Next note" aria-label="Next notification">→</button>
        <button type="button" class="vii-whisper-ctrl-btn" data-action="pause" title="${isPaused ? 'Resume notifications' : 'Pause notifications'}" aria-label="${isPaused ? 'Resume notifications' : 'Pause notifications'}">${isPaused ? '▶' : '⏸'}</button>
        <button type="button" class="vii-whisper-ctrl-btn" data-action="close" title="Dismiss" aria-label="Dismiss notification">×</button>
      </div>
    </div>
    <p class="vii-whisper-message">${whisper.message}</p>
    <div class="vii-whisper-progress" aria-hidden="true"><span></span></div>
  `;

  toast.addEventListener('mouseenter', () => {
    isHovered = true;
    toast.classList.add('paused');
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
      remainingMs = Math.max(800, remainingMs - (Date.now() - currentStartedAt));
    }
  });

  toast.addEventListener('mouseleave', () => {
    isHovered = false;
    if (!isPaused) {
      toast.classList.remove('paused');
      startHideCountdown(remainingMs);
    }
  });

  toast.querySelector('[data-action="next"]').addEventListener('click', () => {
    isPaused = false;
    showNextWhisper();
  });

  toast.querySelector('[data-action="pause"]').addEventListener('click', (e) => {
    isPaused = !isPaused;
    const btn = e.currentTarget;
    btn.textContent = isPaused ? '▶' : '⏸';
    btn.title = isPaused ? 'Resume notifications' : 'Pause notifications';
    btn.setAttribute('aria-label', btn.title);
    if (isPaused) {
      clearTimers();
      toast.classList.add('paused');
    } else {
      toast.classList.remove('paused');
      startHideCountdown(remainingMs);
    }
  });

  toast.querySelector('[data-action="close"]').addEventListener('click', () => {
    dismissCurrentToast(!isPaused);
  });

  return toast;
}

export function showNextWhisper() {
  clearTimers();
  const stack = ensureContainer();
  stack.innerHTML = '';

  const whisper = getNextWhisper();
  const toast = buildToastElement(whisper);
  stack.appendChild(toast);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      toast.classList.add('visible');
    });
  });

  if (!isPaused && !isHovered) {
    startHideCountdown(VISIBLE_DURATION_MS);
  } else {
    remainingMs = VISIBLE_DURATION_MS;
    toast.classList.add('paused');
  }
}

export function initViiWhispers() {
  if (initialized) return;
  initialized = true;
  ensureContainer();

  // Seed opening deck so the first note on load/refresh showcases Still Waiting, Saudade, or Evermore
  refillDeck();
  const featuredIdx = deck.findIndex((item) =>
    (item.type === 'still-waiting' || item.type === 'saudade' || item.type === 'evermore') &&
    item.message !== lastShownMessage
  );
  if (featuredIdx > 0) {
    const [featured] = deck.splice(featuredIdx, 1);
    deck.unshift(featured);
  }

  // Show immediately when website opens or refreshes, then every 5 minutes
  showTimer = setTimeout(() => {
    if (!isPaused) {
      showNextWhisper();
    }
  }, INITIAL_DELAY_MS);

  // If the browser tab sleeps past the 5-minute mark, deliver the next whisper when returning
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || isPaused) return;
    const hasVisibleToast = Boolean(ensureContainer().querySelector('.vii-whisper-toast'));
    if (!hasVisibleToast && nextScheduledAt > 0 && Date.now() >= nextScheduledAt) {
      showNextWhisper();
    }
  });
}
