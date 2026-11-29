# TERRA — Climate Digital Twin

Web app berbahasa Indonesia untuk mengeksplorasi genangan pesisir, menggambar intervensi virtual, menghitung paparan aset, membandingkan skenario, dan mengunduh laporan. Tema biru–putih menggunakan peta sebagai latar workspace, konfigurasi di kanan, dan statistik mengambang. Source, aset Blender asli, migration, serta seed sintetis tersedia pada repositori ini.

**Mulai deploy:** [Netlify](docs/DEPLOYMENT_NETLIFY.md) · **Siapkan akun/database:** [Supabase dari awal](docs/SETUP_SUPABASE.md).

## Menjalankan aplikasi

Gunakan Node.js 22 LTS dan npm. Dari direktori ini:

```bash
npm ci
npm run dev
```

Buka `http://127.0.0.1:3000`. Demo tidak membutuhkan API key, akun, Supabase, atau koneksi ke layanan peta. Font disertakan sebagai dependency lokal.

Untuk menjalankan hasil build statis:

```bash
npm run dataset:validate
npm run build
npm run preview
```

Buka `http://127.0.0.1:3010`. `npm start` menjalankan hasil build pada port 3000. Build menghasilkan direktori `out`; hosting statis menyajikan `index.html` pada setiap subdirektori dan mempertahankan path `/_next/`. `netlify.toml` sudah mengatur Node.js 22, perintah build, dan folder `out`. Source aplikasi berada di root repositori, sehingga Base directory Netlify dikosongkan. `_headers` menyertakan header keamanan dan kebijakan cache. Jangan memakai rewrite SPA menyeluruh ke `index.html`.

## Alur demonstrasi

1. Buka Simulasi Iklim. Dua contoh sudah dihitung: Skenario Dasar dan Perlindungan Pesisir.
2. Ubah muka air atau penurunan tanah. Air dan penanda bangunan langsung mengikuti pratinjau; metrik, prioritas, perbandingan, dan laporan tetap memakai hasil analisis terakhir.
3. Klik **Gambar di peta** di panel Skenario. Tentukan elevasi puncak, lalu klik dua titik daratan. Tanggul langsung ditambahkan dan naik dari bawah tanah. Batal atau Escape membatalkan gambar sebelum selesai. Gunakan Studio Mitigasi untuk garis dengan lebih banyak titik, poligon peninggian, koordinat keyboard, contoh tanggul, edit, nonaktifkan, hapus, dan undo/redo.
4. Klik **Perbarui analisis** untuk menghitung dan menetapkan snapshot hasil beserta hash input. Simpan skenario dan periksa aset pada Analisis Dampak.
5. Pilih hasil A dan B pada Perbandingan. Lihat delta dan peta perubahan.
6. Ekspor PDF, CSV metrik/aset, atau paket JSON input. Paket JSON dapat diimpor dari Skenario Saya dan dihitung ulang.

Peta tampil dalam satu viewport tanpa scroll halaman. Simulasi Iklim merupakan satu workspace di halaman utama; menu Digital Twin yang duplikat sudah digabungkan. Tautan lama `/twin/`, `/simulation/`, dan `/workspace/` mengarah ke workspace yang sama. Navbar memiliki transisi lebar antara mode detail dan ikon; kanvas, kamera, dan panel detail kanan mempertahankan posisi. Area navbar detail sudah dicadangkan dalam framing awal. Pilihan navbar disimpan di browser. Pada ponsel konfigurasi menjadi panel bawah dengan animasi buka/tutup. Route tabel dan panduan tetap dapat di-scroll.

Detail bangunan tampil pada tab Bangunan di panel kanan, bergantian dengan Skenario dan Prioritas. Tidak ada kartu detail yang menumpuk di atas keterangan kiri. Branding menggunakan logo T dengan gelombang biru sesuai referensi pengguna, dalam SVG yang disiapkan untuk website.

Mode **2D adalah kamera dari atas pada scene Three.js yang sama**: terrain, air, aset Blender, tanggul, dan penanda tetap dipertahankan saat beralih ke perspektif 3D. Pergantian kamera memakai transisi dan tidak memuat ulang aset. Studio Mitigasi menggunakan kamera dari atas dengan klik raycast pada terrain. SVG dipakai untuk miniatur, peta perbandingan, serta fallback jika WebGL gagal.

Air 3D berupa volume tertutup sampai dasar DEM, termasuk sisi pantai dan perubahan tinggi dasar. Permukaan air menutupi bagian bangunan yang berada di bawahnya; hanya bagian di atas muka air yang tetap terlihat. Selama transisi, konektivitas dihitung kembali pada muka air antara. Terrain, muka air, dan tinggi bangunan memakai satuan meter dengan skala vertikal yang sama. Bangunan terpapar mendapat penanda merah yang tetap terlihat di atas air, termasuk bila bangunan terendam seluruhnya. Pratinjau tidak mengubah metrik snapshot sampai analisis diperbarui.

Tanggul analitis dirasterisasi pada sel 10 m, sedangkan modul Blender lebih tipis. `levee-contact.ts` memotong volume air pada penampang miring tanggul dan mengisi bagian sel di sisi basah sampai menyentuh dinding. Hanya potongan yang tersambung melalui sisi terbuka ke sel tergenang yang dirender; sisi terlindung, daratan di atas muka air, dan NoData tidak diisi. Ini koreksi visual di dalam sel, **bukan peningkatan resolusi perhitungan**; mask, kedalaman, luas, paparan aset, dan hash hasil tidak diubah. Kaki tanggul ditanam pada elevasi terendah di kedua sisinya agar tidak mengambang di atas langkah DEM. Tanggul baru atau geometri yang diubah muncul dari bawah selama 1,4 detik; perubahan muka air dan layer tidak mengulang animasi. Jeda animasi dan reduced motion menerapkan posisi akhir langsung.

Aset 3D berasal dari 18 GLB asli yang dibuat menggunakan Blender 5.3. File native, generator, render, ukuran, dan petunjuk ekspor tersedia di [assets/README.md](assets/README.md). Air memiliki gelombang dan transisi saat parameter diubah. **Pratinjau air tidak mengubah metrik hasil terakhir** sampai pengguna menekan Perbarui analisis. Gunakan tombol suara pada toolbar peta untuk mengaktifkan efek air, tanah, intervensi, dan selesai simulasi; tersedia mute serta jeda animasi pada kedua sudut kamera. Gerakan dinonaktifkan saat preferensi reduced motion aktif.

Kamera awal menyesuaikan batas kawasan dengan ruang yang tersedia di antara navigasi dan panel kanan. Footprint model bangunan diperlebar 28% untuk keterbacaan; tinggi tetap mengikuti `heightM` sehingga ambang submersi visual tidak bergeser. Kolam retensi dipindahkan ke koordinat lokal `(280, 220)` agar seluruh alasnya berada di daratan dengan elevasi diketahui. Air skenario dapat menutupi kolam dan bibirnya saat muka air melampaui elevasinya; fungsi penampungan kolam belum dimodelkan oleh engine.

Dua sel tanpa data elevasi ditampilkan sebagai mask berarsir dengan label **Elevasi kosong**, bukan bidang beton abu-abu. Mask tetap terlihat saat air naik; tinggi mask hanya penempatan anotasi visual dan tidak mengisi nilai DEM atau menentukan status genangan. Klik label untuk penjelasan area 200 m² yang belum dapat dianalisis. Manifest dan penempatan model divalidasi ulang ketika aplikasi dimuat agar browser tidak mempertahankan posisi kolam dari deploy sebelumnya.

Renderer menargetkan 60 FPS dengan penjadwalan berdasarkan waktu layar, instancing bagian model yang berulang, penanda paparan dalam satu batch, serta pembaruan terrain/jalan/bayangan hanya bila diperlukan. Pilihan **Otomatis** menyesuaikan ketajaman berdasarkan waktu frame; **Detail** mempertahankan ketajaman dan bayangan; **Ringan** membatasi resolusi dan menonaktifkan bayangan. Indikator FPS mengukur frame yang benar-benar dirender, menampilkan status jeda saat animasi dijeda, dan tidak menjanjikan 60 FPS pada semua perangkat. Preferensi kualitas tersimpan pada browser. Prosedur pengukuran GPU: [performa 3D](docs/PERFORMANCE_3D.md).

Halaman Prioritas & Siaga mengurutkan enam sektor sintetis berdasarkan indeks transparan: 35% proporsi area terendam, 25% proporsi bangunan terpapar, 20% proporsi fasilitas terpapar, dan 20% kedalaman maksimum yang dinormalisasi hingga 1,5 m. Ini heuristik kajian awal, bukan urutan penyelamatan warga atau informasi risiko aktual. Data penduduk, kelompok rentan, kapasitas fasilitas, dan rute evakuasi belum tersedia. Tips persiapan merujuk BPBD dan BMKG; checklist disimpan di browser.

Navigasi, tabel, dan panel menyesuaikan layar ponsel. Peta SVG sederhana menjadi fallback bila WebGL tidak tersedia. Workspace disimpan di IndexedDB browser, sehingga tetap ada setelah reload. Setelah tab dimuat dan worker siap, simulasi lokal dan ekspor dapat digunakan saat koneksi terputus. Aplikasi belum memiliki service worker untuk membuka tab baru sepenuhnya offline. Unduh JSON untuk memindahkan input ke perangkat lain.

## Data dan metode

Demo memakai **data sintetis**, bukan observasi Eretan atau peta risiko aktual. Generator deterministik menghasilkan grid 32 × 24 sel, resolusi 10 m, dan 40 bangunan termasuk 6 fasilitas. CRS: `LOCAL_DEMO_METRE`; datum: `LOCAL_DEMO_ZERO`. Dataset dan manifest dapat dilihat di `public/data/`.

Engine memakai BFS empat tetangga dari seed laut eksplisit. Air masuk hanya jika `W > elevasi efektif` dan melampaui puncak penghalang. NoData tidak dianggap kering. Penurunan tanah diterapkan pada daratan; peninggian yang bertumpuk mengambil maksimum. Tanggul dirasterisasi dengan supercover; area memakai pusat sel. Aset dihitung dari titik representatif, dan fasilitas merupakan subset bangunan.

Baseline `W = 0,75 m`, penurunan `0,10 m` menghasilkan 2,64 ha, 14 bangunan, dan 3 fasilitas terpapar. Tanggul contoh berpuncak 2 m menghasilkan 1,91 ha, 8 bangunan, dan 2 fasilitas. Angka berasal dari engine, bukan ilustrasi blueprint.

Input, dataset, versi metode, dan hasil memiliki SHA-256. Hasil lokal diberi status belum diverifikasi server. Model tidak menghitung waktu datang, kecepatan aliran, redistribusi volume, hujan, drainase, rembesan, kegagalan struktur, atau kerugian ekonomi. Istilah digital twin di MVP ini berarti representasi snapshot untuk eksplorasi skenario.

## Struktur kode

| Lokasi | Tanggung jawab |
| --- | --- |
| `src/lib/simulation/engine.ts` | Kernel deterministik, validasi geometri, metrik, hash |
| `src/workers/simulation.worker.ts` | Perhitungan di Web Worker |
| `src/lib/dataset.ts` | Generator dataset sintetis dan contoh intervensi |
| `src/components/terra-provider.tsx` | Draft, snapshot, revisi, job, autosave, akun opsional |
| `src/components/map-2d.tsx` | SVG untuk miniatur, fallback, dan peta delta |
| `src/components/terrain-scene.tsx` | Scene Blender, kamera perspektif/atas, raycast, animasi tanggul |
| `src/lib/scene-batches.ts` | Instancing model, transform, visibilitas, dan pemilihan ID bangunan |
| `src/lib/scene-framing.ts` | Framing kawasan pada ruang yang tersedia tanpa menggeser panel |
| `src/lib/render-quality.ts` | Batas resolusi adaptif dan pilihan kualitas |
| `src/lib/flood-volume.ts` | Volume air tertutup dari DEM dan potongan kontak tanggul |
| `src/lib/levee-contact.ts` | Potongan visual sisi basah sampai penampang tanggul |
| `src/lib/report.ts` | PDF, CSV, JSON, provenance |
| `src/lib/storage.ts` | IndexedDB dan validasi impor |
| `src/app/` | Route Next.js dan stylesheet |
| `supabase/` | Migration, seed, dan Edge Function backend opsional |

## Pemeriksaan

```bash
npm run typecheck
npm test
npm run dataset:validate
npm run build
npm run release:check
npm run preview
```

Pada terminal kedua, arahkan Playwright ke preview:

```powershell
$env:TERRA_TEST_URL = 'http://127.0.0.1:3010'
npm run test:e2e
```

Konfigurasi memakai Chrome yang terpasang di Windows. Untuk lokasi lain, set `CHROME_PATH` ke executable Chrome/Chromium atau jalankan `npx playwright install chromium` agar Playwright memakai browser bawaannya pada Linux/macOS. GitHub Actions memasang Chromium dan menjalankan preview secara otomatis. Uji browser memeriksa alur A/B, berkas ekspor aktual, reload, offline pada tab yang sudah dimuat, navigasi ponsel, filter aset, dan dialog keyboard. Unit test mencakup konektivitas, batas muka air, NoData, rasterisasi, overlap, subsidence, aset, determinisme, kompatibilitas, keamanan CSV, serta pencegahan key server pada environment frontend. Backend belum dinyatakan lulus sampai pengujian pada proyek Supabase aktif benar-benar dijalankan.

## Backend Supabase opsional

Rilis demo berjalan sepenuhnya lokal di browser. Kode integrasi cloud disediakan untuk tahap berikutnya; belum ada database atau autentikasi cloud yang diaktifkan pada deployment demo.

Panduan langkah demi langkah, mulai dari **New project**, tersedia di [docs/SETUP_SUPABASE.md](docs/SETUP_SUPABASE.md). Ringkasan untuk proyek Supabase khusus milik tim:

1. Jalankan `npx supabase@3.4.0 login`, lalu `npx supabase@3.4.0 link --project-ref <project-ref>` dari root source.
2. Tinjau migration, lalu jalankan `npx supabase@3.4.0 db push --remote --include-seed`. Pada CLI 3, flag `--remote` memilih proyek cloud. Schema memakai PostGIS, RLS, RPC penyimpanan dengan optimistic concurrency, kuota, idempotency, dan riwayat immutable. Seed hanya berisi dataset sintetis.
3. Aktifkan konfirmasi email pada Auth. Atur Site URL dan allowlist redirect ke URL deployment `/auth/`. Atur kebijakan password minimal 12 karakter dan SMTP sesuai kebutuhan proyek.
4. Set secret fungsi `TERRA_ALLOWED_ORIGIN` ke origin deployment, tanpa slash akhir, dengan `npx supabase@3.4.0 secrets set TERRA_ALLOWED_ORIGIN=https://<domain>`. Jangan memasukkan service-role key ke frontend. Runtime membaca konfigurasi Supabase standar, termasuk key baru atau legacy yang tersedia pada server.
5. Deploy fungsi dengan `npx supabase@3.4.0 functions deploy verify-run --use-api`. Fungsi memvalidasi JWT dan kepemilikan, mengambil input server, menghitung ulang dengan engine bersama, dan menyimpan hasil secara atomik. Dataset yang didukung fungsi saat ini hanya dataset sintetis bawaan.
6. Salin `.env.example` ke `.env.local`, isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (atau legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`), lalu build ulang. Nilai publik tertanam pada build; perubahan membutuhkan redeploy. Tidak ada secret server yang boleh memakai prefix `NEXT_PUBLIC_`.
7. Jadwalkan `select public.purge_expired_terra_data();` melalui cron server dengan hak yang sesuai untuk membersihkan idempotency kedaluwarsa, audit berumur 180 hari, dan skenario terhapus berumur 30 hari.
8. Sebelum digunakan bersama pengguna, uji dua akun terhadap RLS/RPC, email verifikasi dan pemulihan, konflik revisi, batas laju, checksum, retry idempotent, dan isolasi cache saat keluar. Migration dan fungsi belum menjadi bukti bahwa seluruh pemeriksaan ini telah lolos.

Workspace tamu dan akun menggunakan namespace berbeda. Keluar akun membersihkan cache akun pada browser; data tamu tetap terpisah. Tombol cloud hanya muncul ketika konfigurasi tersedia. Sinkronisasi lintas perangkat dilakukan secara eksplisit dari panel profil.

## Lisensi dan pengumpulan lomba

Kode asli dan dataset sintetis TERRA memakai MIT; lihat `LICENSE`. Dependency pihak ketiga mempertahankan lisensinya sendiri; lihat `THIRD_PARTY_NOTICES.txt`. Aplikasi tidak menyalin data DEMNAS atau OpenStreetMap ke demo. Referensi sumber ditampilkan sebagai bahan integrasi berikutnya, dengan atribusi dan pemeriksaan datum yang diperlukan.

Menurut baseline guidebook dalam PRD, pengumpulan lomba masih memerlukan repositori GitHub/GitLab publik, proposal PDF, bukti demo, serta identitas dan administrasi tim. Repositori sumber Sites dan deployment pribadi bukan pengumpulan lomba. Publikasi repo, proposal, video, dan pengumpulan tidak dilakukan oleh aplikasi ini. Sebelum batas pengumpulan, cocokkan source dengan demo dan freeze commit yang akan diserahkan.
