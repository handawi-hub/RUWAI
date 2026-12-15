// ============================================================
// 05_Report_Export.js — Laporan Eksekutif, Export Docs/PDF/Slides
// ============================================================

function getBpsLogoBlob_() {
  const rawProp = String(
    PropertiesService.getScriptProperties().getProperty('LOGO_BPS_FILE_ID') ||
    PropertiesService.getScriptProperties().getProperty('LOGO_BPS_URL') ||
    'https://raw.githubusercontent.com/handawi-hub/RUWAI/main/BPS.webp'
  ).trim();

  if (/^https?:\/\//i.test(rawProp)) {
    let directUrl = rawProp
      .replace(/^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)\/blob\/(.+)$/i, 'https://raw.githubusercontent.com/$1/$2/$3');

    if (/\.webp(\?.*)?$/i.test(directUrl)) {
      directUrl = 'https://wsrv.nl/?url=' + encodeURIComponent(directUrl) + '&output=png';
    }

    try {
      const res = UrlFetchApp.fetch(directUrl, { muteHttpExceptions: true });
      if (res.getResponseCode() === 200) {
        const blob = res.getBlob().setName('logo-bps.png');
        if (/image\/(png|jpeg|jpg|gif)/i.test(blob.getContentType())) {
          return blob;
        }
      }
    } catch (err) {
      Logger.log('⚠️ Gagal mengambil logo dari URL: ' + err.message);
    }
  } else if (rawProp) {
    try {
      const file = DriveApp.getFileById(rawProp);
      const blob = file.getBlob();
      if (/image\/(png|jpeg|jpg|gif)/i.test(blob.getContentType())) {
        return blob;
      }
    } catch (e) {
      Logger.log('⚠️ Gagal memuat logo dari Drive ID: ' + e.message);
    }
  }

  try {
    const fallbackUrl = 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/28/Lambang_Badan_Pusat_Statistik_%28BPS%29_Indonesia.svg/512px-Lambang_Badan_Pusat_Statistik_%28BPS%29_Indonesia.svg.png';
    const res = UrlFetchApp.fetch(fallbackUrl, { muteHttpExceptions: true });
    if (res.getResponseCode() === 200) return res.getBlob().setName('logo-bps.png');
  } catch (e) {}

  return null;
}

function formatTanggalIndo_(dateObj, denganJam) {
  const bulan = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const tgl = String(dateObj.getDate()).padStart(2, '0');
  const bln = bulan[dateObj.getMonth()];
  const thn = dateObj.getFullYear();
  if (!denganJam) return `${tgl} ${bln} ${thn}`;
  const jam = Utilities.formatDate(dateObj, CONFIG.TIMEZONE, 'HH:mm');
  return `${tgl} ${bln} ${thn}, ${jam} WIB`;
}

function normalisasiNamaMediaLaporan_(media) {
  return String(media || 'Media Online')
    .trim()
    .replace(/^www\./i, '')
    .replace(/\.(co\.id|or\.id|go\.id|ac\.id|com|net|org|id|co)$/i, '')
    .trim();
}

function hitungIndeksReputasi_(stats) {
  const total = Number(stats.total) || 0;
  if (total === 0) {
    return {
      skor: '0,0',
      skorNum: 0,
      kategori: 'Belum Ada Data',
      deskripsi: 'Belum terdapat liputan media pada periode yang dipilih.',
      formulaText: 'Belum ada data pemberitaan untuk dihitung pada periode ini.'
    };
  }

  const pos = Number(stats.Positif) || 0;
  const net = Number(stats.Netral) || 0;
  const neg = Number(stats.Negatif) || 0;

  const skorNum = ((pos * 10.0) + (net * 7.5) + (neg * 2.0)) / total;
  const skor = skorNum.toFixed(1).replace('.', ',');

  let kategori = 'Perlu Atensi';
  let deskripsi = 'Terdapat porsi pemberitaan kritis atau negatif yang memerlukan mitigasi komunikasi dan klarifikasi data oleh Humas.';

  if (skorNum >= 8.5) {
    kategori = 'Sangat Baik';
    deskripsi = 'Dominasi pemberitaan positif dan akurasi kutipan data statistik sangat kuat dengan risiko krisis minimal.';
  } else if (skorNum >= 7.0) {
    kategori = 'Kondusif';
    deskripsi = 'Pemberitaan media berjalan stabil dan didominasi kutipan data statistik yang netral serta faktual.';
  }

  const formulaText =
    `Sumber Data & Metodologi Penilaian:\n` +
    `1. Klasifikasi Sentimen: Setiap berita yang masuk ke sistem RUWAI diklasifikasikan otomatis berdasarkan nada dan konteks pemberitaan terhadap BPS Provinsi Lampung (Positif = apresiatif/akurat, Netral = informatif/kutipan data murni, Negatif = kritis/berisiko misinterpretasi).\n` +
    `2. Rumus Indeks Reputasi PR (Skala 0–10): [(Jumlah Positif × 10,0) + (Jumlah Netral × 7,5) + (Jumlah Negatif × 2,0)] ÷ Total Liputan. Berita netral berbobot 7,5 karena kutipan data statistik faktual tetap bernilai konstruktif bagi kredibilitas lembaga.\n` +
    `3. Hasil Periode Ini: [(${pos} × 10,0) + (${net} × 7,5) + (${neg} × 2,0)] ÷ ${total} = ${skor}/10 — Kategori ${kategori} (Acuan: 8,5–10,0 Sangat Baik | 7,0–8,4 Kondusif | < 7,0 Perlu Atensi).`;

  return { skor, skorNum, kategori, deskripsi, formulaText };
}

function resolveReportRange_(params) {
  const tz = CONFIG.TIMEZONE || 'Asia/Jakarta';
  const now = new Date();
  const preset = String(params.preset || 'siaga_rilis').toLowerCase();
  const bulanIndo = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  let start, end, labelPeriode;

  if (preset === 'hari_ini') {
    start = startOfDay(now);
    end = endOfDay(now);
    labelPeriode = 'Laporan Harian (' + formatTanggalIndo_(now, false) + ')';
  } else if (preset === '7_hari') {
    start = startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
    end = endOfDay(now);
    labelPeriode = 'Rekap 7 Hari Terakhir (' +
      Utilities.formatDate(start, tz, 'dd/MM/yyyy') + ' - ' +
      Utilities.formatDate(end, tz, 'dd/MM/yyyy') + ')';
  } else if (preset === 'bulan_ini') {
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    end = endOfDay(now);
    labelPeriode = `Rekap Bulan Berjalan (${bulanIndo[now.getMonth()]} ${now.getFullYear()})`;
  } else if (preset === 'bulan_lalu') {
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    end = endOfDay(new Date(now.getFullYear(), now.getMonth(), 0));
    labelPeriode = `Rekap Bulanan (${bulanIndo[start.getMonth()]} ${start.getFullYear()})`;
  } else if (preset === 'custom' && params.startDate && params.endDate) {
    start = startOfDay(new Date(params.startDate));
    end = endOfDay(new Date(params.endDate));
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new Error('Format tanggal kustom tidak valid (gunakan YYYY-MM-DD).');
    }
    labelPeriode = 'Periode ' +
      Utilities.formatDate(start, tz, 'dd/MM/yyyy') + ' s.d. ' +
      Utilities.formatDate(end, tz, 'dd/MM/yyyy');
  } else {
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    end = endOfDay(now);
    const tglKe = now.getDate();
    labelPeriode = `Masa Siaga Rilis (1 - ${tglKe} ${bulanIndo[now.getMonth()]} ${now.getFullYear()})`;
  }

  return { start, end, labelPeriode };
}

function ekstrakSentimen_(analisisText) {
  const m = String(analisisText || '').match(/SENTIMEN:\s*(Positif|Netral|Negatif)/i);
  if (!m) return 'Netral';
  const s = m[1].toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function ekstrakRingkasanSingkat_(analisisText) {
  const clean = String(analisisText || '')
    .replace(/^RELEVANSI:[^\n]*\n?/i, '')
    .trim();
  const m = clean.match(/RINGKASAN:\s*([\s\S]*?)(?=\nSENTIMEN:|$)/i);
  return m ? m[1].replace(/\s+/g, ' ').trim() : clean.substring(0, 220);
}

function rapikanNarasiLaporan_(teks) {
  return String(teks || '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b(menyediakan|memberikan|meningkatkan|memperkuat|mengoptimalkan|menyusun|menerbitkan)(infografis|rilis|data|informasi|publikasi|narasi)\b/gi, '$1 $2')
    .replace(/\bmeminimalisir\b/gi, 'meminimalkan')
    .replace(/\bmemaksimalisir\b/gi, 'memaksimalkan')
    .replace(/\boptimalisir\b/gi, 'optimalisasi')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function handleGenerateExecutiveReport_(data, user) {
  const ss = getTargetSpreadsheet_();
  const sheet = getTargetSheet(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) throw new Error('Database Monitoring masih kosong.');

  const { start, end, labelPeriode } = resolveReportRange_(data);
  const filterSentimen = String(data.sentimen || 'semua').trim().toLowerCase();
  const filterTopik = String(data.topik || '').trim().toLowerCase();
  const rawKanal = String(data.kanal || 'semua').trim().toUpperCase();
  const filterKanal = (rawKanal === 'PEMPROV_KEBIJAKAN' || rawKanal === 'PEMPROV') ? 'PEMPROV' : (rawKanal === 'BPS_INTERNAL' ? 'BPS_INTERNAL' : 'SEMUA');
  const formatOutput = String(data.format || 'pdf').trim().toLowerCase();

  const rows = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
  const terpilih = [];

  for (let i = 0; i < rows.length; i++) {
    const rawJudul = String(rows[i][1] || '').trim();
    if (!rawJudul) continue;
    if (!isBarisValidUntukMonitoring_(rows[i])) continue;

    const tglObj = parseDateCustom(rows[i][0]);
    if (tglObj < start || tglObj > end) continue;

    const rawMedia = String(rows[i][2] || '').trim();
    const link = String(rows[i][3] || '').trim();
    const analisis = String(rows[i][4] || '').trim();
    const sentimen = ekstrakSentimen_(analisis);

    if (filterSentimen !== 'semua' && sentimen.toLowerCase() !== filterSentimen) continue;
    if (filterTopik && !`${rawJudul} ${analisis}`.toLowerCase().includes(filterTopik)) continue;

    terpilih.push({
      tanggal: rows[i][0] instanceof Date
        ? Utilities.formatDate(rows[i][0], CONFIG.TIMEZONE, 'dd/MM/yyyy')
        : String(rows[i][0]).trim(),
      judul: bersihkanJudulGnews_(rawJudul, rawMedia),
      media: normalisasiNamaMediaLaporan_(rawMedia),
      link,
      sentimen,
      ringkasan: ekstrakRingkasanSingkat_(analisis)
    });
  }

  if (terpilih.length === 0) {
    throw new Error(`Tidak ditemukan berita pada ${labelPeriode} sesuai filter yang dipilih.`);
  }

  updateAgentStatus('auditor', 'WORKING',
    `Menyusun ${labelPeriode} (${terpilih.length} berita, format ${formatOutput.toUpperCase()})...`, '-');

  const stats = { total: terpilih.length, Positif: 0, Netral: 0, Negatif: 0, mediaCount: {} };
  terpilih.forEach(item => {
    stats[item.sentimen] = (stats[item.sentimen] || 0) + 1;
    const mKey = item.media || 'Media Online';
    stats.mediaCount[mKey] = (stats.mediaCount[mKey] || 0) + 1;
  });

  const indeksPR = hitungIndeksReputasi_(stats);

  const topMedia = Object.entries(stats.mediaCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7);

  const ringkasanInput = terpilih.slice(0, 35).map((b, idx) =>
    `${idx + 1}. [${b.tanggal} | ${b.media} | ${b.sentimen}] ${b.judul} — ${b.ringkasan}`
  ).join('\n');

  const promptLaporan =
    `Anda adalah Kepala Subbagian / Pranata Humas Ahli Madya dan Public Relations Strategist di Badan Pusat Statistik (BPS) Provinsi Lampung.\n` +
    `Susun Naskah Executive Brief Pemantauan Media (Media Monitoring) yang berwibawa, ringkas, substantif, dan layak baca bagi Kepala BPS Provinsi Lampung.\n\n` +
    `DATA PEMANTAUAN:\n` +
    `- Periode: ${labelPeriode}${filterTopik ? ' | Fokus Topik: ' + data.topik : ''}\n` +
    `- Volume Liputan: ${stats.total} pemberitaan (Positif: ${stats.Positif}, Netral: ${stats.Netral}, Negatif: ${stats.Negatif})\n` +
    `- Indeks Reputasi PR RUWAI: ${indeksPR.skor}/10 (Kategori: ${indeksPR.kategori})\n` +
    `- Media Paling Aktif: ${topMedia.map(m => `${m[0]} (${m[1]} berita)`).join(', ')}\n\n` +
    `DAFTAR BERITA TERPANTAU:\n${ringkasanInput}\n\n` +
    `ATURAN GAYA PENULISAN (WAJIB DIPATUHI):\n` +
    `1. Gunakan gaya bahasa eksekutif kehumasan instansi pemerintah yang elegan, lugas, berbasis fakta statistik, dan langsung ke substansi.\n` +
    `2. HINDARI kalimat klise buatan AI (seperti "Dalam era digital saat ini", "Secara keseluruhan dapat disimpulkan", "Penting untuk dicatat bahwa", atau pujian berlebihan).\n` +
    `3. DILARANG menggunakan tanda bintang (* atau **), tanda pagar (#), maupun format markdown lainnya.\n` +
    `4. Gunakan struktur persis 4 judul bagian berikut (huruf kapital persis seperti tertulis):\n\n` +
    `RINGKASAN EKSEKUTIF\n` +
    `[Tulis 2 paragraf utuh dan mengalir yang merangkum lanskap pemberitaan BPS Provinsi Lampung pada periode ini, capaian Indeks Reputasi PR ${indeksPR.skor}/10 (${indeksPR.kategori}), serta daya serap media terhadap rilis statistik resmi.]\n\n` +
    `SOROTAN ISU STRATEGIS\n` +
    `[Tulis 3 sampai 4 poin bernomor (1., 2., 3.) yang masing-masing menjelaskan satu isu/indikator utama secara ringkas dan konkret dalam 2-3 kalimat.]\n\n` +
    `EVALUASI SENTIMEN & INDEKS REPUTASI PR\n` +
    `[Tulis 2 paragraf analitis mengenai kualitas pembingkaian berita (framing) oleh media massa, makna strategis skor Indeks Reputasi ${indeksPR.skor}/10, serta identifikasi catatan kritis atau potensi misinterpretasi angka apabila ada.]\n\n` +
    `REKOMENDASI TINDAK LANJUT HUMAS\n` +
    `[Tulis 3 poin bernomor (1., 2., 3.) berupa langkah komunikasi publik yang operasional, terukur, dan relevan bagi Tim Humas BPS Provinsi Lampung.]`;

  const aiRes = geminiGenerate_(promptLaporan);
  const rawNarasi = aiRes.ok
    ? aiRes.text
    : `RINGKASAN EKSEKUTIF\n` +
      `Selama ${labelPeriode}, Tim Humas BPS Provinsi Lampung mencatat sebanyak ${stats.total} pemberitaan di berbagai media massa lokal maupun nasional. Capaian Indeks Reputasi PR berada pada angka ${indeksPR.skor}/10 dengan kategori ${indeksPR.kategori}, ditopang oleh ${stats.Positif} berita bersentimen positif, ${stats.Netral} berita netral-informatif, dan ${stats.Negatif} berita yang memerlukan pencermatan khusus.\n\n` +
      `Sebaran pemberitaan menunjukkan bahwa rilis data resmi dan kegiatan kelembagaan BPS Provinsi Lampung masih menjadi rujukan utama jurnalis dalam memotret dinamika ekonomi daerah.\n\n` +
      `EVALUASI SENTIMEN & INDEKS REPUTASI PR\n` +
      `Perolehan skor Indeks Reputasi PR sebesar ${indeksPR.skor}/10 mencerminkan kondisi pemberitaan yang ${indeksPR.kategori.toLowerCase()}. ${indeksPR.deskripsi}\n\n` +
      `REKOMENDASI TINDAK LANJUT HUMAS\n` +
      `1. Mempertahankan distribusi bahan siaran pers yang ringkas dan visual infografis siap muat kepada jejaring redaksi utama di Provinsi Lampung.\n` +
      `2. Melakukan pemantauan berkelanjutan terhadap pemberitaan bernada kritis untuk menyiapkan bahan penjelasan teknis berbasis data resmi.\n` +
      `3. Memperkuat koordinasi diseminasi informasi strategis lintas fungsi guna menjaga konsistensi narasi publik BPS Provinsi Lampung.`;

  const narasiEksekutif = rapikanNarasiLaporan_(rawNarasi);

  const folderId = PropertiesService.getScriptProperties().getProperty('FOLDER_ID_BRS');
  const folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();
  const stamp = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyyMMdd_HHmm');
  const kanalSuffix = filterKanal === 'PEMPROV' ? ' [Kanal Pemprov]' : (filterKanal === 'BPS_INTERNAL' ? ' [Kanal BPS]' : '');
  const baseTitle = `Laporan Eksekutif RUWAI${kanalSuffix} - ${labelPeriode} (${stamp})`;

  let result;
  if (formatOutput === 'slides') {
    result = buildExecutiveSlides_(folder, baseTitle, labelPeriode, stats, indeksPR, topMedia, narasiEksekutif, terpilih, user);
  } else if (formatOutput === 'docx') {
    result = buildExecutiveDocAndExport_(folder, baseTitle, labelPeriode, stats, indeksPR, topMedia, narasiEksekutif, terpilih, user, 'docx');
  } else {
    result = buildExecutiveDocAndExport_(folder, baseTitle, labelPeriode, stats, indeksPR, topMedia, narasiEksekutif, terpilih, user, 'pdf');
  }

  updateAgentStatus('auditor', 'DONE', `Laporan siap (${formatOutput.toUpperCase()} • Skor PR ${indeksPR.skor}/10): ${labelPeriode}`, result.fileUrl);

  return {
    status: 'success',
    format: formatOutput,
    periode: labelPeriode,
    totalBerita: stats.total,
    stats: { positif: stats.Positif, netral: stats.Netral, negatif: stats.Negatif },
    indeksReputasi: indeksPR,
    fileTitle: result.fileTitle,
    fileUrl: result.fileUrl,
    editableUrl: result.editableUrl || result.fileUrl
  };
}

function buildExecutiveDocAndExport_(folder, baseTitle, labelPeriode, stats, indeksPR, topMedia, narasi, items, user, targetExt) {
  const doc = DocumentApp.create(baseTitle);
  const body = doc.getBody();
  body.setMarginTop(42).setMarginBottom(46).setMarginLeft(54).setMarginRight(54);

  const waktuCetak = formatTanggalIndo_(new Date(), true);
  const logoBlob = getBpsLogoBlob_();

  const kopTable = body.appendTable([['', '']]);
  kopTable.setBorderWidth(0);

  const cellLogo = kopTable.getCell(0, 0);
  const cellText = kopTable.getCell(0, 1);
  cellLogo.setWidth(78);
  cellText.setWidth(409);
  cellLogo.setVerticalAlignment(DocumentApp.VerticalAlignment.CENTER);
  cellText.setVerticalAlignment(DocumentApp.VerticalAlignment.CENTER);
  cellLogo.setPaddingTop(4).setPaddingBottom(8).setPaddingLeft(0).setPaddingRight(10);
  cellText.setPaddingTop(4).setPaddingBottom(8).setPaddingLeft(2).setPaddingRight(0);

  if (logoBlob) {
    try {
      const pLogo = cellLogo.getChild(0).asParagraph();
      pLogo.setAlignment(DocumentApp.HorizontalAlignment.LEFT);
      const inlineImg = pLogo.appendInlineImage(logoBlob);
      const origW = inlineImg.getWidth();
      const origH = inlineImg.getHeight();
      const targetH = 52;
      const targetW = origH > 0 ? Math.round((origW / origH) * targetH) : 65;
      inlineImg.setHeight(targetH).setWidth(targetW);
    } catch (imgErr) {
      Logger.log('⚠️ Gagal menyisipkan gambar logo ke Docs: ' + imgErr.message);
    }
  }

  const pKop1 = cellText.getChild(0).asParagraph();
  pKop1.setAlignment(DocumentApp.HorizontalAlignment.LEFT);
  pKop1.setLineSpacing(1.15);
  pKop1.setSpacingBefore(0).setSpacingAfter(2);
  pKop1.editAsText()
    .setText('BADAN PUSAT STATISTIK PROVINSI LAMPUNG')
    .setFontFamily('Arial')
    .setFontSize(15)
    .setBold(true)
    .setItalic(true)
    .setForegroundColor('#0F172A');

  const pKop2 = cellText.appendParagraph('RUWAI DASHBOARD HUMAS TERPADU • MERAWAT FAKTA, MENGAWAL MAKNA');
  pKop2.setAlignment(DocumentApp.HorizontalAlignment.LEFT);
  pKop2.setLineSpacing(1.15);
  pKop2.setSpacingBefore(0).setSpacingAfter(2);
  pKop2.editAsText()
    .setFontFamily('Arial')
    .setFontSize(9.5)
    .setBold(true)
    .setForegroundColor('#2D95CA');

  const pKop3 = cellText.appendParagraph('Jl. Basuki Rahmat No. 54, Telukbetung, Bandar Lampung');
  pKop3.setAlignment(DocumentApp.HorizontalAlignment.LEFT);
  pKop3.setLineSpacing(1.15);
  pKop3.setSpacingBefore(0).setSpacingAfter(0);
  pKop3.editAsText()
    .setFontFamily('Arial')
    .setFontSize(8.5)
    .setBold(false)
    .setForegroundColor('#64748B');

  const accentBar = body.appendTable([['', '', '']]);
  accentBar.setBorderWidth(0);
  const accentColors = ['#2D95CA', '#75B547', '#E28939'];
  const accentWidths = [163, 162, 162];
  for (let i = 0; i < 3; i++) {
    const c = accentBar.getCell(0, i);
    c.setWidth(accentWidths[i]);
    c.setBackgroundColor(accentColors[i]);
    c.setPaddingTop(1).setPaddingBottom(1).setPaddingLeft(0).setPaddingRight(0);
    c.getChild(0).asParagraph().editAsText().setFontSize(2);
  }

  const pTitle = body.appendParagraph('LAPORAN EKSEKUTIF PEMANTAUAN MEDIA MASSA');
  pTitle.setSpacingBefore(14).setSpacingAfter(6);
  pTitle.editAsText().setFontFamily('Arial').setFontSize(13.5).setBold(true).setForegroundColor('#0F172A');

  const metaTable = body.appendTable([
    ['Periode Pemantauan', ': ' + labelPeriode],
    ['Unit Penyusun', ': Tim Humas BPS Provinsi Lampung'],
    ['Waktu Penyusunan', ': ' + waktuCetak],
    ['Klasifikasi Dokumen', ': Laporan Internal']
  ]);
  metaTable.setBorderWidth(0);
  for (let r = 0; r < 4; r++) {
    const c0 = metaTable.getCell(r, 0);
    const c1 = metaTable.getCell(r, 1);
    c0.setWidth(125);
    c0.setPaddingTop(2).setPaddingBottom(2).setPaddingLeft(0).setPaddingRight(4);
    c1.setPaddingTop(2).setPaddingBottom(2).setPaddingLeft(2).setPaddingRight(0);
    c0.getChild(0).asParagraph().editAsText().setFontFamily('Arial').setFontSize(9.5).setBold(true).setForegroundColor('#475569');
    c1.getChild(0).asParagraph().editAsText().setFontFamily('Arial').setFontSize(9.5).setBold(r === 1).setForegroundColor('#0F172A');
  }

  const pKpiLabel = body.appendParagraph('IKHTISAR CAPAIAN & INDEKS REPUTASI PR');
  pKpiLabel.setSpacingBefore(14).setSpacingAfter(6);
  pKpiLabel.editAsText().setFontFamily('Arial').setFontSize(10.5).setBold(true).setForegroundColor('#2D95CA');

  const persenPos = Math.round((stats.Positif / stats.total) * 100);
  const persenNet = Math.round((stats.Netral / stats.total) * 100);
  const persenNeg = Math.round((stats.Negatif / stats.total) * 100);

  const kpiTable = body.appendTable([
    ['TOTAL LIPUTAN', 'SENTIMEN POSITIF', 'SENTIMEN NETRAL', 'SENTIMEN NEGATIF', 'INDEKS REPUTASI PR'],
    [
      `${stats.total} Berita`,
      `${stats.Positif} Berita (${persenPos}%)`,
      `${stats.Netral} Berita (${persenNet}%)`,
      `${stats.Negatif} Berita (${persenNeg}%)`,
      `${indeksPR.skor}/10 (${indeksPR.kategori})`
    ]
  ]);
  kpiTable.setBorderColor('#CBD5E1');
  const kpiWidths = [88, 96, 94, 94, 115];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 5; c++) {
      const cell = kpiTable.getCell(r, c);
      cell.setWidth(kpiWidths[c]);
      cell.setPaddingTop(6).setPaddingBottom(6).setPaddingLeft(6).setPaddingRight(6);
      cell.setBackgroundColor(r === 0 ? '#F8FAFC' : (c === 4 ? '#EFF6FF' : '#FFFFFF'));
      const pCell = cell.getChild(0).asParagraph();
      pCell.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
      pCell.editAsText()
        .setFontFamily('Arial')
        .setFontSize(r === 0 ? 8 : 9.5)
        .setBold(true)
        .setForegroundColor(
          r === 0 ? '#475569' :
          (c === 1 ? '#15803D' : (c === 3 ? '#B91C1C' : (c === 4 ? '#1D4ED8' : '#0F172A')))
        );
    }
  }

  const formulaBox = body.appendTable([['']]);
  formulaBox.setBorderColor('#DBEAFE');
  const fCell = formulaBox.getCell(0, 0);
  fCell.setWidth(487);
  fCell.setBackgroundColor('#F8FAFC');
  fCell.setPaddingTop(7).setPaddingBottom(7).setPaddingLeft(10).setPaddingRight(10);

  const formulaLines = indeksPR.formulaText.split('\n');
  formulaLines.forEach((fLine, idx) => {
    const pF = idx === 0 ? fCell.getChild(0).asParagraph() : fCell.appendParagraph('');
    pF.setAlignment(idx === 0 ? DocumentApp.HorizontalAlignment.LEFT : DocumentApp.HorizontalAlignment.JUSTIFY);
    pF.setLineSpacing(1.25);
    pF.setSpacingBefore(0).setSpacingAfter(idx === formulaLines.length - 1 ? 0 : 2);
    pF.editAsText()
      .setText(fLine)
      .setFontFamily('Arial')
      .setFontSize(7.8)
      .setBold(idx === 0)
      .setForegroundColor(idx === 0 ? '#1E3A8A' : '#334155');
  });

  narasi.split('\n').forEach(line => {
    const t = line.trim();
    if (!t) return;

    const isHeading = /^(RINGKASAN EKSEKUTIF|SOROTAN ISU STRATEGIS|EVALUASI SENTIMEN & INDEKS REPUTASI PR|EVALUASI SENTIMEN & MEDIA|REKOMENDASI TINDAK LANJUT HUMAS):?$/i.test(t);
    const isNumberedItem = /^\d+\.\s+/.test(t);
    const p = body.appendParagraph(t.replace(/:$/, ''));

    if (isHeading) {
      p.setAlignment(DocumentApp.HorizontalAlignment.LEFT);
      p.setSpacingBefore(14).setSpacingAfter(5);
      p.editAsText().setFontFamily('Arial').setFontSize(11).setBold(true).setForegroundColor('#E28939');
    } else if (isNumberedItem) {
      p.setAlignment(DocumentApp.HorizontalAlignment.JUSTIFY);
      p.setIndentStart(14).setIndentFirstLine(0);
      p.setLineSpacing(1.3).setSpacingAfter(6);
      p.editAsText().setFontFamily('Arial').setFontSize(10).setBold(false).setForegroundColor('#1E293B');
    } else {
      p.setAlignment(DocumentApp.HorizontalAlignment.JUSTIFY);
      p.setLineSpacing(1.35).setSpacingAfter(8);
      p.editAsText().setFontFamily('Arial').setFontSize(10).setBold(false).setForegroundColor('#1E293B');
    }
  });

  const pMediaHead = body.appendParagraph('SEBARAN MEDIA MASSA TERAKTIF');
  pMediaHead.setSpacingBefore(14).setSpacingAfter(6);
  pMediaHead.editAsText().setFontFamily('Arial').setFontSize(11).setBold(true).setForegroundColor('#2D95CA');

  const mediaRows = [['Peringkat', 'Nama Media Massa', 'Volume Liputan', 'Kontribusi']];
  topMedia.forEach((m, i) => {
    const pct = ((m[1] / stats.total) * 100).toFixed(1) + '%';
    mediaRows.push([String(i + 1), m[0], `${m[1]} artikel`, pct]);
  });

  const mediaTable = body.appendTable(mediaRows);
  mediaTable.setBorderColor('#CBD5E1');
  const mediaWidths = [55, 250, 95, 87];
  for (let r = 0; r < mediaRows.length; r++) {
    for (let c = 0; c < 4; c++) {
      const cell = mediaTable.getCell(r, c);
      cell.setWidth(mediaWidths[c]);
      cell.setPaddingTop(4).setPaddingBottom(4).setPaddingLeft(6).setPaddingRight(6);
      if (r === 0) cell.setBackgroundColor('#F1F5F9');
      const p = cell.getChild(0).asParagraph();
      if (c === 0 || c === 2 || c === 3) p.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
      p.editAsText()
        .setFontFamily('Arial')
        .setFontSize(9)
        .setBold(r === 0 || c === 1)
        .setForegroundColor(r === 0 ? '#334155' : '#1E293B');
    }
  }

  const pLampiran = body.appendParagraph(`LAMPIRAN INDEKS PEMBERITAAN (${items.length} ARTIKEL)`);
  pLampiran.setSpacingBefore(16).setSpacingAfter(6);
  pLampiran.editAsText().setFontFamily('Arial').setFontSize(11).setBold(true).setForegroundColor('#2D95CA');

  const tableRows = [['No', 'Tanggal', 'Media', 'Judul Berita', 'Sentimen']];
  items.forEach((it, idx) => {
    tableRows.push([String(idx + 1), it.tanggal, it.media, it.judul, it.sentimen]);
  });

  const newsTable = body.appendTable(tableRows);
  newsTable.setBorderColor('#CBD5E1');
  const colWidths = [28, 66, 95, 240, 58];
  for (let r = 0; r < tableRows.length; r++) {
    for (let c = 0; c < 5; c++) {
      const cell = newsTable.getCell(r, c);
      cell.setWidth(colWidths[c]);
      cell.setPaddingTop(4).setPaddingBottom(4).setPaddingLeft(5).setPaddingRight(5);
      if (r === 0) cell.setBackgroundColor('#0F172A');
      else if (r % 2 === 0) cell.setBackgroundColor('#F8FAFC');
      const p = cell.getChild(0).asParagraph();
      if (c === 0 || c === 1 || c === 4) p.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
      p.editAsText()
        .setFontFamily('Arial')
        .setFontSize(8.5)
        .setBold(r === 0 || c === 4)
        .setForegroundColor(
          r === 0 ? '#FFFFFF' :
          (c === 4 ? (items[r - 1].sentimen === 'Positif' ? '#15803D' : (items[r - 1].sentimen === 'Negatif' ? '#B91C1C' : '#475569')) : '#1E293B')
        );
      if (r > 0 && c === 3 && items[r - 1].link) {
        p.setLinkUrl(items[r - 1].link);
      }
    }
  }

  const footerSection = doc.addFooter();
  const footerPara = footerSection.appendParagraph('Laporan ini disusun oleh Tim Humas BPS Provinsi Lampung • RUWAI Media Intelligence');
  footerPara.setAlignment(DocumentApp.HorizontalAlignment.RIGHT);
  footerPara.editAsText().setFontFamily('Arial').setFontSize(8).setForegroundColor('#94A3B8');

  doc.saveAndClose();
  const docId = doc.getId();
  const docFile = DriveApp.getFileById(docId);
  docFile.moveTo(folder);

  if (targetExt === 'docx') {
    const exportUrl = `https://docs.google.com/document/d/${docId}/export?format=docx`;
    const res = UrlFetchApp.fetch(exportUrl, {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }
    });
    const docxBlob = res.getBlob().setName(baseTitle + '.docx');
    const savedDocx = folder.createFile(docxBlob);
    return {
      fileTitle: baseTitle + '.docx',
      fileUrl: savedDocx.getUrl(),
      editableUrl: docFile.getUrl()
    };
  }

  const pdfBlob = docFile.getAs('application/pdf').setName(baseTitle + '.pdf');
  const savedPdf = folder.createFile(pdfBlob);
  return {
    fileTitle: baseTitle + '.pdf',
    fileUrl: savedPdf.getUrl(),
    editableUrl: docFile.getUrl()
  };
}

function buildExecutiveSlides_(folder, baseTitle, labelPeriode, stats, indeksPR, topMedia, narasi, items, user) {
  const deck = SlidesApp.create(baseTitle);
  const slides = deck.getSlides();
  const logoBlob = getBpsLogoBlob_();

  const s1 = slides[0];
  s1.getBackground().setSolidFill('#0F172A');

  if (logoBlob) {
    try {
      const slideImg = s1.insertImage(logoBlob);
      const origW = slideImg.getWidth();
      const origH = slideImg.getHeight();
      const targetH = 48;
      const targetW = origH > 0 ? Math.round((origW / origH) * targetH) : 60;
      slideImg.setHeight(targetH).setWidth(targetW).setLeft(42).setTop(32);
    } catch (err) {
      Logger.log('⚠️ Gagal menyisipkan logo di Slides: ' + err.message);
    }
  }

  const titleShape = s1.getShapes()[0];
  const subShape = s1.getShapes()[1];
  titleShape.getText().setText('LAPORAN EKSEKUTIF\nMEDIA MONITORING RUWAI');
  titleShape.getText().getTextStyle().setFontFamily('Arial').setFontSize(28).setBold(true).setForegroundColor('#FFFFFF');
  subShape.getText().setText(
    `BPS Provinsi Lampung • ${labelPeriode}\n` +
    `Indeks Reputasi PR: ${indeksPR.skor}/10 (${indeksPR.kategori})\n` +
    `Laporan ini disusun oleh Tim Humas BPS Provinsi Lampung`
  );
  subShape.getText().getTextStyle().setFontFamily('Arial').setFontSize(13).setForegroundColor('#E28939');

  const s2 = deck.appendSlide(SlidesApp.PredefinedLayout.TITLE_AND_BODY);
  s2.getShapes()[0].getText().setText('Ikhtisar Pemberitaan, Sentimen & Indeks Reputasi PR');
  s2.getShapes()[0].getText().getTextStyle().setFontSize(20).setBold(true).setForegroundColor('#2D95CA');
  const persenPos = Math.round((stats.Positif / stats.total) * 100);
  const body2 =
    `• Total Pemberitaan Terpantau: ${stats.total} Artikel\n` +
    `• Sentimen Positif: ${stats.Positif} Berita (${persenPos}%)\n` +
    `• Sentimen Netral: ${stats.Netral} Berita\n` +
    `• Sentimen Negatif: ${stats.Negatif} Berita\n` +
    `• Indeks Reputasi PR: ${indeksPR.skor} / 10 (${indeksPR.kategori})\n` +
    `  Rumus: [(${stats.Positif}×10,0) + (${stats.Netral}×7,5) + (${stats.Negatif}×2,0)] ÷ ${stats.total}\n\n` +
    `Media Teraktif Memberitakan BPS Provinsi Lampung:\n` +
    topMedia.map((m, i) => `  ${i + 1}. ${m[0]} (${m[1]} artikel)`).join('\n');
  s2.getShapes()[1].getText().setText(body2);
  s2.getShapes()[1].getText().getTextStyle().setFontSize(12.5).setForegroundColor('#1E293B');

  const s3 = deck.appendSlide(SlidesApp.PredefinedLayout.TITLE_AND_BODY);
  s3.getShapes()[0].getText().setText('Analisis Strategis & Rekomendasi Humas');
  s3.getShapes()[0].getText().getTextStyle().setFontSize(20).setBold(true).setForegroundColor('#E28939');
  s3.getShapes()[1].getText().setText(narasi.substring(0, 1450));
  s3.getShapes()[1].getText().getTextStyle().setFontSize(11).setForegroundColor('#1E293B');

  const s4 = deck.appendSlide(SlidesApp.PredefinedLayout.TITLE_AND_BODY);
  s4.getShapes()[0].getText().setText('Sorotan Pemberitaan Terbaru');
  s4.getShapes()[0].getText().getTextStyle().setFontSize(20).setBold(true).setForegroundColor('#75B547');
  const topNewsText = items.slice(0, 8).map((it, idx) =>
    `${idx + 1}. [${it.tanggal}] ${it.judul} (${it.media} • ${it.sentimen})`
  ).join('\n\n');
  s4.getShapes()[1].getText().setText(topNewsText);
  s4.getShapes()[1].getText().getTextStyle().setFontSize(11).setForegroundColor('#1E293B');

  deck.saveAndClose();
  const slideFile = DriveApp.getFileById(deck.getId());
  slideFile.moveTo(folder);

  return {
    fileTitle: baseTitle + ' (Google Slides)',
    fileUrl: slideFile.getUrl(),
    editableUrl: slideFile.getUrl()
  };
}

// ============================================================
// 13. FUNGSI PENGUJIAN MANUAL EDITOR APPS SCRIPT
// ============================================================

