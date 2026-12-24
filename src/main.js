import './style.css';

const app = document.getElementById('app');

app.innerHTML = `
  <main class="letter-screen">
    <article class="letter-card" aria-label="Note">
      <div class="letter-divider" aria-hidden="true"></div>
      <p class="letter-line">
        She was the girl I dreamed of.
      </p>
      <p class="letter-line">
        I loved her so much, and still I love her.
      </p>
      <p class="letter-quote">
        But today she told me,
        <span>&ldquo;Your existence is a problem to me and my life both.&rdquo;</span>
      </p>
      <div class="letter-divider letter-divider-bottom" aria-hidden="true"></div>
    </article>
  </main>
`;
