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

// ============================================================
// 12. MULTI-CHANNEL CONTENT PACK BRS v7.1.0
// ============================================================

/**
 * Menghasilkan Multi-Channel Content Pack BRS terstandar v7.1.0.
 * Mendukung input teks/ringkasan data, naskah, atau file paparan (base64),
 * dilengkapi metadata embargo, pembersihan artefak kop surat, dan fallback JSON aman.
 */
function generateContentPackBrs(payload, user) {
  const input = payload || {};
  const actor = (user && user.email) ? user.email : 'system';

  let title = String(input.title || input.judul || input.topic || input.topik || '').trim();
  let sourceText = String(
    input.dataSummary || input.ringkasanData || input.narrative ||
    input.isiNaskah || input.content || input.sourceText || input.materi || ''
  ).trim();
  const category = String(input.category || input.kategori || input.indikator || 'Berita Resmi Statistik').trim();
  const filename = String(input.filename || '').trim();
  const fileData = String(input.fileData || '').trim();
  const mimeType = String(input.mimeType || '').trim();
  const releaseDateRaw = input.releaseDate || input.tanggalRilis || '';

  if (!title && !sourceText && !fileData) {
    const latest = getLatestBrsFromSheet(getTargetSpreadsheet_());
    if (latest && (latest.judul || latest.isiNaskah)) {
      title = latest.judul || 'Berita Resmi Statistik BPS Provinsi Lampung';
      sourceText = latest.isiNaskah || '';
    } else {
      throw new Error('Materi, judul, atau berkas BRS wajib diisi untuk menyusun Content Pack.');
    }
  }

  const embargo = resolveEmbargoMetadata_(releaseDateRaw);
  const context = {
    title: title || (filename ? filename.replace(/\.[^/.]+$/, '') : 'Rilis Berita Resmi Statistik BPS Provinsi Lampung'),
    sourceText: sourceText,
    category: category,
    filename: filename
  };

  updateAgentStatus(
    'drafter',
    'WORKING',
    `Menyusun Content Pack BRS v7.1.0 (${actor}): ${context.title}`,
    '-'
  );

  const promptText = buildContentPackPrompt_(context, embargo);
  const aiResult = callGeminiContentPack_(promptText, fileData, mimeType);

  let parsed = null;
  let usedFallback = false;
  let fallbackReason = '';

  if (aiResult.ok && aiResult.text) {
    parsed = parseContentPackJson_(aiResult.text);
  }

  if (!parsed) {
    usedFallback = true;
    const rawSnippet = aiResult.text
      ? String(aiResult.text).replace(/\s+/g, ' ').trim().substring(0, 220)
      : '';
    if (aiResult.ok) {
      fallbackReason = `Respons JSON AI tidak valid${rawSnippet ? ' | Cuplikan: ' + rawSnippet : ''}`;
    } else {
      fallbackReason = `${aiResult.error || 'Gagal memanggil Gemini'}${rawSnippet ? ' | Cuplikan: ' + rawSnippet : ''}`;
    }
    Logger.log('⚠️ Content Pack fallback aktif: ' + fallbackReason);
    parsed = buildFallbackContentPack_(context, embargo);
  }

  const pack = normalizeContentPack_(parsed, context, embargo);
  const generatedAtWib = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm:ss') + ' WIB';
  const embargoBadge = embargo.isEmbargoed ? ` [EMBARGO s.d. ${embargo.releaseAtWib}]` : '';

  updateAgentStatus(
    'drafter',
    'DONE',
    `Content Pack BRS v7.1.0 siap${usedFallback ? ' (fallback: ' + fallbackReason.substring(0, 140) + ')' : ''}: ${pack.pressRelease.headline}${embargoBadge}`,
    '-'
  );

  return {
    status: 'success',
    version: '7.1.0',
    usedFallback: usedFallback,
    generatedAtWib: generatedAtWib,
    isEmbargoed: embargo.isEmbargoed,
    releaseAtWib: embargo.releaseAtWib,
    embargo: {
      isEmbargoed: embargo.isEmbargoed,
      releaseAtWib: embargo.releaseAtWib
    },
    pressRelease: pack.pressRelease,
    instagramCarousel: pack.instagramCarousel,
    reelsScript: pack.reelsScript,
    xThread: pack.xThread,
    infographicBrief: pack.infographicBrief,
    executiveBrief: pack.executiveBrief
  };
}

function resolveEmbargoMetadata_(releaseDateRaw) {
  if (!releaseDateRaw) {
    return { isEmbargoed: false, releaseAtWib: '' };
  }

  let parsedDate = null;
  if (releaseDateRaw instanceof Date) {
    parsedDate = isNaN(releaseDateRaw.getTime()) ? null : releaseDateRaw;
  } else {
    const raw = String(releaseDateRaw).trim();
    if (raw) {
      const dmyMatch = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
      if (dmyMatch) {
        const hh = dmyMatch[4] || '11';
        const mm = dmyMatch[5] || '00';
        const ss = dmyMatch[6] || '00';
        parsedDate = new Date(`${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}T${hh}:${mm}:${ss}+07:00`);
      } else {
        const ymdNoTz = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
        if (ymdNoTz) {
          const hh = ymdNoTz[4] || '11';
          const mm = ymdNoTz[5] || '00';
          const ss = ymdNoTz[6] || '00';
          parsedDate = new Date(`${ymdNoTz[1]}-${ymdNoTz[2]}-${ymdNoTz[3]}T${hh}:${mm}:${ss}+07:00`);
        } else {
          const direct = new Date(raw);
          parsedDate = isNaN(direct.getTime()) ? null : direct;
        }
      }
    }
  }

  if (!parsedDate || isNaN(parsedDate.getTime())) {
    return { isEmbargoed: false, releaseAtWib: '' };
  }

  return {
    isEmbargoed: parsedDate.getTime() > Date.now(),
    releaseAtWib: Utilities.formatDate(parsedDate, CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm') + ' WIB'
  };
}

function buildContentPackPrompt_(context, embargo) {
  const embargoInfo = embargo.releaseAtWib
    ? `Jadwal Rilis Resmi: ${embargo.releaseAtWib} (Status Embargo: ${embargo.isEmbargoed ? 'YA - EMBARGO AKTIF' : 'TIDAK / SUDAH RILIS'}).`
    : 'Jadwal Rilis Resmi: Segera / Tanpa Embargo.';

  return (
    'Anda adalah Public Relations Strategist dan Data Storyteller senior di Humas BPS Provinsi Lampung.\n' +
    'Susunlah Multi-Channel Content Pack Berita Resmi Statistik (BRS) versi 7.1.0.\n' +
    'OUTPUT WAJIB: Kembalikan HANYA 1 objek JSON murni yang valid sesuai skema v7.1.0 di bawah ini — TANPA blok markdown (```json atau ```), TANPA teks pembuka atau penutup, TANPA komentar, TANPA trailing comma, dan escape setiap newline di dalam nilai string sebagai \\n.\n\n' +
    'ATURAN KETAT KONTEN:\n' +
    '1. DILARANG menulis kop surat, header "SIARAN PERS", "BPS PROVINSI LAMPUNG", "BADAN PUSAT STATISTIK", "Nomor : ...", atau markup markdown (*, **, #) pada field teks.\n' +
    '2. Gaya penulisan pressRelease menggunakan data storytelling Humas BPS Provinsi Lampung (informatif, akurat, piramida terbalik, relevan bagi masyarakat dan pengambil kebijakan Lampung).\n' +
    '3. pressRelease.headQuote WAJIB berupa kutipan langsung resmi Kepala BPS Provinsi Lampung, Bapak Ahmadriswan Nasution, yang kontekstual terhadap angka/temuan rilis ini.\n' +
    '4. Seluruh angka harus konsisten dengan materi sumber; jangan mengarang indikator di luar konteks.\n\n' +
    `Kategori/Indikator: ${context.category}\n` +
    `Judul/Topik Rilis: ${context.title}\n` +
    `${embargoInfo}\n` +
    `Materi/Ringkasan Data:\n${(context.sourceText || 'Gunakan konteks judul rilis dan bahan paparan terlampir.').substring(0, 12000)}\n\n` +
    'STRUKTUR JSON WAJIB:\n' +
    '{\n' +
    '  "pressRelease": {\n' +
    '    "headline": "Judul berita utama tanpa kop/awalan",\n' +
    '    "lead": "Paragraf pembuka piramida terbalik (Bandar Lampung, ...)",\n' +
    '    "body": "Narasi lengkap 2-4 paragraf mengalir tanpa bullet mentah",\n' +
    '    "headQuote": "Kutipan resmi Kepala BPS Provinsi Lampung Ahmadriswan Nasution..."\n' +
    '  },\n' +
    '  "instagramCarousel": {\n' +
    '    "slides": [\n' +
    '      { "slideNo": 1, "headline": "...", "statHighlight": "...", "visualNote": "..." }\n' +
    '    ],\n' +
    '    "caption": "Caption IG engaging + ajakan cek lampung.bps.go.id",\n' +
    '    "hashtags": ["#BPSLampung", "#BeritaResmiStatistik", "#DataMencerdaskanBangsa"]\n' +
    '  },\n' +
    '  "reelsScript": {\n' +
    '    "hook3s": "Kalimat pembuka 3 detik pertama yang kuat",\n' +
    '    "voiceoverScript": "Naskah voiceover singkat padat 30-60 detik",\n' +
    '    "durationSec": 45,\n' +
    '    "visualCues": ["Cue visual 1", "Cue visual 2"]\n' +
    '  },\n' +
    '  "xThread": {\n' +
    '    "posts": ["1/ ...", "2/ ...", "3/ ..."]\n' +
    '  },\n' +
    '  "infographicBrief": {\n' +
    '    "title": "Judul infografis",\n' +
    '    "keyMetrics": [\n' +
    '      { "label": "Nama Indikator", "value": "Nilai", "delta": "Perubahan/Arah" }\n' +
    '    ],\n' +
    '    "layoutNotes": "Arahan hierarki visual, warna BPS, dan penekanan angka"\n' +
    '  },\n' +
    '  "executiveBrief": {\n' +
    '    "summaryBullets": ["Poin kunci 1", "Poin kunci 2", "Poin kunci 3"],\n' +
    '    "mediaAngle": "Sudut pandang utama untuk pitch ke media lokal Lampung"\n' +
    '  }\n' +
    '}'
  );
}

function callGeminiContentPack_(promptText, fileData, mimeType) {
  const apiKey = PropertiesService.getScriptProperties().getProperty(CONFIG.API_KEY_PROPERTY);
  if (!apiKey) return { ok: false, text: '', error: 'GEMINI_API_KEY belum diatur.' };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${CONFIG.MODEL}:generateContent`;
  const parts = [{ text: promptText }];
  if (fileData && mimeType) {
    parts.push({ inlineData: { mimeType: mimeType, data: fileData } });
  }

  const payload = {
    contents: [{ parts: parts }],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 16384,
      responseMimeType: 'application/json'
    }
  };

  const maxRetries = 3;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-goog-api-key': apiKey },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });
      const code = res.getResponseCode();
      const bodyText = res.getContentText();

      if (code === 200) {
        const json = JSON.parse(bodyText);
        const resParts = json.candidates?.[0]?.content?.parts || [];
        const text = resParts.filter(p => p && p.text && !p.thought).map(p => p.text).join('').trim();
        if (text) return { ok: true, text: text, error: '' };
        return { ok: false, text: '', error: 'Respons Gemini kosong.' };
      }

      const retryable = code === 503 || code === 429 ||
        bodyText.includes('UNAVAILABLE') || bodyText.includes('high demand');
      if (retryable && attempt < maxRetries) {
        Utilities.sleep(4000);
        continue;
      }
      return {
        ok: false,
        text: '',
        error: `HTTP ${code}: ${String(bodyText || '').replace(/\s+/g, ' ').trim().substring(0, 180)}`
      };
    } catch (err) {
      if (attempt < maxRetries) {
        Utilities.sleep(3000);
        continue;
      }
      return { ok: false, text: '', error: err.toString() };
    }
  }
  return { ok: false, text: '', error: 'Gagal menghubungi Gemini.' };
}

function repairJsonString_(jsonText) {
  const str = String(jsonText || '');
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
      } else if (ch === '\\') {
        out += ch;
        escaped = true;
      } else if (ch === '"') {
        out += ch;
        inString = false;
      } else if (ch === '\r') {
        if (str[i + 1] !== '\n') {
          out += '\\n';
        }
      } else if (ch === '\n') {
        out += '\\n';
      } else if (ch === '\t') {
        out += '\\t';
      } else if (ch.charCodeAt(0) < 0x20) {
        out += ' ';
      } else {
        out += ch;
      }
    } else {
      if (ch === '"') {
        inString = true;
        out += ch;
      } else if (ch === ',') {
        let j = i + 1;
        while (j < str.length && /\s/.test(str[j])) {
          j++;
        }
        if (j < str.length && (str[j] === '}' || str[j] === ']')) {
          continue;
        }
        out += ch;
      } else {
        out += ch;
      }
    }
  }
  return out;
}

function parseContentPackJson_(rawText) {
  if (!rawText) return null;
  let cleaned = String(rawText)
    .replace(/^\uFEFF/, '')
    .trim();

  const fencedMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fencedMatch && fencedMatch[1]) {
    cleaned = fencedMatch[1].trim();
  } else {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }

  const tryParse = (candidate) => {
    if (!candidate) return null;
    try {
      const parsed = JSON.parse(candidate);
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : null;
    } catch (e) {
      return null;
    }
  };

  const direct = tryParse(cleaned);
  if (direct) return direct;

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) return null;

  const candidate = cleaned.slice(firstBrace, lastBrace + 1);
  const extracted = tryParse(candidate);
  if (extracted) return extracted;

  const repaired = repairJsonString_(candidate);
  return tryParse(repaired);
}

function stripBrsArtifacts_(text, applyHeaderClean) {
  let out = String(text || '').trim();
  if (!out) return '';
  if (applyHeaderClean) {
    out = cleanBrsHeaderLines_(out);
  }
  return out
    .replace(/\(\*([^*]+)\*\)/g, '($1)')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

function normalizeContentPack_(parsed, context, embargo) {
  const fallback = buildFallbackContentPack_(context, embargo);
  const src = (parsed && typeof parsed === 'object') ? parsed : {};

  const prSrc = (src.pressRelease && typeof src.pressRelease === 'object') ? src.pressRelease : {};
  const pressRelease = {
    headline: stripBrsArtifacts_(prSrc.headline, true) || fallback.pressRelease.headline,
    lead: stripBrsArtifacts_(prSrc.lead, true) || fallback.pressRelease.lead,
    body: stripBrsArtifacts_(prSrc.body, true) || fallback.pressRelease.body,
    headQuote: stripBrsArtifacts_(prSrc.headQuote, false) || fallback.pressRelease.headQuote
  };
  if (!/ahmadriswan\s+nasution/i.test(pressRelease.headQuote)) {
    pressRelease.headQuote = `Kepala BPS Provinsi Lampung, Ahmadriswan Nasution, menyampaikan: "${pressRelease.headQuote}"`;
  }

  const igSrc = (src.instagramCarousel && typeof src.instagramCarousel === 'object') ? src.instagramCarousel : {};
  const rawSlides = Array.isArray(igSrc.slides) ? igSrc.slides : [];
  const slides = rawSlides
    .filter(s => s && typeof s === 'object')
    .map((s, idx) => ({
      slideNo: Number(s.slideNo) || (idx + 1),
      headline: stripBrsArtifacts_(s.headline, false) || `Poin Utama ${idx + 1}`,
      statHighlight: stripBrsArtifacts_(s.statHighlight, false) || '-',
      visualNote: stripBrsArtifacts_(s.visualNote, false) || 'Gunakan palet biru-oranye BPS dengan tipografi angka besar.'
    }));

  let hashtags = [];
  if (Array.isArray(igSrc.hashtags)) {
    hashtags = igSrc.hashtags.map(h => String(h || '').trim()).filter(Boolean);
  } else if (typeof igSrc.hashtags === 'string') {
    hashtags = igSrc.hashtags.split(/\s+/).map(h => h.trim()).filter(Boolean);
  }
  hashtags = hashtags.map(h => (h.startsWith('#') ? h : '#' + h));

  const instagramCarousel = {
    slides: slides.length > 0 ? slides : fallback.instagramCarousel.slides,
    caption: stripBrsArtifacts_(igSrc.caption, false) || fallback.instagramCarousel.caption,
    hashtags: hashtags.length > 0 ? hashtags : fallback.instagramCarousel.hashtags
  };

  const reelsSrc = (src.reelsScript && typeof src.reelsScript === 'object') ? src.reelsScript : {};
  const rawCues = Array.isArray(reelsSrc.visualCues)
    ? reelsSrc.visualCues
    : (typeof reelsSrc.visualCues === 'string' ? reelsSrc.visualCues.split('\n') : []);
  const visualCues = rawCues.map(c => stripBrsArtifacts_(c, false)).filter(Boolean);

  const reelsScript = {
    hook3s: stripBrsArtifacts_(reelsSrc.hook3s, false) || fallback.reelsScript.hook3s,
    voiceoverScript: stripBrsArtifacts_(reelsSrc.voiceoverScript, false) || fallback.reelsScript.voiceoverScript,
    durationSec: Number(reelsSrc.durationSec) > 0 ? Number(reelsSrc.durationSec) : fallback.reelsScript.durationSec,
    visualCues: visualCues.length > 0 ? visualCues : fallback.reelsScript.visualCues
  };

  const xSrc = (src.xThread && typeof src.xThread === 'object') ? src.xThread : {};
  const rawPosts = Array.isArray(xSrc.posts)
    ? xSrc.posts
    : (typeof xSrc.posts === 'string' ? xSrc.posts.split(/\n{2,}/) : []);
  const posts = rawPosts.map(p => stripBrsArtifacts_(p, false)).filter(Boolean);

  const xThread = {
    posts: posts.length > 0 ? posts : fallback.xThread.posts
  };

  const infoSrc = (src.infographicBrief && typeof src.infographicBrief === 'object') ? src.infographicBrief : {};
  const rawMetrics = Array.isArray(infoSrc.keyMetrics) ? infoSrc.keyMetrics : [];
  const keyMetrics = rawMetrics
    .filter(m => m && typeof m === 'object')
    .map(m => ({
      label: stripBrsArtifacts_(m.label, false) || 'Indikator Utama',
      value: stripBrsArtifacts_(m.value, false) || '-',
      delta: stripBrsArtifacts_(m.delta, false) || '-'
    }));

  const infographicBrief = {
    title: stripBrsArtifacts_(infoSrc.title, false) || fallback.infographicBrief.title,
    keyMetrics: keyMetrics.length > 0 ? keyMetrics : fallback.infographicBrief.keyMetrics,
    layoutNotes: stripBrsArtifacts_(infoSrc.layoutNotes, false) || fallback.infographicBrief.layoutNotes
  };

  const execSrc = (src.executiveBrief && typeof src.executiveBrief === 'object') ? src.executiveBrief : {};
  const rawBullets = Array.isArray(execSrc.summaryBullets)
    ? execSrc.summaryBullets
    : (typeof execSrc.summaryBullets === 'string' ? execSrc.summaryBullets.split('\n') : []);
  const summaryBullets = rawBullets.map(b => stripBrsArtifacts_(b, false).replace(/^[-•]\s*/, '')).filter(Boolean);

  const executiveBrief = {
    summaryBullets: summaryBullets.length > 0 ? summaryBullets : fallback.executiveBrief.summaryBullets,
    mediaAngle: stripBrsArtifacts_(execSrc.mediaAngle, false) || fallback.executiveBrief.mediaAngle
  };

  return {
    pressRelease,
    instagramCarousel,
    reelsScript,
    xThread,
    infographicBrief,
    executiveBrief
  };
}

function truncateAtWordOrSentence_(text, maxLen) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  const limit = Number(maxLen) > 0 ? Number(maxLen) : 200;
  if (!clean || clean.length <= limit) return clean;

  // Prioritaskan pemotongan pada akhir kalimat (. ! ?) jika cukup representatif
  const sentenceWindow = clean.slice(0, limit + 1);
  let lastSentenceEnd = -1;
  const sentenceRegex = /[.!?](?=\s|$)/g;
  let match;
  while ((match = sentenceRegex.exec(sentenceWindow)) !== null) {
    lastSentenceEnd = match.index;
  }
  if (lastSentenceEnd >= Math.floor(limit * 0.55)) {
    return clean.slice(0, lastSentenceEnd + 1).trim();
  }

  // Jika tidak ada akhir kalimat yang pas, potong pada batas kata + elipsis
  const wordBudget = Math.max(1, limit - 3);
  const wordWindow = clean.slice(0, wordBudget + 1);
  const lastSpace = wordWindow.lastIndexOf(' ');
  let cut = (lastSpace > Math.floor(wordBudget * 0.4))
    ? wordWindow.slice(0, lastSpace).trim()
    : clean.slice(0, wordBudget).trim();

  cut = cut.replace(/[,;:\-]+$/, '').trim();
  if (!cut) return clean.slice(0, wordBudget).trim();
  return /[.!?]$/.test(cut) ? cut : cut + '...';
}

function buildFallbackContentPack_(context, embargo) {
  const judul = stripBrsArtifacts_(context.title, true) || 'Rilis Berita Resmi Statistik BPS Provinsi Lampung';
  const ringkas = stripBrsArtifacts_(context.sourceText, true) ||
    `BPS Provinsi Lampung merilis perkembangan indikator ${context.category} sebagai rujukan perencanaan pembangunan daerah.`;
  const rilisLabel = embargo.releaseAtWib ? `pada ${embargo.releaseAtWib}` : 'secara resmi';
  const ringkasVoiceover = truncateAtWordOrSentence_(ringkas, 220);
  const ringkasThread = truncateAtWordOrSentence_(ringkas, 230);
  const ringkasBullet = truncateAtWordOrSentence_(ringkas, 180);

  return {
    pressRelease: {
      headline: judul,
      lead: `BANDAR LAMPUNG — Badan Pusat Statistik (BPS) Provinsi Lampung menyampaikan rilis ${judul} ${rilisLabel} sebagai gambaran kondisi statistik terkini di Provinsi Lampung.`,
      body: `${ringkas}\n\nData statistik resmi ini diharapkan menjadi referensi utama bagi pemerintah daerah, pelaku usaha, akademisi, dan masyarakat dalam mengambil keputusan berbasis data di Provinsi Lampung.`,
      headQuote: `Kepala BPS Provinsi Lampung, Ahmadriswan Nasution, menegaskan bahwa rilis "${judul}" mencerminkan dinamika ekonomi dan sosial Lampung yang perlu dicermati bersama sebagai landasan kebijakan pembangunan yang tepat sasaran.`
    },
    instagramCarousel: {
      slides: [
        {
          slideNo: 1,
          headline: judul,
          statHighlight: context.category,
          visualNote: 'Cover biru navy BPS dengan judul tebal dan aksen oranye.'
        },
        {
          slideNo: 2,
          headline: 'Sorotan Data Lampung',
          statHighlight: 'Rilis Resmi BPS',
          visualNote: 'Tampilkan ringkasan indikator utama dengan ikon grafik.'
        },
        {
          slideNo: 3,
          headline: 'Akses Data Lengkap',
          statHighlight: 'lampung.bps.go.id',
          visualNote: 'Call-to-action unduh Berita Resmi Statistik lengkap.'
        }
      ],
      caption: `${judul}. Simak ringkasan data resmi BPS Provinsi Lampung dan unduh naskah lengkapnya di lampung.bps.go.id.`,
      hashtags: ['#BPSLampung', '#BeritaResmiStatistik', '#DataMencerdaskanBangsa', '#Lampung']
    },
    reelsScript: {
      hook3s: `Sudah tahu perkembangan terbaru ${judul} di Provinsi Lampung?`,
      voiceoverScript: `BPS Provinsi Lampung merilis ${judul}. ${ringkasVoiceover} Cek data lengkapnya di laman resmi BPS Provinsi Lampung.`,
      durationSec: 45,
      visualCues: [
        '0-3s: Judul besar dan animasi angka sorotan utama',
        '3-30s: Grafik tren indikator Lampung dan kutipan Kepala BPS',
        '30-45s: Outro logo BPS Provinsi Lampung dan tautan lampung.bps.go.id'
      ]
    },
    xThread: {
      posts: [
        `1/ [BRS BPS Lampung] ${judul}. Berikut poin utama yang perlu Anda ketahui. 🧵`,
        `2/ ${ringkasThread}`,
        `3/ Unduh publikasi dan tabel lengkap Berita Resmi Statistik melalui lampung.bps.go.id.`
      ]
    },
    infographicBrief: {
      title: judul,
      keyMetrics: [
        { label: context.category, value: 'Data Resmi', delta: embargo.isEmbargoed ? 'Embargo' : 'Tersedia' }
      ],
      layoutNotes: 'Gunakan grid vertikal 4:5, warna korporat BPS (#003366 dan #F97316), serta sumber resmi BPS Provinsi Lampung di footer.'
    },
    executiveBrief: {
      summaryBullets: [
        `Topik rilis: ${judul}`,
        ringkasBullet,
        embargo.releaseAtWib ? `Jadwal rilis: ${embargo.releaseAtWib}` : 'Siap didiseminasikan ke media mitra Lampung'
      ],
      mediaAngle: `Dampak indikator ${context.category} terhadap daya beli, ekonomi daerah, dan kebijakan publik di Provinsi Lampung.`
    }
  };
}


