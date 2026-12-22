import { gardenBouquets, getFlowerById, greeneryImages, greeneryTopImages } from '../data/flowers.js';
import { navigate } from '../router.js';
import { getSavedBouquets, deleteSavedBouquet, buildBuilderUrl, buildViewUrl } from './bouquet.js';
import { isLoggedIn } from '../utils/auth.js';
import { showLoginPrompt } from './profile.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function seededRandom(seed) {
  let s = Math.abs(Math.floor(seed)) % 2147483647;
  if (s <= 0) s = 12345;
  return function () {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function generateArrangement(flowerList, seed) {
  const rand = seededRandom(seed);
  const positions = [];
  const canvasWidth = 300;
  const canvasHeight = 300;
  const centerX = canvasWidth / 2;
  const centerY = canvasHeight * 0.42;

  flowerList.forEach((flowerId, i) => {
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const angle = i * goldenAngle + rand() * 0.8;
    const t = i / Math.max(flowerList.length - 1, 1);
    const radius = 15 + t * 80 + rand() * 25;
    const x = centerX + Math.cos(angle) * radius * 0.85 - 40;
    const y = centerY + Math.sin(angle) * radius * 0.65 - 40;
    const rotation = (rand() - 0.5) * 25;
    const scale = 0.55 + rand() * 0.35;
    const zIndex = 3 + Math.floor(rand() * 12);

    positions.push({
      flowerId,
      x: Math.max(5, Math.min(canvasWidth - 85, x)),
      y: Math.max(canvasHeight * 0.03, Math.min(canvasHeight * 0.60, y)),
      rotation,
      scale,
      zIndex,
    });
  });

  positions.sort((a, b) => a.y - b.y);
  return positions;
}

const COMMUNITY_LIKES_RESET_KEY = 'digibouquet-community-likes-reset-v1';

function clearAllCommunityLikes() {
  const keysToRemove = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('liked_bouquet_')) {
      keysToRemove.push(key);
    }
  }
  keysToRemove.forEach((key) => localStorage.removeItem(key));
}

function ensureCommunityLikesReset() {
  if (!localStorage.getItem(COMMUNITY_LIKES_RESET_KEY)) {
    clearAllCommunityLikes();
    localStorage.setItem(COMMUNITY_LIKES_RESET_KEY, 'done');
  }
}

function getCommunityLikeCount(bouquetId) {
  return localStorage.getItem(`liked_bouquet_${bouquetId}`) === 'true' ? 1 : 0;
}

function renderBouquetCard(bouquet, idx, options = {}) {
  const { isSaved = false } = options;
  const positions = generateArrangement(bouquet.flowers || [], bouquet.seed || bouquet.id);
  const greeneryIdx = (bouquet.greeneryIndex || 0) % greeneryImages.length;
  const isLiked = localStorage.getItem(`liked_bouquet_${bouquet.id}`) === 'true';
  const likes = isSaved ? 0 : (isLiked ? 1 : 0);

  const dateStr = bouquet.date
    ? new Date(bouquet.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : '';

  const creatorName = bouquet.creatorName || bouquet.creator || '';
  const creatorAvatar = bouquet.creatorAvatar || '🌸';
  const creatorLabel = creatorName ? `${creatorAvatar} by ${creatorName}` : '';

  return `
    <div class="garden-card animate-in" style="animation-delay: ${idx * 0.06}s">
      <img
        src="${greeneryImages[greeneryIdx]}"
        alt="Greenery"
        class="bouquet-greenery"
      />
      ${positions.map((p) => {
    const flower = getFlowerById(p.flowerId);
    if (!flower) return '';
    return `
          <img
            src="${flower.image}"
            alt="${flower.name}"
            class="bouquet-flower"
            style="
              left: ${(p.x / 300) * 100}%;
              top: ${(p.y / 300) * 100}%;
              transform: rotate(${p.rotation}deg) scale(${p.scale});
              z-index: ${p.zIndex};
              width: 80px;
              height: 80px;
            "
          />
        `;
  }).join('')}
      <img
        src="${greeneryTopImages[greeneryIdx % greeneryTopImages.length]}"
        alt=""
        class="bouquet-greenery-top"
      />
      <div class="garden-card-overlay">
        <div style="display: flex; gap: 0.5rem; justify-content: center; width: 100%; flex-wrap: wrap;">
          ${!isSaved ? `
            <button class="garden-card-action-btn like-btn ${isLiked ? 'liked' : ''}" data-like-id="${bouquet.id}" type="button">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="${isLiked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -2px; margin-right: 4px;"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
              <span class="like-count">${likes}</span>
            </button>
          ` : ''}
          <button class="garden-card-action-btn use-btn" data-bouquet-id="${bouquet.id}" ${isSaved ? 'data-saved="true"' : ''} type="button">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -2px; margin-right: 4px;"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            Use
          </button>
          <a href="${escapeHtml(buildViewUrl(bouquet))}" class="garden-card-action-btn" title="Open gift reveal">
            View
          </a>
          ${isSaved ? `
            <button class="garden-card-action-btn delete-btn" data-delete-id="${bouquet.id}" type="button">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -2px; margin-right: 4px;"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              Delete
            </button>
          ` : ''}
        </div>
        <span class="garden-card-creator">${escapeHtml(creatorLabel)}</span>
        ${dateStr ? `<span class="garden-card-date-label">${escapeHtml(dateStr)}</span>` : ''}
      </div>
    </div>
  `;
}

export function renderGarden(app, params = new URLSearchParams()) {
  ensureCommunityLikesReset();

  const savedBouquets = getSavedBouquets();
  const currentTab = params.get('tab') === 'my' ? 'my' : 'community';
  const currentSort = params.get('sort') === 'liked' ? 'liked' : 'default';
  const hasAnyLikes = gardenBouquets.some((b) => getCommunityLikeCount(b.id) > 0);

  const sortedBouquets = [...gardenBouquets];
  if (currentSort === 'liked') {
    sortedBouquets.sort((a, b) => getCommunityLikeCount(b.id) - getCommunityLikeCount(a.id));
  }

  app.innerHTML = `
    <div class="page-frame">
      <div class="garden-page">
        <div class="garden-header">
          <a href="/" class="logo logo-small">Digibouquet</a>
          <h1 class="section-title" style="margin-top: 1.5rem;">Our Garden</h1>
          <p class="section-subtitle" style="margin-top: 0.5rem;">
            A peek at some of the bouquets people have made!
          </p>
        </div>

        <div class="garden-tabs" id="garden-tabs">
          <a href="/garden?tab=community${currentSort === 'liked' ? '&sort=liked' : ''}" class="garden-tab ${currentTab === 'community' ? 'active' : ''}">
            🌸 Community
          </a>
          <a href="/garden?tab=my" class="garden-tab ${currentTab === 'my' ? 'active' : ''}">
            📌 My Bouquets (${savedBouquets.length})
          </a>
        </div>

        ${currentTab === 'community' ? `
          <div class="garden-sort" style="margin-bottom: 1.5rem; display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap;">
            <a href="/garden?tab=community" class="btn btn-small ${currentSort === 'default' ? 'btn-primary' : 'btn-secondary'}">
              Newest
            </a>
            <a href="/garden?tab=community&sort=liked" class="btn btn-small ${currentSort === 'liked' ? 'btn-primary' : 'btn-secondary'}">
              Most Liked
            </a>
            ${hasAnyLikes ? `
              <button type="button" id="btn-reset-likes" class="btn btn-small btn-secondary">
                Reset Likes
              </button>
            ` : ''}
          </div>
        ` : ''}

        <div class="garden-grid" id="garden-grid">
          ${currentTab === 'community'
      ? sortedBouquets.map((bouquet, idx) => renderBouquetCard(bouquet, idx)).join('')
      : savedBouquets.map((bouquet, idx) => renderBouquetCard(bouquet, idx, { isSaved: true })).join('')
    }
        </div>

        ${currentTab === 'my' && savedBouquets.length === 0 ? `
          <div class="garden-empty" style="text-align: center; padding: 3rem; color: var(--text-muted);">
            <p style="font-size: 2rem; margin-bottom: 0.5rem;">🌿</p>
            <p style="font-style: italic; margin-bottom: 1rem;">
              ${isLoggedIn()
          ? 'Your garden is empty. Build a bouquet and save it!'
          : 'Sign in with Google to build and save bouquets to your garden.'}
            </p>
            ${!isLoggedIn() ? `<a href="/login?redirect=${encodeURIComponent('/garden?tab=my')}" class="btn btn-secondary btn-small">Sign in with Google</a>` : ''}
          </div>
        ` : ''}

        <div style="margin-top: 3rem; text-align: center;">
          <a href="/bouquet?mode=color" class="btn btn-primary">
            Build Your Own
          </a>
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll('.use-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const bouquetId = parseInt(btn.dataset.bouquetId, 10);
      const isSaved = btn.dataset.saved === 'true';

      const bouquet = isSaved
        ? savedBouquets.find((b) => b.id === bouquetId)
        : gardenBouquets.find((b) => b.id === bouquetId);
      if (!bouquet) return;

      navigate(buildBuilderUrl(bouquet));
    });
  });

  function updateResetLikesButton() {
    const sortWrap = document.querySelector('.garden-sort');
    if (!sortWrap) return;
    const anyLikes = gardenBouquets.some((b) => getCommunityLikeCount(b.id) > 0);
    let existing = document.getElementById('btn-reset-likes');
    if (anyLikes && !existing) {
      existing = document.createElement('button');
      existing.type = 'button';
      existing.id = 'btn-reset-likes';
      existing.className = 'btn btn-small btn-secondary';
      existing.textContent = 'Reset Likes';
      existing.addEventListener('click', () => {
        clearAllCommunityLikes();
        renderGarden(app, params);
      });
      sortWrap.appendChild(existing);
    } else if (!anyLikes && existing) {
      existing.remove();
    }
  }

  const resetLikesBtn = document.getElementById('btn-reset-likes');
  if (resetLikesBtn) {
    resetLikesBtn.addEventListener('click', () => {
      clearAllCommunityLikes();
      renderGarden(app, params);
    });
  }

  document.querySelectorAll('.like-btn').forEach((btn) => {
    const toggleLike = () => {
      const bouquetId = btn.dataset.likeId;
      const key = `liked_bouquet_${bouquetId}`;
      const isLiked = localStorage.getItem(key) === 'true';
      const countSpan = btn.querySelector('.like-count');
      const count = parseInt(countSpan.textContent, 10) || 0;

      if (isLiked) {
        localStorage.setItem(key, 'false');
        btn.classList.remove('liked');
        btn.querySelector('svg').setAttribute('fill', 'none');
        countSpan.textContent = String(Math.max(0, count - 1));
      } else {
        localStorage.setItem(key, 'true');
        btn.classList.add('liked');
        btn.querySelector('svg').setAttribute('fill', 'currentColor');
        countSpan.textContent = String(count + 1);
        btn.style.transform = 'scale(1.2)';
        setTimeout(() => { btn.style.transform = ''; }, 200);
      }
      updateResetLikesButton();
    };

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!isLoggedIn()) {
        showLoginPrompt('Sign in with Google to like bouquets!', toggleLike);
        return;
      }
      toggleLike();
    });
  });

  document.querySelectorAll('.delete-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = parseInt(btn.dataset.deleteId, 10);
      deleteSavedBouquet(id);
      renderGarden(app, params);
    });
  });
}
