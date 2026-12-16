// ============================================================
// 01_Config.js — Konfigurasi Global, Helper Sheet & JSON Output
// ============================================================

/**
 * ============================================================
 * MEDIA MONITORING OTOMATIS & AI AGENT VIRTUAL OFFICE (RUWAI)
 * Organisasi: BPS Provinsi Lampung
 * Versi: 7.3.0 (Agentic Self-Reflection & Cluster Memory RAG)
 * ============================================================
 */

// ============================================================
// 0. KONFIGURASI GLOBAL & ATURAN RELEVANSI
// ============================================================

const DOMAINS_LOKAL = [
  'lampost.co',
  'kupastuntas.co',
  'radarlampung.co.id',
  'koran.radarlampung.co.id',
  'rri.co.id/bandar-lampung',
  'lampung.antaranews.com',
  'lampung.tribunnews.com',
  'lampung.rilis.id',
  'rmollampung.id',
  'konkritnews.com',
  'wartalampung.id',
  'lampung77.com',
  'pikiranlampung.com',
  'krakatoa.id',
  'pelitaekspres.com',
  'deklarasinews.com',
  'lampung.radar24.co.id',
  'warta-palapa.com',
  'web.lintaslampung.com',
  'lintaslampung.com',
  'jejaring09.com',
  'koraneditor.co',
  'd-actual.id',
  'idnnewspublish.com',
  'lampung.nu.or.id',
  'newsanalis.com',
  'mediarmd.com',
  'gariskomando.com',
  'lampungprov.go.id',
  'transsewu.com'
];

const QUERY_UMUM = [
  '"BPS Provinsi Lampung"',
  '"BPS Lampung"',
  '"Badan Pusat Statistik Provinsi Lampung"',
  '"Badan Pusat Statistik (BPS) Provinsi Lampung"',
  'BPS Lampung (inflasi OR ekspor OR NTP OR kemiskinan OR ekonomi OR sensus OR "neraca perdagangan")',
  '("Ahmadriswan Nasution" OR "Hermawan Prasetyo") BPS',
  '"Berita Resmi Statistik" Lampung'
];

const QUERY_DOMAIN_TERMS = '("BPS Provinsi Lampung" OR "BPS Lampung" OR "Badan Pusat Statistik" OR "Berita Resmi Statistik" OR "Ahmadriswan Nasution" OR "Hermawan Prasetyo")';

const QUERY_PEMPROV = [
  '"Pemerintah Provinsi Lampung" (kebijakan OR ekonomi OR inflasi OR pangan OR investasi OR kemiskinan)',
  '"Pemprov Lampung" (kebijakan OR ekonomi OR inflasi OR harga OR APBD OR program)',
  '"Gubernur Lampung" (ekonomi OR inflasi OR pangan OR petani OR investasi OR kemiskinan)',
  '"TPID Lampung" OR ("inflasi" "Lampung" "harga pangan")',
  '("pertumbuhan ekonomi Lampung" OR "investasi Lampung" OR "nilai tukar petani Lampung")'
];

const QUERY_DOMAIN_TERMS_PEMPROV = '("Pemprov Lampung" OR "Pemerintah Provinsi Lampung" OR "Gubernur Lampung" OR "TPID Lampung" OR "kebijakan ekonomi Lampung")';

const FEEDS_LANGSUNG = [
  { name: 'WartaLampung.id', url: 'https://www.wartalampung.id/feed', trusted: false },
  { name: 'Konkrit News', url: 'https://www.konkritnews.com/feeds/posts/default?alt=rss&max-results=50', trusted: false },
  { name: 'Lampost.co', url: 'https://www.lampost.co/feed', trusted: false },
  { name: 'Kupas Tuntas', url: 'https://www.kupastuntas.co/feed', trusted: false },
  { name: 'Jejaring 09', url: 'https://jejaring09.com/feed', trusted: false },
  { name: 'Lampung77', url: 'https://lampung77.com/feed', trusted: false },
  { name: 'Radar24 Lampung', url: 'https://lampung.radar24.co.id/feed', trusted: false }
];

const WILAYAH_LUAR_LAMPUNG = [
  'nias', 'aceh', 'medan', 'sumut', 'sumatera utara', 'sumbar', 'sumatera barat',
  'riau', 'kepri', 'kepulauan riau', 'jambi', 'bengkulu', 'sumsel', 'sumatera selatan', 'babel', 'bangka belitung',
  'banten', 'dki', 'jakarta', 'jabar', 'jawa barat', 'bogor', 'bandung', 'bekasi', 'depok',
  'jateng', 'jawa tengah', 'semarang', 'solo', 'surakarta', 'di yogyakarta', 'diy', 'jogja', 'yogya',
  'jatim', 'jawa timur', 'surabaya', 'malang', 'bali', 'denpasar', 'ntb', 'ntt', 'kupang', 'mataram',
  'kalbar', 'kalimantan barat', 'pontianak', 'kalteng', 'kalsel', 'kaltim', 'kalut',
  'sulut', 'sulawesi utara', 'sulteng', 'sulawesi tengah', 'sulsel', 'sulawesi selatan', 'sultra', 'sulawesi tenggara', 'gorontalo', 'sulbar', 'sulawesi barat', 'makassar', 'manado',
  'maluku', 'ambon', 'papua', 'jayapura', 'sorong', 'merauke'
];

// Blokir advertorial, otomotif, kriminal, olahraga, dan liputan seremonial non-BPS

const CONFIG = {
  VERSION: '7.3.0',
  API_KEY_PROPERTY: 'GEMINI_API_KEY',
  TELEGRAM_TOKEN_PROPERTY: 'TELEGRAM_BOT_TOKEN',
  TELEGRAM_CHAT_ID_PROPERTY: 'TELEGRAM_CHAT_ID',
  MODEL: 'gemini-4-hydrogen',
  GEMINI_MODEL: 'gemini-4-hydrogen',
  GEMINI_FALLBACK_MODELS: ['gemini-4-hydrogen', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'],
  AGENTIC: {
    BRS_SELF_REFLECTION_ENABLED: true,
    BRS_MAX_REFLECTION_PASSES: 1,
    RADAR_RAG_HISTORY_LIMIT: 6,
    RADAR_MAX_OUTPUT_TOKENS: 4096
  },

  QUERY_UMUM: QUERY_UMUM,
  QUERY_PEMPROV: QUERY_PEMPROV,
  DOMAINS_LOKAL: DOMAINS_LOKAL,
  DOMAIN_GROUP_SIZE: 5,
  FETCH_BATCH_SIZE: 8,

  RSS_WINDOW: '7d',
  MAX_ITEMS: 100,
  MAX_NEW_PER_RUN: 75,
  MAX_PEMPROV_PER_RUN: 25,
  MAX_ANALYSIS_PER_RUN: 10,
  MAX_ANALYSIS_PER_QUEUE_RUN: 12,
  MAX_GEMINI_FAIL_BERUNTUN: 3,
  FALLBACK_SETELAH_HARI: 3,

  // 'ketat' | 'sedang' | 'longgar'
  MODE_RELEVANSI: 'ketat',

  SLEEP_BETWEEN_CALLS_MS: 4200,
  SLEEP_BETWEEN_BATCH_MS: 600,
  CRAWL_BUDGET_MS: 140000,
  MAX_RUNTIME_MS: 285000,

  SHEET_NAME: 'Monitoring',
  HEADER: ['Tanggal', 'Judul', 'Media', 'Link', 'Analisis'],
  LOG_SHEET_NAME: 'Crawler_Log',
  LOG_MAX_ROWS: 600,

  TANGGAL_MULAI: '2026-01-01T00:00:00+07:00',
  TANGGAL_SIAGA_AWAL: 1,
  TANGGAL_SIAGA_AKHIR: 6,
  JAM_NORMAL: [7, 9, 11, 13, 15, 17],
  TIMEZONE: 'Asia/Jakarta'
};

const PENDING_TAG = 'MENUNGGU ANALISIS';
const SESSION_TTL_HOURS = 24;

const USERS_HEADER = ['Email', 'OTP', 'Expired_At', 'Attempts', 'Last_Sent', 'Session_Token', 'Last_Login', 'Role', 'Satker'];
const AGENT_HEADER = ['agent_id', 'nama', 'status', 'pesan', 'updated_at', 'output_url'];
const LOG_HEADER = ['Waktu', 'Sumber', 'Status', 'Item_Feed', 'Baru', 'Duplikat', 'Ditolak', 'Lama_Invalid', 'Catatan'];

const BRS_CONFIG = {
  TEMPLATE_DOC_ID: '1Ikd87qaGpGzK22IuuGX2kRQ1nm_pHALAQCZE9o8ZceQ',
  BENCHMARK_RUTIN_ID: '1eDw8Q0IrWmiEKatBPAVmJGoF7thOMTRP',
  BENCHMARK_GABUNGAN_ID: '1TFMv4OvAOqmDEbByFlb_zX9FvCwx5qH8'
};

// ============================================================
// 1. UTILITAS DASAR & SPREADSHEET
// ============================================================

function getApiBridgeToken_() {
  const token = String(PropertiesService.getScriptProperties().getProperty('API_BRIDGE_TOKEN') || '').trim();
  if (!token || token === 'BPS_Lampung_Humas_2026_SecureKey') return null;
  return token;
}

function rotateApiBridgeToken() {
  const newToken = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('API_BRIDGE_TOKEN', newToken);
  Logger.log('✅ API_BRIDGE_TOKEN berhasil dirotasi (panjang: ' + newToken.length + ' karakter).');
  return 'Rotasi API_BRIDGE_TOKEN sukses.';
}

function getTargetSpreadsheet_() {
  const ssId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (ssId) {
    try {
      return SpreadsheetApp.openById(ssId);
    } catch (e) {
      Logger.log('⚠️ Gagal buka Spreadsheet via ID, fallback ke Active: ' + e.message);
    }
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function ensureSheet_(ss, name, header) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(header);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function ensureAgentStateSheet_(ss) {
  const sheet = ensureSheet_(ss, 'Agent_State', AGENT_HEADER);
  if (sheet.getLastRow() < 2) {
    const defaults = [
      ['crawler', 'Agent Media Crawler', 'IDLE', '-', '', '-'],
      ['drafter', 'Agent Penulis BRS',   'IDLE', '-', '', '-'],
      ['auditor', 'Agent Auditor & PR',  'DONE', 'Menunggu validasi angka & sentimen...', '-', '-']
    ];
    sheet.getRange(2, 1, defaults.length, AGENT_HEADER.length).setValues(defaults);
  }
  return sheet;
}

function getTargetSheet(ss) {
  ss = ss || getTargetSpreadsheet_();
  if (!CONFIG.SHEET_NAME) return ss.getActiveSheet();
  return ensureSheet_(ss, CONFIG.SHEET_NAME, CONFIG.HEADER);
}

function pastikanHeaderAda(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, CONFIG.HEADER.length)
      .setValues([CONFIG.HEADER])
      .setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
}

// ============================================================
// 2. AUTENTIKASI EMAIL OTP @bps.go.id & DIRECT LOGIN HUMAS/ADMIN
// ============================================================


function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

