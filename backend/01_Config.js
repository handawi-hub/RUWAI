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
  // Tier 1 (Nasional termasuk kanal Lampung)
  'antaranews.com',
  'lampung.antaranews.com',
  'biz.kompas.com',
  'detik.com',
  'news.detik.com',
  'ekonomi.republika.co.id',
  'liputan6.com',
  'lampung.idntimes.com',
  'lampung.suara.com',
  'lampung.tribunnews.com',
  'rri.co.id',
  // Tier 2 (Lampung berjaringan nasional / koran / TV daerah)
  'lampost.co',
  'kupastuntas.co',
  'radarlampung.disway.id',
  'radartv.disway.id',
  'radartvnews.com',
  'medialampung.disway.id',
  'radarlampung.co.id',
  'koran.radarlampung.co.id',
  'fajarsumatera.co.id',
  'haluanlampung.com',
  'harianmomentum.com',
  'harianpilar.com',
  'lampung.nu.or.id',
  'lampung.rilis.id',
  'rmollampung.id',
  'translampung.id',
  // Tier 3 (Media daring lokal Lampung & sekitar)
  'analisis.co.id',
  'be1lampung.com',
  'betiklampung.com',
  'bongkarpost.co.id',
  'clickinfo.co.id',
  'deklarasinews.com',
  'dinamik.id',
  'gentamerah.com',
  'gerbangpatriot.com',
  'hanuang.com',
  'idnnewspublish.com',
  'infopengawaskorupsi.my.id',
  'inilampung.com',
  'inspiratif.co.id',
  'intailampung.com',
  'jakartaterkini.id',
  'kakinews.id',
  'kliklampung.com',
  'konkritnews.com',
  'krakatau.id',
  'krakatoa.id',
  'lampung1.com',
  'lampung77.com',
  'lampungbarometer.id',
  'lampungcorner.com',
  'lampungmediaonline.com',
  'lampungpro.co',
  'lampungraya.id',
  'lampungtoday.com',
  'lampungvisual.com',
  'lampungway.com',
  'lampung.radar24.co.id',
  'lensapost.co',
  'lintaslampung.com',
  'liputanglobal-news.com',
  'medianasional.id',
  'medinaslampungnews.co.id',
  'menaramercusuar.my.id',
  'monologis.id',
  'newslampungterkini.com',
  'nuansalampung.com',
  'nwonline.or.id',
  'onetime.id',
  'pelitaekspres.com',
  'pikiranlampung.com',
  'potensinews.id',
  'publikasilampung.id',
  'radarcom.id',
  'saylampung.id',
  'senator.id',
  'sinarlampung.co',
  'suaramedianews.com',
  'suarapemerintah.id',
  'sumaterapost.co',
  'sundalanews.com',
  'swanara.com',
  'teraslampung.com',
  'tribunchannel.com',
  'veritasnews.id',
  'voxlampung.com',
  'wartalampung.id',
  'wartapembaruan.co.id',
  'wawainews.id',
  'warta-palapa.com',
  'jejaring09.com',
  'koraneditor.co',
  'd-actual.id',
  'newsanalis.com',
  'mediarmd.com',
  'gariskomando.com',
  'transsewu.com',
  // Kanal pemerintah
  'lampungprov.go.id',
  'biroadpim.lampungprov.go.id',
  'diskominfotik.lampungprov.go.id',
  'info.metrokota.go.id',
  'lampungselatankab.go.id',
  'lampungtimurkab.go.id',
  'pesisirbaratkab.go.id',
  'tribratanews.lampung.polri.go.id'
];

// Klasifikasi Tier Media dari skill monitoring-media-bps-lampung (pengaturan.json)
const MEDIA_TIERS = {
  'antaranews.com': { nama: 'ANTARA News', tier: 'Tier 1' },
  'lampung.antaranews.com': { nama: 'ANTARA News Lampung', tier: 'Tier 1' },
  'biz.kompas.com': { nama: 'Kompas.com', tier: 'Tier 1' },
  'detik.com': { nama: 'detikcom', tier: 'Tier 1' },
  'news.detik.com': { nama: 'detikcom', tier: 'Tier 1' },
  'ekonomi.republika.co.id': { nama: 'Republika', tier: 'Tier 1' },
  'liputan6.com': { nama: 'Liputan6.com', tier: 'Tier 1' },
  'lampung.idntimes.com': { nama: 'IDN Times Lampung', tier: 'Tier 1' },
  'lampung.suara.com': { nama: 'Suara Lampung', tier: 'Tier 1' },
  'lampung.tribunnews.com': { nama: 'Tribun Lampung', tier: 'Tier 1' },
  'rri.co.id': { nama: 'RRI', tier: 'Tier 1' },
  'lampost.co': { nama: 'Lampung Post (Lampost)', tier: 'Tier 2' },
  'kupastuntas.co': { nama: 'Kupas Tuntas', tier: 'Tier 2' },
  'radarlampung.disway.id': { nama: 'Radar Lampung', tier: 'Tier 2' },
  'radartv.disway.id': { nama: 'Radar TV Lampung', tier: 'Tier 2' },
  'radartvnews.com': { nama: 'Radar TV News', tier: 'Tier 2' },
  'medialampung.disway.id': { nama: 'Media Lampung', tier: 'Tier 2' },
  'radarlampung.co.id': { nama: 'Radar Lampung', tier: 'Tier 2' },
  'koran.radarlampung.co.id': { nama: 'Radar Lampung', tier: 'Tier 2' },
  'fajarsumatera.co.id': { nama: 'Fajar Sumatera', tier: 'Tier 2' },
  'haluanlampung.com': { nama: 'Haluan Lampung', tier: 'Tier 2' },
  'harianmomentum.com': { nama: 'Harian Momentum', tier: 'Tier 2' },
  'harianpilar.com': { nama: 'Harian Pilar', tier: 'Tier 2' },
  'lampung.nu.or.id': { nama: 'NU Online Lampung', tier: 'Tier 2' },
  'lampung.rilis.id': { nama: 'Rilis.id Lampung', tier: 'Tier 2' },
  'rmollampung.id': { nama: 'RMOL Lampung', tier: 'Tier 2' },
  'translampung.id': { nama: 'Trans Lampung', tier: 'Tier 2' },
  'lampungprov.go.id': { nama: 'Pemerintah Provinsi Lampung', tier: 'Kanal pemerintah' },
  'biroadpim.lampungprov.go.id': { nama: 'Pemprov Lampung (Biro Adpim)', tier: 'Kanal pemerintah' },
  'diskominfotik.lampungprov.go.id': { nama: 'Pemprov Lampung (Diskominfotik)', tier: 'Kanal pemerintah' },
  'info.metrokota.go.id': { nama: 'Pemkot Metro', tier: 'Kanal pemerintah' },
  'lampungselatankab.go.id': { nama: 'Pemkab Lampung Selatan', tier: 'Kanal pemerintah' },
  'lampungtimurkab.go.id': { nama: 'Pemkab Lampung Timur', tier: 'Kanal pemerintah' },
  'pesisirbaratkab.go.id': { nama: 'Pemkab Pesisir Barat', tier: 'Kanal pemerintah' },
  'tribratanews.lampung.polri.go.id': { nama: 'Polda Lampung (Tribratanews)', tier: 'Kanal pemerintah' }
};

function resolveMediaTier_(mediaOrUrl) {
  const s = String(mediaOrUrl || '').toLowerCase().trim();
  if (!s) return 'Tier 3';
  const hostMatch = s.match(/^https?:\/\/(?:www\.|m\.|web\.)?([^\/?#]+)/);
  const host = hostMatch ? hostMatch[1] : '';
  if (host && MEDIA_TIERS[host]) return MEDIA_TIERS[host].tier;
  for (const domain in MEDIA_TIERS) {
    if (host && (host === domain || host.endsWith('.' + domain))) return MEDIA_TIERS[domain].tier;
    const namaLower = MEDIA_TIERS[domain].nama.toLowerCase();
    if (s.includes(domain) || s.includes(namaLower)) return MEDIA_TIERS[domain].tier;
  }
  return 'Tier 3';
}

const KOMDIGI_TEMA = [
  'Rilis statistik',
  'Pembinaan statistik sektoral',
  'Sensus & survei',
  'Kerja sama & kelembagaan',
  'Kegiatan & SDM',
  'Layanan data',
  'Isu kritis'
];

const PESAN_UTAMA_BPS = [
  'Data BPS berkualitas dan dapat dipercaya',
  'Data dipakai sebagai dasar kebijakan',
  'Data responden dirahasiakan'
];

const WP_SEARCH_SITES = [
  'wartalampung.id',
  'deklarasinews.com',
  'pelitaekspres.com',
  'monologis.id',
  'sumaterapost.co',
  'saylampung.id',
  'bongkarpost.co.id',
  'gerbangpatriot.com',
  'be1lampung.com',
  'clickinfo.co.id',
  'sinarlampung.co',
  'kakinews.id',
  'krakatoa.id',
  'tribunchannel.com',
  'lampungway.com',
  'gentamerah.com',
  'nuansalampung.com',
  'onetime.id',
  'potensinews.id',
  'lampungpro.co',
  'inilampung.com',
  'lampungbarometer.id',
  'lampungvisual.com',
  'lintaslampung.com',
  'intailampung.com',
  'hanuang.com',
  'betiklampung.com',
  'analisis.co.id',
  'wawainews.id',
  'kliklampung.com',
  'newslampungterkini.com',
  'sundalanews.com',
  'veritasnews.id',
  'teraslampung.com',
  'harianpilar.com',
  'fajarsumatera.co.id',
  'haluanlampung.com',
  'voxlampung.com',
  'lampung77.com'
];

const RRI_TAG_URLS = [
  'https://rri.co.id/tag/bps-lampung',
  'https://rri.co.id/tag/bps-provinsi-lampung',
  'https://rri.co.id/tag/ntp-lampung'
];

const QUERY_UMUM = [
  '"BPS Provinsi Lampung"',
  '"BPS Lampung"',
  '"Badan Pusat Statistik Provinsi Lampung"',
  '"Badan Pusat Statistik (BPS) Provinsi Lampung"',
  '"Sensus Ekonomi 2026" Lampung',
  '"SE2026" Lampung',
  'BPS Lampung (inflasi OR ekspor OR impor OR NTP OR kemiskinan OR pengangguran OR "pertumbuhan ekonomi" OR sensus OR survei OR pariwisata OR padi OR "neraca perdagangan")',
  '("Ahmadriswan Nasution" OR "Hermawan Prasetyo" OR "Kepala BPS Lampung" OR "petugas BPS Lampung") BPS',
  '"Berita Resmi Statistik" Lampung'
];

const QUERY_DOMAIN_TERMS = '("BPS Provinsi Lampung" OR "BPS Lampung" OR "Badan Pusat Statistik" OR "Berita Resmi Statistik" OR "Sensus Ekonomi 2026" OR "SE2026" OR "Ahmadriswan Nasution" OR "Hermawan Prasetyo")';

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
  { name: 'Pikiran Lampung', url: 'https://www.pikiranlampung.com/feeds/posts/default?alt=rss&max-results=50', trusted: false },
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
  VERSION: '7.5.0',
  API_KEY_PROPERTY: 'GEMINI_API_KEY',
  TELEGRAM_TOKEN_PROPERTY: 'TELEGRAM_BOT_TOKEN',
  TELEGRAM_CHAT_ID_PROPERTY: 'TELEGRAM_CHAT_ID',
  MODEL: 'gemini-4-hydrogen',
  GEMINI_MODEL: 'gemini-4-hydrogen',
  GEMINI_FALLBACK_MODELS: ['gemini-4-hydrogen', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'],
  // Penilaian berita: model ringan lebih dulu karena jumlahnya ratusan; berikutnya cadangan.
  ANALYSIS_MODELS: ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
  AGENTIC: {
    BRS_SELF_REFLECTION_ENABLED: true,
    BRS_MAX_REFLECTION_PASSES: 1,
    RADAR_RAG_HISTORY_LIMIT: 6,
    RADAR_MAX_OUTPUT_TOKENS: 4096
  },

  QUERY_UMUM: QUERY_UMUM,
  QUERY_PEMPROV: QUERY_PEMPROV,
  DOMAINS_LOKAL: DOMAINS_LOKAL,
  DOMAIN_GROUP_SIZE: 8,
  FETCH_BATCH_SIZE: 8,
  WP_SEARCH_ENABLED: true,
  WP_SEARCH_SITES: WP_SEARCH_SITES,
  WP_SEARCH_PER_PAGE: 50,
  RRI_TAG_URLS: RRI_TAG_URLS,
  NEAR_DUP_THRESHOLD: 0.72,

  RSS_WINDOW: '7d',
  MAX_ITEMS: 100,
  MAX_NEW_PER_RUN: 150,
  MAX_PEMPROV_PER_RUN: 25,
  MAX_ANALYSIS_PER_RUN: 10,
  MAX_ANALYSIS_PER_QUEUE_RUN: 12,
  MAX_GEMINI_FAIL_BERUNTUN: 3,
  FALLBACK_SETELAH_HARI: 3,

  // 'ketat' | 'sedang' | 'longgar'
  MODE_RELEVANSI: 'ketat',

  SLEEP_BETWEEN_CALLS_MS: 4200,
  SLEEP_BETWEEN_BATCH_MS: 600,
  CRAWL_BUDGET_MS: 200000,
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

