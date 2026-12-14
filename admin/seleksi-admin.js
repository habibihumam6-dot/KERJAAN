// ===== Panel operator: yang lolos seleksi (bagian dari index.html, daftarnya terpisah dari berita dan anggota) =====
// Dimuat setelah admin.js: login dan sambungan Supabase diurus admin.js.
// Tabel "seleksi" dibuat oleh seleksi-setup.sql. Tabel itu tertutup untuk pengunjung web: pendaftar hanya bisa
// mengecek hasilnya sendiri di hasil.html, dengan nomor WhatsApp yang sama seperti saat mendaftar.
// Tiap nama berlaku 7 hari sejak ditambahkan (diatur database). Daftar dimuat setiap kali tombol Seleksi dibuka,
// dan nama yang sudah kedaluwarsa dihapus pada saat itu.
(() => {
  const sb = window.operatorSb;
  if (!sb) return; // Supabase belum siap; pesannya sudah ditampilkan admin.js
  const $ = (s) => document.querySelector(s);
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    );
  const say = (el, text, ok) => {
    el.textContent = text;
    el.className = `msg ${ok ? "ok" : "err"}`;
  };
  const form = $("#seleksi"),
    list = $("#seleksi-list"),
    tabsEl = $("#seleksi-tabs"),
    statusEl = $("#seleksi-status");
  const msg = $("#seleksi-msg"),
    listMsg = $("#seleksi-list-msg");
  const editor = $("#editor"),
    editBadge = $("#seleksi-badge");
  const bulk = $("#seleksi-banyak"),
    bulkMsg = $("#seleksi-banyak-msg"),
    bulkData = $("#seleksi-data");
  const hapusSemua = $("#seleksi-hapus-semua");

  const IC = {
    edit: '<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
    trash:
      '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    inbox:
      '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  };
  const ico = (n) =>
    `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

  // Divisi yang bisa dipilih. Harus sama dengan daftar di seleksi-setup.sql (kolom divisi).
  const DIVISI = {
    reporter: "Reporter",
    wartawan: "Wartawan",
    cameraman: "Cameraman",
    editor: "Editor",
    layouter: "Layouter",
  };
  const DIVISI_KEY = Object.keys(DIVISI);
  const WARNA = "#0e7c86"; // sama dengan warna tombol Seleksi di admin.js
  form.divisi.innerHTML = DIVISI_KEY.map(
    (k) => `<option value="${k}">${DIVISI[k]}</option>`,
  ).join("");

  let rows = [],
    editing = null,
    shown = null,
    filter = "semua",
    seq = 0;
  const SK = '<li class="sk" aria-hidden="true"></li>'.repeat(3);

  const rapikan = (s) =>
    String(s ?? "")
      .replace(/\s+/g, " ")
      .trim();
  // Nomor dirapikan ke bentuk 628xxxx, sama dengan yang dilakukan database (08xx, +62 8xx, dan 8xx dari Google Sheets jadi sama)
  const norm = (s) => {
    const d = String(s ?? "").replace(/\D/g, "");
    return d.startsWith("0")
      ? `62${d.slice(1)}`
      : d.startsWith("8")
        ? `62${d}`
        : d;
  };
  const WA_OK = /^628\d{7,12}$/;
  const tampilWa = (wa) =>
    String(wa).startsWith("62") ? `0${wa.slice(2)}` : wa;
  const inisial = (nama) =>
    String(nama || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((k) => k[0])
      .join("")
      .toUpperCase();
  const tglJam = (d) =>
    new Date(d).toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  // Sisa waktu berlaku: hijau kalau masih lebih dari sehari, kuning kalau tinggal jam
  const sisa = (r) => {
    const ms = new Date(r.berlaku_sampai) - Date.now();
    if (ms <= 0) return ["off", "Sudah berakhir"];
    const hari = Math.ceil(ms / 864e5);
    return hari > 1
      ? ["on", `Berlaku ${hari} hari lagi`]
      : ["off", `Berlaku ${Math.max(1, Math.ceil(ms / 36e5))} jam lagi`];
  };

  // ----- Pesan kesalahan yang menyebut cara memperbaikinya -----
  function explain(error) {
    const m = String((error && error.message) || error);
    const code = error && error.code;
    if (
      code === "PGRST205" ||
      code === "42P01" ||
      /(schema cache|relation .*seleksi.* does not exist)/i.test(m)
    ) {
      return "Database seleksi belum dibuat. Buka Supabase > SQL Editor, tempel seluruh isi seleksi-setup.sql, klik Run (cukup sekali), lalu coba lagi.";
    }
    if (/permission denied|row-level security/i.test(m))
      return "Supabase menolak. Jalankan lagi seleksi-setup.sql di SQL Editor, lalu masuk ulang.";
    if (/check constraint/i.test(m))
      return "Database tidak menerima isian ini. Periksa panjang nama dan pilihan divisinya.";
    if (/fetch|network/i.test(m))
      return "Tidak bisa menghubungi Supabase. Periksa koneksi internet.";
    return m;
  }

  // ----- Formulir -----
  const mark = () =>
    list
      .querySelectorAll("li[data-id]")
      .forEach((li) =>
        li.classList.toggle(
          "is-editing",
          !!editing && li.dataset.id === String(editing.id),
        ),
      );
  function setMode() {
    $("#seleksi-title").textContent = editing
      ? "Ubah yang lolos"
      : "Tambah yang lolos";
    $("#seleksi-save").textContent = editing
      ? "Simpan perubahan"
      : "Simpan nama";
    $("#seleksi-cancel").hidden = !editing;
    editBadge.hidden = !editing;
    editor.classList.toggle("seleksi-editing", !!editing);
    mark();
  }
  // Divisi yang terakhir dipilih dipertahankan, supaya enak menambah banyak nama satu divisi
  function reset(divisi = form.divisi.value) {
    editing = null;
    form.reset();
    form.divisi.value = DIVISI_KEY.includes(divisi) ? divisi : DIVISI_KEY[0];
    say(msg, "", true);
    setMode();
  }
  function startEdit(row) {
    reset(row.divisi);
    editing = row;
    form.nama.value = row.nama;
    form.wa.value = tampilWa(row.wa);
    say(
      msg,
      "Masa berlaku nama ini tidak berubah, tetap dihitung 7 hari sejak pertama ditambahkan.",
      true,
    );
    setMode();
    form.nama.focus({ preventScroll: true });
    editor.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  $("#seleksi-cancel").addEventListener("click", () => reset());

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#seleksi-save");
    btn.disabled = true;
    say(msg, "Menyimpan...", true);
    const target = editing;
    try {
      const nama = rapikan(form.nama.value);
      const wa = norm(form.wa.value);
      if (!nama) throw new Error("Nama belum diisi.");
      if (!WA_OK.test(wa))
        throw new Error(
          "Nomor WhatsApp belum benar. Tulis seperti 08123456789.",
        );
      // Pengecekan di hasil.html memakai nomor ini, jadi satu nomor tidak boleh muncul dua kali
      const kembar = rows.find(
        (r) => r.wa === wa && !(target && target.id === r.id),
      );
      if (kembar)
        throw new Error(
          `Nomor ini sudah dipakai ${kembar.nama}. Ubah datanya dari daftar, atau hapus dulu.`,
        );
      const row = { nama, wa, divisi: form.divisi.value };
      const { error } = target
        ? await sb.from("seleksi").update(row).eq("id", target.id)
        : await sb.from("seleksi").insert(row);
      if (error) throw error;
      reset(row.divisi);
      if (filter !== "semua") filter = row.divisi;
      say(
        msg,
        target
          ? `${nama} sudah diperbarui.`
          : `${nama} tersimpan. Pengumuman berlaku 7 hari dari sekarang.`,
        true,
      );
      await load();
    } catch (err) {
      say(msg, `Gagal menyimpan: ${explain(err)}`, false);
    }
    btn.disabled = false;
  });

  // ----- Tempel banyak nama sekaligus -----
  // Satu orang per baris: "Nama | 08123456789 | Reporter". Baris utuh dari Google Sheets juga bisa ditempel langsung:
  // 6 kolom (cap waktu, nama, kelas, WA, Instagram, divisi) atau 5 kolom (nama, kelas, WA, Instagram, divisi).
  function baca(teks) {
    const baru = [],
      salah = [],
      ada = new Set(rows.map((r) => r.wa));
    let dobel = 0;
    teks.split(/\r?\n/).forEach((mentah, i) => {
      const baris = mentah.trim();
      if (!baris) return;
      const p = baris.split(/\t|\||;/).map((x) => x.trim());
      const [n, w, d] =
        p.length >= 6
          ? [p[1], p[3], p[5]]
          : p.length === 5
            ? [p[0], p[2], p[4]]
            : p.length === 3
              ? p
              : [];
      const nama = rapikan(n),
        wa = norm(w),
        divisi = String(d || "").toLowerCase();
      if (
        !nama ||
        nama.length > 100 ||
        !WA_OK.test(wa) ||
        !DIVISI_KEY.includes(divisi)
      ) {
        salah.push(i + 1); // nomor baris sesuai yang dilihat di kotak tempel
        return;
      }
      if (ada.has(wa)) {
        dobel++; // nomornya sudah ada di daftar, atau muncul dua kali di tempelan
        return;
      }
      ada.add(wa);
      baru.push({ nama, wa, divisi });
    });
    return { baru, salah, dobel };
  }
  bulk.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#seleksi-banyak-save");
    btn.disabled = true;
    say(bulkMsg, "Menambahkan...", true);
    try {
      const { baru, salah, dobel } = baca(bulkData.value);
      if (salah.length)
        throw new Error(
          `Baris ${salah.join(", ")} belum benar. Periksa nama, nomor WhatsApp, dan divisinya. Belum ada yang ditambahkan.`,
        );
      if (!baru.length)
        throw new Error(
          dobel
            ? "Semua nomor di tempelan ini sudah ada di daftar. Belum ada yang ditambahkan."
            : "Belum ada data yang ditempel.",
        );
      const { error } = await sb.from("seleksi").insert(baru);
      if (error) throw error;
      bulkData.value = "";
      say(
        bulkMsg,
        `${baru.length} nama ditambahkan.${dobel ? ` ${dobel} dilewati karena nomornya sudah ada.` : ""} Pengumuman berlaku 7 hari dari sekarang.`,
        true,
      );
      await load();
    } catch (err) {
      say(bulkMsg, `Gagal menambahkan: ${explain(err)}`, false);
    }
    btn.disabled = false;
  });

  // ----- Daftar yang lolos -----
  function item(r) {
    const [kelas, teks] = sisa(r);
    return (
      `<li data-id="${esc(r.id)}" style="--c:${WARNA}"><div class="th">${esc(inisial(r.nama))}</div>` +
      `<div class="tx"><b>${esc(r.nama)}</b><div class="meta"><span class="chip">${esc(DIVISI[r.divisi] || r.divisi)}</span><span>${esc(tampilWa(r.wa))}</span>` +
      `<span class="st ${kelas}" title="Berlaku sampai ${esc(tglJam(r.berlaku_sampai))}">${esc(teks)}</span></div></div>` +
      `<div class="acts"><button type="button" data-a="edit" title="Ubah" aria-label="Ubah ${esc(r.nama)}">${ico("edit")}</button>` +
      `<button type="button" data-a="del" class="danger" title="Hapus" aria-label="Hapus ${esc(r.nama)}">${ico("trash")}</button></div></li>`
    );
  }
  // Satu baris keadaan pengumuman: tombol di beranda tampil selama masih ada nama yang berlaku
  function status() {
    statusEl.hidden = false;
    if (!rows.length) {
      statusEl.className = "sel-status off";
      statusEl.textContent =
        'Belum ada nama. Tombol "Cek hasil seleksi" di beranda disembunyikan.';
      return;
    }
    const akhir = rows.reduce(
      (a, r) => (r.berlaku_sampai > a ? r.berlaku_sampai : a),
      rows[0].berlaku_sampai,
    );
    statusEl.className = "sel-status";
    statusEl.textContent = `${rows.length} nama sedang diumumkan. Tombol "Cek hasil seleksi" di beranda tampil sampai ${tglJam(akhir)}.`;
  }
  function render() {
    const hitung = (k) =>
      k === "semua" ? rows.length : rows.filter((r) => r.divisi === k).length;
    tabsEl.innerHTML = [["semua", "Semua"], ...Object.entries(DIVISI)]
      .map(
        ([k, l]) =>
          `<button type="button" data-f="${k}" aria-pressed="${filter === k}">${l}<b>${hitung(k)}</b></button>`,
      )
      .join("");
    const tampil = rows.filter(
      (r) => filter === "semua" || r.divisi === filter,
    );
    list.innerHTML = tampil.length
      ? tampil.map(item).join("")
      : `<li class="empty">${ico("inbox")}<span>${rows.length ? "Belum ada nama di divisi ini." : "Belum ada yang lolos. Isi formulirnya, lalu simpan."}</span></li>`;
    hapusSemua.hidden = !rows.length;
    status();
    mark();
  }
  async function load() {
    const saya = ++seq; // kalau dimuat dua kali berurutan, hanya yang terakhir yang dipakai
    if (!rows.length) list.innerHTML = SK;
    // Nama yang sudah kedaluwarsa dibersihkan dulu, supaya daftar hanya berisi yang masih berlaku
    const bersih = await sb
      .from("seleksi")
      .delete()
      .lt("berlaku_sampai", new Date().toISOString());
    if (bersih.error)
      console.warn("Nama kedaluwarsa tidak terhapus:", bersih.error.message);
    const { data, error } = await sb
      .from("seleksi")
      .select("id,nama,wa,divisi,berlaku_sampai")
      .order("divisi")
      .order("nama");
    if (saya !== seq) return;
    if (error) {
      rows = [];
      tabsEl.innerHTML = "";
      statusEl.hidden = true;
      hapusSemua.hidden = true;
      list.innerHTML = `<li class="empty">Gagal memuat daftar: ${esc(explain(error))}</li>`;
      return;
    }
    rows = data;
    render();
  }

  tabsEl.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) {
      filter = b.dataset.f;
      render();
    }
  });
  list.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-a]");
    if (!b) return;
    const row = rows.find((r) => String(r.id) === b.closest("li").dataset.id);
    if (!row) return;
    if (b.dataset.a === "edit") {
      startEdit(row);
      return;
    }
    if (
      !confirm(
        `Hapus ${row.nama} dari pengumuman? Nama ini tidak bisa dicek lagi di hasil seleksi.`,
      )
    )
      return;
    b.disabled = true;
    const { error } = await sb.from("seleksi").delete().eq("id", row.id);
    if (!error && editing && editing.id === row.id) reset();
    say(
      listMsg,
      error
        ? `Gagal menghapus: ${explain(error)}`
        : `${row.nama} sudah dihapus.`,
      !error,
    );
    load();
  });
  hapusSemua.addEventListener("click", async () => {
    if (!rows.length) return;
    if (
      !confirm(
        `Hapus semua ${rows.length} nama dari pengumuman? Tombol "Cek hasil seleksi" di beranda ikut hilang. Ini tidak bisa dibatalkan.`,
      )
    )
      return;
    hapusSemua.disabled = true;
    const { error } = await sb.from("seleksi").delete().not("id", "is", null);
    hapusSemua.disabled = false;
    if (!error && editing) reset();
    say(
      listMsg,
      error
        ? `Gagal menghapus: ${explain(error)}`
        : "Semua nama sudah dihapus.",
      !error,
    );
    load();
  });

  // ----- Memuat daftar -----
  // Daftar dimuat saat tombol Seleksi dibuka (admin.js yang berpindah tampilan), bukan saat masuk,
  // supaya data ini tidak ikut dimuat kalau operator hanya mengurus berita atau anggota.
  $("#types").addEventListener("click", (e) => {
    if (!e.target.closest('button[data-t="seleksi"]')) return;
    say(listMsg, "", true);
    load();
  });
  // Masuk atau keluar (formulir masuk diurus admin.js)
  function session(user) {
    const on = !!user;
    if (on === shown) return;
    shown = on;
    seq++;
    rows = [];
    filter = "semua";
    list.innerHTML = "";
    tabsEl.innerHTML = "";
    statusEl.hidden = true;
    hapusSemua.hidden = true;
    say(listMsg, "", true);
    say(bulkMsg, "", true);
    bulkData.value = "";
    reset(DIVISI_KEY[0]);
  }
  sb.auth
    .getSession()
    .then(({ data }) => session(data.session && data.session.user));
  sb.auth.onAuthStateChange((_e, s) => session(s && s.user));
})();
