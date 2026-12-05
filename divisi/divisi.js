// ===== Halaman divisi: daftar anggota + tautan ke divisi lain =====
// Pengganti ../anggota.js. Data diambil dari tabel "anggota" (kolom: id, nama, divisi, instagram, foto, urutan),
// pakai SUPABASE_URL dan SUPABASE_ANON_KEY dari ../supabase-config.js (dimuat sebelum file ini).
(() => {
const tag = document.querySelector('script[data-divisi]');
const key = tag && tag.dataset.divisi;
const grid = document.getElementById('dv-grid');
if (!key || !grid) return;
const countEl = document.getElementById('dv-count');
const lainEl = document.getElementById('dv-lain');

// Daftar divisi. Kalau Divisi inti dihidupkan lagi, tambahkan:  inti: 'Divisi inti',
const DIVISI = { reporter: 'Reporter', wartawan: 'Wartawan', cameraman: 'Cameraman', editor: 'Editor', layouter: 'Layouter' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inisial = (nama) => String(nama || '?').trim().split(/\s+/).slice(0, 2).map((k) => k[0]).join('').toUpperCase();
const IG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>';

// Kalau navbar menempel di atas layar, judul diberi ruang supaya tidak tertutup.
const nav = document.querySelector('.navbar');
function clearNav() {
  if (!nav) return;
  const st = getComputedStyle(nav);
  const v = st.position === 'fixed' ? Math.ceil((parseFloat(st.top) || 0) + nav.offsetHeight) : 0;
  document.documentElement.style.setProperty('--nav-clear', `${v}px`);
}
clearNav();
window.addEventListener('resize', clearNav);
window.addEventListener('load', clearNav);
if (nav && 'ResizeObserver' in window) new ResizeObserver(clearNav).observe(nav);

// Tautan ke divisi lain
if (lainEl) {
  lainEl.innerHTML = '<p>Divisi lain</p>' + Object.entries(DIVISI)
    .filter(([k]) => k !== key)
    .map(([k, l]) => `<a href="${k}.html">${l}</a>`).join('');
}

function card(r, i) {
  const nama = esc(r.nama);
  const ini = esc(inisial(r.nama));
  const foto = r.foto
    ? `<figure class="dv-foto" data-ini="${ini}"><img src="${esc(r.foto)}" alt="Foto ${nama}" width="800" height="1000" loading="lazy" decoding="async"></figure>`
    : `<figure class="dv-foto is-kosong" aria-hidden="true">${ini}</figure>`;
  const ig = /^[A-Za-z0-9._]{1,30}$/.test(r.instagram || '')
    ? `<a class="dv-ig" href="https://www.instagram.com/${r.instagram}/" target="_blank" rel="noopener" aria-label="Instagram ${nama}"><i>${IG}</i><span>@${esc(r.instagram)}</span></a>`
    : '';
  return `<li class="dv-card" style="--i:${i}"><div class="dv-frame">${foto}</div><h3 class="dv-nama">${nama}</h3>${ig}</li>`;
}

function info(text) {
  grid.setAttribute('aria-busy', 'false');
  grid.innerHTML = `<li class="dv-info">${esc(text)}</li>`;
  if (countEl) countEl.textContent = '';
}

async function load() {
  if (typeof SUPABASE_URL === 'undefined' || typeof SUPABASE_ANON_KEY === 'undefined') {
    throw new Error('supabase-config.js tidak terbaca (harus berisi SUPABASE_URL dan SUPABASE_ANON_KEY).');
  }
  // Kunci lama (JWT, diawali "eyJ") dikirim juga sebagai Authorization; kunci baru cukup lewat apikey.
  const headers = { apikey: SUPABASE_ANON_KEY };
  if (String(SUPABASE_ANON_KEY).startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  const q = `select=id,nama,instagram,foto&divisi=eq.${encodeURIComponent(key)}&order=urutan.asc,nama.asc`;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/anggota?${q}`, { headers });
  if (!res.ok) throw new Error(`Supabase membalas ${res.status}`);
  return res.json();
}

grid.setAttribute('aria-busy', 'true');
grid.innerHTML = '<li class="dv-card dv-sk" aria-hidden="true"><div class="dv-frame"><div class="dv-foto"></div></div></li>'.repeat(3);

load().then((rows) => {
  if (!rows.length) { info('Belum ada anggota yang ditampilkan di divisi ini.'); return; }
  grid.innerHTML = rows.map(card).join('');
  grid.setAttribute('aria-busy', 'false');
  if (countEl) countEl.textContent = `${rows.length} orang`;
  // Foto yang gagal dimuat diganti inisial, bingkainya tetap utuh
  grid.querySelectorAll('.dv-foto img').forEach((img) => img.addEventListener('error', () => {
    const f = img.closest('.dv-foto');
    f.classList.add('is-kosong');
    f.setAttribute('aria-hidden', 'true');
    f.textContent = f.dataset.ini || '?';
  }));
}).catch((err) => {
  console.error('Anggota divisi gagal dimuat:', err);
  info('Daftar anggota belum bisa dimuat. Muat ulang halaman, atau coba lagi nanti.');
});
})();