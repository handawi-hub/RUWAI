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

function escapeHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function tesKirimTelegram() {
  const ss = getTargetSpreadsheet_();
  const sample = [{
    row: [
      Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy'),
      'Tes Koneksi Bot RUWAI BPS Provinsi Lampung v7.1.1',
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
        user,
        agents,
        recentNews,
        latestBrs: getLatestBrsFromSheet(ss)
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
    if (!e?.postData?.contents) throw new Error('Payload POST kosong.');
    const data = JSON.parse(e.postData.contents);
    actionName = String(data.action || data.step || '').trim();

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
      const verified = getAuthenticatedUser_(data.token || data.sessionToken);
      if (!verified) {
        return jsonOut_({ status: 'invalid', valid: false, error: 'Sesi tidak valid.' });
      }
      return jsonOut_({ status: 'ok', valid: true, email: verified.email, role: verified.role, satker: verified.satker });
    }

    const user = getAuthenticatedUser_(data.token || data.sessionToken);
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

    return jsonOut_({ status: 'error', error: 'Aksi tidak dikenali: ' + actionName });
  } catch (err) {
    Logger.log('Error doPost [' + actionName + ']: ' + err);
    if (actionName === 'generateExecutiveReport') {
      updateAgentStatus('auditor', 'ERROR', 'Gagal menyusun laporan: ' + err.message, '-');
    } else if (actionName === 'uploadBrs') {
      updateAgentStatus('drafter', 'ERROR', 'Gagal menyusun BRS: ' + err.message, '-');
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
