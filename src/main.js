import './style.css';

const app = document.getElementById('app');

app.innerHTML = `
  <main class="letter-screen">
    <article class="letter-card" aria-label="Note for Vii">
      <div class="letter-divider" aria-hidden="true"></div>

      <section class="letter-section">
        <p class="letter-line">
          You are the only girl I ever loved this deeply, and the only one I dreamed a whole future with.
        </p>
        <p class="letter-body">
          I made mistakes, and I am truly sorry for hurting your trust. I tried with everything I had to fix things and earn one more chance with you.
        </p>
        <p class="letter-quote">
          Hearing today that my existence feels like a problem genuinely hurt me —
          <span>because I never stopped loving you, and I never wanted to be a burden on your life.</span>
        </p>
        <p class="letter-body">
          My love for you will never fade. I respect your space and your peace, and I'll always care for you silently.
        </p>
      </section>

      <div class="letter-mid-divider" aria-hidden="true">• • •</div>

      <section class="letter-section letter-section-hinglish">
        <p class="letter-hinglish">
          Sach yeh hai Vii, maine sirf tumse itna pyaar kiya aur har sapna tumhare saath dekha.
          Maine galti ki, uske liye dil se sorry — maine apni poori koshish ki ki sab phir se sahi kar sakoon aur tera trust wapas jeet sakoon.
        </p>
        <p class="letter-hinglish">
          Aaj jab tune kaha ki meri existence hi problem hai, toh sach mein bohot hurt hua.
          Par agar mere door rehne mein hi teri khushi hai, toh main teri space respect karta hoon.
          Mera pyaar kabhi kam nahi hoga — apna khayal rakhna, Vii.
        </p>
      </section>

      <div class="letter-divider letter-divider-bottom" aria-hidden="true"></div>
    </article>
  </main>
`;
