# Performa tampilan 3D

Renderer menargetkan 60 FPS. Kecepatan aktual bergantung pada GPU, resolusi layar, akselerasi grafis, beban perangkat, dan pembatasan browser. Indikator peta menghitung jumlah render aktual per interval sekitar satu detik. Saat animasi dijeda, peta menggambar ulang ketika kamera, input, layer, atau geometri berubah, lalu kembali diam.

## Perubahan renderer

- Batas lama 32 ms diganti akumulator fase 60 FPS yang mempertahankan sisa waktu pada layar 60/120/144 Hz. Tab tersembunyi tidak dirender.
- Bagian model Blender yang berbagi geometri/material dirender sebagai instance. ID bangunan, transform anak, layer, dan raycast dipertahankan; sumber model yang dapat diedit berada di luar scene render.
- Bangunan memancarkan bayangan ke tanah dan jalan. Penerimaan bayangan pada mesh bangunan dinonaktifkan agar atap kecil bebas garis self-shadow dan mengurangi sampling fragmen.
- Semua penanda paparan menggunakan satu batch billboard. Penanda tetap menghadap kamera dan berada di atas atap atau air, mana yang lebih tinggi.
- Terrain, jalan, dan grid tidak dibuat ulang hanya karena muka air berubah. Bayangan disimpan sampai posisi, geometri, visibilitas, atau kualitas berubah. Animasi tanggul tetap memperbarui matriks dan bayangan selama bergerak.
- Mode otomatis menurunkan rasio pixel setelah dua interval lambat dan menaikkannya setelah sepuluh interval stabil. Penurunan dibatasi sampai 0,75; kenaikan dibatasi rasio perangkat atau 1,5. Pada rasio di bawah 1, bayangan dinonaktifkan. Mode ringan memakai rasio paling tinggi 1 dan tanpa bayangan. Kualitas hanya memengaruhi render, bukan DEM, mask, atau metrik.
- Status jeda diperbarui tanpa menunggu GPU. FPS rendah tetap ditampilkan sebagai angka saat animasi aktif. Ringkasan performa ditulis paling sering sekali per detik untuk menghindari pembaruan DOM setiap frame. Geometri/material GLB dipakai ulang antarrute; buffer instance dilepas saat scene dibongkar.

Pada dataset Eretan, 1.527 rumah Blender ber-atap pelana oranye digabung menjadi dua mesh: bangunan umum dan fasilitas. Seluruh rumah memakai 67.062 segitiga (rata-rata sekitar 44 per bangunan). Terrain Blender dengan normal halus memakai 64.896 segitiga; kit pohon, kelapa dan tiang memakai instancing. Terdapat 230 pohon/kelapa dan 81 tiang dengan 49 rentang kabel yang digambar sebagai satu batch garis. Jalan sumber menjadi satu mesh dengan bahu, sambungan dan marka, dipotong pada kisi tampilan 10 m agar mengikuti terrain. Runtime memuat settlement sekitar 3,5 MiB, kit lingkungan sekitar 1,66 MiB dan modul tanggul sekitar 17 KB. Library lama tetap tersedia sebagai arsip pengembangan.

Pengukuran 30 November 2026 menggunakan Chrome 158 headless, Intel UHD Graphics melalui Direct3D11, viewport 1440 × 1000, skenario dasar Eretan dan rasio pixel 1 menghasilkan:

| Kualitas | Minimum | Median | Maksimum | Panggilan gambar/frame |
| --- | --- | --- | --- | --- |
| Otomatis | 55 FPS | 58 FPS | 60 FPS | 11 |
| Detail | 60 FPS | 60 FPS | 60 FPS | 11 |
| Ringan | 60 FPS | 60 FPS | 60 FPS | 11 |

Masing-masing kualitas diukur dalam lima interval setelah pemanasan pada skenario dasar dengan gelombang aktif dan zoom awal 1,25. Terdapat 213.715 segitiga pada frame dasar. Tidak ditemukan error JavaScript. Variasi antarinterval juga dipengaruhi beban perangkat; mode Detail yang lebih tinggi pada sampel ini bukan bukti bahwa Detail selalu lebih cepat. Pengukuran singkat ini tidak mencakup seluruh interaksi, resolusi tinggi, atau perangkat lain; kemampuan 60 FPS tetap perlu diperiksa pada perangkat demonstrasi.

## Mengukur pada perangkat sendiri

Jalankan `npm run build` dan `npm run preview`, lalu pada terminal lain jalankan:

```powershell
npm run perf:scene
```

Script memakai Chrome lokal pada Windows atau Chromium Playwright pada Linux/macOS. `CHROME_PATH` dapat menentukan executable lain dan `TERRA_TEST_URL` dapat menentukan preview lain. Pengujian mengukur lima interval setelah pemanasan untuk setiap kualitas pada viewport 1440 × 1000. Laporan mencatat browser, renderer GPU, FPS minimum/median/maksimum, panggilan gambar, jumlah segitiga, rasio pixel, serta error JavaScript. Laporan dan screenshot tersimpan di `release/performance/hardware.json` dan `hardware.png`.

Gunakan `npm run perf:scene -- --software` untuk memeriksa software renderer. Hasil software renderer tidak mewakili kemampuan GPU pengguna. CI menggunakan SwiftShader untuk memeriksa fungsi, batas panggilan gambar, kualitas, layer, dan submersi kolam; CI tidak menguji janji 60 FPS.

Untuk mencoba dari website, gunakan kualitas **Otomatis** terlebih dahulu. Jika indikator tetap rendah, gunakan **Ringan**, aktifkan akselerasi grafis pada browser, dan tutup tab atau aplikasi yang membebani GPU. Mode **Detail** sesuai untuk perangkat yang masih mampu mempertahankan frame stabil pada resolusi tinggi.
