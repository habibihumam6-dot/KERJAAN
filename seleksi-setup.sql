-- ============================================================
-- Pengumuman hasil seleksi kru MAN1SKA TV.
-- Jalankan di Supabase: SQL Editor > New query > tempel semua > Run. Aman dijalankan berulang kali.
--
-- Cara kerjanya:
--  * Tabel "seleksi" TERTUTUP untuk pengunjung web: tidak ada yang bisa membaca daftarnya, bahkan lewat alamat API.
--  * Pengunjung hanya bisa memanggil dua fungsi: ada_pengumuman() dan cek_hasil(wa).
--    cek_hasil hanya mengembalikan SATU baris, itu pun kalau nomor WhatsApp-nya cocok. Tebakan yang salah dibatasi
--    per alamat IP (30 kali per 10 menit), supaya nomor tidak bisa ditebak beruntun.
--  * Tiap baris berlaku 7 hari sejak ditambahkan. Setelah itu fungsi tidak mengembalikannya lagi dan tombol di beranda hilang.
--  * Operator (sudah login) boleh menambah, melihat, mengubah, dan menghapus lewat panel operator (admin/), tombol Seleksi.
-- ============================================================
create extension if not exists pgcrypto;

-- Nomor WhatsApp dirapikan ke bentuk 628xxxx (08xx, +62 8xx, dan 8xx hasil Google Sheets semuanya jadi sama)
create or replace function public.norm_wa(t text) returns text language sql immutable as $$
  select case
    when d like '0%' then '62' || substr(d, 2)
    when d like '8%' then '62' || d
    else d end
  from (select regexp_replace(coalesce(t, ''), '\D', '', 'g') as d) x
$$;

create table if not exists public.seleksi (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nama text not null check (char_length(nama) <= 100),
  wa text not null,
  divisi text not null check (divisi in ('reporter', 'wartawan', 'cameraman', 'editor', 'layouter')),
  berlaku_sampai timestamptz not null default (now() + interval '7 days')
);

create or replace function public.seleksi_rapikan() returns trigger language plpgsql as $$
begin
  new.nama := regexp_replace(btrim(new.nama), '\s+', ' ', 'g');
  new.wa := public.norm_wa(new.wa);
  return new;
end $$;
drop trigger if exists seleksi_rapikan on public.seleksi;
create trigger seleksi_rapikan before insert or update on public.seleksi for each row execute function public.seleksi_rapikan();

alter table public.seleksi enable row level security;
revoke all on public.seleksi from anon;
grant select, insert, update, delete on public.seleksi to authenticated;

drop policy if exists "operator mengelola seleksi" on public.seleksi;
create policy "operator mengelola seleksi" on public.seleksi for all to authenticated using (true) with check (true);

-- Catatan tebakan yang meleset, untuk membatasi tebak-tebakan nomor. Tertutup untuk semua orang kecuali fungsi di bawah.
create table if not exists public.seleksi_percobaan (
  id bigint generated always as identity primary key,
  waktu timestamptz not null default now(),
  ip text not null,
  berhasil boolean not null
);
alter table public.seleksi_percobaan enable row level security;
revoke all on public.seleksi_percobaan from anon, authenticated;

-- Dua pintu untuk pengunjung
create or replace function public.ada_pengumuman() returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.seleksi where berlaku_sampai > now());
$$;

-- Versi lama (nama + nomor) dibuang
drop function if exists public.cek_hasil(text, text);

-- Angka 30 dan "10 minutes" bisa diubah. Dibuat longgar karena satu wifi sekolah dipakai banyak siswa,
-- dan pendaftar yang belum lolos juga dihitung sebagai "meleset".
create or replace function public.cek_hasil(p_wa text) returns table (nama text, divisi text)
language plpgsql security definer set search_path = public as $$
declare
  h json := coalesce(nullif(current_setting('request.headers', true), '')::json, '{}'::json);
  v_ip text;
  v_nama text;
  v_divisi text;
begin
  v_ip := coalesce(nullif(h->>'cf-connecting-ip', ''), nullif(btrim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), ''), 'tak-dikenal');
  delete from public.seleksi_percobaan where waktu < now() - interval '1 day';
  if (select count(*) from public.seleksi_percobaan p where p.ip = v_ip and not p.berhasil and p.waktu > now() - interval '10 minutes') >= 30 then
    raise exception 'terlalu_banyak_percobaan';
  end if;
  select s.nama, s.divisi into v_nama, v_divisi from public.seleksi s
    where s.berlaku_sampai > now() and s.wa = public.norm_wa(p_wa) limit 1;
  insert into public.seleksi_percobaan (ip, berhasil) values (v_ip, v_nama is not null);
  if v_nama is not null then return query select v_nama, v_divisi; end if;
end $$;

revoke all on function public.ada_pengumuman() from public;
revoke all on function public.cek_hasil(text) from public;
grant execute on function public.ada_pengumuman() to anon, authenticated;
grant execute on function public.cek_hasil(text) to anon, authenticated;

notify pgrst, 'reload schema';