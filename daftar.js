// ===== Halaman pendaftaran kru MAN1SKA TV =====
// Jawaban dikirim langsung ke Google Form (dan otomatis ke Google Sheets), bukan ke email.
//
// Cara pasang (sekali saja):
//  1. Buat Google Form BARU khusus pendaftaran, dengan 5 pertanyaan dalam URUTAN ini:
//       1 Nama lengkap, 2 Kelas, 3 No. WhatsApp, 4 Instagram (jangan diwajibkan), 5 Divisi pilihan
//     Pertanyaan 5 jenis "Drop-down" dengan pilihan persis: Reporter, Wartawan, Cameraman, Editor, Layouter.
//     Pertanyaan lainnya jenis "Jawaban singkat". Jangan aktifkan "Batasi 1 respons" dan jangan
//     batasi hanya untuk pengguna organisasi, supaya siswa tanpa login Google tetap bisa mengirim.
//  2. Klik titik tiga (⋮) > "Dapatkan link isi otomatis". Isi SEMUA pertanyaan dengan apa saja, klik "Dapatkan link", lalu "Salin link".
//  3. Tempel link itu di bawah ini. Selesai. Kirim satu pendaftaran percobaan, lalu cek tab Respons.
const DAFTAR_FORM_LINK =
  "https://docs.google.com/forms/d/e/1FAIpQLSd7DGnacbBVgju2R5lUnBw2yKYhwtf2O4va9aj3r4Cc2SzPRQ/viewform?usp=pp_url&entry.1261873981=Nama&entry.1782885174=Kelas&entry.800993499=WA&entry.1750260832=IG&entry.408098352=Cameraman";

(() => {
  const form = document.querySelector("#daftar-form");
  if (!form) return;
  const status = form.querySelector("#daftar-status");
  const kirim = form.querySelector('button[type="submit"]');
  const BIDANG = ["nama", "kelas", "wa", "ig", "divisi"]; // urutan pertanyaan di Google Form
  const KET = {
    Reporter:
      "Tampil di depan kamera: meliput langsung di lapangan, mewawancarai narasumber, dan membawakan berita.",
    Wartawan:
      "Mencari dan memeriksa informasi, lalu menulisnya menjadi berita dan naskah yang jelas.",
    Cameraman:
      "Merekam gambar saat liputan dan siaran, dari menentukan sudut pengambilan sampai mengatur cahaya.",
    Editor:
      "Merangkai gambar, suara, dan teks menjadi tayangan yang rapi dan siap ditonton.",
    Layouter:
      "Merancang tampilan visual seperti poster, thumbnail, dan grafis di layar.",
  };

  const baca = (link) => {
    try {
      const u = new URL(link);
      const kode = [...u.searchParams]
        .map(([k]) => k)
        .filter((k) => k.startsWith("entry."));
      if (kode.length < BIDANG.length) return null;
      return {
        action: `${u.origin}${u.pathname.replace(/\/(viewform|formResponse).*$/, "")}/formResponse`,
        kode,
      };
    } catch (err) {
      return null;
    }
  };
  const gf = DAFTAR_FORM_LINK ? baca(DAFTAR_FORM_LINK) : null;
  if (DAFTAR_FORM_LINK && !gf)
    console.warn(
      'DAFTAR_FORM_LINK belum benar: pakai link dari "Dapatkan link isi otomatis", dengan 5 pertanyaan yang semuanya terisi.',
    );

  const say = (teks, ok) => {
    status.textContent = teks;
    status.className = `form-status ${ok ? "ok" : "err"}`;
    status.hidden = false;
  };

  // Divisi: terpilih otomatis kalau datang dari halaman divisi (daftar.html?divisi=editor), dan keterangannya tampil di bawah pilihan
  const pilih = form.elements.divisi;
  const ket = form.querySelector("#divisi-ket");
  const tampilKet = () => {
    ket.textContent = KET[pilih.value] || "";
  };
  const awal = new URLSearchParams(location.search).get("divisi");
  const cocok = [...pilih.options].find(
    (o) =>
      o.value && o.value.toLowerCase() === String(awal || "").toLowerCase(),
  );
  if (cocok) pilih.value = cocok.value;
  pilih.addEventListener("change", tampilKet);
  tampilKet();

  const berhasil = () => {
    const ok = document.createElement("div");
    ok.className = "daftar-ok";
    ok.setAttribute("role", "status");
    ok.innerHTML =
      '<h2 tabindex="-1">Pendaftaran terkirim</h2><p>Terima kasih sudah mendaftar jadi kru MAN1SKA TV.</p><a class="btn" href="index.html">Kembali ke beranda</a>';
    form.replaceWith(ok);
    ok.querySelector("h2").focus();
  };

  const mulai = Date.now();
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    // Kolom jebakan terisi, atau terkirim terlalu cepat untuk manusia: dibuang diam-diam
    if (f.get("website") || Date.now() - mulai < 3000) {
      berhasil();
      return;
    }
    const wa = String(f.get("wa")).replace(/[\s.-]/g, "");
    if (!/^(\+62|62|0)8\d{7,12}$/.test(wa)) {
      say("Nomor WhatsApp belum benar. Tulis seperti 08123456789.", false);
      form.elements.wa.focus();
      return;
    }
    if (!gf) {
      say(
        "Pendaftaran belum bisa dikirim dari halaman ini. Hubungi kami lewat Instagram @man1skatv.",
        false,
      );
      return;
    }

    const data = new URLSearchParams();
    BIDANG.forEach((b, i) =>
      data.set(gf.kode[i], String(f.get(b) || "").trim()),
    );
    kirim.disabled = true;
    kirim.textContent = "Mengirim...";
    status.hidden = true;
    try {
      // Google tidak mengizinkan membaca balasannya dari web lain (no-cors): "terkirim" berarti permintaan sampai ke Google
      await fetch(gf.action, { method: "POST", mode: "no-cors", body: data });
      berhasil();
    } catch (err) {
      say(
        "Pendaftaran belum terkirim. Periksa sambungan internet lalu coba lagi.",
        false,
      );
      kirim.disabled = false;
      kirim.textContent = "Kirim pendaftaran";
    }
  });
})();
