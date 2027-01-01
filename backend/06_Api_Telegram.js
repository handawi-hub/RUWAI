// ============================================================
// 06_Api_Telegram.js — Web App Endpoints (doGet/doPost) & Notifikasi Telegram
// ============================================================

function kirimNotifTelegram_(newRows, sheetUrl) {
  if (!newRows || newRows.length === 0) return;

  const props = PropertiesService.getScriptProperties();
  const botToken = props.getProperty(CONFIG.TELEGRAM_TOKEN_PROPERTY);
  const rawChatIds = props.getProperty(CONFIG.TELEGRAM_CHAT_ID_PROPERTY);

  if (!botToken || !rawChatIds) {
    Logger.log('⚠️ TELEGRAM_BOT_TOKEN atau TELEGRAM_CHAT_ID belum diatur di Script Properties.');
    return;
  }

  const header = `📢 <b>Media Monitoring BPS Provinsi Lampung</b>\nDitemukan <b>${newRows.length} berita baru</b>:\n\n`;

  let footer = '';
  if (sheetUrl) {
    footer += `🔗 <a href="${escapeHtml_(sheetUrl)}">Buka Database Monitoring</a> | `;
  }
  footer += `🏛️ <a href="https://handawi-hub.github.io/RUWAI/">Dashboard RUWAI</a>`;

  const baris = newRows.map((item, idx) => {
    const r = item.row;
    const analisisTeks = String(r[4] || '');
    const m = analisisTeks.match(/SENTIMEN:\s*([^\n]+)/i);
    let sentimen = '-';
    if (m) sentimen = m[1].trim();
    else if (analisisTeks.indexOf(PENDING_TAG) !== -1) sentimen = '⏳ antre';
    const tandaIsi = analisisTeks.indexOf('RELEVANSI:') === 0 ? ' 🔎' : '';

    return `<b>${idx + 1}. <a href="${escapeHtml_(r[3])}">${escapeHtml_(r[1])}</a></b>${tandaIsi}\n` +
           `📅 ${escapeHtml_(r[0])} | 🏢 ${escapeHtml_(r[2])} | 📊 ${escapeHtml_(sentimen)}\n\n`;
  });

  const pesanList = [];
  let cur = header;
  baris.forEach(b => {
    if ((cur + b).length > 3500) {
      pesanList.push(cur);
      cur = '(lanjutan)\n\n';
    }
    cur += b;
  });
  cur += footer;
  pesanList.push(cur);

  const chatIds = rawChatIds.split(',').map(id => id.trim()).filter(Boolean);
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;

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
        Logger.log(`📨 Telegram [${chatId}] HTTP ${res.getResponseCode()}: ${res.getContentText()}`);
      } catch (err) {
        Logger.log(`⚠️ Gagal kirim Telegram ke ${chatId}: ` + err.message);
      }
      Utilities.sleep(400);
    });
  });
}

// Antrean sebesar ini dianggap pekerjaan besar yang perlu dikabari saat selesai.
const ANTREAN_BESAR_MIN = 100;
// Beberapa berita baru atau yang jawaban AI-nya rusak bisa tersisa; jangan menahan kabar selesai.
const ANTREAN_SELESAI_MAKS = 5;
const ANTREAN_BESAR_PROPERTY = 'ANTREAN_BESAR_BERJALAN';

/** Mengirim satu pesan Telegram saat antrean besar selesai. Gangguan di sini tidak menghentikan antrean. */
function pantauAntreanSelesai_(jumlahAwal, sisa, sheetUrl) {
  try {
    const props = PropertiesService.getScriptProperties();
    const sedangBesar = props.getProperty(ANTREAN_BESAR_PROPERTY) === '1';
    if (sisa > ANTREAN_SELESAI_MAKS) {
      if (!sedangBesar && jumlahAwal >= ANTREAN_BESAR_MIN) props.setProperty(ANTREAN_BESAR_PROPERTY, '1');
      return;
    }
    if (!sedangBesar) return;
    // Tanda baru dihapus setelah pesan terkirim, sehingga kegagalan dicoba lagi pada putaran berikutnya.
    if (kirimNotifAntreanSelesai_(sisa, sheetUrl)) props.deleteProperty(ANTREAN_BESAR_PROPERTY);
  } catch (err) {
    Logger.log('⚠️ Pemantauan antrean selesai gagal; antrean tetap berjalan.');
  }
}

function kirimNotifAntreanSelesai_(sisa, sheetUrl) {
  const props = PropertiesService.getScriptProperties();
  const botToken = props.getProperty(CONFIG.TELEGRAM_TOKEN_PROPERTY);
  const chatIds = String(props.getProperty(CONFIG.TELEGRAM_CHAT_ID_PROPERTY) || '').split(',').map(id => id.trim()).filter(Boolean);
  if (!botToken || chatIds.length === 0) {
    Logger.log('⚠️ TELEGRAM_BOT_TOKEN atau TELEGRAM_CHAT_ID belum diatur di Script Properties.');
    return false;
  }

  const pesan =
    '✅ <b>Antrean penilaian berita RUWAI selesai</b>\n' +
    (sisa > 0 ? `Tersisa ${sisa} berita yang dinilai pada putaran berikutnya.\n` : 'Semua berita sudah diproses.\n') +
    'Angka sentimen dashboard dan laporan sudah bisa diperiksa.\n\n' +
    (sheetUrl ? `🔗 <a href="${escapeHtml_(sheetUrl)}">Buka Database Monitoring</a> | ` : '') +
    '🏛️ <a href="https://handawi-hub.github.io/RUWAI/">Dashboard RUWAI</a>';

  let terkirim = 0;
  chatIds.forEach(chatId => {
    try {
      const res = UrlFetchApp.fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ chat_id: chatId, text: pesan, parse_mode: 'HTML', disable_web_page_preview: true }),
        muteHttpExceptions: true
      });
      if (res.getResponseCode() === 200) terkirim++;
      Logger.log(`📨 Telegram antrean selesai: HTTP ${res.getResponseCode()}`);
    } catch (err) {
      Logger.log('⚠️ Gagal mengirim kabar antrean selesai ke Telegram.');
    }
  });
  return terkirim > 0;
}

function escapeHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function kirimContentPackTelegram_(contentPack, user) {
  if (!contentPack || !contentPack.pressRelease) {
    return { sent: false, reason: 'Content pack kosong.' };
  }

  const props = PropertiesService.getScriptProperties();
  const botToken = props.getProperty(CONFIG.TELEGRAM_TOKEN_PROPERTY);
  const rawChatIds = props.getProperty(CONFIG.TELEGRAM_CHAT_ID_PROPERTY);

  if (!botToken || !rawChatIds) {
    Logger.log('⚠️ TELEGRAM_BOT_TOKEN atau TELEGRAM_CHAT_ID belum diatur di Script Properties.');
    return { sent: false, reason: 'Konfigurasi Telegram belum lengkap.' };
  }

  const pr = contentPack.pressRelease;
  const ig = contentPack.instagramCarousel || { slides: [] };
  const reels = contentPack.reelsScript || {};
  const xThread = contentPack.xThread || { posts: [] };
  const info = contentPack.infographicBrief || { keyMetrics: [] };
  const exec = contentPack.executiveBrief || { summaryBullets: [] };

  let embargoLine = '';
  if (contentPack.isEmbargoed) {
    embargoLine = `🔒 <b>STATUS EMBARGO AKTIF</b> — Rilis resmi: <b>${escapeHtml_(contentPack.releaseAtWib || '-')}</b>\n<i>Jangan dipublikasikan sebelum jadwal rilis.</i>\n\n`;
  } else if (contentPack.releaseAtWib) {
    embargoLine = `📅 <b>Jadwal Rilis:</b> ${escapeHtml_(contentPack.releaseAtWib)} (Terbuka)\n\n`;
  }

  const bullets = (exec.summaryBullets || [])
    .slice(0, 4)
    .map(b => `• ${escapeHtml_(b)}`)
    .join('\n');

  const actor = (user && user.email) ? user.email : 'system';
  const headline = escapeHtml_(pr.headline || 'Content Pack BRS');
  const lead = escapeHtml_(String(pr.lead || '').substring(0, 450));
  const mediaAngle = escapeHtml_(exec.mediaAngle || '-');

  let pesan =
    `📦 <b>Multi-Channel Content Pack BRS v${escapeHtml_(contentPack.version || '7.1.0')}</b>\n` +
    `👤 Disusun oleh: ${escapeHtml_(actor)}${contentPack.usedFallback ? ' (Mode Fallback)' : ''}\n\n` +
    embargoLine +
    `📰 <b>${headline}</b>\n` +
    `${lead}${String(pr.lead || '').length > 450 ? '...' : ''}\n\n` +
    `🎯 <b>Executive Brief:</b>\n${bullets || '• -'}\n` +
    `📣 <b>Media Angle:</b> ${mediaAngle}\n\n` +
    `📊 <b>Kesiapan Kanal:</b>\n` +
    `• IG Carousel: ${(ig.slides || []).length} slide\n` +
    `• Reels/TikTok: ${Number(reels.durationSec) || 45} detik\n` +
    `• X Thread: ${(xThread.posts || []).length} post\n` +
    `• Infografis: ${(info.keyMetrics || []).length} metrik kunci\n\n` +
    `🏛️ <a href="https://handawi-hub.github.io/RUWAI/">Dashboard RUWAI</a>`;

  if (pesan.length > 3900) {
    pesan = pesan.substring(0, 3890) + '\n...';
  }

  const chatIds = rawChatIds.split(',').map(id => id.trim()).filter(Boolean);
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  let sentCount = 0;

  chatIds.forEach(chatId => {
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
      Logger.log(`📨 Telegram Content Pack [${chatId}] HTTP ${code}: ${res.getContentText()}`);
    } catch (err) {
      Logger.log(`⚠️ Gagal kirim Content Pack Telegram ke ${chatId}: ` + err.message);
    }
    Utilities.sleep(400);
  });

  return { sent: sentCount > 0, sentCount: sentCount };
}

function tesKirimTelegram() {
  const ss = getTargetSpreadsheet_();
  const sample = [{
    row: [
      Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy'),
      'Tes Koneksi Bot RUWAI BPS Provinsi Lampung v7.2.0',
      'Sistem Monitoring Internal',
      'https://handawi-hub.github.io/RUWAI/',
      'SENTIMEN: Positif'
    ]
  }];
  kirimNotifTelegram_(sample, ss ? ss.getUrl() : '');
}

// ============================================================
// 6. GEMINI — TEXT
// ============================================================


function doGet(e) {
  try {
    const token = e?.parameter?.token || e?.parameter?.sessionToken || '';
    const user = getAuthenticatedUser_(token);
    if (!user) {
      return jsonOut_({ status: 'unauthorized', error: 'Invalid or missing token.' });
    }

    const ss = getTargetSpreadsheet_();
    const mode = e?.parameter?.mode || '';

    if (mode === 'verifyAdmin') {
      return jsonOut_({ authorized: user.role === 'admin', email: user.email, role: user.role, satker: user.satker });
    }

    if (mode === 'agents') {
      const stateSheet = ss.getSheetByName('Agent_State');
      const agents = [];
      if (stateSheet) {
        const rows = stateSheet.getDataRange().getValues();
        for (let i = 1; i < rows.length; i++) {
          if (!rows[i][0]) continue;
          const rawUpdated = rows[i][4];
          const formattedUpdated = rawUpdated instanceof Date
            ? Utilities.formatDate(rawUpdated, CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm:ss') + ' WIB'
            : String(rawUpdated || '-').trim();

          agents.push({
            id: rows[i][0],
            name: rows[i][1],
            status: rows[i][2],
            pesan: rows[i][3],
            updated_at: formattedUpdated,
            output_url: rows[i][5]
          });
        }
      }

      const newsSheet = ss.getSheetByName('Monitoring') || ss.getSheets()[0];
      const newsRows = newsSheet.getDataRange().getValues();
      const recentNews = [];
      for (let i = 1; i < Math.min(newsRows.length, 11); i++) {
        if (!newsRows[i][1]) continue;
        recentNews.push({
          tanggal: newsRows[i][0] instanceof Date
            ? Utilities.formatDate(newsRows[i][0], CONFIG.TIMEZONE, 'dd/MM/yyyy')
            : String(newsRows[i][0]),
          judul: String(newsRows[i][1]),
          media: String(newsRows[i][2]),
          link: String(newsRows[i][3])
        });
      }

      return jsonOut_({
        status: 'ok',
        version: 'v' + (CONFIG.VERSION || '7.3.0'),
        user,
        agents,
        recentNews,
        latestBrs: getLatestBrsFromSheet(ss),
        issueClusters: getIssueClustersFromSheet_(ss, 10)
      });
    }

    if (mode === 'issues') {
      const clusters = getIssueClustersFromSheet_(ss, 20);
      return jsonOut_({
        status: 'ok',
        version: 'v' + (CONFIG.VERSION || '7.3.0'),
        updatedAt: clusters.length > 0 ? clusters[0].updated_at : '-',
        clusters: clusters
      });
    }

    const sheet = ss.getSheetByName('Monitoring') || ss.getSheets()[0];
    const rows = sheet.getDataRange().getValues();
    const data = [];
    for (let i = 1; i < rows.length; i++) {
      if (!rows[i][1]) continue;
      data.push({
        tanggal: rows[i][0] instanceof Date
          ? Utilities.formatDate(rows[i][0], CONFIG.TIMEZONE, 'dd/MM/yyyy')
          : String(rows[i][0]).trim(),
        judul: String(rows[i][1]).trim(),
        media: String(rows[i][2]).trim(),
        link: String(rows[i][3]).trim(),
        analisis: String(rows[i][4]).trim()
      });
    }
    return jsonOut_(data);
  } catch (err) {
    return jsonOut_({ error: err.message });
  }
}


function doPost(e) {
  let actionName = '';
  try {
    const param = (e && e.parameter) ? e.parameter : {};
    let data = {};
    if (e && e.postData && e.postData.contents) {
      const rawContents = String(e.postData.contents).trim();
      if (rawContents.startsWith('{')) {
        data = JSON.parse(rawContents);
      } else if (Object.keys(param).length > 0) {
        data = Object.assign({}, param);
      } else {
        data = JSON.parse(rawContents);
      }
    } else if (Object.keys(param).length > 0) {
      data = Object.assign({}, param);
    } else {
      throw new Error('Payload POST kosong.');
    }

    actionName = String(
      data.action || data.step || data.mode ||
      param.action || param.step || param.mode || ''
    ).trim();
    const token = data.token || data.sessionToken || param.token || param.sessionToken || '';

    if (actionName === 'admin_login') {
      return jsonOut_(handleAdminLogin_(data));
    }
    if (actionName === 'direct_login') {
      return jsonOut_(handleDirectLogin_(data));
    }
    if (actionName === 'auth' || actionName === 'request_otp' || actionName === 'verify_otp') {
      if (!data.step && data.action !== 'auth') data.step = data.action;
      return jsonOut_(handleEmailAuth_(data));
    }
    if (actionName === 'verify_session') {
      const verified = getAuthenticatedUser_(token);
      if (!verified) {
        return jsonOut_({ status: 'invalid', valid: false, error: 'Sesi tidak valid.' });
      }
      return jsonOut_({ status: 'ok', valid: true, email: verified.email, role: verified.role, satker: verified.satker });
    }

    const user = getAuthenticatedUser_(token);
    if (!user) {
      return jsonOut_({ status: 'unauthorized', error: 'Invalid token.' });
    }

    if (actionName === 'generateExecutiveReport') {
      return jsonOut_(handleGenerateExecutiveReport_(data, user));
    }

    if (actionName === 'uploadBrs') {
      if (user.role !== 'admin') {
        return jsonOut_({
          status: 'error',
          error: 'Akses ditolak: hanya admin Humas yang dapat mengunggah paparan BRS.'
        });
      }
      return jsonOut_(handleUploadBrs_(data, user));
    }

    if (actionName === 'generateContentPackBrs') {
      if (user.role !== 'admin' && user.role !== 'humas') {
        return jsonOut_({
          status: 'error',
          error: 'Akses ditolak: hanya Humas atau Admin yang dapat menyusun Content Pack BRS.'
        });
      }
      const pack = generateContentPackBrs(data, user);
      pack.telegramSent = false;
      if (data.pushTelegram === true || data.pushTelegram === 'true') {
        const tgRes = kirimContentPackTelegram_(pack, user);
        pack.telegramSent = Boolean(tgRes && tgRes.sent);
        if (!pack.telegramSent && tgRes && tgRes.reason) {
          pack.telegramError = tgRes.reason;
        }
      }
      return jsonOut_(pack);
    }

    if (actionName === 'refreshIssues') {
      const hasil = analisisKlasterIsu({ triggeredBy: user.email, silentIfNormal: false });
      return jsonOut_(hasil);
    }

    return jsonOut_({ status: 'error', error: 'Aksi tidak dikenali: ' + actionName });
  } catch (err) {
    Logger.log('Error doPost [' + actionName + ']: ' + err);
    if (actionName === 'generateExecutiveReport') {
      updateAgentStatus('auditor', 'ERROR', 'Gagal menyusun laporan: ' + err.message, '-');
    } else if (actionName === 'refreshIssues') {
      updateAgentStatus('auditor', 'ERROR', 'Gagal menganalisis klaster isu: ' + err.message, '-');
    } else if (actionName === 'uploadBrs') {
      updateAgentStatus('drafter', 'ERROR', 'Gagal menyusun BRS: ' + err.message, '-');
    } else if (actionName === 'generateContentPackBrs') {
      updateAgentStatus('drafter', 'ERROR', 'Gagal menyusun Content Pack BRS: ' + err.message, '-');
    }
    return jsonOut_({ status: 'error', error: err.message || err.toString() });
  }
}


function tesGenerateLaporanEksekutif() {
  const hasil = handleGenerateExecutiveReport_(
    { preset: '7_hari', sentimen: 'semua', topik: '', format: 'pdf' },
    { email: 'admin-ruwai@bps.go.id', role: 'admin', satker: '1800' }
  );
  Logger.log(JSON.stringify(hasil, null, 2));
  return hasil;
}

function tesGenerateContentPackBrs() {
  const samplePayload = {
    title: 'Perkembangan Inflasi Gabungan dan NTP Provinsi Lampung November 2026',
    category: 'Inflasi IHK & Nilai Tukar Petani',
    releaseDate: '2099-12-01T11:00:00+07:00',
    dataSummary: 'Pada November 2026, Provinsi Lampung mencatat inflasi month-to-month sebesar 0,28% dan inflasi year-on-year sebesar 2,41%. Komoditas penyumbang utama inflasi berasal dari kelompok makanan, minuman, dan tembakau. Sementara itu, Nilai Tukar Petani (NTP) Provinsi Lampung naik 0,65% menjadi 118,42 didorong kenaikan indeks harga yang diterima petani pada subsektor tanaman perkebunan rakyat.',
    pushTelegram: false
  };
  const hasil = generateContentPackBrs(
    samplePayload,
    { email: 'admin-ruwai@bps.go.id', role: 'admin', satker: '1800' }
  );
  Logger.log(JSON.stringify(hasil, null, 2));
  return hasil;
}
