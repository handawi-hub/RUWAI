// ============================================================
// 07_Issue_Radar.js — Deteksi Dini Krisis & Clustering Isu v7.2.0
// ============================================================

const ISSUE_CLUSTERS_SHEET_NAME = 'Issue_Clusters';
const ISSUE_CLUSTERS_HEADER = [
  'Cluster_ID',
  'Updated_At',
  'Topik_Isu',
  'Kategori',
  'Jumlah_Berita',
  'Sentimen_Negatif',
  'Skor_Krisis',
  'Level_Waspada',
  'Ringkasan_Narasi',
  'Talking_Points',
  'Daftar_Link'
];

const ISSUE_RADAR_CATEGORIES = [
  'Inflasi & Harga',
  'Kemiskinan & Kesejahteraan',
  'Ekonomi & PDRB',
  'Ketenagakerjaan',
  'Sensus & Survei',
  'Lainnya'
];

function ensureIssueClustersSheet_(ss) {
  return ensureSheet_(ss, ISSUE_CLUSTERS_SHEET_NAME, ISSUE_CLUSTERS_HEADER);
}

function tentukanLevelWaspada_(skor) {
  const s = Number(skor) || 0;
  if (s >= 70) return 'SIAGA_KRISIS';
  if (s >= 40) return 'WASPADA';
  return 'NORMAL';
}

function normalisasiKategoriIsu_(rawKategori) {
  const val = String(rawKategori || '').trim();
  const exact = ISSUE_RADAR_CATEGORIES.find(c => c.toLowerCase() === val.toLowerCase());
  if (exact) return exact;

  const low = val.toLowerCase();
  if (/inflasi|harga|komoditas|pangan|cabai|beras/.test(low)) return 'Inflasi & Harga';
  if (/miskin|kemiskinan|kesejahteraan|gini|bansos/.test(low)) return 'Kemiskinan & Kesejahteraan';
  if (/ekonomi|pdrb|ekspor|impor|ntp|neraca/.test(low)) return 'Ekonomi & PDRB';
  if (/kerja|tenaga|pengangguran|tpt|upah/.test(low)) return 'Ketenagakerjaan';
  if (/sensus|survei|se2026|susenas|sakernas|regsosek/.test(low)) return 'Sensus & Survei';
  return 'Lainnya';
}

function bersihkanTeksTanpaBintang_(text) {
  return String(text || '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/^#+\s*/gm, '')
    .trim();
}

function ambilBerita7HariTerakhir_(ss, maxArticles) {
  const sheet = getTargetSheet(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const rows = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
  const nowMs = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const cutoffMs = nowMs - sevenDaysMs;
  const hasil = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rawJudul = String(row[1] || '').trim();
    if (!rawJudul) continue;
    if (!isBarisValidUntukMonitoring_(row)) continue;

    const dateObj = parseDateCustom(row[0]);
    const timeMs = dateObj.getTime();
    if (!timeMs || timeMs < cutoffMs) continue;

    const media = String(row[2] || '').trim();
    const link = String(row[3] || '').trim();
    const analisis = String(row[4] || '').trim();
    const sentimen = ekstrakSentimen_(analisis);
    const ringkasan = ekstrakRingkasanSingkat_(analisis);

    hasil.push({
      timeMs: timeMs,
      tanggal: Utilities.formatDate(dateObj, CONFIG.TIMEZONE, 'dd/MM/yyyy'),
      judul: bersihkanJudulGnews_(rawJudul, media),
      media: normalisasiNamaMediaLaporan_(media),
      link: link,
      sentimen: sentimen,
      ringkasan: ringkasan
    });
  }

  hasil.sort((a, b) => b.timeMs - a.timeMs);
  return hasil.slice(0, maxArticles || 60);
}

function buildIssueRadarPrompt_(articles) {
  const daftarArtikel = articles.map((a, idx) => (
    `[${idx + 1}] Tanggal: ${a.tanggal} | Media: ${a.media} | Sentimen: ${a.sentimen}\n` +
    `Judul: ${a.judul}\n` +
    `Ringkasan: ${String(a.ringkasan || '-').substring(0, 220)}\n` +
    `URL: ${a.link}`
  )).join('\n\n');

  return (
    'Anda adalah Senior Public Relations & Crisis Strategist di BPS Provinsi Lampung.\n' +
    'Tugas Anda mengelompokkan daftar artikel berita lokal Lampung (7 hari terakhir) di bawah ini ke dalam klaster isu/narasi yang sama ' +
    '(misalnya: inflasi komoditas pangan, kemiskinan, pengangguran, pertumbuhan ekonomi/PDRB, Sensus Ekonomi 2026, atau miskonsepsi data BPS).\n\n' +
    'ATURAN KETAT:\n' +
    '1. Kembalikan HANYA JSON valid dengan struktur root: { "clusters": [ ... ] }.\n' +
    '2. Maksimal 8 klaster paling signifikan, diurutkan dari skor_krisis tertinggi ke terendah.\n' +
    '3. Kategori wajib salah satu dari: "Inflasi & Harga", "Kemiskinan & Kesejahteraan", "Ekonomi & PDRB", "Ketenagakerjaan", "Sensus & Survei", atau "Lainnya".\n' +
    '4. skor_krisis adalah bilangan bulat 1 sampai 100 dengan mempertimbangkan volume berita, proporsi sentimen negatif, serta potensi salah tafsir terhadap data/citra BPS Provinsi Lampung.\n' +
    '5. level_waspada wajib mengikuti skor_krisis: "SIAGA_KRISIS" jika >= 70, "WASPADA" jika 40-69, "NORMAL" jika < 40.\n' +
    '6. ringkasan_narasi berisi 2-3 kalimat objektif mengenai dinamika pemberitaan klaster tersebut.\n' +
    '7. talking_points wajib berisi tepat 3 poin klarifikasi resmi bergaya bahasa pimpinan BPS Provinsi Lampung (formal, berbasis data, empatik, dan TANPA tanda bintang Markdown * atau **).\n' +
    '8. daftar_link wajib berisi array URL artikel terkait yang diambil persis dari daftar artikel input.\n\n' +
    'FORMAT JSON:\n' +
    '{\n' +
    '  "clusters": [\n' +
    '    {\n' +
    '      "topik_isu": "Judul isu singkat dan tajam",\n' +
    '      "kategori": "Inflasi & Harga",\n' +
    '      "jumlah_berita": 4,\n' +
    '      "sentimen_negatif": 1,\n' +
    '      "skor_krisis": 65,\n' +
    '      "level_waspada": "WASPADA",\n' +
    '      "ringkasan_narasi": "2-3 kalimat objektif...",\n' +
    '      "talking_points": ["Poin 1", "Poin 2", "Poin 3"],\n' +
    '      "daftar_link": ["https://..."]\n' +
    '    }\n' +
    '  ]\n' +
    '}\n\n' +
    'DAFTAR ARTIKEL:\n' +
    daftarArtikel
  );
}

function callGeminiIssueRadarJson_(promptText) {
  const apiKey = PropertiesService.getScriptProperties().getProperty(CONFIG.API_KEY_PROPERTY);
  if (!apiKey) return { ok: false, data: null, error: 'GEMINI_API_KEY belum diatur.' };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${CONFIG.MODEL}:generateContent`;
  const payload = {
    contents: [{ parts: [{ text: promptText }] }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 8192,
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
        const parts = json.candidates?.[0]?.content?.parts || [];
        const rawText = parts.filter(p => p && p.text && !p.thought).map(p => p.text).join('').trim();
        if (!rawText) return { ok: false, data: null, error: 'Respons Gemini kosong.' };

        const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        try {
          return { ok: true, data: JSON.parse(cleaned), error: '' };
        } catch (parseErr) {
          if (typeof repairJsonString_ === 'function') {
            const repaired = repairJsonString_(cleaned);
            return { ok: true, data: JSON.parse(repaired), error: '' };
          }
          return { ok: false, data: null, error: 'Gagal parse JSON Gemini: ' + parseErr.message };
        }
      }

      const retryable = code === 503 || code === 429 ||
        bodyText.includes('UNAVAILABLE') || bodyText.includes('high demand');
      if (retryable && attempt < maxRetries) {
        Utilities.sleep(4000);
        continue;
      }
      return {
        ok: false,
        data: null,
        error: `HTTP ${code}: ${String(bodyText || '').replace(/\s+/g, ' ').trim().substring(0, 180)}`
      };
    } catch (err) {
      if (attempt < maxRetries) {
        Utilities.sleep(3000);
        continue;
      }
      return { ok: false, data: null, error: err.toString() };
    }
  }
  return { ok: false, data: null, error: 'Gagal menghubungi Gemini.' };
}

function normalisasiHasilKlaster_(rawClusters, articles, updatedAtStr) {
  const validUrls = new Set(articles.map(a => a.link).filter(Boolean));
  const list = Array.isArray(rawClusters) ? rawClusters : [];
  const nowStamp = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyyMMdd-HHmm');

  const normalized = list
    .filter(item => item && typeof item === 'object' && String(item.topik_isu || '').trim())
    .map((item, idx) => {
      const linksRaw = Array.isArray(item.daftar_link) ? item.daftar_link : [];
      const links = linksRaw
        .map(u => String(u || '').trim())
        .filter(u => u && (validUrls.size === 0 || validUrls.has(u) || /^https?:\/\//i.test(u)));
      const uniqueLinks = Array.from(new Set(links));

      const jumlahBerita = Math.max(1, Number(item.jumlah_berita) || uniqueLinks.length || 1);
      const sentimenNegatif = Math.min(jumlahBerita, Math.max(0, Number(item.sentimen_negatif) || 0));
      const skorKrisis = Math.min(100, Math.max(1, Math.round(Number(item.skor_krisis) || 20)));
      const levelWaspada = tentukanLevelWaspada_(skorKrisis);

      const rawTp = Array.isArray(item.talking_points) ? item.talking_points : [];
      const talkingPoints = rawTp
        .map(tp => bersihkanTeksTanpaBintang_(tp))
        .filter(Boolean)
        .slice(0, 3);
      while (talkingPoints.length < 3) {
        talkingPoints.push('BPS Provinsi Lampung senantiasa menyajikan data statistik resmi secara objektif, transparan, dan berbasis metodologi standar nasional.');
      }

      return {
        cluster_id: `CL-${nowStamp}-${idx + 1}`,
        updated_at: updatedAtStr,
        topik_isu: bersihkanTeksTanpaBintang_(item.topik_isu).substring(0, 160),
        kategori: normalisasiKategoriIsu_(item.kategori),
        jumlah_berita: jumlahBerita,
        sentimen_negatif: sentimenNegatif,
        skor_krisis: skorKrisis,
        level_waspada: levelWaspada,
        ringkasan_narasi: bersihkanTeksTanpaBintang_(item.ringkasan_narasi || '-'),
        talking_points: talkingPoints,
        daftar_link: uniqueLinks
      };
    });

  normalized.sort((a, b) => b.skor_krisis - a.skor_krisis);
  return normalized;
}

function simpanIssueClustersKeSheet_(ss, clusters) {
  const sheet = ensureIssueClustersSheet_(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    sheet.getRange(2, 1, lastRow - 1, ISSUE_CLUSTERS_HEADER.length).clearContent();
  }

  if (!clusters || clusters.length === 0) {
    SpreadsheetApp.flush();
    return;
  }

  const rows = clusters.map(c => [
    c.cluster_id,
    c.updated_at,
    c.topik_isu,
    c.kategori,
    c.jumlah_berita,
    c.sentimen_negatif,
    c.skor_krisis,
    c.level_waspada,
    c.ringkasan_narasi,
    JSON.stringify(c.talking_points || []),
    JSON.stringify(c.daftar_link || [])
  ]);

  sheet.getRange(2, 1, rows.length, ISSUE_CLUSTERS_HEADER.length).setValues(rows);
  SpreadsheetApp.flush();
}

function parseJsonArrayOrLines_(rawVal) {
  if (Array.isArray(rawVal)) return rawVal;
  const str = String(rawVal || '').trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parsed.map(x => String(x || '').trim()).filter(Boolean);
    } catch (_) {}
  }
  return str.split(/\r?\n/).map(s => s.replace(/^[-•\d.)\s]+/, '').trim()).filter(Boolean);
}

function getIssueClustersFromSheet_(ss, limit) {
  ss = ss || getTargetSpreadsheet_();
  const sheet = ss.getSheetByName(ISSUE_CLUSTERS_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, ISSUE_CLUSTERS_HEADER.length).getValues();
  const list = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r[0] && !r[2]) continue;
    const rawUpdated = r[1];
    const updatedAt = rawUpdated instanceof Date
      ? Utilities.formatDate(rawUpdated, CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm:ss') + ' WIB'
      : String(rawUpdated || '-').trim();
    const skor = Number(r[6]) || 0;

    list.push({
      cluster_id: String(r[0] || '').trim(),
      updated_at: updatedAt,
      topik_isu: String(r[2] || '').trim(),
      kategori: String(r[3] || 'Lainnya').trim(),
      jumlah_berita: Number(r[4]) || 0,
      sentimen_negatif: Number(r[5]) || 0,
      skor_krisis: skor,
      level_waspada: String(r[7] || tentukanLevelWaspada_(skor)).trim(),
      ringkasan_narasi: String(r[8] || '').trim(),
      talking_points: parseJsonArrayOrLines_(r[9]),
      daftar_link: parseJsonArrayOrLines_(r[10])
    });
  }

  list.sort((a, b) => b.skor_krisis - a.skor_krisis);
  return limit > 0 ? list.slice(0, limit) : list;
}

function kirimAlertKrisisTelegram_(clusters, sheetUrl) {
  const krisisList = (clusters || []).filter(c => Number(c.skor_krisis) >= 70 || c.level_waspada === 'SIAGA_KRISIS');
  if (krisisList.length === 0) {
    return { sent: false, count: 0, reason: 'Tidak ada klaster berstatus SIAGA_KRISIS.' };
  }

  const props = PropertiesService.getScriptProperties();
  const botToken = props.getProperty(CONFIG.TELEGRAM_TOKEN_PROPERTY);
  const rawChatIds = props.getProperty(CONFIG.TELEGRAM_CHAT_ID_PROPERTY);

  if (!botToken || !rawChatIds) {
    Logger.log('⚠️ TELEGRAM_BOT_TOKEN atau TELEGRAM_CHAT_ID belum diatur untuk Alert Krisis.');
    return { sent: false, count: 0, reason: 'Konfigurasi Telegram belum lengkap.' };
  }

  const header =
    `🚨 <b>PERINGATAN DINI KRISIS ISU — RUWAI BPS LAMPUNG</b>\n` +
    `Terdeteksi <b>${krisisList.length} klaster isu</b> berstatus <b>SIAGA KRISIS</b> (Skor ≥ 70):\n\n`;

  let footer = '';
  if (sheetUrl) {
    footer += `🔗 <a href="${escapeHtml_(sheetUrl)}">Buka Sheet Issue_Clusters</a> | `;
  }
  footer += `🏛️ <a href="https://handawi-hub.github.io/RUWAI/">Dashboard RUWAI</a>`;

  const blocks = krisisList.map((c, idx) => {
    const tpHtml = (c.talking_points || [])
      .slice(0, 3)
      .map((tp, i) => `  ${i + 1}. ${escapeHtml_(tp)}`)
      .join('\n');

    return (
      `<b>${idx + 1}. ${escapeHtml_(c.topik_isu)}</b>\n` +
      `🏷️ Kategori: ${escapeHtml_(c.kategori)} | 🔥 Skor Krisis: <b>${c.skor_krisis}/100</b>\n` +
      `📰 Volume: ${c.jumlah_berita} berita (${c.sentimen_negatif} sentimen negatif)\n` +
      `📝 <i>${escapeHtml_(c.ringkasan_narasi)}</i>\n` +
      `🎙️ <b>Talking Points Pimpinan:</b>\n${tpHtml}\n\n`
    );
  });

  const pesanList = [];
  let cur = header;
  blocks.forEach(b => {
    if ((cur + b).length > 3500) {
      pesanList.push(cur);
      cur = '🚨 <b>Lanjutan Alert Krisis Isu:</b>\n\n';
    }
    cur += b;
  });
  cur += footer;
  pesanList.push(cur);

  const chatIds = rawChatIds.split(',').map(id => id.trim()).filter(Boolean);
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  let sentCount = 0;

  chatIds.forEach(chatId => {
    pesanList.forEach(pesan => {
      try {
        const res = UrlFetchApp.fetch(url, {
          method: 'post',
          contentType: 'application/json',
          payload: JSON.stringify({
            chat_id: chatId,
            text: pesan,
            parse_mode: 'HTML',
            disable_web_page_preview: true
          }),
          muteHttpExceptions: true
        });
        const code = res.getResponseCode();
        if (code === 200) sentCount++;
        Logger.log(`🚨 Telegram Crisis Alert [${chatId}] HTTP ${code}: ${res.getContentText()}`);
      } catch (err) {
        Logger.log(`⚠️ Gagal kirim Alert Krisis Telegram ke ${chatId}: ` + err.message);
      }
      Utilities.sleep(400);
    });
  });

  return { sent: sentCount > 0, count: krisisList.length, sentCount: sentCount };
}

function analisisKlasterIsu(options) {
  const opts = (options && typeof options === 'object') ? options : {};
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    Logger.log('⏭️ Issue Radar dilewati: proses lain masih memegang ScriptLock.');
    throw new Error('Sistem sedang sibuk menjalankan proses lain. Coba beberapa saat lagi.');
  }

  const ss = getTargetSpreadsheet_();
  ensureAgentStateSheet_(ss);
  ensureIssueClustersSheet_(ss);

  try {
    updateAgentStatus('auditor', 'WORKING', 'Mengelompokkan klaster isu & mendeteksi potensi krisis (7 hari terakhir)...', ss.getUrl());

    const articles = ambilBerita7HariTerakhir_(ss, 60);
    const updatedAtStr = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm:ss') + ' WIB';

    if (articles.length === 0) {
      simpanIssueClustersKeSheet_(ss, []);
      updateAgentStatus('auditor', 'IDLE', 'Belum ada berita valid dalam 7 hari terakhir untuk klasterisasi.', ss.getUrl());
      return {
        status: 'ok',
        version: 'v7.2.0',
        updatedAt: updatedAtStr,
        articleCount: 0,
        clusters: [],
        telegramAlertSent: false
      };
    }

    const prompt = buildIssueRadarPrompt_(articles);
    const aiRes = callGeminiIssueRadarJson_(prompt);
    if (!aiRes.ok || !aiRes.data) {
      throw new Error(aiRes.error || 'Gagal mendapatkan hasil klasterisasi dari Gemini.');
    }

    const clusters = normalisasiHasilKlaster_(aiRes.data.clusters, articles, updatedAtStr);
    simpanIssueClustersKeSheet_(ss, clusters);

    let alertResult = { sent: false, count: 0 };
    if (!opts.skipTelegram) {
      alertResult = kirimAlertKrisisTelegram_(clusters, ss.getUrl());
    }

    const siagaCount = clusters.filter(c => c.level_waspada === 'SIAGA_KRISIS').length;
    const waspadaCount = clusters.filter(c => c.level_waspada === 'WASPADA').length;
    const statusMsg = `Radar Isu v7.2.0 selesai: ${clusters.length} klaster (${siagaCount} Siaga Krisis, ${waspadaCount} Waspada).`;
    updateAgentStatus('auditor', clusters.length > 0 ? 'DONE' : 'IDLE', statusMsg, ss.getUrl());

    return {
      status: 'ok',
      version: 'v7.2.0',
      updatedAt: updatedAtStr,
      articleCount: articles.length,
      clusters: clusters,
      telegramAlertSent: Boolean(alertResult && alertResult.sent),
      siagaCount: siagaCount
    };
  } catch (err) {
    updateAgentStatus('auditor', 'ERROR', 'Gagal analisis klaster isu: ' + err.message, '-');
    throw err;
  } finally {
    lock.releaseLock();
  }
}

function tesAnalisisKlasterIsu() {
  const hasil = analisisKlasterIsu({ silentIfNormal: false, skipTelegram: true });
  Logger.log(JSON.stringify(hasil, null, 2));
  return hasil;
}
