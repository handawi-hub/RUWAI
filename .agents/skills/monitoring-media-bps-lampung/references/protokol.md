# Protokol penilaian

Rujukan: Pedoman Monitoring Media untuk Aktivitas Kehumasan Pemerintah (Komdigi, 2025). Yang ditandai * adalah tambahan di luar pedoman.

Isi satu baris per ID naskah di `kode.tsv`, dipisah tab:

`id, peran, sentimen, framing, selaras, tema, wilayah, narasumber, catatan`

Untuk peran Sepintas cukup isi `id` dan `peran`. Nilai yang sah untuk tema dan wilayah ada di `pengaturan.json`.

## Peran BPS*
Tentukan ini dulu, karena kata kunci BPS ikut muncul di banyak berita yang bukan tentang BPS.
- **Subjek**: BPS, pejabatnya, kegiatannya, atau programnya adalah pokok berita.
- **Rilis data**: pokok berita adalah angka yang dirilis BPS, walaupun pembicaranya pihak lain.
- **Sepintas**: BPS hanya menjadi sumber satu angka pendukung, tamu undangan, atau penerima penghargaan dalam satu baris. Uji cepat: bila kalimat BPS dihapus dan beritanya tetap utuh, itu Sepintas. Dikeluarkan dari hitungan dan dicatat di sheet Dikeluarkan.

## Sentimen
Yang dinilai adalah nada terhadap **BPS**, bukan baik-buruknya angka. "Inflasi naik" dan "NTP rekor" sama-sama Netral.
- **Positif**: mendukung, memuji, atau menyoroti keberhasilan BPS atau programnya.
- **Netral**: fakta tanpa dukungan atau kritik terhadap BPS.
- **Negatif**: mengkritik, menuduh, atau menyoroti kelemahan BPS, datanya, atau petugasnya. Kolom catatan wajib berisi alasannya. Kritik kepada pemda yang memakai angka BPS bukan sentimen negatif terhadap BPS.

## Framing
**Solusi/program**, **Masalah**, **Konflik**, **Human interest**, **Informatif*** (hanya memaparkan angka atau acara). Pilih satu yang paling dominan pada judul dan paragraf awal.

## Keselarasan pesan
Pesan utama ada di `pengaturan.json`. **Selaras** (utuh; untuk rilis data berarti angka dan sumbernya jelas), **Parsial**, **Tidak selaras**, **Tidak memuat***.

## Narasumber
Hanya pihak yang benar-benar dikutip (langsung atau tidak langsung) dengan nama atau jabatan. Pihak yang hanya hadir atau disebut tidak dihitung. "Pemprov menilai" tanpa nama juga tidak dihitung.
Kode, pisahkan dengan koma: `BPS`, `PEM` pejabat pemerintah termasuk BI/OJK, `POL` tokoh politik, `APH` TNI/Polri, `ORG` organisasi dan tokoh masyarakat, `AKD` akademisi, `USA` pelaku usaha, `WRG` warga dan petugas, `-` tidak ada.

## Tier media
Ada di `pengaturan.json` bagian `media`. **Tier 1** nasional termasuk kanal Lampung; **Tier 2** media Lampung berjaringan nasional atau koran/televisi daerah; **Tier 3** media daring lokal lain; **Kanal pemerintah** bukan media massa. Dasarnya jangkauan dan afiliasi, bukan data trafik.
