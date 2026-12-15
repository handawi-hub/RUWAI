/**
 * ============================================================
 * MODUL 07: ISSUE CLUSTERING & DETEKSI DINI KRISIS (v7.2.4)
 * Multi-Model Fallback (Anti-503) + JSON 4096 Tokens + Kanal Pemprov
 * ============================================================
 */

const ISSUE_HEADER = [
  'Cluster_ID', 'Updated_At', 'Kanal', 'Topik_Isu', 'Kategori',
  'Jumlah_Berita', 'Sentimen_Negatif', 'Skor_Krisis',
  'Level_Waspada', 'Ringkasan_Narasi', 'Talking_Points', 'Daftar_Link'
];

function deteksiKanalDariAnalisis_(analisis) {
  const s = String(analisis || '');
  return (s.indexOf('[KANAL: PEMPROV]') !== -1 || s.indexOf('[KANAL: PEMPROV_KEBIJAKAN]') !== -1)
    ? 'PEMPROV'
    : 'BPS_INTERNAL';
}

const RUWAI_CONSISTENT_MODELS = ['gemini-4-hydrogen', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];

function panggilGeminiKlasterJson_(prompt) {
  const apiKey = PropertiesService.getScriptProperties().getProperty(CONFIG.API_KEY_PROPERTY);
  if (!apiKey) return { ok: false, error: 'GEMINI_API_KEY belum diatur' };

  const models = Array.isArray(CONFIG.GEMINI_FALLBACK_MODELS) && CONFIG.GEMINI_FALLBACK_MODELS.length
    ? CONFIG.GEMINI_FALLBACK_MODELS
    : RUWAI_CONSISTENT_MODELS;

  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 4096,
      responseMimeType: 'application/json'
    }
  };

  let lastErr = 'Unknown error';
  for (let m = 0; m < models.length; m++) {
    const model = models[m];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    try {
      const resp = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });
      const code = resp.getResponseCode();
      const body = resp.getContentText();
      if (code === 200) {
        const json = JSON.parse(body);
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (text) {
          Logger.log(`✅ Sukses via: ${model}`);
          return { ok: true, text: text };
        }
        lastErr = 'Empty candidate text';
      } else {
        let detail = '';
        try { detail = JSON.parse(body)?.error?.message || ''; } catch (_) {}
        lastErr = `${model} -> HTTP ${code}${detail ? ' (' + detail.slice(0, 70) + ')' : ''}`;
        Logger.log(`⏭️ ${lastErr}`);
        Utilities.sleep(1500);
      }
    } catch (e) {
      lastErr = e.message;
      Utilities.sleep(1200);
    }
  }
  return { ok: false, error: lastErr };
}

function parseJsonArrayAman_(rawText) {
  const s = String(rawText || '').replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  const start = s.indexOf('[');
  if (start === -1) return [];
  const slice = s.slice(start);
  try {
    const direct = JSON.parse(slice);
    return Array.isArray(direct) ? direct : [];
  } catch (e) {
    let pos = slice.lastIndexOf('}');
    while (pos > 0) {
      const candidate = slice.slice(0, pos + 1) + ']';
      try {
        const recovered = JSON.parse(candidate);
        if (Array.isArray(recovered) && recovered.length > 0) {
          Logger.log(`🩹 JSON terpotong dipulihkan (${recovered.length} klaster utuh).`);
          return recovered;
        }
      } catch (_) {}
      pos = slice.lastIndexOf('}', pos - 1);
    }
    throw e;
  }
}

function jalankanAnalisisKlasterIsu(opsi) {
  const o = (opsi && typeof opsi === 'object') ? opsi : {};
  const kirimTelegram = o.kirimTelegram !== false;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    Logger.log('⏭️ Analisis klaster isu dilewati: proses lain berjalan.');
    return { status: 'busy', clusters: [] };
  }

  try {
    const ss = getTargetSpreadsheet_();
    const sheet = getTargetSheet(ss);
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return { status: 'empty', clusters: [] };

    const rows = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
    const batas7Hari = new Date(Date.now() - 7 * 86400000);

    const kumpulkanArtikel_ = (pakaiBatas7Hari) => {
      const bucket = { BPS_INTERNAL: [], PEMPROV: [] };
      for (let i = rows.length - 1; i >= 0; i--) {
        const judul = String(rows[i][1] || '').trim();
        if (!judul) continue;
        const tglObj = parseDateCustom(rows[i][0]);
        if (pakaiBatas7Hari && (!tglObj || isNaN(tglObj.getTime()) || tglObj < batas7Hari)) continue;

        const analisis = String(rows[i][4] || '').trim();
        const kanal = deteksiKanalDariAnalisis_(analisis);
        if (bucket[kanal].length >= 20) continue;

        bucket[kanal].push({
          tanggal: rows[i][0] instanceof Date
            ? Utilities.formatDate(rows[i][0], CONFIG.TIMEZONE, 'dd/MM/yyyy')
            : String(rows[i][0]).trim(),
          judul: judul,
          media: String(rows[i][2] || '').trim(),
          link: String(rows[i][3] || '').trim(),
          sentimen: ekstrakSentimen_(analisis),
          ringkasan: ekstrakRingkasanSingkat_(analisis).slice(0, 140)
        });
      }
      return bucket;
    };

    let perKanal = kumpulkanArtikel_(true);
    if (perKanal.BPS_INTERNAL.length + perKanal.PEMPROV.length === 0) {
      perKanal = kumpulkanArtikel_(false);
    }

    Logger.log(`📊 Artikel kandidat klaster (v7.2.4) -> BPS_INTERNAL: ${perKanal.BPS_INTERNAL.length}, PEMPROV: ${perKanal.PEMPROV.length}`);
    if (perKanal.BPS_INTERNAL.length + perKanal.PEMPROV.length === 0) {
      return { status: 'empty', clusters: [] };
    }

    updateAgentStatus('auditor', 'WORKING',
      `Memetakan klaster isu (BPS: ${perKanal.BPS_INTERNAL.length}, Pemprov: ${perKanal.PEMPROV.length})...`, ss.getUrl());

    const waktuStr = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm') + ' WIB';
    const allClusters = [];
    const sheetRows = [];

    ['BPS_INTERNAL', 'PEMPROV'].forEach((kanal, kIdx) => {
      const items = perKanal[kanal];
      if (items.length === 0) return;
      if (kIdx > 0) Utilities.sleep(1000);

      const isPemprov = kanal === 'PEMPROV';
      const daftarTeks = items.map((b, idx) =>
        `[${idx + 1}] (${b.tanggal} | ${b.media} | ${b.sentimen}) ${b.judul} — ${b.ringkasan}`
      ).join('\n');

      const peranPrompt = isPemprov
        ? 'Anda adalah Policy & Media Intelligence Analyst BPS Provinsi Lampung. Kelompokkan berita Kanal Pemprov berikut menjadi maksimal 4 klaster isu strategis daerah yang membutuhkan dukungan data statistik BPS (ekonomi/inflasi, kemiskinan/sosial, pertanian/NTP, atau statistik sektoral SDI).'
        : 'Anda adalah PR & Crisis Intelligence Analyst BPS Provinsi Lampung. Kelompokkan pemberitaan internal BPS Lampung berikut menjadi maksimal 4 klaster narasi utama dan evaluasi potensi mispersepsi/krisis reputasi statistik.';

      const prompt = peranPrompt + '\n' +
        'Kembalikan JSON array valid sesuai skema:\n' +
        '[{"topik_isu":"...","kategori":"...","indeks_berita":[1,2],"skor_krisis":25,"ringkasan_narasi":"maks 2 kalimat singkat","talking_points":["poin 1 singkat","poin 2 singkat","poin 3 singkat"]}]\n' +
        'Aturan: talking_points wajib 3 kalimat padat dan lugas tanpa karakter bintang (* atau #).\n\n' +
        'Daftar Berita:\n' + daftarTeks;

      const res = panggilGeminiKlasterJson_(prompt);
      if (!res.ok) {
        Logger.log('❌ Gemini gagal untuk [' + kanal + ']: ' + res.error);
        return;
      }

      let parsed = [];
      try {
        parsed = parseJsonArrayAman_(res.text);
      } catch (e) {
        Logger.log('⚠️ Gagal parse JSON klaster [' + kanal + ']: ' + e.message);
        return;
      }

      parsed.forEach((c, idx) => {
        const idxs = Array.isArray(c.indeks_berita) ? c.indeks_berita : [];
        const matched = idxs.map(n => items[Number(n) - 1]).filter(Boolean);
        const jmlBerita = matched.length || 1;
        const jmlNegatif = matched.filter(m => m.sentimen === 'Negatif').length;
        const skor = Math.max(1, Math.min(100, Number(c.skor_krisis) || 20));
        const level = skor >= 70 ? 'SIAGA_KRISIS' : (skor >= 40 ? 'WASPADA' : 'NORMAL');
        const tp = (Array.isArray(c.talking_points) ? c.talking_points : [])
          .slice(0, 3)
          .map(p => String(p || '').replace(/[*#_]/g, '').trim())
          .filter(Boolean)
          .join(' | ');
        const links = matched.map(m => m.link).filter(Boolean).slice(0, 8).join('\n');
        const cid = `${isPemprov ? 'PMV' : 'BPS'}-${Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyyMMdd')}-${idx + 1}`;

        const obj = {
          cluster_id: cid,
          updated_at: waktuStr,
          kanal: kanal,
          topik_isu: String(c.topik_isu || 'Isu Terpantau').replace(/[*#_]/g, '').trim(),
          kategori: String(c.kategori || 'Umum').replace(/[*#_]/g, '').trim(),
          jumlah_berita: jmlBerita,
          sentimen_negatif: jmlNegatif,
          skor_krisis: skor,
          level_waspada: level,
          ringkasan_narasi: String(c.ringkasan_narasi || '').replace(/[*#_]/g, '').trim(),
          talking_points: tp,
          daftar_link: links
        };
        allClusters.push(obj);
        sheetRows.push([
          obj.cluster_id, obj.updated_at, obj.kanal, obj.topik_isu, obj.kategori,
          obj.jumlah_berita, obj.sentimen_negatif, obj.skor_krisis,
          obj.level_waspada, obj.ringkasan_narasi, obj.talking_points, obj.daftar_link
        ]);
      });
    });

    const issueSheet = ensureSheet_(ss, 'Issue_Clusters', ISSUE_HEADER);
    if (sheetRows.length > 0) {
      issueSheet.clearContents();
      issueSheet.getRange(1, 1, 1, ISSUE_HEADER.length).setValues([ISSUE_HEADER]).setFontWeight('bold');
      issueSheet.getRange(2, 1, sheetRows.length, ISSUE_HEADER.length).setValues(sheetRows);
      SpreadsheetApp.flush();
      Logger.log(`✅ Berhasil menulis ${sheetRows.length} baris klaster ke Issue_Clusters.`);
    } else {
      Logger.log('⚠️ Tidak ada klaster baru yang berhasil dibentuk; data lama dipertahankan.');
    }

    if (kirimTelegram && allClusters.length > 0) {
      kirimAlertKrisisTelegram_(allClusters, ss.getUrl());
    }

    updateAgentStatus('auditor', 'DONE', `Radar Isu diperbarui: ${allClusters.length} klaster terpetakan.`, ss.getUrl());
    return { status: 'ok', clusters: allClusters };
  } finally {
    lock.releaseLock();
  }
}

function kirimAlertKrisisTelegram_(clusters, sheetUrl) {
  const highPriority = (clusters || []).filter(c => Number(c.skor_krisis) >= 70);
  if (highPriority.length === 0) return;

  const props = PropertiesService.getScriptProperties();
  const botToken = props.getProperty(CONFIG.TELEGRAM_TOKEN_PROPERTY);
  const rawChatIds = props.getProperty(CONFIG.TELEGRAM_CHAT_ID_PROPERTY);
  if (!botToken || !rawChatIds) return;

  const baris = highPriority.map((c, i) => {
    const isPemprov = c.kanal === 'PEMPROV';
    const badge = isPemprov
      ? '📌 <b>[PELUANG DATA — KANAL PEMPROV]</b>'
      : '🚨 <b>[ALARM KRISIS — KANAL BPS]</b>';
    return `${i + 1}. ${badge}\n<b>${escapeHtml_(c.topik_isu)}</b> (Skor: ${c.skor_krisis}/100 • ${c.jumlah_berita} berita)\n${escapeHtml_(c.ringkasan_narasi)}\n`;
  }).join('\n');

  const pesan = `🛰️ <b>RUWAI Radar Isu & Intelijen Media</b>\n\n${baris}\n🏛️ <a href="https://handawi-hub.github.io/RUWAI/">Buka Radar Isu di RUWAI</a>` +
    (sheetUrl ? ` | 🔗 <a href="${escapeHtml_(sheetUrl)}">Database</a>` : '');

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  rawChatIds.split(',').map(s => s.trim()).filter(Boolean).forEach(chatId => {
    try {
      UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ chat_id: chatId, text: pesan, parse_mode: 'HTML', disable_web_page_preview: true }),
        muteHttpExceptions: true
      });
    } catch (e) {
      Logger.log('⚠️ Gagal kirim alert radar isu: ' + e.message);
    }
  });
}

function getIssueClustersFromSheet_(ss) {
  const sheet = ss.getSheetByName('Issue_Clusters');
  if (!sheet || sheet.getLastRow() < 2) return [];
  const rows = sheet.getDataRange().getValues();
  const headers = rows[0].map(h => String(h || '').trim().toLowerCase());
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    if (!rows[i][0]) continue;
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = rows[i][idx]; });
    if (!obj.kanal || obj.kanal === 'PEMPROV_KEBIJAKAN') {
      obj.kanal = String(obj.cluster_id || '').startsWith('PMV-') ? 'PEMPROV' : 'BPS_INTERNAL';
    }
    out.push(obj);
  }
  return out;
}

function tesAnalisisKlasterIsu() {
  return jalankanAnalisisKlasterIsu({ kirimTelegram: false });
}
