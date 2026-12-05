// ============================================================
// 04_Gemini_BRS.js — Gemini AI Analysis, Upload BRS & Agent Status
// ============================================================

function ANALISIS_BERITA(judul, isi) {
  if (!judul) return 'Masukkan judul berita';
  return panggilGemini(judul, isi || judul);
}

// ============================================================
// 4. ORKESTRATOR JADWAL, BACKFILL & PARALLEL BATCH CRAWLER
// ============================================================


function geminiGenerate_(promptText) {
  const apiKey = PropertiesService.getScriptProperties().getProperty(CONFIG.API_KEY_PROPERTY);
  if (!apiKey) return { ok: false, text: '', error: 'API Key belum diatur.' };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${CONFIG.MODEL}:generateContent`;
  const payload = {
    contents: [{ parts: [{ text: promptText }] }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 16384 }
  };

  try {
    const res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: {
        'x-goog-api-key': apiKey
      },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    const code = res.getResponseCode();
    if (code !== 200) return { ok: false, text: '', error: `HTTP ${code}` };

    const data = JSON.parse(res.getContentText());
    const parts = data.candidates?.[0]?.content?.parts || [];
    const text = parts.filter(p => p && p.text && !p.thought).map(p => p.text).join('').trim();
    return text ? { ok: true, text: text, error: '' } : { ok: false, text: '', error: 'Respons AI kosong' };
  } catch (err) {
    return { ok: false, text: '', error: err.toString() };
  }
}

function eksekusiFetchGemini(promptText) {
  const r = geminiGenerate_(promptText);
  return r.ok ? r.text : 'Error AI: ' + r.error;
}

function analisisGemini_(judul, isi, media) {
  const prompt = `Bertindaklah sebagai Public Relations Analyst profesional di BPS Provinsi Lampung. Analisis artikel berita berikut:
Judul Berita: "${judul}"
Media: "${media || '-'}"
Isi/Kutipan: "${String(isi || judul).substring(0, 1500)}"

Berikan hasil analisis dalam format persis seperti ini tanpa teks tambahan:
RINGKASAN: [3 poin ringkasan singkat]
SENTIMEN: [Positif / Netral / Negatif]
REKOMENDASI: [1 kalimat rekomendasi taktis humas]`;

  const r = geminiGenerate_(prompt);
  if (!r.ok) return r;

  const bersih = r.text.replace(/\*\*/g, '').trim();
  if (bersih.length < 40 || !/RINGKASAN:/i.test(bersih) || !/SENTIMEN:/i.test(bersih)) {
    return { ok: false, text: '', error: 'Format respons AI tidak sesuai' };
  }
  return { ok: true, text: bersih, error: '' };
}

function fallbackAnalisis_(judul) {
  return `RINGKASAN: [Template otomatis, AI tidak tersedia] Berita berjudul "${judul}" dari media terkait isu data dan pembangunan di Lampung.\nSENTIMEN: Netral\nREKOMENDASI: Pantau pemberitaan lanjutan dan pastikan rujukan data resmi BPS Provinsi Lampung tersampaikan dengan jelas.`;
}

function panggilGemini(judul, isi) {
  const r = analisisGemini_(judul, isi, '');
  return r.ok ? r.text : fallbackAnalisis_(judul);
}

// ============================================================
// 7. UTILITAS RSS, CANONICAL URL & TRIGGER
// ============================================================


function getLatestBrsFromSheet(ss) {
  const sheet = ss.getSheetByName('Latest_BRS');
  if (!sheet || sheet.getLastRow() < 2) return null;
  const row = sheet.getRange(2, 1, 1, 5).getValues()[0];
  if (!row[1]) return null;
  return { nomorSurat: row[0], judul: row[1], isiNaskah: row[2], docUrl: row[3], waktuSelesai: row[4] };
}

// ============================================================
// 9. DO POST — UPLOAD BRS, LAPORAN EKSEKUTIF, AUTH OTP & DIRECT LOGIN
// ============================================================


function handleUploadBrs_(data, user) {
  const allowedMime = [
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-powerpoint',
    'application/pdf'
  ];
  const nameLower = String(data.filename || '').toLowerCase();
  const hasExt = /\.(pptx|ppt|pdf)$/.test(nameLower);
  if (!hasExt || !allowedMime.includes(data.mimeType)) {
    throw new Error('Format tidak diizinkan. Hanya .pptx, .ppt, atau .pdf.');
  }

  const folderId = PropertiesService.getScriptProperties().getProperty('FOLDER_ID_BRS');
  if (!folderId) throw new Error('FOLDER_ID_BRS belum dikonfigurasi.');
  const folder = DriveApp.getFolderById(folderId);

  const bytes = Utilities.base64Decode(data.fileData);
  const blob = Utilities.newBlob(bytes, data.mimeType, data.filename);
  const uploaded = folder.createFile(blob);

  updateAgentStatus('drafter', 'WORKING',
    `Menganalisis paparan (${user.email}): ${data.filename}`, uploaded.getUrl());

  const isGabungan = /gabungan|triwulan|november|mei|tahunan/.test(nameLower);
  const benchDocId = isGabungan ? BRS_CONFIG.BENCHMARK_GABUNGAN_ID : BRS_CONFIG.BENCHMARK_RUTIN_ID;

  let benchmarkText = '';
  try {
    benchmarkText = DocumentApp.openById(benchDocId).getBody().getText();
  } catch (err) {
    Logger.log('Benchmark dilewati: ' + err.message);
  }

  const rawNarrative = callGeminiForPressRelease(data.fileData, data.mimeType, benchmarkText, isGabungan);
  const narrative = cleanBrsHeaderLines_(rawNarrative);
  const resultDoc = createFormattedBrsDoc(folder, narrative, data.filename);
  const preview = parseNarrativeForWallPreview(narrative, data.filename);
  const selesai = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm') + ' WIB';
  const nomor = 'B-' + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'ddMM') +
                '/18000/HM.240/' + new Date().getFullYear();

  simpanLatestBrsToSheet({
    nomorSurat: nomor,
    judul: preview.judul,
    isiNaskah: preview.isiNaskah,
    docUrl: resultDoc.docUrl,
    waktuSelesai: selesai
  });

  updateAgentStatus('drafter', 'DONE', 'Siaran pers siap ditinjau: ' + preview.judul, resultDoc.docUrl);

  return { status: 'success', fileTitle: resultDoc.docTitle, fileUrl: resultDoc.docUrl };
}

// ============================================================
// 10. GEMINI — MULTIMODAL BRS
// ============================================================

function callGeminiForPressRelease(fileBase64, mimeType, benchmarkText, isGabungan) {
  const apiKey = PropertiesService.getScriptProperties().getProperty(CONFIG.API_KEY_PROPERTY);
  if (!apiKey) throw new Error('GEMINI_API_KEY belum diatur.');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${CONFIG.MODEL}:generateContent`;
  const scope = isGabungan
    ? 'cakupan rilis strategis makro (PDRB, IPM, Ketenagakerjaan, KSA Padi & Jagung, Kemiskinan, dll)'
    : 'cakupan rilis rutin bulanan (Inflasi IHK, Ekspor-Impor, NTP, Pariwisata, Transportasi)';

  const systemPrompt =
    'Anda adalah Public Relations Strategist dan Penulis Kehumasan profesional di BPS Provinsi Lampung.\n' +
    'Tugas Anda membaca data materi paparan Berita Resmi Statistik (BRS) dengan ' + scope +
    ', lalu mengubahnya menjadi Naskah Siaran Pers (Press Release) lengkap, komprehensif, dan utuh dari awal hingga paragraf penutup tanpa terpotong.\n\n' +
    'ATURAN MUTLAK PENULISAN (SANGAT KETAT):\n' +
    '1. DILARANG KERAS MENULIS ULANG KOP SURAT ATAU HEADER DOKUMEN! ' +
    'Template resmi dokumen BRS Google Docs SUDAH MEMILIKI KOP SURAT RESMI LENGKAP (Logo BPS, Nama Instansi, tulisan SIARAN PERS, dan Nomor Surat otomatis). ' +
    'Oleh karena itu, DILARANG KERAS menuliskan kembali kata/frasa seperti "SIARAN PERS", "BPS PROVINSI LAMPUNG", "BADAN PUSAT STATISTIK PROVINSI LAMPUNG", maupun "Nomor : ..." di awal teks maupun di badan teks.\n' +
    '2. OUTPUT TEKS HARUS DIMULAI LANGSUNG DARI JUDUL BERITA pada baris paling pertama! ' +
    'Jangan menyertakan awalan seperti "Judul:", "Headline:", tanda pagar (#), atau format tanda bintang (**). Langsung tuliskan judul berita yang memikat, formal, dan mencerminkan tema data utama.\n' +
    '3. Baris kedua langsung merupakan Paragraf Pembuka (Lead Berita): Tempat, Tanggal rilis, dan temuan statistik paling krusial menggunakan prinsip Piramida Terbalik.\n' +
    '4. Bentuk Narasi Jurnalistik Mengalir. DILARANG menggunakan bullet points mentah di badan berita.\n' +
    '5. Presisi Angka & Konteks: masukkan seluruh indikator statistik dari materi paparan secara akurat dan natural.\n' +
    '6. Wajib menyertakan kutipan langsung (direct quote) dari Kepala BPS Provinsi Lampung, Bapak Ahmadriswan Nasution.\n' +
    '7. JANGAN GUNAKAN TANDA BINTANG MARKDOWN (* atau **).\n' +
    '8. Pastikan naskah LENGKAP SAMPAI SELESAI, jangan memotong kalimat di tengah.\n\n' +
    '--- DOKUMEN CONTOH BENCHMARK GAYA PENULISAN ---\n' +
    (benchmarkText || 'Gunakan standar penulisan berita resmi BPS yang mengalir dan profesional.') +
    '\n-----------------------------------------------\n\n';

  const payload = {
    contents: [{
      parts: [
        { text: systemPrompt + 'Berikut berkas bahan paparan rilis mentah terbaru. Ekstrak seluruh angka, grafik, tabel, dan indikator secara utuh:' },
        { inlineData: { mimeType, data: fileBase64 } }
      ]
    }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 16384 }
  };

  const maxRetries = 4;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        headers: {
          'x-goog-api-key': apiKey
        },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });
      const code = res.getResponseCode();
      const text = res.getContentText();

      if (code === 200) {
        const json = JSON.parse(text);
        const out = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (out) return cleanBrsHeaderLines_(out);
      }

      const retryable = code === 503 || code === 429 ||
        text.includes('UNAVAILABLE') || text.includes('high demand');

      if (retryable && attempt < maxRetries) {
        updateAgentStatus('drafter', 'WORKING',
          `Server AI padat. Retry ke-${attempt} dalam 6 detik...`, '-');
        Utilities.sleep(6000);
        continue;
      }
      if (!retryable) throw new Error(`HTTP ${code}: ${text}`);
    } catch (err) {
      const msg = err.toString();
      const soft = msg.includes('503') || msg.includes('429') ||
        msg.includes('UNAVAILABLE') || msg.includes('high demand');
      if (soft && attempt < maxRetries) {
        Utilities.sleep(6000);
        continue;
      }
      throw attempt >= maxRetries
        ? new Error('⚠️ Server AI Gemini padat. Coba lagi beberapa saat.')
        : err;
    }
  }
  throw new Error('⚠️ Gagal terhubung ke Gemini setelah beberapa percobaan.');
}

// ============================================================
// 11. DOKUMEN BRS & STATUS AGEN
// ============================================================

function cleanBrsHeaderLines_(rawText) {
  if (!rawText) return '';
  const lines = rawText.split('\n');
  const cleanedLines = [];
  let pastHeader = false;

  const isHeaderLine = function(line) {
    const s = line.replace(/^[#*_\s>"-]+|[#*_\s<"-]+$/g, '').trim();
    if (!s) return false;

    if (/^(?:siaran\s+pers|press\s+release)(?:\s*[-–:]\s*(?:bps|badan\s+pusat\s+statistik).*)?$/i.test(s)) return true;
    if (/^(?:bps|badan\s+pusat\s+statistik)(?:\s+provinsi\s+lampung)?\s*(?:[-–:]\s*siaran\s+pers)?$/i.test(s)) return true;
    if (/^(?:nomor|no|no\.)\s*[:.]\s*.+$/i.test(s)) return true;
    if (/^(?:tanggal|rilis|embargo|untuk\s+diterbitkan(?:\s+segera)?)\s*[:.].*$/i.test(s)) return true;

    return false;
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const stripped = rawLine.replace(/^[#*_\s>"-]+|[#*_\s<"-]+$/g, '').trim();

    if (!pastHeader) {
      if (!stripped) continue;
      if (isHeaderLine(rawLine)) {
        Logger.log('🧹 [cleanBrsHeaderLines] Menghapus header kop surat: ' + rawLine);
        continue;
      }
      pastHeader = true;
    }

    if (cleanedLines.length === 0) {
      const unPrefixed = rawLine.replace(/^([#*_\s>"-]*)(?:judul|headline)\s*:\s*/i, '$1');
      cleanedLines.push(unPrefixed);
    } else {
      cleanedLines.push(rawLine);
    }
  }

  return cleanedLines.join('\n').trim();
}

function createFormattedBrsDoc(folder, content, releaseName) {
  const template = DriveApp.getFileById(BRS_CONFIG.TEMPLATE_DOC_ID);
  const cleanName = releaseName.replace(/\.[^/.]+$/, '');
  const docTitle = 'Siaran Pers BRS - ' + cleanName;

  const copied = template.makeCopy(docTitle, folder);
  const doc = DocumentApp.openById(copied.getId());
  const body = doc.getBody();

  content = cleanBrsHeaderLines_(content);

  let targetParagraph = null;
  const paragraphs = body.getParagraphs();
  for (let i = 0; i < paragraphs.length; i++) {
    if (paragraphs[i].getText().indexOf('{{KONTEN_UTAMA}}') !== -1) {
      targetParagraph = paragraphs[i];
      break;
    }
  }

  if (targetParagraph) {
    let insertIdx = body.getChildIndex(targetParagraph);
    targetParagraph.removeFromParent();

    const lines = content.split('\n');
    let isFirstLine = true;

    for (let k = 0; k < lines.length; k++) {
      const line = lines[k].trim();
      const cleanLine = line
        .replace(/\(\*([^*]+)\*\)/g, '($1)')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/[*_]/g, '')
        .trim();

      if (cleanLine.length === 0) continue;

      let newElement;
      if (isFirstLine) {
        newElement = body.insertParagraph(insertIdx, cleanLine.replace(/#/g, '').trim());
        const titleStyle = newElement.asParagraph().editAsText();
        titleStyle.setFontFamily('Arial').setFontSize(14).setBold(true);
        newElement.asParagraph().setSpacingBefore(6).setSpacingAfter(10);
        isFirstLine = false;
      } else if (line.startsWith('#')) {
        newElement = body.insertParagraph(insertIdx, cleanLine.replace(/#/g, '').trim());
        const textStyle = newElement.asParagraph().editAsText();
        textStyle.setFontFamily('Arial').setFontSize(14).setBold(true);
        newElement.asParagraph().setSpacingBefore(12).setSpacingAfter(4);
      } else {
        newElement = body.insertParagraph(insertIdx, cleanLine);
        const bodyStyle = newElement.asParagraph().editAsText();
        bodyStyle.setFontFamily('Arial').setFontSize(11).setBold(false);
        newElement.asParagraph().setLineSpacing(1.15).setSpacingAfter(6);
      }
      insertIdx++;
    }
  } else {
    body.replaceText('{{KONTEN_UTAMA}}', content);
    body.appendParagraph('\n' + content);
  }

  doc.saveAndClose();
  return { docTitle: docTitle, docUrl: copied.getUrl() };
}

function parseNarrativeForWallPreview(rawNarrative, fallbackFileName) {
  const cleaned = cleanBrsHeaderLines_(rawNarrative);
  const lines = cleaned.split('\n')
    .map(l => l.replace(/\(\*([^*]+)\*\)/g, '($1)').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1').replace(/^[#]+\s*/, '').replace(/[*_]/g, '').trim())
    .filter(l => l.length > 0);

  if (lines.length === 0) {
    return { judul: 'Siaran Pers BRS - ' + fallbackFileName.replace(/\.[^/.]+$/, ''), isiNaskah: '' };
  }
  return { judul: lines[0], isiNaskah: lines.slice(1).join('\n\n') };
}

function simpanLatestBrsToSheet(payload) {
  try {
    const ss = getTargetSpreadsheet_();
    if (!ss) return;
    const sheet = ensureSheet_(ss, 'Latest_BRS', ['Nomor_Surat', 'Judul', 'Isi_Naskah', 'Doc_URL', 'Waktu_Selesai']);

    sheet.getRange(2, 1, 1, 5).setValues([[
      payload.nomorSurat || 'DRAFT-BPS-1800',
      payload.judul || 'Siaran Pers Resmi BPS Provinsi Lampung',
      payload.isiNaskah || '',
      payload.docUrl || '#',
      payload.waktuSelesai || ''
    ]]);
    SpreadsheetApp.flush();
  } catch (e) {
    Logger.log('Gagal menyimpan ke Latest_BRS: ' + e.message);
  }
}

function updateAgentStatus(agentId, status, pesan, outputUrl) {
  try {
    const ss = getTargetSpreadsheet_();
    if (!ss) return;
    const sheet = ensureAgentStateSheet_(ss);

    const data = sheet.getDataRange().getValues();
    const waktu = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm:ss') + ' WIB';

    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]).trim().toLowerCase() === String(agentId).trim().toLowerCase()) {
        sheet.getRange(i + 1, 3, 1, 4).setValues([[status, pesan, waktu, outputUrl || '-']]);
        SpreadsheetApp.flush();
        break;
      }
    }
  } catch (err) {
    Logger.log('Info Agent_State dilewati: ' + err.message);
  }
}

