// ============================================================
// 02_Auth_RBAC.js — Autentikasi OTP, Direct Login & RBAC Session
// ============================================================

function constantTimeEqual_(a, b) {
  const strA = String(a || '');
  const strB = String(b || '');
  if (strA.length !== strB.length) return false;
  let diff = 0;
  for (let i = 0; i < strA.length; i++) {
    diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return diff === 0;
}

function parseLastLoginWib_(rawVal) {
  if (!rawVal) return 0;
  if (rawVal instanceof Date) return isNaN(rawVal.getTime()) ? 0 : rawVal.getTime();
  const m = String(rawVal).trim().match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (!m) {
    const parsed = new Date(rawVal);
    return isNaN(parsed.getTime()) ? 0 : parsed.getTime();
  }
  const isoStr = `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:${m[6]}+07:00`;
  const d = new Date(isoStr);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

function getAuthenticatedUser_(token) {
  if (!token) return null;
  const cleanToken = String(token).trim();
  if (cleanToken.length < 16) return null;

  const bridgeToken = getApiBridgeToken_();
  if (bridgeToken && constantTimeEqual_(cleanToken, bridgeToken)) {
    return { email: 'system@bps.go.id', role: 'admin', satker: '1800' };
  }

  const ss = getTargetSpreadsheet_();
  const sheet = ss.getSheetByName('Users');
  if (!sheet) return null;

  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return null;

  const headers = data[0].map(h => String(h || '').trim());
  const colToken = headers.indexOf('Session_Token');
  const colEmail = headers.indexOf('Email');
  const colRole = headers.indexOf('Role');
  const colSatker = headers.indexOf('Satker');
  const colLastLogin = headers.indexOf('Last_Login');

  if (colToken === -1 || colEmail === -1) return null;

  const maxAgeMs = SESSION_TTL_HOURS * 60 * 60 * 1000;
  const nowMs = Date.now();

  for (let i = 1; i < data.length; i++) {
    const saved = String(data[i][colToken] || '').trim();
    if (saved && constantTimeEqual_(saved, cleanToken)) {
      if (colLastLogin !== -1) {
        const loginMs = parseLastLoginWib_(data[i][colLastLogin]);
        if (loginMs > 0 && (nowMs - loginMs) > maxAgeMs) {
          sheet.getRange(i + 1, colToken + 1).setValue('');
          return null;
        }
      }

      return {
        email: String(data[i][colEmail] || '').trim().toLowerCase(),
        role: String((colRole !== -1 ? data[i][colRole] : '') || 'viewer').trim().toLowerCase(),
        satker: String((colSatker !== -1 ? data[i][colSatker] : '') || '1800').trim()
      };
    }
  }
  return null;
}

function handleDirectLogin_(payload) {
  const props = PropertiesService.getScriptProperties();
  const cache = CacheService.getScriptCache();
  const DIRECT_FAIL_KEY = 'ruwai_direct_fail';
  const fails = Number(cache.get(DIRECT_FAIL_KEY) || 0);

  if (fails >= 5) {
    return {
      status: 'error',
      message: 'Terlalu banyak percobaan kode akses gagal. Coba lagi dalam 15 menit.',
      error: 'Terlalu banyak percobaan kode akses gagal. Coba lagi dalam 15 menit.'
    };
  }

  const accessCode = String(payload.access_code || payload.code || '').trim();
  const requestedRole = String(payload.requested_role || payload.role || 'humas').trim().toLowerCase();

  if (!accessCode) {
    return { status: 'error', message: 'Kode akses internal wajib diisi.', error: 'Kode akses internal wajib diisi.' };
  }

  const humasCode = String(props.getProperty('RUWAI_DIRECT_CODE_HUMAS') || '').trim();
  const adminCode = String(props.getProperty('RUWAI_DIRECT_CODE_ADMIN') || '').trim();

  if (!humasCode && !adminCode) {
    return {
      status: 'error',
      message: 'Kode akses langsung belum dikonfigurasi di Script Properties.',
      error: 'Kode akses langsung belum dikonfigurasi di server.'
    };
  }

  let verifiedRole = null;
  let defaultEmail = 'humas-lampung@bps.go.id';
  const defaultSatker = '1800';

  if (requestedRole === 'admin') {
    if (adminCode && constantTimeEqual_(accessCode, adminCode)) {
      verifiedRole = 'admin';
      defaultEmail = 'admin-ruwai@bps.go.id';
    }
  } else {
    if (humasCode && constantTimeEqual_(accessCode, humasCode)) {
      verifiedRole = 'humas';
      defaultEmail = 'humas-lampung@bps.go.id';
    } else if (adminCode && constantTimeEqual_(accessCode, adminCode)) {
      verifiedRole = 'admin';
      defaultEmail = 'admin-ruwai@bps.go.id';
    }
  }

  if (!verifiedRole) {
    cache.put(DIRECT_FAIL_KEY, String(fails + 1), 900);
    return {
      status: 'error',
      message: 'Kode akses tidak sesuai untuk jalur yang dipilih.',
      error: 'Kode akses tidak sesuai untuk jalur yang dipilih.'
    };
  }

  cache.remove(DIRECT_FAIL_KEY);
  return issueSession_(defaultEmail, verifiedRole, defaultSatker);
}

function handleAdminLogin_(payload) {
  const props = PropertiesService.getScriptProperties();
  const cache = CacheService.getScriptCache();
  const FAIL_KEY = 'ruwai_admin_fail';

  const adminUser = String(props.getProperty('RUWAI_ADMIN_USER') || '').trim().toLowerCase();
  const adminPass = String(props.getProperty('RUWAI_ADMIN_PASS') || '');
  if (!adminUser || !adminPass) {
    return { status: 'error', message: 'Login admin belum dikonfigurasi di server.' };
  }

  const fails = Number(cache.get(FAIL_KEY) || 0);
  if (fails >= 5) {
    return { status: 'error', message: 'Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit.' };
  }

  const user = String(payload.username || '').trim().toLowerCase();
  const pass = String(payload.password || '');

  if (!(constantTimeEqual_(user, adminUser) && constantTimeEqual_(pass, adminPass))) {
    cache.put(FAIL_KEY, String(fails + 1), 900);
    return { status: 'error', message: 'Username atau password salah.' };
  }
  cache.remove(FAIL_KEY);

  return issueSession_('admin-ruwai@bps.go.id', 'admin', '1800');
}

function issueSession_(email, role, satker) {
  const ss = getTargetSpreadsheet_();
  const sheet = ensureSheet_(ss, 'Users', USERS_HEADER);
  const idx = USERS_HEADER.reduce((acc, h, i) => (acc[h] = i, acc), {});
  const data = sheet.getDataRange().getValues();

  let rowIndex = -1;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idx.Email] || '').trim().toLowerCase() === email) {
      rowIndex = i + 1;
      break;
    }
  }

  const sessionToken = Utilities.getUuid();
  const waktuLogin = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm:ss') + ' WIB';

  if (rowIndex === -1) {
    const newRow = new Array(USERS_HEADER.length).fill('');
    newRow[idx.Email] = email;
    newRow[idx.Attempts] = 0;
    newRow[idx.Session_Token] = sessionToken;
    newRow[idx.Last_Login] = waktuLogin;
    newRow[idx.Role] = role;
    newRow[idx.Satker] = satker;
    sheet.appendRow(newRow);
  } else {
    sheet.getRange(rowIndex, idx.Session_Token + 1, 1, 4)
      .setValues([[sessionToken, waktuLogin, role, satker]]);
  }
  SpreadsheetApp.flush();

  return { status: 'ok', token: sessionToken, session_token: sessionToken, email: email, role: role, satker: satker };
}

function handleEmailAuth_(payload) {
  if (payload.step === 'direct_login') {
    return handleDirectLogin_(payload);
  }

  const ss = getTargetSpreadsheet_();
  const sheet = ensureSheet_(ss, 'Users', USERS_HEADER);
  const idx = USERS_HEADER.reduce((acc, h, i) => (acc[h] = i, acc), {});

  const email = String(payload.email || '').trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@bps\.go\.id$/.test(email)) {
    return { status: 'error', message: 'Akses ditolak. Gunakan email resmi @bps.go.id.' };
  }

  const data = sheet.getDataRange().getValues();
  let rowIndex = -1;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idx.Email]).trim().toLowerCase() === email) {
      rowIndex = i + 1;
      break;
    }
  }

  const now = Date.now();

  if (payload.step === 'request_otp') {
    if (rowIndex !== -1) {
      const lastSentRaw = data[rowIndex - 1][idx.Last_Sent];
      const lastSent = lastSentRaw ? new Date(lastSentRaw).getTime() : 0;
      const delta = now - lastSent;
      if (lastSent && delta < 60000) {
        const sisa = Math.ceil((60000 - delta) / 1000);
        return { status: 'error', message: `Tunggu ${sisa} detik sebelum meminta OTP baru.` };
      }
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiredAt = new Date(now + 10 * 60 * 1000).toISOString();
    const sentAt = new Date(now).toISOString();

    if (rowIndex === -1) {
      const newRow = new Array(USERS_HEADER.length).fill('');
      newRow[idx.Email] = email;
      newRow[idx.OTP] = otp;
      newRow[idx.Expired_At] = expiredAt;
      newRow[idx.Attempts] = 0;
      newRow[idx.Last_Sent] = sentAt;
      newRow[idx.Role] = 'viewer';
      newRow[idx.Satker] = '1800';
      sheet.appendRow(newRow);
    } else {
      sheet.getRange(rowIndex, idx.OTP + 1, 1, 4)
        .setValues([[otp, expiredAt, 0, sentAt]]);
    }

    try {
      MailApp.sendEmail({
        to: email,
        subject: `[RUWAI BPS Provinsi Lampung] Kode Verifikasi: ${otp}`,
        htmlBody: `
          <div style="font-family:'Segoe UI',sans-serif;padding:24px;border:1px solid #e2e8f0;border-radius:12px;max-width:440px;background:#fff;">
            <div style="display:inline-block;padding:5px 10px;background:#fff7ed;color:#ea580c;font-weight:700;font-size:11px;border-radius:6px;margin-bottom:12px;">
              RUWAI • HUMAS BPS PROVINSI LAMPUNG
            </div>
            <h2 style="color:#0f172a;margin:0 0 8px;font-size:18px;">Kode Akses Dashboard</h2>
            <p style="color:#475569;font-size:14px;line-height:1.5;margin:0 0 16px;">
              Halo <b>${email}</b>, masukkan 6 digit kode berikut untuk membuka akses RUWAI:
            </p>
            <div style="font-size:30px;font-weight:800;letter-spacing:8px;padding:14px;background:#0f172a;color:#f97316;text-align:center;border-radius:10px;margin:16px 0;">
              ${otp}
            </div>
            <p style="font-size:12px;color:#94a3b8;margin:16px 0 0;">
              Kode berlaku 10 menit (maksimal 3x percobaan input).
            </p>
          </div>`
      });
      return { status: 'otp_sent', message: `Kode OTP terkirim ke ${email}` };
    } catch (err) {
      return { status: 'error', message: 'Gagal mengirim email OTP: ' + err.message };
    }
  }

  if (payload.step === 'verify_otp') {
    if (rowIndex === -1) {
      return { status: 'error', message: 'Silakan minta kode OTP terlebih dahulu.' };
    }

    const row = sheet.getRange(rowIndex, 1, 1, USERS_HEADER.length).getValues()[0];
    const savedOtp = String(row[idx.OTP] || '').trim();
    const expiredAtRaw = row[idx.Expired_At];
    const expiredAt = expiredAtRaw ? new Date(expiredAtRaw).getTime() : 0;
    const attempts = Number(row[idx.Attempts] || 0);
    const userRole = String(row[idx.Role] || 'viewer').trim().toLowerCase();
    const userSatker = String(row[idx.Satker] || '1800').trim();

    if (!savedOtp || !expiredAt || now > expiredAt) {
      return { status: 'error', message: 'Kode OTP sudah kedaluwarsa. Silakan minta kode baru.' };
    }

    if (String(payload.otp || '').trim() !== savedOtp) {
      const nextAttempts = attempts + 1;
      if (nextAttempts >= 3) {
        sheet.getRange(rowIndex, idx.OTP + 1, 1, 3).setValues([['', '', 0]]);
        return { status: 'error', message: 'Salah 3 kali. Kode OTP hangus, silakan minta kode baru.' };
      }
      sheet.getRange(rowIndex, idx.Attempts + 1).setValue(nextAttempts);
      return { status: 'error', message: `Kode OTP salah (percobaan ${nextAttempts}/3).` };
    }

    const sessionToken = Utilities.getUuid();
    const waktuLogin = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm:ss') + ' WIB';

    sheet.getRange(rowIndex, idx.OTP + 1, 1, 6)
      .setValues([['', '', 0, '', sessionToken, waktuLogin]]);

    return { status: 'ok', token: sessionToken, session_token: sessionToken, email: email, role: userRole, satker: userSatker };
  }

  return { status: 'error', message: 'Parameter step autentikasi tidak valid.' };
}

// ============================================================
// 3. ANALISIS MANUAL DI SHEETS
// ============================================================


function otorisasiIzinEmail_() {
  Logger.log('Sisa kuota email harian: ' + MailApp.getRemainingDailyQuota());
}

function otorisasiEmail() {
  MailApp.sendEmail(Session.getActiveUser().getEmail(), 'Tes RUWAI', 'Otorisasi MailApp berhasil.');
}

// ============================================================
// 12. GENERATOR LAPORAN EKSEKUTIF, INDEKS REPUTASI PR & REKAP (PDF/DOCX/SLIDES)
// ============================================================

