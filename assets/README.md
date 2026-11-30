# Pipeline aset TERRA

**Kawasan Eretan aktif:** `blender/terra_eretan_world.blend` adalah scene lingkungan lengkap dengan terrain halus, pantai, 1.527 rumah, jalan, pepohonan, kelapa, tiang dan kabel listrik. `blender/terra_eretan_lowpoly.blend` tetap menjadi sumber rumah terakota. Atap, warna, fasad, tinggi yang tidak tercatat, pohon dan jaringan listrik merupakan ilustrasi desain. Scene native 40 bangunan dan placement lama tetap menjadi arsip demo sintetis.

## Terrain dan lingkungan Eretan

```powershell
npm run assets:world -- --render
```

`prepare-world.ts` menyiapkan terrain, rumah dan jalan pada permukaan yang sama. `generate_world.py` membentuk mesh serta kit di Blender 5.3, menyimpan scene native, dan mengekspor modul terrain, pohon tropis, kelapa dan tiang. Terrain mengikuti garis pantai OSM dan interpolasi DSM; warna rumput/pasir, peralihan pantai dan dasar laut merupakan desain tampilan. Tidak memakai foto satelit sebagai permukaan.

230 pohon/kelapa dan 81 tiang dengan 49 rentang kabel ditempatkan secara deterministik di luar footprint bangunan, badan jalan dan laut terpetakan. Seluruh detail diberi metadata `illustrative`. Web memakai instancing untuk kit berulang dan satu batch garis untuk kabel; Blender menyimpan collection terpisah untuk terrain, bangunan, jalan, vegetasi, utilitas dan library kit.

Output: `blender/terra_eretan_world.blend`, `renders/eretan-world-overview.png`, `renders/eretan-world-detail.png`, serta `../public/models/eretan-world/`. Manifest memuat ukuran, jumlah segitiga dan hash setiap GLB. `source.json` dan `layout.json` mencatat sumber serta penempatan. Lisensi pihak ketiga tetap mengikuti OSM dan Copernicus; model vegetasi/utilitas asli memakai MIT.

## Rumah dan jalan Eretan

```powershell
npm run assets:eretan -- --render
```

Set `BLENDER_PATH` jika Blender berada di lokasi lain. Pipeline menyiapkan geometri jalan TypeScript, menjalankan Blender pada proses background terpisah, menyimpan `.blend`, mengekspor GLB dan memadatkan buffer. Tidak mengubah scene Blender yang sedang dibuka pengguna.

- `scripts/blender/generate_eretan.py` membangun dinding sesuai footprint, atap pelana yang dipotong mengikuti poligon, serta fasad tanpa tekstur atau interior.
- `blender/eretan-style.json` menjadi palet/profil desain bersama Blender dan renderer jalan.
- `../public/models/eretan/settlement-v1.glb` berisi dua mesh, sekitar 67 ribu segitiga untuk seluruh kawasan (rata-rata 44 per bangunan), berukuran sekitar 3,5 MiB. Posisi tidak dikuantisasi; normal/warna/ID dipadatkan dan vertex identik dipakai ulang. Tidak memerlukan decoder eksternal.
- `_TERRA_META` menyimpan indeks bangunan dan referensi tanah. Renderer mempertahankan picking per bangunan dan menyesuaikan geometri terhadap skenario penurunan/peninggian, tanpa membangun ulang mesh setiap frame air.
- `src/lib/real-roads.ts` membuat satu mesh jalan dengan bahu, sambungan tikungan dan marka jalan utama. Poligon jalan dipotong tepat pada batas sel elevasi, sehingga ujung segmen tidak tertutup tanah tetangga. Ketinggian jalan memakai DSM sumber, termasuk sel pesisir; dasar laut ilustratif −2 m tidak dipakai sebagai elevasi jalan.
- Posisi/jalur sumber dipertahankan. Lebar jalan tanpa atribut sumber memakai lebar tampilan berdasarkan kelas jalan, bukan hasil pengukuran. Tidak menambah sambungan rute yang tidak tercatat.
- Preview: `renders/eretan-lowpoly-detail.png`. Native `.blend` juga memuat jalan serta terrain untuk pemeriksaan di Blender; GLB website hanya mengekspor dua mesh bangunan.

Lisensi data geografis tetap mengikuti `../public/data/eretan/LICENSE.md`; desain dan generator asli TERRA memakai lisensi kode proyek.

Generator ini benar-benar dijalankan menggunakan **Blender 5.3.0** (`D:\blender.exe`, build `02f0899d78e3`). Semua model dibuat dari geometri prosedural asli; gambar referensi pengguna menjadi acuan gaya, bukan tekstur yang ditempel pada model.

## Membuka dan menghasilkan ulang

Dari direktori `terra` pada PowerShell:

```powershell
npm run assets:prepare
& 'D:\blender.exe' --background --factory-startup --python-exit-code 1 --python scripts/blender/generate_terra.py
```

Untuk mengekspor ulang tanpa render, tambahkan `-- --skip-renders`. Di komputer lain, ganti path executable Blender. Script tidak menggunakan add-on MCP, layanan pembuat model, API key, atau download aset. Proses background menjaga scene Blender yang sedang dibuka pengguna tetap terpisah. File dengan nama output TERRA yang sama akan diperbarui saat generator dijalankan ulang.

`assets:prepare` menghasilkan `blender/scene-input.json` menggunakan engine TypeScript yang juga dipakai website. Render kawasan native menggunakan alternatif tanggul 2 m dengan muka air 0,75 m dan penurunan 0,10 m. Model web membangun terrain dan air langsung dari input aktif, sehingga tidak memakai mask statis GLB kawasan sebagai hasil perhitungan.

## Output nyata

| Berkas | Isi |
| --- | --- |
| `blender/terra_assets.blend` | Library native dengan satu collection per modul/variasi |
| `blender/terra_coastal_scene.blend` | Library, katalog, kawasan 40 bangunan, terrain, air, dan kamera |
| `renders/terra_asset_sheet.png` | Pratinjau 18 modul/variasi |
| `renders/terra_coastal_overview.png` | Render kawasan dan tanggul contoh |
| `renders/terra_clinic_closeup.png` | Close-up puskesmas dalam kawasan |
| `renders/terra_infrastructure_closeup.png` | Close-up pintu air, pompa, dan kawasan pesisir |
| `../public/models/terra/*.glb` | 18 modul mandiri dan satu scene kawasan |
| `../public/models/terra/manifest.json` | Dimensi, jumlah mesh/segitiga, dan byte aktual per modul |
| `../public/models/terra/placement.json` | Seed, vegetasi, jalan, infrastruktur, dan pemetaan 40 ID bangunan |

18 modul berjumlah **13.924 segitiga** dan **1.166.660 byte** untuk seluruh GLB modular. GLB kawasan berukuran **1.692.156 byte** pada hasil generator versi ini. Lihat manifest untuk ukuran setiap modul; angka akan berubah bila parameter geometri diubah. Scene kawasan merupakan alternatif pratinjau dengan pembesaran elevasi visual ×3,5.

Kelompok aset: tiga rumah pesisir, rumah panggung, puskesmas, sekolah, tiga pohon tropis, mangrove, tanggul lurus dan sudut, pintu air, pompa, kolam retensi, jalan lurus dan persimpangan, serta jembatan. Pintu, jendela, kanopi, ramp, pagar, akar tunjang, dan pipa menggunakan geometri. Material Principled BSDF kompatibel glTF; tekstur eksternal tidak diperlukan.

## Koordinat dan identitas

Satuan asli adalah meter. Blender memakai Z-up; ekspor glTF memakai Y-up. Website mengubah `local x` menjadi `world x = x − 160`, `local y` menjadi `world z = y − 120`, dan elevasi meter menjadi `world y = elevasi`. Sejak revisi volume air, website memakai skala vertikal 1:1 pada terrain dan air serta menyesuaikan tinggi model ke `heightM` dataset. Ini menjaga submersi visual konsisten; tinggi bangunan tetap merupakan asumsi sintetis. Scene Blender hasil ekspor sebelumnya mempertahankan pembesaran vertikal ×3,5 untuk render pratinjau. Aset modular berorientasi depan ke world +Z setelah ekspor. Origin kelompok berada pada pusat alas.

Bangunan pada scene kawasan memiliki metadata `assetId` yang sesuai dengan `src/lib/dataset.ts`. Website menyalin GLB modul dan memasang ID yang sama pada root serta mesh anak agar raycast memilih data yang benar. Bagian `gate_panel`, `gate_wheel`, dan `retention_water` dipertahankan terpisah. Material dan geometri modul dipakai ulang pada renderer.

Renderer web menggabungkan mesh berulang menggunakan `InstancedMesh`; setiap instance tetap terhubung ke `assetId`, termasuk ketika layer disembunyikan atau terrain berubah. Footprint rumah diperlebar 28% untuk keterbacaan, sedangkan skala vertikal tetap berasal dari `heightM`. Framing kamera dihitung dari batas kawasan dan ruang di luar panel. Kolam retensi berada pada koordinat `(280, 220)` agar tidak menimpa sel NoData di kolom 29. Penempatan ini sudah diterapkan pada manifest, generator, scene native, dan GLB kawasan; render PNG katalog sebelumnya belum dibuat ulang karena bentuk modul tidak berubah.

Jalan, mangrove, pintu air, pompa, jembatan, dan kolam merupakan ilustrasi kawasan. Elemen tersebut tidak menambah kapasitas drainase atau mengubah hasil BFS. Hanya intervensi aktif yang digambar pada workspace atau Studio Mitigasi memengaruhi engine. Tanggul visual mengikuti input intervensi aktif, bukan tanggul statis dari GLB kawasan.

## Render dan pemeriksaan

Render memakai Cycles, 20 samples, denoising, pencahayaan siang, kamera ortografis, dan view transform Standard. Generator membuka ulang kedua `.blend` dan memeriksa scene serta material sebelum mencetak `REOPEN_OK`. Log eksekusi ada di `../assets-blender-build.log`.

Website memuat 18 GLB modular dengan GLTFLoader dan menampilkan loading/retry. Mode 2D memakai kamera tegak dari atas pada scene yang sama, dengan transisi kamera 650 ms; peta SVG sederhana menjadi fallback jika WebGL gagal. Gelombang memakai shader dan perubahan muka air memakai transisi 800 ms. Skala elevasi website adalah 1:1. Tanggul baru naik dari bawah tanah selama 1.400 ms; perubahan muka air tidak membangunnya ulang. Kaki tanggul ditanam mengikuti sisi terendah DEM dan air sisi basah dipotong pada penampang miring modul agar tidak meninggalkan celah selebar sel raster. Koreksi kontak hanya memengaruhi visual, bukan mask atau metrik engine. Tombol jeda dan preferensi `prefers-reduced-motion` menerapkan posisi akhir langsung. Suara dibuat melalui Web Audio setelah pengguna mengaktifkannya; tersedia tombol mute.

Pemeriksaan browser mencakup pemuatan semua GLB, perpindahan kamera/mode, perubahan air tanpa mengubah snapshot analisis, konfigurasi ponsel, dan graph audio yang benar-benar dijalankan. Uji graph audio tidak memastikan volume speaker atau pengaturan mute perangkat pengguna.
