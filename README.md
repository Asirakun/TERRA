# TERRA — Climate Digital Twin

Web app berbahasa Indonesia untuk mengeksplorasi skenario genangan pesisir Eretan, Indramayu, menggambar intervensi virtual, membandingkan paparan bangunan, dan mengekspor laporan. Peta memakai footprint serta jalan OpenStreetMap dan elevasi Copernicus GLO-30. Prakiraan BMKG dan titik kumpul BPBD ditampilkan dengan sumber dan waktunya.

Website: https://terrawebs.netlify.app/ · [Netlify](docs/DEPLOYMENT_NETLIFY.md) · [Supabase](docs/SETUP_SUPABASE.md) · [Data Eretan](docs/REAL_DATA_ERETAN.md)

Peta utama adalah lingkungan 3D buatan Blender: tanah halus mengikuti DSM dan garis pantai OSM, rumah ber-atap oranye mengikuti footprint, serta jalan mengikuti koordinat sumber. Terdapat 230 pohon/kelapa dan 81 tiang listrik dengan kabel melengkung sebagai ilustrasi lingkungan, bukan inventaris lapangan. Mode 2D tetap menampilkan dunia 3D yang sama dari atas. Layer Vegetasi dan Tiang dan kabel listrik bisa dinyalakan atau dimatikan.

Scene yang dapat diedit: `assets/blender/terra_eretan_world.blend`. Bangun ulang dengan `npm run assets:world`; tambahkan `-- --render` untuk pratinjau. Runtime memakai empat modul GLB, instance untuk objek berulang dan dua mesh rumah. Penghalusan tampilan tidak mengubah grid analisis 30 m, datum, checksum atau metrik genangan.

Penempatan tanggul menerima daratan dan perairan yang terpetakan. **Gambar di peta → Ikuti sisi laut** membuat saran jalur berdasarkan pantai OSM, menjauhi footprint rumah. Jalur manual memeriksa benturan sepanjang segmen serta lebar kaki tanggul dan jarak visual 2 m; pratinjau berubah merah jika terlalu dekat. Jalur lama yang bersinggungan dapat digeser melalui **Geser tanggul ke sisi laut**. Peninggian area tetap dibatasi pada daratan. Konektivitas v2 mengambil pasut dari batas laut luar, sehingga tanggul di laut tidak lagi dilewati oleh sumber air yang muncul di belakangnya. Ujung terbuka tetap dapat dilalui dan puncak rendah dapat terlampaui. Kolam laut terisolasi memakai asumsi awal 0 m pada datum skenario; gelombang, pompa, rembesan dan perubahan volume dinamis belum dihitung. Animasi bergerak mengikuti jalur air dari laut ke darat; waktu animasi bukan waktu fisik banjir. Jarak visual bukan standar desain konstruksi.

## Menjalankan

Gunakan Node.js 22 LTS:

```bash
npm ci
npm run dev
```

Buka `http://127.0.0.1:3000`. Dataset geografis disertakan; simulasi lokal tidak memerlukan API key atau akun. Cloud opsional memakai konfigurasi `.env.example`. Refresh prakiraan BMKG memerlukan internet dan memiliki fallback snapshot berlabel waktu.

```bash
npm run dataset:validate
npm run build
npm run preview
```

Preview ada di `http://127.0.0.1:3010`. Netlify menyajikan direktori `out`; `netlify.toml` mengatur Node 22, build dan publish directory. Base directory dikosongkan. Jangan menambahkan rewrite SPA menyeluruh karena setiap route memiliki HTML tersendiri.

## Alur penggunaan

1. Pilih Skenario Dasar, Muka Air Tinggi, atau Perlindungan Pesisir. Contoh merupakan eksperimen, bukan kondisi banjir teramati.
2. Ubah muka air EGM2008 atau penurunan hipotetis. Air dan penanda merah mengikuti pratinjau langsung. **Perbarui analisis** menetapkan snapshot metrik, prioritas, perbandingan, dan laporan.
3. Klik bangunan untuk melihat ID sumber, koordinat dan paparan di panel kanan. **Fokus bangunan terpilih** memperbesar kawasan sekitarnya. Tinggi bangunan yang tidak tersedia tidak diisi sebagai hasil pengukuran.
4. Pilih **Gambar di peta**, lalu klik dua titik daratan atau perairan, atau gunakan **Ikuti sisi laut**. Jalur terlalu dekat rumah ditolak. Tanggul virtual naik dari bawah dengan animasi. Studio Mitigasi menyediakan garis/poligon, koordinat keyboard, edit, toggle, undo dan redo.
5. Simpan skenario, bandingkan A/B dengan dataset yang sama, lalu ekspor PDF, CSV atau JSON yang dapat diimpor ulang.
6. Periksa halaman Sumber Data untuk metadata, prakiraan BMKG dan rambu titik kumpul BPBD. Prioritas & Siaga menampilkan enam sektor kajian dan checklist kesiapsiagaan.

Mode 2D memakai kamera atas pada scene Three.js yang sama dengan 3D. Navbar dapat beralih antara detail/ikon tanpa menggeser framing atau panel kanan. Ponsel memakai panel konfigurasi bawah. Efek suara membutuhkan aktivasi pengguna; animasi mendukung jeda dan reduced motion.

Air merupakan volume tertutup yang menutupi geometri bangunan di bawah permukaannya. Penanda paparan tetap terlihat di atas atap atau air. Tanggul analitis memakai sel **30 m**; koreksi kontak visual air/tanggul tidak meningkatkan resolusi perhitungan. Posisi jalan dan footprint mengikuti sumber, sedangkan warna dan bentuk vertikal merupakan penyajian 3D. Infrastruktur, pohon, nama fasilitas, dan susunan rumah demo tidak dipakai pada kawasan nyata.

## Data dan batas ketelitian

Dataset aktif `eretan-2026.11-v1` mencakup **kotak kajian 960 × 720 m**, bukan seluruh desa: 1.527 footprint, 42 ruas jalan, 4 bangunan dengan tag fasilitas, grid 32 × 24 sel pada spasi 30 m, CRS EPSG:32749 dan datum EGM2008. Geometri berasal dari OpenStreetMap; elevasi dari Copernicus GLO-30. Sumber, lisensi, tanggal akses, dan checksum tersedia di `public/data/eretan/`.

Copernicus adalah **DSM**, termasuk bangunan dan vegetasi; belum tersedia DTM survei lokal. Tinggi 1.527 bangunan tidak tercatat pada snapshot sumber, sehingga tinggi vertikalnya hanya ilustrasi. Batimetri belum tersedia; dasar laut −2 m hanya penempatan visual. Tiga titik bangunan berimpit dengan mask laut sumber dan tetap berstatus tidak diketahui. NoData tidak dianggap kering atau diisi elevasi buatan. Sampel layanan DEMNAS yang diterima tidak valid dan ditolak.

BMKG menyediakan prakiraan, bukan pengamatan muka air EGM2008. Hubungan datum pasut pelabuhan dengan EGM2008 belum tersedia, sehingga pasut tidak diterapkan otomatis ke engine. Muka air dan penurunan tanah adalah parameter skenario. Informasi rambu BPBD memuat tahun survei/tanggal pembaruan; akses, kondisi dan kapasitas titik kumpul harus diperiksa kembali.

Engine memakai BFS empat tetangga dari mask laut. Sel dilalui bila muka air melampaui elevasi efektif dan penghalang. Paparan memakai titik representatif footprint. Model tidak menghitung kecepatan, waktu datang, hujan, drainase, rembesan, keruntuhan tanggul, kerugian ekonomi, atau perpindahan volume air. Indeks prioritas adalah heuristik sektor kajian, bukan urutan penyelamatan warga.

Contoh reproduksi: muka air 3 m EGM2008 tanpa penurunan tambahan menghasilkan 23,67 ha dan 228 bangunan terpapar. Pada muka air yang sama, contoh tanggul virtual berpuncak 4 m menghasilkan 3,15 ha dan 14 bangunan terpapar. **Angka tersebut hasil model statis, bukan kejadian atau validasi lapangan.**

Dataset sintetis lama dipertahankan sebagai fixture regresi dan untuk membaca revisi cloud lama. Workspace nyata memakai namespace serta ID dataset berbeda; impor lintas dataset ditolak. Akun dan skenario lama tidak dihapus. Berkas Blender kawasan 40 bangunan adalah arsip demonstrasi; renderer nyata memakai dua mesh Blender yang dibangun mengikuti footprint OSM. Lihat [aset](assets/README.md).

## Penyimpanan dan backend

Workspace tamu dan akun dipisahkan di IndexedDB. Keluar akun membersihkan cache akun. Simulasi dan ekspor tetap bekerja pada tab yang sudah dimuat ketika internet putus; membuka tab baru sepenuhnya offline belum didukung service worker.

Supabase memakai PostGIS, RLS per pemilik, revisi immutable, pemeriksaan email, kuota, optimistic concurrency dan idempotency. Migration `20261130000000_eretan.sql` menambahkan dataset nyata dan RPC `save_region_scenario_revision`/`load_region_scenarios`; migration lama dipertahankan. Fungsi `verify-run` memilih dataset sesuai revisi, memeriksa sesi dengan `auth.getUser()`, kepemilikan, dan checksum sebelum menghitung ulang. Validasi JWT gateway tetap aktif (`verify_jwt=true`), disertai validasi sesi dan kepemilikan di handler. Jika proyek mengganti signing key, uji verifikasi fungsi terhadap konfigurasi gateway sebelum menggunakannya.

Hash dan status verifikasi cloud membuktikan konsistensi perhitungan, bukan ketelitian model banjir. Pengujian dua akun memerlukan akun uji terkonfirmasi dalam `.env.cloud.local`; jangan mencatat kredensial ke repositori atau log. Petunjuk ada pada [panduan Supabase](docs/SETUP_SUPABASE.md).

## Pengembangan dan pemeriksaan

| Lokasi | Tanggung jawab |
| --- | --- |
| `scripts/fetch-eretan-data.mjs`, `scripts/build-eretan-data.mjs` | Akuisisi sumber dan transformasi geospasial |
| `src/lib/data/eretan.ts`, `src/lib/dataset.ts` | Snapshot aktif dan registry dataset lama |
| `src/lib/simulation/engine.ts` | Validasi datum/geometri, konektivitas, paparan, hash |
| `src/lib/real-scene.ts` | Mesh footprint yang digabung dan raycast ID sumber |
| `src/components/terrain-scene.tsx` | Kamera, air, layer, marker, animasi dan performa |
| `src/components/regional-conditions.tsx` | BMKG dan titik kumpul BPBD |
| `src/lib/report.ts`, `src/lib/storage.ts` | Ekspor dan penyimpanan terpisah per dataset |
| `supabase/` | Schema, dataset dan verifikasi server |

```bash
npm run typecheck
npm test
npm run dataset:validate
npm run build
npm run release:check
npm run preview
```

Pada terminal kedua:

```powershell
$env:TERRA_TEST_URL = 'http://127.0.0.1:3010'
npm run test:e2e
```

Playwright memeriksa alur A/B dan berkas ekspor, raycast bangunan nyata, kontak air/tanggul, animasi, layer, ponsel, reload, offline, serta cache. Linux CI memasang Chromium; Windows memakai Chrome terpasang atau `CHROME_PATH`. Renderer memakai rumah Blender ber-atap oranye yang digabung menjadi dua mesh dan satu mesh jalan mengikuti elevasi sel, serta menargetkan 60 FPS, dengan pilihan kualitas adaptif. FPS bergantung perangkat dan diukur dari frame aktual. Lihat [prosedur performa](docs/PERFORMANCE_3D.md).

## Lisensi

Kode asli dan fixture sintetis TERRA memakai MIT. **Data pihak ketiga tidak dilisensikan ulang sebagai MIT**: turunan OpenStreetMap tunduk pada ODbL; Copernicus, BMKG dan BPBD mempertahankan ketentuan masing-masing. Baca [pemberitahuan data](public/data/eretan/LICENSE.md) dan `THIRD_PARTY_NOTICES.txt`. Data tersedia untuk inspeksi di halaman Sumber Data serta unduhan dataset dan manifest. Proposal dan administrasi lomba disiapkan terpisah.
