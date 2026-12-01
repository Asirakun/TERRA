# Dataset nyata Eretan

Snapshot aktif adalah kotak kajian EPSG:32749 berukuran 960 × 720 m, origin barat laut easting 176640, northing 9300660. Sumbu lokal x menuju timur; y menuju selatan. Ini bukan batas administrasi Desa Eretan Kulon/Wetan. ID `d7d97200-84e4-4d8b-9919-32c2400d1002`, versi `eretan-2026.11-v1`.

## Akuisisi dan transformasi

1. API OpenStreetMap `/api/0.6/map.json` pada bbox `108.075,-6.332,108.09,-6.318` menyediakan node, way, versi dan timestamp. Builder membentuk footprint tertutup, memilih titik representatif yang berada dalam kotak kajian, dan memproyeksikannya ke UTM 49S. Nama/kategori yang tidak tercatat tidak direka. ID aset diturunkan deterministik dari versi dataset dan ID way.
2. Garis pantai OSM menentukan mask laut pada pusat sel. Garis berorientasi timur ke barat menempatkan daratan di kiri/selatan. Poligon laut ditutup ke utara jauh di luar kotak. Orientasi dan keberadaan coastline diperiksa, bukan mengganti laut dengan baris demo.
3. Copernicus tile `Copernicus_DSM_COG_10_S07_00_E108_00_DEM` dibaca lewat HTTP Range dan geotiff.js. Window sumber `[270,1144,325,1196]` memuat sampel sekitar Eretan. Koordinat pusat grid UTM dikembalikan ke WGS84, lalu diambil sampel terdekat pada registrasi **PixelIsPoint**. Tidak ada upsampling menjadi DEM 10 m. Elevasi disimpan dalam milimeter untuk engine, dengan ketelitian sumber tetap sekitar 30 m.
4. Nilai hilang/outlier ditandai NoData; nol adalah elevasi valid. Sampel DEMNAS yang diperiksa semuanya di luar rentang elevasi valid, sehingga tidak digunakan. Pengambilan ulang sumber yang berbeda harus menghasilkan versi baru.
5. BMKG pelabuhan XJ021 disimpan sebagai snapshot prakiraan bertanggal dan direfresh dari endpoint resmi saat halaman Sumber Data dibuka. Datum belum diikat ke EGM2008 dan tidak digunakan untuk menetapkan muka air engine.
6. Titik kumpul dari endpoint rambu BPBD difilter ke Eretan. Hanya nama, alamat, koordinat serta waktu survei/pembaruan yang dipublikasikan. Metadata identitas pengunggah tidak disertakan. Kondisi dan kapasitas sekarang tidak diasumsikan dari catatan lama.

## Menjalankan pipeline

```bash
npm run data:fetch
npm run data:build
npm run dataset:validate
npm run cloud:seed
```

`data:fetch` memerlukan internet. Data mentah disimpan di `release/real-data/`, yang diabaikan Git; jangan memublikasikan respons mentah berisi identitas kontributor. `data:build` bekerja dari snapshot lokal tersebut. Source yang diambil ulang dapat berubah: builder sengaja menolak perubahan hash di bawah versi dataset yang sama. Untuk pembaruan, tetapkan ID/versi baru, pertahankan snapshot lama yang masih dirujuk revisi, buat migration baru, dan tambahkan dukungan versi tersebut pada registry verifikasi. Jangan menimpa migration yang telah diterapkan.

Hasil publik: `dataset.json`, `sources.json`, `bmkg-snapshot.json`, `assembly-points.json`; salinan dataset untuk bundling ada di `src/lib/data/eretan.ts`. `public/data/manifest.json` memuat hash kanonis dan hasil regresi. Unit test membandingkan kedua salinan dataset dan hash manifest. Atribusi terlihat pada peta dan laporan.

## Terrain dan lingkungan Blender

Metode `connected-static-v2` memulai pasut hanya dari sel laut pada batas model. Tanggul menghalangi traversal empat tetangga di laut maupun daratan hingga muka air melampaui puncaknya; ujung yang terbuka tetap menjadi jalur masuk. Kolam laut yang terisolasi mempertahankan asumsi awal 0 m pada datum skenario, atau muka air yang lebih rendah. Asumsi ini bukan pengukuran atau simulasi pengurasan/pompa. Versi metode, muka air per sel, hash input dan hash hasil membedakan perhitungan ini dari v1. Snapshot dataset dan SHA-256 datanya tidak diganti.

Animasi memakai urutan jalur hasil konektivitas dan memotong volume air dari sisi yang sudah basah ke sisi daratan. Bagian depan ditutup hingga tanah; air tidak ditumbuhkan serentak dari bawah rumah. Durasi 1,8 detik hanya presentasi visual. Mode jeda dan reduced motion langsung menampilkan hasil akhir. Hasil lama yang dibuka di workspace dihitung ulang dengan metode saat ini, tanpa memberi ulang label verifikasi cloud.

Permukaan laut dan genangan bertemu pada garis pantai sumber, termasuk bagian sel laut raster yang terpotong garis pantai halus. Mesh air dibagi 10 m agar interpolasi ketinggian serta pemotongan pantainya cocok dengan mesh tanah. Tepian rendah gundukan yang dikelilingi minimal tiga tetangga basah, serta sel pada pita penghalusan pantai yang terhubung ke tetangga basah, diinterpolasi pada mesh visual 5 m di dalam sel 30 m. Bagian tinggi dan cekungan yang terpisah oleh punggungan tetap tidak tertutup air. Sel tanggul, NoData dan sel yang belum dicapai animasi dikecualikan. Perapian tepi ini tidak menambah ketelitian data, mengubah mask analisis, metrik, atau checksum dataset.

Scene `assets/blender/terra_eretan_world.blend` memakai garis pantai OSM way/231992630 versi 30 dan DSM Copernicus. Tanah menggunakan vertex bersama dan normal halus, dengan spasi tampilan 10 m di area kajian dan konteks 60 m. Interpolasi, warna rumput/pasir, peralihan pantai dan dasar laut dangkal adalah desain visual, bukan pengukuran baru. Jalan disubdivisi pada kisi tampilan agar tetap menempel pada permukaan; koordinat garis sumber tidak dipindah.

230 pohon/kelapa, 81 tiang listrik, dan 49 rentang kabel merupakan ilustrasi tata lingkungan. Posisi dibuat secara deterministik, menghindari footprint rumah, badan jalan dan laut terpetakan. Seluruh penempatan mencantumkan `provenance: illustrative`. Objek tersebut tidak masuk inventaris bangunan/fasilitas atau perhitungan prioritas. Data inventaris vegetasi dan jaringan listrik terukur belum tersedia.

Sumber geospasial, geometri GLB, hash aset dan penempatan dapat diperiksa di `public/models/eretan-world/`. `npm run assets:world` membangun ulang native scene dan kit menggunakan snapshot yang disertakan. Native Blender memakai Z-up; ekspor web memakai Y-up. Skala elevasi 1:1 dan grid analisis tetap 30 m.

## Data yang belum tersedia

- DTM survei lokal dan validasi lapangan: elevasi aktif adalah DSM, termasuk vegetasi dan bangunan.
- Tinggi bangunan: seluruh footprint pada snapshot ini tidak memiliki tag tinggi. Nilai `heightM=null`; tinggi visual 3 m diberi status ilustrasi, tidak memengaruhi hitungan paparan titik.
- Batimetri: nilai dasar laut −2 m hanya visual; tidak disisipkan sebagai elevasi sumber untuk perhitungan genangan daratan.
- Hubungan datum pasut BMKG ke EGM2008, data penurunan tanah terukur, hujan/drainase, kecepatan aliran dan kalibrasi hidraulik.
- Populasi, warga rentan, kapasitas dan akses evakuasi. Enam sektor prioritas hanyalah pembagian kotak kajian.

Tiga titik bangunan bertumpang tindih dengan sel mask laut dari sumber dan tetap berstatus paparan tidak diketahui. Tidak ada pemaksaan status aman. Fasilitas hanya dihitung bila ada tag sumber; empat tag fasilitas tidak berarti inventaris fasilitas Eretan lengkap.

## Migrasi cloud dan kompatibilitas

Migration `20261130000000_eretan.sql` menambahkan region, dataset, sumber dan 1.527 aset tanpa menghapus dataset demo, akun atau skenario lama. RPC baru menerima ID dataset eksplisit, menolak datum yang tidak cocok, menyesuaikan batas koordinat dengan ukuran dataset, dan mencegah pergantian dataset pada riwayat skenario. RLS, email confirmation, idempotency dan revisi immutable tetap berlaku. Fungsi `verify-run` memilih snapshot berdasarkan ID revisi dan mencocokkan hash manifest sebelum menghitung.

Namespace IndexedDB mencakup ID dataset. Input demo lama tidak dapat diimpor ke Eretan. Hash model lama tetap kompatibel ketika input tidak memiliki field datum. Verifikasi cloud menunjukkan hasil engine konsisten, bukan bahwa elevasi dan keluaran genangan telah tervalidasi.

## Sumber primer

- [OpenStreetMap API](https://wiki.openstreetmap.org/wiki/API_v0.6) dan [atribusi/lisensi](https://www.openstreetmap.org/copyright).
- [Copernicus DEM public COG](https://copernicus-dem-30m.s3.amazonaws.com/readme.html) dan [katalog resmi](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM).
- [BMKG Maritim API](https://maritim.bmkg.go.id/apidoc).
- [BPBD Kabupaten Indramayu](https://simpb.indramayukab.go.id/).
