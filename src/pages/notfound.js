export function renderNotFound(app) {
  app.innerHTML = `
    <div class="page-frame">
      <div class="notfound-page">
        <div class="notfound-flower">🥀</div>
        <h1 class="notfound-title">404</h1>
        <p class="notfound-subtitle">Lost in the garden?</p>
        <p class="notfound-text">
          This path doesn't lead anywhere.<br>
          Let's get you back to the flowers.
        </p>
        <div class="notfound-actions">
          <a href="/" class="btn btn-primary">Back to Home</a>
          <a href="/garden" class="btn btn-secondary">Visit Garden</a>
        </div>
      </div>
    </div>
  `;
}
