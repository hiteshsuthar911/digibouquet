import { getProfile } from './auth.js';
import { celebrate } from './confetti.js';

const FOUNDER_NAME = (import.meta.env.VITE_FOUNDER_NAME || 'Digibouquet Founder').trim();

let activeDonateModal = null;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function submitPayuForm(actionUrl, params) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = actionUrl;
  form.style.display = 'none';

  Object.entries(params).forEach(([name, value]) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = String(value ?? '');
    form.appendChild(input);
  });

  document.body.appendChild(form);
  form.submit();
}

export function closeDonateModal() {
  if (!activeDonateModal) return;
  const modal = activeDonateModal;
  activeDonateModal = null;
  modal.classList.remove('visible');
  setTimeout(() => {
    if (modal.parentElement) modal.parentElement.removeChild(modal);
  }, 180);
}

export function openDonateModal() {
  closeDonateModal();

  const profile = getProfile();
  const presets = ['51', '101', '251', '501'];
  const defaultAmount = '101';

  const overlay = document.createElement('div');
  overlay.className = 'donate-modal-overlay';
  overlay.innerHTML = `
    <div class="donate-modal-card" role="dialog" aria-modal="true" aria-label="Donate to the Founder">
      <button class="donate-modal-close" type="button" aria-label="Close">&times;</button>
      <div class="donate-modal-icon">💛</div>
      <h3 class="donate-modal-title">Donate to the Founder</h3>
      <p class="donate-modal-text">
        Loved building your bouquet? Support ${escapeHtml(FOUNDER_NAME)} with any amount you wish via PayU (UPI, Cards, NetBanking, Wallets).
      </p>

      <div class="donate-presets" id="donate-presets">
        ${presets.map((amt) => `
          <button type="button" class="donate-preset-btn ${amt === defaultAmount ? 'active' : ''}" data-amount="${amt}">
            ₹${amt}
          </button>
        `).join('')}
      </div>

      <form id="donate-form" class="donate-form">
        <div class="donate-custom-field">
          <label for="donate-amount-input">Amount (INR)</label>
          <div class="donate-amount-input-wrap">
            <span class="donate-currency-prefix">₹</span>
            <input
              id="donate-amount-input"
              class="signin-input donate-amount-input"
              type="number"
              min="1"
              max="500000"
              step="any"
              value="${defaultAmount}"
              placeholder="Enter any amount"
              required
            />
          </div>
        </div>

        <div class="donate-row-2">
          <div class="donate-custom-field">
            <label for="donate-name-input">Your Name</label>
            <input
              id="donate-name-input"
              class="signin-input"
              type="text"
              maxlength="60"
              value="${escapeHtml(profile?.name || '')}"
              placeholder="Flora"
              required
            />
          </div>
          <div class="donate-custom-field">
            <label for="donate-email-input">Email</label>
            <input
              id="donate-email-input"
              class="signin-input"
              type="email"
              maxlength="100"
              value="${escapeHtml(profile?.email || '')}"
              placeholder="you@example.com"
              required
            />
          </div>
        </div>

        <div class="donate-custom-field">
          <label for="donate-note-input">Message to Founder (optional)</label>
          <input
            id="donate-note-input"
            class="signin-input"
            type="text"
            maxlength="150"
            placeholder="Keep up the lovely work!"
          />
        </div>

        <div id="donate-error-box" class="auth-error-box" hidden></div>

        <div class="donate-modal-actions">
          <button id="donate-submit-btn" class="btn btn-primary donate-submit-btn" type="submit">
            Pay ₹${defaultAmount} with PayU
          </button>
        </div>
        <p class="donate-powered-by">Secured by PayU Hosted Checkout</p>
      </form>
    </div>
  `;

  document.body.appendChild(overlay);
  activeDonateModal = overlay;

  const amountInput = overlay.querySelector('#donate-amount-input');
  const nameInput = overlay.querySelector('#donate-name-input');
  const emailInput = overlay.querySelector('#donate-email-input');
  const noteInput = overlay.querySelector('#donate-note-input');
  const submitBtn = overlay.querySelector('#donate-submit-btn');
  const errorBox = overlay.querySelector('#donate-error-box');
  const presetBtns = overlay.querySelectorAll('.donate-preset-btn');

  function showError(msg) {
    errorBox.innerHTML = msg;
    errorBox.hidden = false;
  }

  function clearError() {
    errorBox.innerHTML = '';
    errorBox.hidden = true;
  }

  function syncAmountUi() {
    const raw = Number(amountInput.value);
    const valid = Number.isFinite(raw) && raw >= 1;
    submitBtn.textContent = valid ? `Pay ₹${raw} with PayU` : 'Enter an amount to donate';
    presetBtns.forEach((b) => {
      b.classList.toggle('active', String(raw) === b.dataset.amount);
    });
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      amountInput.value = btn.dataset.amount;
      clearError();
      syncAmountUi();
    });
  });

  amountInput.addEventListener('input', () => {
    clearError();
    syncAmountUi();
  });

  overlay.querySelector('#donate-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const amount = Number(amountInput.value);
    if (!Number.isFinite(amount) || amount < 1) {
      showError('Please enter at least ₹1.');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Connecting to PayU...';

    try {
      const res = await fetch('/api/payu/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount,
          firstname: nameInput.value.trim(),
          email: emailInput.value.trim(),
          message: noteInput.value.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'PAYU_NOT_CONFIGURED') {
          showError(
            'PayU credentials are not set yet. Add <code>PAYU_MERCHANT_KEY</code> and <code>PAYU_MERCHANT_SALT</code> to <code>.env</code> and restart the server.'
          );
        } else {
          showError(escapeHtml(data.error || 'Unable to start PayU checkout.'));
        }
        submitBtn.disabled = false;
        syncAmountUi();
        return;
      }

      submitBtn.textContent = 'Redirecting to PayU...';
      submitPayuForm(data.actionUrl, data.params);
    } catch (err) {
      showError(escapeHtml(err.message || 'Network error while connecting to PayU.'));
      submitBtn.disabled = false;
      syncAmountUi();
    }
  });

  const onEscape = (e) => {
    if (e.key === 'Escape') {
      closeDonateModal();
      document.removeEventListener('keydown', onEscape);
    }
  };

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      closeDonateModal();
      document.removeEventListener('keydown', onEscape);
    }
  });

  overlay.querySelector('.donate-modal-close').addEventListener('click', () => {
    closeDonateModal();
    document.removeEventListener('keydown', onEscape);
  });

  document.addEventListener('keydown', onEscape);
  requestAnimationFrame(() => overlay.classList.add('visible'));
}

export function renderDonationStatus(app, params = new URLSearchParams()) {
  const status = params.get('status') || 'failed';
  const txnid = params.get('txnid') || '';
  const mihpayid = params.get('mihpayid') || '';
  const amount = params.get('amount') || '';
  const msg = params.get('msg') || '';

  const isSuccess = status === 'success';
  const isInvalid = status === 'invalid';

  app.innerHTML = `
    <div class="page-frame">
      <div class="profile-page">
        <div class="builder-header">
          <a href="/" class="logo logo-small">Digibouquet</a>
        </div>

        <div class="signin-card animate-in">
          <div class="signin-avatar-preview">${isSuccess ? '💐' : '🥀'}</div>
          <h1 class="signin-title">
            ${isSuccess ? 'Thank You for Your Donation!' : isInvalid ? 'Signature Verification Failed' : 'Payment Was Not Completed'}
          </h1>
          <p class="signin-subtitle">
            ${isSuccess
      ? `Your contribution${amount ? ` of ₹${escapeHtml(amount)}` : ''} to ${escapeHtml(FOUNDER_NAME)} has been confirmed via PayU.`
      : isInvalid
        ? 'We could not verify the PayU response signature. No confirmation was recorded.'
        : escapeHtml(msg || 'Your PayU transaction was cancelled or failed. You can try again anytime.')}
          </p>

          ${(txnid || mihpayid) ? `
            <div class="donate-receipt-box">
              ${txnid ? `<div><span class="donate-receipt-label">Transaction ID</span><code class="donate-receipt-id">${escapeHtml(txnid)}</code></div>` : ''}
              ${mihpayid ? `<div><span class="donate-receipt-label">PayU Payment ID</span><code class="donate-receipt-id">${escapeHtml(mihpayid)}</code></div>` : ''}
            </div>
          ` : ''}

          <div class="profile-actions" style="margin-top: 1.5rem;">
            <a href="/bouquet?mode=color" class="btn btn-primary">Build Another Bouquet</a>
            <a href="/garden" class="btn btn-secondary">Visit Garden</a>
          </div>
        </div>
      </div>
    </div>
  `;

  if (isSuccess) {
    setTimeout(() => celebrate(), 250);
  }
}
