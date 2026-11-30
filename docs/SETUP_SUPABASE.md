# Menyiapkan Supabase untuk TERRA

Status awal: source frontend dan SQL sudah tersedia; proyek Supabase harus dibuat pada akun Anda. Demo tamu tetap dapat dipakai selama backend belum diaktifkan. Jalankan langkah berikut pada **proyek baru yang khusus untuk TERRA**.

## 1. Buat proyek

1. Masuk ke https://supabase.com/dashboard dan pilih **New project**.
2. Pilih organisasi milik Anda, isi nama **TERRA**, buat password database yang kuat, lalu pilih region yang dekat dengan pengguna dan tersedia pada akun Anda. Simpan password database di tempat pribadi.
3. Tunggu sampai proyek siap. Catat **Project reference** dari pengaturan proyek atau bagian URL dashboard. Project reference dipakai CLI; nilainya berbeda dari nama proyek.
4. Buka bagian koneksi/API proyek dan catat **Project URL** serta **publishable key** (`sb_publishable_...`). Keduanya dipakai frontend. Legacy key ber-role `anon` juga didukung.

Password database, personal access token, service-role key, dan secret key tidak diperlukan di frontend. Jangan kirim nilainya melalui chat atau commit ke GitHub.

## 2. Siapkan source lokal

Jika memakai source yang sudah ada di komputer ini, masuk ke `D:\Project_Ai\lomba_himatif\terra`. Jika memakai komputer lain:

```powershell
git clone https://github.com/Asirakun/TERRA.git
cd TERRA
npm ci
```

Gunakan Node.js 22. Perintah pada panduan ini diperiksa dengan CLI **3.4.0** dan dipanggil melalui `npx supabase@3.4.0`; pada pemakaian pertama npm akan meminta memasang CLI. Ikuti petunjuk login di browser. Token CLI disimpan oleh CLI, bukan pada kode aplikasi.

```powershell
npx supabase@3.4.0 login
npx supabase@3.4.0 link --project-ref PROJECT_REF_ANDA
```

Ganti `PROJECT_REF_ANDA` dengan reference dari langkah 1. Masukkan password database hanya pada prompt lokal jika diminta. Jangan menjalankan `supabase init`: folder konfigurasi, migration, dan seed sudah ada di repositori.

## 3. Terapkan database

Periksa target proyek pada output CLI, lalu jalankan:

```powershell
npm run cloud:seed
npx supabase@3.4.0 db push --remote --include-seed
```

CLI menerapkan migration berurutan dari `supabase/migrations/`, termasuk dataset Eretan; seed sintetis lama dipertahankan untuk kompatibilitas revisi. Pada CLI 3, **`--remote` wajib untuk target proyek cloud**; tanpa flag tersebut target default adalah database lokal. Jika diminta konfirmasi, cocokkan file migration dengan repositori dan pastikan proyek tujuan benar. Jangan menjalankan reset database pada proyek produksi.

Setelah berhasil, periksa Table Editor: `profiles`, `regions`, `dataset_versions`, `dataset_sources`, `assets`, `scenarios`, `scenario_revisions`, `interventions`, `simulation_runs`, dan tabel pendukung sudah tersedia. Migration Eretan menambahkan 1.527 aset dan dataset nyata. Seed lama mempertahankan fixture sintetis untuk revisi terdahulu. RLS aktif untuk membatasi data pribadi per akun. Bucket `terra-private` bersifat privat.

## 4. Atur autentikasi

Pada bagian **Authentication**:

1. Aktifkan pendaftaran dengan **email/password** serta **konfirmasi email**.
2. Pada pengaturan URL, isi **Site URL** dengan origin Netlify yang benar, misalnya `https://nama-proyek.netlify.app`.
3. Tambahkan **Redirect URLs** yang tepat:
   - `https://nama-proyek.netlify.app/auth/`
   - `http://127.0.0.1:3000/auth/` untuk development.
   - `http://127.0.0.1:3010/auth/` untuk preview lokal.
4. Terapkan panjang password minimal **12 karakter**. Frontend menerima maksimal 128 karakter dan memeriksa konfirmasi password.
5. Untuk pengiriman email ke pengguna sebenarnya, siapkan provider SMTP dan pengirim yang sudah diverifikasi. Layanan email bawaan mempunyai pembatasan; periksa pengaturan aktual akun Anda sebelum demonstrasi dengan banyak alamat.

Jika domain Netlify diubah, perbarui Site URL, Redirect URLs, `NEXT_PUBLIC_SITE_URL`, dan origin fungsi verifikasi.

## 5. Deploy fungsi verifikasi

Ganti origin contoh di bawah dengan origin website Anda, tanpa path atau slash akhir:

```powershell
npx supabase@3.4.0 secrets set TERRA_ALLOWED_ORIGIN=https://nama-proyek.netlify.app
npx supabase@3.4.0 functions deploy verify-run --use-api
```

Konfigurasi `verify_jwt = true` mempertahankan pemeriksaan JWT pada gateway. Handler juga memvalidasi Bearer session dengan `auth.getUser()` sebelum akses istimewa. Uji fungsi menggunakan sesi akun terkonfirmasi; perubahan signing key proyek perlu diperiksa terhadap dukungan gateway. Fungsi juga memeriksa sesi user, konfirmasi email, kepemilikan revisi, checksum dataset, dan idempotency key sebelum menghitung hasil di server. Secret standar proyek dibaca pada runtime Supabase; jangan menyalinnya ke Netlify sebagai variabel `NEXT_PUBLIC_*`.

Fungsi memuat engine dan dataset TypeScript yang sama dengan frontend. Saat deploy, jalankan CLI dari root source agar import relatif dapat dibundel bersama. `--use-api` melakukan bundling pada layanan Supabase sehingga deploy fungsi tidak memerlukan Docker lokal. Bila bundling gagal, baca pesan CLI dan periksa semua berkas import; jangan menghapus validasi sesi `auth.getUser()` atau kepemilikan sebagai solusi.

## 6. Hubungkan frontend lokal

Salin contoh konfigurasi:

```powershell
Copy-Item .env.example .env.local
```

Edit `.env.local` di komputer Anda:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF_ANDA.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_KEY_PUBLIK_ANDA
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000
```

Kemudian:

```powershell
npm run env:check
npm run dev
```

Buka `/auth/`, buat akun, verifikasi email, lalu masuk. Profil akun akan menampilkan pilihan penyimpanan cloud ketika konfigurasi tersedia. Data tamu tetap terpisah dari data akun.

Untuk menguji `verify-run` langsung dari browser lokal, set `TERRA_ALLOWED_ORIGIN` ke origin lokal yang sedang dipakai. Kembalikan ke origin Netlify setelah selesai. Satu origin diizinkan pada satu waktu; jangan memakai wildcard.

## 7. Hubungkan Netlify

Tambahkan tiga variabel **untuk build produksi** pada Netlify:

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
NEXT_PUBLIC_SITE_URL
```

Gunakan Project URL, publishable key, dan origin **Netlify**, kemudian redeploy. Jangan menyalin origin lokal `127.0.0.1` ke pengaturan produksi. Panduan lengkap: [DEPLOYMENT_NETLIFY.md](DEPLOYMENT_NETLIFY.md).

## 8. Pengujian cloud sebelum dinyatakan siap

1. Buat **dua akun uji khusus**, verifikasi kedua email, lalu pastikan keduanya bisa masuk.
2. Buat file **`.env.cloud.local`** di root source. Nama ini sudah dikecualikan dari Git:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF_ANDA.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_KEY_PUBLIK_ANDA
TERRA_TEST_A_EMAIL=
TERRA_TEST_A_PASSWORD=
TERRA_TEST_B_EMAIL=
TERRA_TEST_B_PASSWORD=
```

3. Isi kredensial kedua akun uji hanya pada file lokal tersebut, lalu jalankan:

```powershell
npm run test:cloud
```

Pengujian ini masuk menggunakan kedua akun, membuat **dua skenario bertanda QA**, memeriksa isolasi RLS, menolak penulisan hasil palsu, memanggil verifikasi server, dan memeriksa replay idempotent. Skenario QA tetap tersimpan pada akun uji; gunakan akun khusus agar tidak memenuhi data kerja. Script tidak membutuhkan service-role key dan tidak menghapus data pengguna.

Pengujian tambahan melalui UI: akun yang belum memverifikasi email tidak dapat menulis cloud; reset password melalui email berfungsi; keluar akun menghapus cache privat; masuk kembali memuat skenario akun yang benar; browser kedua dapat membuka hasil yang sudah disimpan. Uji SMTP, pembatasan laju, dan kebijakan provider pada proyek yang sebenarnya.

**Kesiapan cloud belum terverifikasi sampai langkah-langkah ini benar-benar dijalankan terhadap proyek aktif.** Keberadaan migration dan lulusnya unit test lokal tidak sama dengan lolos uji deployment.

## 9. Pemeliharaan

Pada proyek produksi, jadwalkan fungsi berikut melalui Supabase Cron dengan hak server yang sesuai:

```sql
select public.purge_expired_terra_data();
```

Fungsi membersihkan idempotency kedaluwarsa, audit lama, dan skenario yang telah dihapus sesuai retensi SQL. Tinjau log Edge Function tanpa mencetak password, bearer token, atau secret key.

## Bila ada masalah

| Gejala | Pemeriksaan |
| --- | --- |
| Halaman akun masih menyatakan cloud belum tersedia | Pasangan URL/key belum masuk ke build; periksa variabel dan redeploy. |
| Login berhasil tetapi email belum terverifikasi | Selesaikan konfirmasi email; jangan mematikan pemeriksaan email pada RPC. |
| Email mengarah ke localhost | Perbarui Site URL dan Redirect URLs di Supabase. |
| Fungsi 401 | Pastikan ada sesi user yang valid; `apikey` publik berbeda dari bearer JWT user. |
| Fungsi 403 `ORIGIN_DENIED` | Cocokkan `TERRA_ALLOWED_ORIGIN` dengan origin browser. |
| Fungsi 404 pada ID revisi milik akun lain | Perilaku pembatasan kepemilikan yang diharapkan. |
| Fungsi 422 `CHECKSUM_MISMATCH` | Source engine/dataset berbeda dari seed. Jangan mengubah dataset yang sudah dipublikasikan; buat migration versi baru. |
| Error migration | Hentikan percobaan berulang; periksa migration mana yang gagal dan status schema pada proyek tujuan. |

## Dokumentasi resmi

- https://supabase.com/docs/guides/getting-started/quickstarts/nextjs
- https://supabase.com/docs/guides/getting-started/api-keys
- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/docs/guides/functions/auth-headers
- https://supabase.com/docs/guides/functions/deploy
- https://supabase.com/docs/guides/local-development/overview
