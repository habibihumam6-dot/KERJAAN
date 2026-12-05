-- ============================================================
-- Jalankan di Supabase: menu SQL Editor > New query > tempel semua > Run.
-- Membuat tabel berita, tempat foto, dan aturan keamanannya.
-- Aman dijalankan berulang kali: yang sudah ada tidak membuat error,
-- dan izin serta aturan keamanan dibuat ulang agar selalu sesuai isi file ini.
-- ============================================================
create table if not exists public.berita (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  tanggal date not null default current_date,
  jenis text not null default 'Berita' check (jenis in ('Berita', 'Vlog', 'Dokumentasi', 'Program', 'Instagram', 'Video')),
  judul text not null,
  ringkasan text not null default '',
  isi text not null default '',
  cover text,
  foto text[] not null default '{}',
  ig text,
  tiktok text,
  youtube text,
  terbit boolean not null default false
);

-- Jenis "Program" dipakai untuk kartu di bagian Program; "Instagram" dan "Video" untuk galeri Instagram dan galeri video.
-- Untuk tabel yang sudah ada, daftar jenisnya diperbarui di sini.
alter table public.berita drop constraint if exists berita_jenis_check;
alter table public.berita add constraint berita_jenis_check check (jenis in ('Berita', 'Vlog', 'Dokumentasi', 'Program', 'Instagram', 'Video'));

alter table public.berita enable row level security;

-- Izin akses ke tabel. WAJIB di proyek Supabase baru: tabel yang dibuat lewat SQL tidak otomatis bisa diakses
-- dari web (API). Tanpa baris ini muncul error "permission denied for table berita" saat menyimpan/memuat.
-- Izin hanya membuka pintu; baris mana yang boleh dilihat atau diubah tetap diatur oleh policy di bawah.
grant select on public.berita to anon;
grant select, insert, update, delete on public.berita to authenticated;

-- Pengunjung web utama: hanya boleh MEMBACA berita yang sudah terbit
drop policy if exists "publik membaca yang terbit" on public.berita;
create policy "publik membaca yang terbit" on public.berita for select using (terbit = true);

-- Operator (sudah login): boleh membaca semua, menambah, mengubah, menghapus
drop policy if exists "operator membaca semua" on public.berita;
create policy "operator membaca semua" on public.berita for select to authenticated using (true);

drop policy if exists "operator menambah" on public.berita;
create policy "operator menambah" on public.berita for insert to authenticated with check (true);

drop policy if exists "operator mengubah" on public.berita;
create policy "operator mengubah" on public.berita for update to authenticated using (true) with check (true);

drop policy if exists "operator menghapus" on public.berita;
create policy "operator menghapus" on public.berita for delete to authenticated using (true);

-- Tempat foto (publik dibaca, hanya operator yang boleh mengunggah)
insert into storage.buckets (id, name, public) values ('berita', 'berita', true) on conflict (id) do nothing;

drop policy if exists "publik melihat foto" on storage.objects;
create policy "publik melihat foto" on storage.objects for select using (bucket_id = 'berita');

drop policy if exists "operator mengunggah foto" on storage.objects;
create policy "operator mengunggah foto" on storage.objects for insert to authenticated with check (bucket_id = 'berita');

drop policy if exists "operator menghapus foto" on storage.objects;
create policy "operator menghapus foto" on storage.objects for delete to authenticated using (bucket_id = 'berita');
