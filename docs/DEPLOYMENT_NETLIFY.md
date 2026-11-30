# Deploy TERRA ke Netlify

Repositori: https://github.com/Asirakun/TERRA

TERRA memakai Next.js dengan `output: 'export'`. Hasilnya adalah website statis pada folder `out`. Netlify menyajikan frontend; Supabase menangani akun dan penyimpanan cloud. Demo tamu berjalan penuh meskipun proyek Supabase belum dibuat.

## 1. Deploy frontend terlebih dahulu

1. Masuk ke https://app.netlify.com/ memakai akun Anda.
2. Pilih penambahan proyek dari Git, pilih GitHub, lalu berikan akses ke repositori **Asirakun/TERRA**.
3. Pilih branch **main**. Source aplikasi berada di root repositori: **Base directory dikosongkan**, bukan `terra`.
4. Konfigurasi `netlify.toml` sudah berisi build command **`npm run build`**, publish directory **`out`**, Node.js **22**, dan **`NETLIFY_NEXT_PLUGIN_SKIP=true`**.
5. Untuk deploy pertama, biarkan variabel Supabase kosong. Jangan isi placeholder atau key server.
6. Jalankan deploy. Setelah berhasil, catat origin yang diberikan, misalnya `https://nama-proyek.netlify.app`. Nama ini contoh, bukan URL yang sudah dibuat.
7. Buka halaman utama, `/mitigation/`, `/compare/`, dan `/preparedness/` langsung dari address bar, lalu refresh setiap halaman. Pastikan model 3D, tombol 2D, suara setelah diaktifkan, worker simulasi, dan ekspor laporan bekerja.

Jangan menambahkan rewrite SPA `/* /index.html 200`. TERRA menghasilkan HTML dan payload tersendiri untuk setiap route. Rewrite tersebut dapat menyembunyikan aset yang hilang dan merusak pemuatan route.

## 2. Hubungkan Supabase setelah proyek dibuat

Ikuti [SETUP_SUPABASE.md](SETUP_SUPABASE.md), kemudian tambahkan environment variable di pengaturan Netlify untuk **build context production**:

| Nama | Nilai |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL Supabase, contoh `https://project-ref.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key `sb_publishable_...` |
| `NEXT_PUBLIC_SITE_URL` | Origin Netlify yang sebenarnya, tanpa path atau trailing slash |

Alternatif untuk proyek lama: `NEXT_PUBLIC_SUPABASE_ANON_KEY` menerima legacy JWT dengan role `anon`. Jika menggunakan publishable key, kosongkan variabel legacy tersebut.

Variabel `NEXT_PUBLIC_*` menjadi bagian dari JavaScript browser. **Jangan memasukkan database password, personal access token, `service_role`, atau `sb_secret_...` ke variabel frontend.** Pemeriksaan `prebuild` menolak key server yang salah ditempatkan.

Setelah variabel diubah, lakukan **redeploy**. Nilai build lama tidak berubah otomatis. Pada Supabase, sesuaikan Site URL, Redirect URLs, dan secret fungsi `TERRA_ALLOWED_ORIGIN` dengan origin produksi yang sama.

Deploy Preview sebaiknya tetap menjadi demo tamu. Origin preview berbeda dari produksi; fungsi verifikasi hanya menerima origin yang dikonfigurasi. Jangan menonaktifkan pemeriksaan origin atau JWT untuk mengatasi kesalahan konfigurasi preview.

## 3. Pemeriksaan setelah live

- Halaman langsung dan refresh menghasilkan halaman yang sesuai; path salah menghasilkan 404.
- Peta memuat 1.527 footprint Eretan dan modul GLB tanggul tanpa 404; font, dataset dan worker berasal dari build yang sama.
- Ganti muka air, gambar tanggul, perbarui analisis, bandingkan skenario, dan unduh satu PDF.
- Jika cloud aktif: daftar dan verifikasi email, masuk, simpan ke cloud, keluar, lalu muat kembali menggunakan akun yang sama pada sesi browser terpisah.
- Jalankan pengujian dua akun pada panduan Supabase. Demo lokal yang lulus belum membuktikan konfigurasi layanan produksi sudah benar.
- Catat URL, tanggal deploy, dan commit SHA yang diuji. Commit pada demo harus sama dengan source yang diserahkan.

## 4. Build lokal dan upload manual

```powershell
npm ci
npm run build
npm run release:check
```

Folder **`out`** dapat diunggah melalui manual deploy Netlify. File `_headers` sudah ikut diekspor. Untuk pembaruan berulang, koneksi Git lebih mudah menjaga source dan demo tetap sama.

## Rujukan

- https://docs.netlify.com/build/frameworks/overview/
- https://docs.netlify.com/build/configure-builds/file-based-configuration/
- https://docs.netlify.com/build/configure-builds/monorepos/
- https://supabase.com/docs/guides/auth/redirect-urls
