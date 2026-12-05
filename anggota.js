// ===== Anggota divisi MAN1SKA TV =====
// Dipasang di halaman divisi dengan SATU baris (sebelum </body>):
//   <script defer src="../anggota.js" data-divisi="reporter"></script>
// data-divisi: reporter | wartawan | cameraman | editor | layouter | inti
// Skrip ini membuat bagian "Anggota" di atas footer, memuat anggota.css dan supabase-config.js sendiri,
// lalu mengisi foto, nama, dan Instagram dari tabel "anggota" (diisi lewat panel operator, tombol "Anggota").
(() => {
  const me = document.currentScript;
  if (!me || document.querySelector('#anggota')) return;

  const DIVISI = ['inti', 'reporter', 'wartawan', 'cameraman', 'editor', 'layouter'];
  const berkas = (location.pathname.split('/').pop() || '').replace(/\.html?$/i, '').toLowerCase();
  const divisi = me.dataset.divisi || (berkas === 'cameramen' ? 'cameraman' : berkas);
  if (!DIVISI.includes(divisi)) {
    console.warn(`anggota.js: nama divisi "${divisi}" tidak dikenal. Isi atribut data-divisi pada tag <script>.`);
    return;
  }

  const root = new URL('.', me.src); // folder utama web
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inisial = (nama) => String(nama || '?').trim().split(/\s+/).slice(0, 2).map((k) => k[0]).join('').toUpperCase();
  const IG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>';

  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('anggota.css', root).href;
  document.head.append(css);

  const bagian = document.createElement('section');
  bagian.className = 'anggota';
  bagian.id = 'anggota';
  bagian.innerHTML = '<h2>Anggota</h2><div class="kru-isi" aria-live="polite"><p class="kru-info">Memuat anggota...</p></div>';
  const footer = document.querySelector('footer');
  if (footer) footer.before(bagian); else document.body.append(bagian);
  const isi = bagian.querySelector('.kru-isi');
  const catatan = (teks) => { isi.innerHTML = `<p class="kru-info">${teks}</p>`; };

  // Alamat dan kunci Supabase: pakai yang sudah ada, atau muat supabase-config.js
  const config = () => new Promise((ok, gagal) => {
    const ada = () => typeof SUPABASE_URL !== 'undefined' && typeof SUPABASE_ANON_KEY !== 'undefined';
    if (ada()) { ok(); return; }
    let s = document.querySelector('script[src*="supabase-config.js"]');
    if (!s) {
      s = document.createElement('script');
      s.src = new URL('supabase-config.js', root).href;
      document.head.append(s);
    }
    s.addEventListener('load', () => (ada() ? ok() : gagal(new Error('supabase-config.js belum berisi SUPABASE_URL dan SUPABASE_ANON_KEY'))));
    s.addEventListener('error', () => gagal(new Error('supabase-config.js tidak ditemukan di folder utama web')));
  });

  const kartu = (r, i) => {
    const akun = /^[A-Za-z0-9._]{1,30}$/.test(r.instagram || '') ? r.instagram : '';
    const foto = r.foto
      ? `<img src="${esc(r.foto)}" alt="Foto ${esc(r.nama)}" loading="lazy">`
      : `<span class="kru-inisial" aria-hidden="true">${esc(inisial(r.nama))}</span>`;
    return `<li class="kru" style="--i:${i % 5}"><div class="kru-foto">${foto}</div><div class="kru-nama"><h3>${esc(r.nama)}</h3></div>`
      + (akun ? `<a class="kru-ig" href="https://www.instagram.com/${esc(akun)}/" target="_blank" rel="noopener" aria-label="Instagram ${esc(r.nama)}: @${esc(akun)}">${IG}<span>@${esc(akun)}</span></a>` : '')
      + '</li>';
  };

  const tampil = (rows) => {
    if (!rows.length) { catatan('Foto anggota divisi ini belum diunggah. Nantikan, ya.'); return; }
    isi.innerHTML = `<ul class="kru-grid">${rows.map(kartu).join('')}</ul>`;
    const grid = isi.firstElementChild;

    // Foto yang gagal dimuat diganti inisial nama
    grid.querySelectorAll('img').forEach((img, n) => {
      const nama = img.closest('.kru').querySelector('h3').textContent;
      img.addEventListener('error', () => { img.parentElement.innerHTML = `<span class="kru-inisial" aria-hidden="true">${esc(inisial(nama))}</span>`; });
    });

    // Label nama "tayang" seperti grafis di layar TV saat kartunya terlihat
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    grid.classList.add('anim');
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      e.target.classList.add('tayang');
    }), { threshold: 0.35 });
    grid.querySelectorAll('.kru').forEach((li) => io.observe(li));
  };

  config()
    .then(() => fetch(`${SUPABASE_URL}/rest/v1/anggota?select=nama,instagram,foto&divisi=eq.${divisi}&order=urutan.asc,nama.asc`, { headers: { apikey: SUPABASE_ANON_KEY } }))
    .then(async (r) => {
      if (r.ok) return r.json();
      throw new Error(`${r.status} ${await r.text().catch(() => '')}`.trim());
    })
    .then(tampil)
    .catch((err) => {
      // Sebab sebenarnya ditulis di Console browser (F12)
      console.error('Gagal memuat anggota:', err.message || err);
      catatan('Daftar anggota belum bisa dimuat. Coba muat ulang halaman ini sebentar lagi.');
    });
})();
