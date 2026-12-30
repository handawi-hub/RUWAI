
const KAMUS_STATISTIK_PEMPROV = {
  ekonomi_harga: /\b(inflasi|deflasi|tpid|ihk|harga\s+(?:pangan|beras|cabai|bawang|minyak|telur|daging)|sembako|operasi\s+pasar|pdrb|pertumbuhan\s+ekonomi|investasi|ekspor|impor|umkm|industri|pariwisata|wisatawan|okupansi\s+hotel|bakauheni|sensus\s+ekonomi)\b/i,
  sosial_demografi: /\b(kemiskinan|penduduk\s+miskin|garis\s+kemiskinan|gini|ketimpangan|pengangguran|tpt|tenaga\s+kerja|upah\s+minimum|ump|ipm|pembangunan\s+manusia|stunting|sanitasi|kependudukan|bonus\s+demografi|bansos)\b/i,
  pertanian_podes: /\b(ntp|nilai\s+tukar\s+petani|produksi\s+padi|panen|jagung|singkong|kopi|lada|sawit|ketahanan\s+pangan|surplus\s+beras|luasan\s+panen|perikanan|peternakan|desa\s+maju|desa\s+mandiri|podes|infrastruktur\s+desa)\b/i,
  sektoral_sdi: /\b(satu\s+data|sdi|data\s+sektoral|epss|indeks\s+pembangunan\s+statistik|ips|desa\s+cantik|metadata|bappeda|rpjmd|rkpd|kebijakan\s+berbasis\s+data|validasi\s+data)\b/i
};
const NOISE_PEMPROV_EXCL = /\b(laka\s+lantas|kecelakaan\s+tunggal|curanmor|begal|narkoba|sabu|tawuran|pencurian|perampokan|pembunuhan|selebritis|artis|liga\s+1|turnamen\s+futsal)\b/i;

function deteksiDomainStatistikPemprov_(teks) {
  const s = String(teks || '');
  if (KAMUS_STATISTIK_PEMPROV.ekonomi_harga.test(s)) return 'Ekonomi & Harga';
  if (KAMUS_STATISTIK_PEMPROV.sosial_demografi.test(s)) return 'Sosial & Kependudukan';
  if (KAMUS_STATISTIK_PEMPROV.pertanian_podes.test(s)) return 'Pertanian & Podes';
  if (KAMUS_STATISTIK_PEMPROV.sektoral_sdi.test(s)) return 'Statistik Sektoral & SDI';
  return '';
}
// ============================================================
// 03_Crawler_RSS.js — Autonomous Crawler, RSS Fetch, Filter & Pembersihan
// ============================================================

const REGEX_SPAM_NON_BPS = /\b(promo|diskon|cashback|dp\s*ringan|angsuran|kredit\s*motor|dealer|showroom|honda\s*beat|vario|scoopy|pcx|yamaha|nmax|aerox|suzuki|daihatsu|toyota|mitsubishi|wuling|otomotif|spesifikasi|harga\s*otr|touring|curanmor|begal|narkoba|sabu|ganja|tewas|tabrakan|kecelakaan|pembunuhan|pencurian|tawuran|judi\s*online|slot\s*gacor|prediksi\s*skor|liga\s*1|timnas|asesmen\s*bakat|penerimaan\s*peserta\s*didik|ppdb)\b/i;

// Entitas resmi BPS (institusi, pejabat, rilis resmi, sensus/survei)
const KANAL_BPS = 'BPS_INTERNAL';
const KANAL_PEMPROV = 'PEMPROV';

// Pola wajib BPS Provinsi Lampung dari skill monitoring-media-bps-lampung (menghindari salah cocok BPS kabupaten)
const POLA_WAJIB_BPS_PROVINSI = /(?:\bBPS\b|Badan Pusat Statistik)(?:\s*\(\s*BPS\s*\))?\s*,?\s*(?:Provinsi\s+|Prov\.?\s+)?Lampung\b(?!\s+(?:Selatan|Tengah|Utara|Timur|Barat)\b)/i;

const REGEX_ENTITAS_BPS = /\b(bps|badan\s*pusat\s*statistik|berita\s*resmi\s*statistik|brs|sensus\s*ekonomi|se2026|sensus\s*penduduk|sensus\s*pertanian|susenas|sakernas|regsosek|descan|desa\s*cantik|pojok\s*statistik|sahabat\s*data|agen\s*statistik|ahmadriswan\s*nasution|ahmadriswan|hermawan\s*prasetyo)\b/i;

const REGEX_ENTITAS_PEMPROV = /\b(pemprov\s*lampung|pemerintah\s*provinsi\s*lampung|gubernur\s*lampung|wakil\s*gubernur\s*lampung|wagub\s*lampung|sekdaprov\s*lampung|tpid\s*lampung|apbd\s*lampung|dprd\s*lampung|kebijakan\s*pemprov)\b/i;

const REGEX_TOPIK_KEBIJAKAN_DAERAH = /\b(kebijakan|ekonomi|inflasi|deflasi|harga\s*pangan|sembako|beras|cabai|investasi|kemiskinan|pengangguran|pertanian|petani|ntp|gabah|kopi|singkong|jagung|ekspor|impor|umkm|pariwisata|infrastruktur|apbd|bansos|stunting|ketahanan\s*pangan)\b/i;

// Indikator statistik makro resmi (valid jika bersanding dengan konteks Lampung)
const REGEX_INDIKATOR_MAKRO = /\b(inflasi|deflasi|pertumbuhan\s*ekonomi|pdrb|kemiskinan|garis\s*kemiskinan|pengangguran|tpt|nilai\s*tukar\s*petani|ntp|neraca\s*perdagangan|ekspor|impor|indeks\s*pembangunan\s*manusia|ipm|rasio\s*gini|gini\s*ratio|ksa\s*padi|ksa\s*jagung)\b/i;

// Wilayah Provinsi Lampung (provinsi + seluruh 15 kabupaten/kota)
const REGEX_WILAYAH_LAMPUNG = /\b(lampung|bandar\s*lampung|metro|pringsewu|pesawaran|tanggamus|mesuji|tulang\s*bawang|way\s*kanan|pesisir\s*barat)\b/i;

const REGEX_WILAYAH_LAIN = new RegExp(
  '\\bbps\\s+(?:kabupaten|kota|provinsi|prov\\.?|kab\\.?)?\\s*(?:' +
  WILAYAH_LUAR_LAMPUNG.join('|') +
  ')\\b',
  'i'
);

const REGEX_WILAYAH_LAIN_BEBAS = new RegExp(
  '\\b(?:' + WILAYAH_LUAR_LAMPUNG.join('|') + ')\\b',
  'i'
);


function jalankanAutonomousOffice() {
  const now = new Date();
  const tgl = Number(Utilities.formatDate(now, CONFIG.TIMEZONE, 'd'));
  const jam = Number(Utilities.formatDate(now, CONFIG.TIMEZONE, 'H'));

  const isMasaSiaga = tgl >= CONFIG.TANGGAL_SIAGA_AWAL && tgl <= CONFIG.TANGGAL_SIAGA_AKHIR;
  const isJamNormal = CONFIG.JAM_NORMAL.includes(jam);

  if (!isMasaSiaga && !isJamNormal) {
    Logger.log(`⏭️ Dilewati (tgl ${tgl}, jam ${jam}:00 WIB di luar jadwal).`);
    return;
  }
  tarikBeritaOtomatis();
}

function tarikBeritaOtomatis(opsi) {
  const startMs = Date.now();
  const o = (opsi && typeof opsi === 'object') ? opsi : {};
  const opt = {
    window: typeof o.window === 'string' ? o.window : CONFIG.RSS_WINDOW,
    maxNew: Number(o.maxNew) > 0 ? Number(o.maxNew) : CONFIG.MAX_NEW_PER_RUN,
    tanpaTelegram: o.tanpaTelegram === true
  };

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    Logger.log('⏭️ Dilewati: proses crawler/antrean lain masih berjalan.');
    return 0;
  }
  let jumlahBaru = 0;
  try {
    jumlahBaru = jalankanCrawler_(getTargetSpreadsheet_(), startMs, opt);
  } finally {
    lock.releaseLock();
  }

  if (jumlahBaru > 0) {
    try {
      jalankanAnalisisKlasterIsu({ silentIfNormal: true, skipTelegram: opt.tanpaTelegram });
    } catch (radarErr) {
      Logger.log('⚠️ Issue Radar pasca-crawling dilewati: ' + radarErr.message);
    }
  }
  return jumlahBaru;
}

function backfillBerita7Hari() {
  return tarikBeritaOtomatis({ window: '7d', maxNew: 100, tanpaTelegram: true });
}

function backfillBerita30Hari() {
  return tarikBeritaOtomatis({ window: '30d', maxNew: 200, tanpaTelegram: true });
}

function backfillBeritaArsip2026() {
  return tarikBeritaOtomatis({ window: '180d', maxNew: 300, tanpaTelegram: true });
}

/**
 * Backfill per minggu (after:/before:) untuk menembus batas 100 hasil/kueri Google News RSS.
 * Adaptasi strategi jendela mingguan dari kumpul.py (skill monitoring-media-bps-lampung).
 * Contoh: backfillPerMinggu('2026-01-01', '2026-12-31')
 */
function backfillPerMinggu(awalIso, akhirIso) {
  const startMs = Date.now();
  const awal = new Date((awalIso || '2026-01-01') + 'T00:00:00+07:00');
  const akhir = new Date((akhirIso || Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd')) + 'T00:00:00+07:00');
  if (isNaN(awal.getTime()) || isNaN(akhir.getTime()) || akhir < awal) {
    throw new Error('Rentang tanggal tidak valid: ' + awalIso + ' s.d. ' + akhirIso);
  }

  const fmtIso = d => Utilities.formatDate(d, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    Logger.log('⏭️ Backfill mingguan dilewati: proses lain berjalan.');
    return 0;
  }

  try {
    const ss = getTargetSpreadsheet_();
    const sheet = getTargetSheet(ss);
    pastikanHeaderAda(sheet);

    const lastRow = sheet.getLastRow();
    const existingData = lastRow >= 2 ? sheet.getRange(2, 1, lastRow - 1, 5).getValues() : [];
    const seenLinks = new Set(existingData.map(r => normalizeLink(r[3])).filter(Boolean));
    const seenKeys = new Set(existingData.map(r => kunciJudul_(r[1], r[2])));
    const kandidat = [];
    const queryList = (CONFIG.QUERY_UMUM || []).slice(0, 6); // 6 kueri inti agar hemat kuota & cepat

    let cursor = new Date(awal.getTime());
    let totalQueries = 0;
    while (cursor <= akhir) {
      if (Date.now() - startMs > CONFIG.MAX_RUNTIME_MS) {
        Logger.log('⏱️ Berhenti lebih awal di ' + fmtIso(cursor) + ' (batas waktu Apps Script). Jalankan ulang mulai tanggal tersebut.');
        break;
      }
      const endWin = addDays(cursor, 6) < akhir ? addDays(cursor, 6) : akhir;
      const winSuffix = ' after:' + fmtIso(addDays(cursor, -1)) + ' before:' + fmtIso(addDays(endWin, 1));
      const batch = queryList.map(q => ({
        type: 'gnews',
        kanal: KANAL_BPS,
        label: '[BACKFILL ' + fmtIso(cursor) + '] ' + labelQuery_(q),
        url: 'https://news.google.com/rss/search?q=' + encodeURIComponent(q + winSuffix) + '&hl=id&gl=ID&ceid=ID:id',
        media: null,
        trusted: false
      }));
      totalQueries += batch.length;
      const results = fetchFeedBatch_(batch);
      for (let j = 0; j < batch.length; j++) {
        const res = results[j];
        if (!res.ok) continue;
        for (let i = 0; i < res.items.length; i++) {
          const it = parseItem_(res.items[i], null);
          if (!it.link) continue;
          const dateObj = it.rawPub ? new Date(it.rawPub) : new Date(0);
          if (isNaN(dateObj.getTime()) || dateObj < awal) continue;
          const linkKey = normalizeLink(it.link);
          const titleKey = kunciJudul_(it.title, it.media);
          const judulBersih = bersihkanJudulGnews_(it.title, it.media);
          if (seenLinks.has(linkKey) || seenKeys.has(titleKey) || isJudulMiripDenganKandidat_(judulBersih, it.media, kandidat)) continue;
          const relevansi = tentukanRelevansi_(judulBersih, it.descPlain, batch[j]);
          if (!relevansi) continue;
          seenLinks.add(linkKey);
          seenKeys.add(titleKey);
          kandidat.push({ dateObj: dateObj, rawPub: it.rawPub, title: it.title, link: it.link, media: it.media, relevansi: relevansi });
        }
      }
      cursor = addDays(endWin, 1);
      Utilities.sleep(350);
    }

    if (kandidat.length > 0) {
      kandidat.sort((a, b) => b.dateObj - a.dateObj);
      const newRows = kandidat.map(c => [
        formatPubDate(c.rawPub),
        c.title,
        c.media,
        c.link,
        susunSelAnalisis_(null, c.relevansi, KANAL_BPS, c.media, c.link)
      ]);
      const allRows = newRows.concat(existingData);
      allRows.sort((a, b) => parseDateCustom(b[0]) - parseDateCustom(a[0]));
      sheet.getRange(2, 1, allRows.length, 5).setValues(allRows);
    }
    simpanCrawlerLog_(ss, [buatBarisLog_('(backfill-mingguan)', 'OK', totalQueries, kandidat.length, 0, 0, 0,
      'Rentang ' + fmtIso(awal) + ' s.d. ' + fmtIso(akhir))]);
    Logger.log('✅ Backfill mingguan selesai | kueri: ' + totalQueries + ' | baru: ' + kandidat.length);
    return kandidat.length;
  } finally {
    lock.releaseLock();
  }
}

function jalankanCrawler_(ss, startMs, opt) {
  const sheet = getTargetSheet(ss);
  pastikanHeaderAda(sheet);
  ensureAgentStateSheet_(ss);

  updateAgentStatus('crawler', 'WORKING',
    `Memindai sumber berita BPS Provinsi Lampung (jendela ${opt.window})...`, ss.getUrl());

  const stat = { sumber: 0, gagal: 0, dicek: 0, duplikat: 0, ditolak: 0, lama: 0 };
  const logRows = [];

  try {
    const lastRow = sheet.getLastRow();
    const existingData = lastRow >= 2 ? sheet.getRange(2, 1, lastRow - 1, 5).getValues() : [];
    const seenLinks = new Set(existingData.map(r => normalizeLink(r[3])).filter(Boolean));
    const seenKeys = new Set(existingData.map(r => kunciJudul_(r[1], r[2])));
    const batasTanggal = new Date(CONFIG.TANGGAL_MULAI);

    const kandidat = [];
    const sumberList = buildSumberList_(opt.window);
    const batchSize = Math.max(1, Number(CONFIG.FETCH_BATCH_SIZE) || 6);

    for (let b = 0; b < sumberList.length; b += batchSize) {
      const batch = sumberList.slice(b, b + batchSize);

      if (Date.now() - startMs > CONFIG.CRAWL_BUDGET_MS) {
        batch.forEach(s => logRows.push(buatBarisLog_(s.label, 'DILEWATI', 0, 0, 0, 0, 0, 'Anggaran waktu crawling habis')));
        continue;
      }

      const results = fetchFeedBatch_(batch);

      for (let j = 0; j < batch.length; j++) {
        const sumber = batch[j];
        const res = results[j];
        stat.sumber++;

        if (!res.ok) {
          stat.gagal++;
          logRows.push(buatBarisLog_(sumber.label, 'GAGAL', 0, 0, 0, 0, 0, res.error));
          continue;
        }

        const jumlah = Math.min(res.items.length, CONFIG.MAX_ITEMS);
        stat.dicek += jumlah;
        let baru = 0, dup = 0, tolak = 0, lama = 0;

        for (let i = 0; i < jumlah; i++) {
          const it = (sumber.type === 'wp_json' || sumber.type === 'rri_tag') ? res.items[i] : parseItem_(res.items[i], sumber.media);
          if (!it.link) { lama++; continue; }

          const dateObj = it.rawPub ? new Date(it.rawPub) : new Date(0);
          if (isNaN(dateObj.getTime()) || dateObj < batasTanggal) { lama++; continue; }

          const linkKey = normalizeLink(it.link);
          const titleKey = kunciJudul_(it.title, it.media);
          const judulBersih = sumber.type === 'gnews' ? bersihkanJudulGnews_(it.title, it.media) : it.title;
          if (seenLinks.has(linkKey) || seenKeys.has(titleKey) || isJudulMiripDenganKandidat_(judulBersih, it.media, kandidat)) { dup++; continue; }

          const relevansi = tentukanRelevansi_(judulBersih, it.descPlain, sumber);
          if (!relevansi) { tolak++; continue; }

          seenLinks.add(linkKey);
          seenKeys.add(titleKey);
          kandidat.push({ dateObj: dateObj, rawPub: it.rawPub, title: it.title, link: it.link, media: it.media, descPlain: it.descPlain, relevansi: relevansi, kanal: sumber.kanal || KANAL_BPS });
          baru++;
        }

        stat.duplikat += dup;
        stat.ditolak += tolak;
        stat.lama += lama;
        logRows.push(buatBarisLog_(sumber.label, 'OK', res.items.length, baru, dup, tolak, lama, ''));
      }

      if (b + batchSize < sumberList.length) {
        Utilities.sleep(CONFIG.SLEEP_BETWEEN_BATCH_MS);
      }
    }

    kandidat.sort((a, b) => b.dateObj - a.dateObj);
    const dipilih = kandidat.slice(0, opt.maxNew);
    const tertunda = kandidat.length - dipilih.length;
    if (tertunda > 0) {
      logRows.push(buatBarisLog_('(ringkasan)', 'INFO', 0, 0, 0, 0, 0,
        `${tertunda} berita melebihi batas ${opt.maxNew}/run, diambil di run berikutnya`));
    }

    const newRows = [];
    let percobaan = 0, berhasil = 0, gagalBeruntun = 0;

    for (let k = 0; k < dipilih.length; k++) {
      const c = dipilih[k];
      let analisis = null;

      const boleh = percobaan < CONFIG.MAX_ANALYSIS_PER_RUN &&
        gagalBeruntun < CONFIG.MAX_GEMINI_FAIL_BERUNTUN &&
        (Date.now() - startMs) < CONFIG.MAX_RUNTIME_MS;

      if (boleh) {
        percobaan++;
        if (percobaan === 1 || percobaan % 5 === 0) {
          updateAgentStatus('crawler', 'WORKING',
            `Menganalisis (${percobaan}/${Math.min(CONFIG.MAX_ANALYSIS_PER_RUN, dipilih.length)}): ${c.title.substring(0, 50)}...`,
            ss.getUrl());
        }
        const r = analisisGemini_(c.title, c.descPlain, c.media, c.kanal);
        if (r.ok) {
          analisis = r.text;
          berhasil++;
          gagalBeruntun = 0;
        } else {
          gagalBeruntun++;
          Logger.log('⚠️ Analisis Gemini gagal: ' + r.error);
        }
        Utilities.sleep(CONFIG.SLEEP_BETWEEN_CALLS_MS);
      }

      newRows.push({
        dateObj: c.dateObj,
        rawPub: c.rawPub,
        row: [formatPubDate(c.rawPub), c.title, c.media, c.link, susunSelAnalisis_(analisis, c.relevansi, c.kanal, c.media, c.link)]
      });
    }

    if (newRows.length > 0) {
      const allRows = newRows.map(n => n.row).concat(existingData);
      allRows.sort((a, b) => parseDateCustom(b[0]) - parseDateCustom(a[0]));
      sheet.getRange(2, 1, allRows.length, 5).setValues(allRows);
    }

    // Autonomous Self-Cleaning: pastikan tidak ada baris liar bertahan di Monitoring
    const dibersihkan = bersihkanSheetTakRelevan_(false, true);
    if (dibersihkan > 0) {
      Logger.log(`🧹 Auto-Cleaner menyapu ${dibersihkan} baris tak relevan pasca-crawling.`);
    }

    simpanCrawlerLog_(ss, logRows);

    const antre = newRows.length - berhasil;
    const catatanGagal = stat.gagal > 0 ? ` ${stat.gagal} sumber gagal (lihat Crawler_Log).` : '';
    Logger.log(`✅ Crawling v7.1.1 | sumber: ${stat.sumber} (gagal ${stat.gagal}) | dicek: ${stat.dicek} | baru: ${newRows.length} | dobel: ${stat.duplikat} | ditolak: ${stat.ditolak}`);

    if (stat.sumber > 0 && stat.gagal === stat.sumber) {
      updateAgentStatus('crawler', 'ERROR', 'Semua sumber gagal diakses. Lihat sheet Crawler_Log.', ss.getUrl());
    } else if (newRows.length > 0) {
      updateAgentStatus('crawler', 'DONE',
        `Selesai: ${newRows.length} berita baru (${berhasil} dianalisis, ${antre} antre).${catatanGagal}`, ss.getUrl());
      if (!opt.tanpaTelegram) kirimNotifTelegram_(newRows, ss.getUrl());
    } else {
      updateAgentStatus('crawler', 'IDLE',
        `Pemindaian selesai (${stat.dicek} item dari ${stat.sumber - stat.gagal} sumber, belum ada baru).${catatanGagal}`, ss.getUrl());
    }
    return newRows.length;
  } catch (error) {
    Logger.log('❌ Crawler error: ' + error);
    simpanCrawlerLog_(ss, logRows.concat([buatBarisLog_('(crawler)', 'ERROR', 0, 0, 0, 0, 0, String(error))]));
    updateAgentStatus('crawler', 'ERROR', 'Gagal menarik berita: ' + error.message, '-');
    throw error;
  }
}

function prosesAntreanAnalisis() {
  const startMs = Date.now();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    Logger.log('⏭️ Antrean dilewati: proses lain masih berjalan.');
    return 0;
  }

  try {
    const ss = getTargetSpreadsheet_();
    const sheet = getTargetSheet(ss);
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return 0;

    const rows = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
    const antre = [];
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][4] || '').indexOf(PENDING_TAG) !== -1) antre.push(i);
    }
    if (antre.length === 0) return 0;

    antre.sort((a, b) => parseDateCustom(rows[b][0]) - parseDateCustom(rows[a][0]));
    updateAgentStatus('crawler', 'WORKING', `Menganalisis antrean (${antre.length} berita)...`, ss.getUrl());

    const selesai = new Set();
    let berhasil = 0, gagalBeruntun = 0, adaGagal = false;

    for (let k = 0; k < antre.length && k < CONFIG.MAX_ANALYSIS_PER_QUEUE_RUN; k++) {
      if (gagalBeruntun >= CONFIG.MAX_GEMINI_FAIL_BERUNTUN || Date.now() - startMs > CONFIG.MAX_RUNTIME_MS) break;

      const idx = antre[k];
      const judul = String(rows[idx][1] || '');
      const media = String(rows[idx][2] || '');
      const kanalAntre = ambilKanalDariAnalisis_(rows[idx][4]);
      const prefix = ambilPrefixAnalisis_(rows[idx][4], kanalAntre);
      const r = analisisGemini_(stripMediaSuffix_(judul, media), judul, media, kanalAntre);
      if (r.ok) {
        sheet.getRange(idx + 2, 5).setValue(prefix + r.text);
        selesai.add(idx);
        berhasil++;
        gagalBeruntun = 0;
      } else {
        gagalBeruntun++;
        adaGagal = true;
        Logger.log('⚠️ Antrean: analisis gagal (' + r.error + ') untuk: ' + judul);
      }
      Utilities.sleep(CONFIG.SLEEP_BETWEEN_CALLS_MS);
    }

    let template = 0;
    if (adaGagal) {
      const sekarang = new Date();
      for (let k = 0; k < antre.length; k++) {
        const idx = antre[k];
        if (selesai.has(idx)) continue;
        const umurHari = (sekarang - parseDateCustom(rows[idx][0])) / 86400000;
        if (umurHari > CONFIG.FALLBACK_SETELAH_HARI) {
          const kanalAntre = ambilKanalDariAnalisis_(rows[idx][4]);
          const prefix = ambilPrefixAnalisis_(rows[idx][4], kanalAntre);
          sheet.getRange(idx + 2, 5).setValue(prefix + fallbackAnalisis_(String(rows[idx][1] || ''), kanalAntre));
          selesai.add(idx);
          template++;
        }
      }
    }

    // Autonomous Self-Cleaning pasca-analisis AI
    if (berhasil > 0) {
      bersihkanSheetTakRelevan_(false, true);
    }

    const sisa = antre.length - selesai.size;
    Logger.log(`✅ Antrean | berhasil: ${berhasil} | template: ${template} | sisa: ${sisa}`);
    updateAgentStatus('crawler', 'DONE',
      `Antrean analisis: ${berhasil} selesai${template ? `, ${template} template` : ''}, sisa ${sisa}.`, ss.getUrl());
    return berhasil;
  } finally {
    lock.releaseLock();
  }
}

// ---------- Susunan sel Analisis ----------
function ambilKanalDariAnalisis_(selAnalisis) {
  const m = String(selAnalisis || '').match(/\[KANAL:\s*(BPS_INTERNAL|PEMPROV)\]/i);
  return m ? m[1].toUpperCase() : KANAL_BPS;
}

function susunSelAnalisis_(analisis, relevansi, kanal, media, link) {
  const k = (kanal === KANAL_PEMPROV) ? KANAL_PEMPROV : KANAL_BPS;
  const tier = (typeof resolveMediaTier_ === 'function') ? resolveMediaTier_(link || media) : '';
  const tagKanal = '[KANAL: ' + k + ']' + (tier ? ' [TIER: ' + tier + ']' : '');
  const isi = analisis || ('\u23F3 ' + PENDING_TAG);
  if (relevansi && relevansi !== 'Judul' && relevansi !== 'Judul+Isi') {
    return tagKanal + '\nRELEVANSI: ' + relevansi + ' (cek manual relevansi)\n' + isi;
  }
  return tagKanal + '\n' + isi;
}

function ambilPrefixAnalisis_(selAnalisis, kanalDefault) {
  const s = String(selAnalisis || '');
  const k = ambilKanalDariAnalisis_(s) || kanalDefault || KANAL_BPS;
  const mRel = s.match(/^RELEVANSI:[^\n]*/m);
  return '[KANAL: ' + k + ']\n' + (mRel ? mRel[0] + '\n' : '');
}

// ---------- Daftar sumber ----------
function buildDomainQueries_(domains, size, terms) {
  const out = [];
  const n = Math.max(1, Number(size) || 5);
  const qTerms = terms || QUERY_DOMAIN_TERMS;
  for (let i = 0; i < domains.length; i += n) {
    const sites = domains.slice(i, i + n).map(d => 'site:' + d).join(' OR ');
    out.push(qTerms + ' (' + sites + ')');
  }
  return out;
}

function labelQuery_(q) {
  const sites = String(q).match(/site:[^\s)]+/g);
  if (sites) return sites.map(s => s.replace('site:', '')).join(', ');
  const t = String(q);
  return t.length > 60 ? t.substring(0, 57) + '...' : t;
}

function buildSumberList_(windowStr) {
  const list = [];

  // MATA 1: BPS Provinsi Lampung (Internal & Citra Institusi)
  CONFIG.QUERY_UMUM.forEach(q => list.push({
    type: 'gnews', kanal: KANAL_BPS, label: '[BPS] GNews: ' + labelQuery_(q), url: buildRssUrl(q, windowStr), media: null, trusted: false
  }));

  FEEDS_LANGSUNG.forEach(f => list.push({
    type: 'direct', kanal: KANAL_BPS, label: '[BPS] Feed: ' + f.name, url: f.url, media: f.name, trusted: !!f.trusted
  }));

  buildDomainQueries_(CONFIG.DOMAINS_LOKAL, CONFIG.DOMAIN_GROUP_SIZE, QUERY_DOMAIN_TERMS).forEach(q => list.push({
    type: 'gnews', kanal: KANAL_BPS, label: '[BPS] Media Lokal: ' + labelQuery_(q), url: buildRssUrl(q, windowStr), media: null, trusted: false
  }));

  // MATA 1B: Pencarian langsung WordPress REST API (adaptasi skill monitoring-media-bps-lampung)
  if (CONFIG.WP_SEARCH_ENABLED && Array.isArray(CONFIG.WP_SEARCH_SITES)) {
    CONFIG.WP_SEARCH_SITES.forEach(host => {
      const namaMedia = (typeof MEDIA_TIERS !== 'undefined' && MEDIA_TIERS[host]) ? MEDIA_TIERS[host].nama : host;
      list.push({
        type: 'wp_json',
        kanal: KANAL_BPS,
        label: '[BPS] WP API: ' + host,
        url: 'https://' + host + '/wp-json/wp/v2/posts?search=BPS+Lampung&per_page=' + (CONFIG.WP_SEARCH_PER_PAGE || 50) + '&_fields=link,date,title,content',
        media: namaMedia,
        trusted: false
      });
    });
  }

  // MATA 1C: Halaman tag RRI langsung (adaptasi halaman_topik di skill monitoring-media-bps-lampung)
  if (Array.isArray(CONFIG.RRI_TAG_URLS)) {
    CONFIG.RRI_TAG_URLS.forEach(tagUrl => {
      list.push({
        type: 'rri_tag',
        kanal: KANAL_BPS,
        label: '[BPS] RRI Tag: ' + tagUrl.replace(/^https?:\/\/[^/]+/, ''),
        url: tagUrl,
        media: 'RRI',
        trusted: false
      });
    });
  }

  // MATA 2: Kebijakan & Isu Daerah Pemprov Lampung (Eksternal & TPID)
  (CONFIG.QUERY_PEMPROV || []).forEach(q => list.push({
    type: 'gnews', kanal: KANAL_PEMPROV, label: '[PEMPROV] GNews: ' + labelQuery_(q), url: buildRssUrl(q, windowStr), media: null, trusted: false
  }));

  buildDomainQueries_(CONFIG.DOMAINS_LOKAL, CONFIG.DOMAIN_GROUP_SIZE, QUERY_DOMAIN_TERMS_PEMPROV).forEach(q => list.push({
    type: 'gnews', kanal: KANAL_PEMPROV, label: '[PEMPROV] Media Lokal: ' + labelQuery_(q), url: buildRssUrl(q, windowStr), media: null, trusted: false
  }));

  return list;
}

// ---------- Ambil & parse feed (Paralel Batch + Single Fallback) ----------
function parseFeedResponse_(resp, label) {
  const code = resp.getResponseCode();
  const body = (resp.getContentText() || '').trim();
  if (code === 200 && /^(<\?xml|<rss|<feed)/i.test(body)) {
    try {
      const root = XmlService.parse(body).getRootElement();
      const channel = root.getChild('channel');
      if (channel) {
        return { ok: true, code: code, items: channel.getChildren('item'), error: '' };
      }
      const atomNs = root.getNamespace();
      const entries = root.getChildren('entry', atomNs);
      if (entries && entries.length > 0) {
        return { ok: true, code: code, items: entries, error: '' };
      }
      return { ok: false, code: code, items: [], error: `Format feed tidak dikenali [${label}]` };
    } catch (err) {
      return { ok: false, code: code, items: [], error: `XML Parse Error: ${err.message} [${label}]` };
    }
  }
  return { ok: false, code: code, items: [], error: `Respons non-XML (HTTP ${code}) [${label}]` };
}

function parseWpJsonResponse_(resp, label, mediaName) {
  const code = resp.getResponseCode();
  const body = (resp.getContentText() || '').trim();
  if (code !== 200) {
    return { ok: false, code: code, items: [], error: 'WP API HTTP ' + code + ' [' + label + ']' };
  }
  try {
    const arr = JSON.parse(body);
    if (!Array.isArray(arr)) {
      return { ok: false, code: code, items: [], error: 'WP API bukan array JSON [' + label + ']' };
    }
    const items = arr.map(x => ({
      title: stripHtml_((x.title && x.title.rendered) || ''),
      link: String(x.link || '').trim(),
      descPlain: stripHtml_((x.content && x.content.rendered) || '').substring(0, 1500),
      rawPub: x.date || '',
      media: mediaName || label
    })).filter(it => it.link && it.title);
    return { ok: true, code: code, items: items, error: '' };
  } catch (err) {
    return { ok: false, code: code, items: [], error: 'WP JSON Parse Error: ' + err.message + ' [' + label + ']' };
  }
}

function parseRriTagResponse_(resp, label, mediaName) {
  const code = resp.getResponseCode();
  const body = (resp.getContentText() || '').trim();
  if (code !== 200 || !body) {
    return { ok: false, code: code, items: [], error: 'RRI Tag HTTP ' + code + ' [' + label + ']' };
  }
  const seen = new Set();
  const items = [];
  const reAnchor = /<a[^>]+href=["']((?:https?:\/\/rri\.co\.id)?\/[^"'?#]*\/\d{5,}\/[a-z0-9-]{12,})["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = reAnchor.exec(body)) !== null) {
    let href = m[1];
    if (href.startsWith('/')) href = 'https://rri.co.id' + href;
    href = href.split('?')[0].split('#')[0];
    if (seen.has(href)) continue;
    const title = stripHtml_(m[2]);
    if (!title || title.length < 15) continue;
    seen.add(href);
    items.push({
      title: title,
      link: href,
      descPlain: title,
      rawPub: new Date().toISOString(),
      media: mediaName || 'RRI'
    });
    if (items.length >= 40) break;
  }
  return { ok: true, code: code, items: items, error: '' };
}

function fetchFeedBatch_(sumberBatch) {
  const requests = sumberBatch.map(s => ({
    url: s.url,
    muteHttpExceptions: true,
    followRedirects: true,
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; RUWAI-BPS-Lampung/7.3.0)',
      'Accept': s.type === 'wp_json'
        ? 'application/json, text/plain;q=0.8, */*;q=0.5'
        : 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
    }
  }));

  const parseByType = (resp, s) => {
    if (s.type === 'wp_json') return parseWpJsonResponse_(resp, s.label, s.media);
    if (s.type === 'rri_tag') return parseRriTagResponse_(resp, s.label, s.media);
    return parseFeedResponse_(resp, s.label);
  };

  try {
    const responses = UrlFetchApp.fetchAll(requests);
    return responses.map((resp, idx) => parseByType(resp, sumberBatch[idx]));
  } catch (batchErr) {
    return sumberBatch.map(s => {
      try {
        const resp = UrlFetchApp.fetch(s.url, {
          muteHttpExceptions: true,
          followRedirects: true,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; RUWAI-BPS-Lampung/7.3.0)',
            'Accept': s.type === 'wp_json'
              ? 'application/json, text/plain;q=0.8, */*;q=0.5'
              : 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
          }
        });
        return parseByType(resp, s);
      } catch (err) {
        return { ok: false, code: 0, items: [], error: err.message + ' [' + s.label + ']' };
      }
    });
  }
}

function parseItem_(item, mediaOverride) {
  const ns = item.getNamespace();
  const title = (item.getChildText('title', ns) || '').trim() || '(Tanpa Judul)';

  let link = (item.getChildText('link', ns) || '').trim();
  if (!link) {
    const linkEl = item.getChild('link', ns);
    if (linkEl && linkEl.getAttribute('href')) {
      link = linkEl.getAttribute('href').getValue().trim();
    }
  }

  const contentEncoded = item.getChildText('encoded', XmlService.getNamespace('content', 'http://purl.org/rss/1.0/modules/content/'));
  const descRaw = contentEncoded ||
                  item.getChildText('description', ns) ||
                  item.getChildText('summary', ns) ||
                  item.getChildText('content', ns) ||
                  title;
  const rawPub = item.getChildText('pubDate', ns) ||
                 item.getChildText('updated', ns) ||
                 item.getChildText('published', ns);

  return {
    title: title,
    link: link,
    descPlain: stripHtml_(descRaw),
    rawPub: rawPub,
    media: mediaOverride || getMediaName(item)
  };
}

function stripHtml_(s) {
  return String(s || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------- Penilaian Relevansi & Filter Cerdas BPS Provinsi Lampung ----------
function bersihkanJudulGnews_(title, media) {
  const t1 = stripMediaSuffix_(title, media);
  if (t1 !== String(title || '').trim()) return t1;
  return String(title || '').replace(/\s+[-–|]\s+[^-–|]{2,40}$/, '').trim();
}

function isBeritaBpsLampung_(title, desc) {
  const rawTitle = String(title || '').trim();
  if (!rawTitle || /^#tag\b/i.test(rawTitle)) return false;
  if (REGEX_SPAM_NON_BPS.test(rawTitle)) return false;

  const plain = `${rawTitle} ${desc || ''}`
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();

  const hasPejabatBpsLampung =
    plain.includes('ahmadriswan nasution') ||
    plain.includes('ahmadriswan') ||
    plain.includes('hermawan prasetyo');

  const hasBpsWord = REGEX_ENTITAS_BPS.test(plain) || hasPejabatBpsLampung;
  const hasLampungWord = REGEX_WILAYAH_LAMPUNG.test(plain) || hasPejabatBpsLampung;

  if (!hasBpsWord || !hasLampungWord) return false;

  const eksplisitLampung =
    POLA_WAJIB_BPS_PROVINSI.test(plain) ||
    plain.includes('badan pusat statistik provinsi lampung') ||
    plain.includes('badan pusat statistik (bps) provinsi lampung') ||
    plain.includes('bps provinsi lampung') ||
    plain.includes('bps lampung') ||
    /bps\s+(?:kabupaten|kota)\s+(?:lampung|bandar\s*lampung|metro|pringsewu|pesawaran|tanggamus|mesuji|tulang\s*bawang|way\s*kanan|pesisir\s*barat)/.test(plain) ||
    hasPejabatBpsLampung ||
    (plain.includes('berita resmi statistik') && /\blampung\b/.test(plain));

  if ((REGEX_WILAYAH_LAIN.test(plain) || REGEX_WILAYAH_LAIN_BEBAS.test(rawTitle.toLowerCase())) && !eksplisitLampung) {
    return false;
  }

  return (
    eksplisitLampung ||
    /\bbps\b.{0,160}\blampung\b/.test(plain) ||
    /\blampung\b.{0,160}\bbps\b/.test(plain) ||
    /badan pusat statistik.{0,160}\blampung\b/.test(plain) ||
    /\blampung\b.{0,160}badan pusat statistik/.test(plain)
  );
}

function isBeritaPemprovKebijakan_(title, desc) {
  const gabung = `${title || ''} ${desc || ''}`;
  const domainCocok = deteksiDomainStatistikPemprov_(gabung);
  if (!domainCocok) return false;
  if (NOISE_PEMPROV_EXCL.test(gabung) && !/\b(inflasi|kemiskinan|ekonomi|pdrb|ntp|satu\s+data|bps)\b/i.test(gabung)) return false;
  const rawTitle = String(title || '').trim();
  if (!rawTitle || /^#tag\b/i.test(rawTitle)) return false;
  if (REGEX_SPAM_NON_BPS.test(rawTitle)) return false;
  const plain = (rawTitle + ' ' + (desc || '')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').toLowerCase();
  const hasLampung = REGEX_WILAYAH_LAMPUNG.test(plain);
  if (!hasLampung) return false;
  const rawLower = rawTitle.toLowerCase();
  if ((REGEX_WILAYAH_LAIN.test(rawLower) || REGEX_WILAYAH_LAIN_BEBAS.test(rawLower)) && !/lampung/i.test(rawLower)) return false;
  const hasPemprov = REGEX_ENTITAS_PEMPROV.test(plain);
  const hasTopik = REGEX_TOPIK_KEBIJAKAN_DAERAH.test(plain) || REGEX_INDIKATOR_MAKRO.test(plain);
  return (hasPemprov && hasTopik) || (REGEX_ENTITAS_PEMPROV.test(rawLower)) || (hasLampung && REGEX_INDIKATOR_MAKRO.test(rawLower));
}

function tentukanRelevansi_(judulBersih, descPlain, sumber) {
  if (sumber && sumber.kanal === KANAL_PEMPROV) {
    const j = String(judulBersih || '').trim();
    if (!j || REGEX_SPAM_NON_BPS.test(j)) return null;
    if (isBeritaPemprovKebijakan_(j, '')) return 'Judul';
    const lead = String(descPlain || '').substring(0, 450);
    if (lead && !REGEX_SPAM_NON_BPS.test(lead) && isBeritaPemprovKebijakan_(j, lead)) return 'Judul+Isi';
    return null;
  }
  const judul = String(judulBersih || '').trim();
  if (!judul || /^#tag\b/i.test(judul)) return null;

  // 1. Tolak instan jika judul mengandung advertorial, otomotif, kriminal, atau seremonial sekolah non-BPS
  if (REGEX_SPAM_NON_BPS.test(judul)) return null;

  // 2. Prioritas Utama: Judul secara eksplisit menyebut BPS + Lampung
  if (isBeritaBpsLampung_(judul, '')) return 'Judul';

  // 3. Direct RSS Feed lokal wajib memuat entitas BPS atau indikator makro Lampung di JUDUL
  // Mencegah artikel umum lolos akibat footer / related posts di descPlain
  if (sumber && sumber.type === 'direct') {
    const judulPunyaBps = REGEX_ENTITAS_BPS.test(judul);
    const judulPunyaMakroLampung = REGEX_INDIKATOR_MAKRO.test(judul) && /\blampung\b/i.test(judul);
    if (!judulPunyaBps && !judulPunyaMakroLampung) return null;
  }

  // 4. Cek kombinasi Judul + 450 karakter pertama cuplikan berita (hindari teks footer di akhir artikel)
  const leadDesc = String(descPlain || '').substring(0, 450);
  if (leadDesc && !REGEX_SPAM_NON_BPS.test(leadDesc) && isBeritaBpsLampung_(judul, leadDesc)) {
    return 'Judul+Isi';
  }

  if (sumber && sumber.trusted) return 'Isi saja';

  const mode = CONFIG.MODE_RELEVANSI;
  if (mode === 'longgar') return 'Isi saja';
  if (mode === 'sedang' && /\blampung\b/i.test(judul) && REGEX_INDIKATOR_MAKRO.test(judul)) {
    return 'Isi saja';
  }
  return null;
}

// ---------- Pembersihan & Pemulihan Arsip (Autonomous & Anti-Sirkular) ----------
function isBarisValidUntukMonitoring_(row) {
  const rawJoin = Array.from(arguments).map(x => String(x || '')).join(' ');
  if (/\[KANAL:\s*PEMPROV\]/i.test(rawJoin)) {
    return isBeritaPemprovKebijakan_(rawJoin, '');
  }
  const kanalRow = ambilKanalDariAnalisis_(row[4]);
  if (kanalRow === KANAL_PEMPROV) {
    const jb = bersihkanJudulGnews_(row[1], row[2]);
    return isBeritaPemprovKebijakan_(jb, String(row[4] || ''));
  }
  const judulBersih = bersihkanJudulGnews_(row[1], row[2]);
  if (!judulBersih || /^#tag\b/i.test(judulBersih)) return false;

  // 1. Tolak iklan/promo/kriminal/sekolah secara mutlak
  if (REGEX_SPAM_NON_BPS.test(judulBersih)) return false;

  // 2. Tolak berita luar wilayah Lampung jika judul tidak eksplisit menyebut BPS Lampung
  const rawLower = judulBersih.toLowerCase();
  if ((REGEX_WILAYAH_LAIN.test(rawLower) || REGEX_WILAYAH_LAIN_BEBAS.test(rawLower)) &&
      !/bps\s*(provinsi\s*)?lampung|ahmadriswan|hermawan\s*prasetyo/i.test(rawLower)) {
    return false;
  }

  // 3. Cek JUDUL terlebih dahulu tanpa mencampur teks Analisis AI
  if (isBeritaBpsLampung_(judulBersih, '')) return true;

  // 4. Jika judul tidak menyebut BPS eksplisit, periksa bagian RINGKASAN saja (bukan REKOMENDASI)
  const analisis = String(row[4] || '');
  if (analisis && analisis.indexOf(PENDING_TAG) === -1 && analisis.indexOf('[Template otomatis') === -1) {
    const matchRingkasan = analisis.match(/RINGKASAN:\s*([\s\S]*?)(?=\nSENTIMEN:|$)/i);
    const teksRingkasan = matchRingkasan ? matchRingkasan[1] : '';
    if (teksRingkasan && isBeritaBpsLampung_(judulBersih, teksRingkasan)) {
      return true;
    }
  }

  // 5. Fallback terakhir: Judul memuat indikator statistik makro resmi + kata Lampung
  if (/\blampung\b/i.test(judulBersih) && REGEX_INDIKATOR_MAKRO.test(judulBersih)) {
    return true;
  }

  return false;
}

function pratinjauPembersihan() { return bersihkanSheetTakRelevan_(true, false); }
function jalankanPembersihan() { return bersihkanSheetTakRelevan_(false, false); }

function bersihkanSheetTakRelevan_(dryRun, skipLock) {
  const lock = skipLock ? null : LockService.getScriptLock();
  if (lock && !lock.tryLock(30000)) {
    Logger.log('⏭️ Pembersihan dilewati: proses lain berjalan.');
    return 0;
  }
  try {
    const ss = getTargetSpreadsheet_();
    const sheet = getTargetSheet(ss);
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return 0;

    const rows = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
    const simpan = [];
    const pindah = [];

    rows.forEach(r => {
      if (!isBarisValidUntukMonitoring_(r)) {
        pindah.push(r);
      } else {
        simpan.push(r);
      }
    });

    Logger.log(`${dryRun ? '🔍 PRATINJAU' : '🧹 AUTO-CLEAN'}: ${pindah.length} dari ${rows.length} baris tak lolos aturan relevansi.`);
    if (dryRun) {
      pindah.forEach(r => Logger.log('   - ' + r[1] + ' | ' + r[2]));
      return pindah.length;
    }
    if (pindah.length === 0) return 0;

    const arsip = ensureSheet_(ss, 'Arsip_Tertolak', CONFIG.HEADER);
    arsip.getRange(arsip.getLastRow() + 1, 1, pindah.length, 5).setValues(pindah);

    sheet.clearContents();
    sheet.getRange(1, 1, 1, CONFIG.HEADER.length).setValues([CONFIG.HEADER]).setFontWeight('bold');
    if (simpan.length > 0) {
      sheet.getRange(2, 1, simpan.length, 5).setValues(simpan);
    }
    SpreadsheetApp.flush();

    simpanCrawlerLog_(ss, [buatBarisLog_('(auto-cleaner)', 'INFO', rows.length, 0, 0, pindah.length, 0,
      `${pindah.length} berita liar dipindah otomatis ke Arsip_Tertolak`)]);
    return pindah.length;
  } finally {
    if (lock) lock.releaseLock();
  }
}

function pulihkanDariArsipTertolak() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) { Logger.log('⏭️ Pemulihan dilewati: proses lain berjalan.'); return 0; }
  try {
    const ss = getTargetSpreadsheet_();
    const arsip = ss.getSheetByName('Arsip_Tertolak');
    if (!arsip || arsip.getLastRow() < 2) {
      Logger.log('ℹ️ Tab Arsip_Tertolak kosong atau tidak ditemukan.');
      return 0;
    }

    const arsipRows = arsip.getRange(2, 1, arsip.getLastRow() - 1, 5).getValues();
    const pulih = [];
    const tetapTertolak = [];

    arsipRows.forEach(r => {
      if (isBarisValidUntukMonitoring_(r)) {
        pulih.push(r);
      } else {
        tetapTertolak.push(r);
      }
    });

    Logger.log(`♻️ PEMULIHAN ARSIP: ${pulih.length} berita valid dikembalikan ke Monitoring, ${tetapTertolak.length} tetap di Arsip_Tertolak.`);
    pulih.forEach(r => Logger.log('   + DIPULIHKAN: ' + r[1] + ' | ' + r[2]));

    if (pulih.length > 0) {
      const sheet = getTargetSheet(ss);
      pastikanHeaderAda(sheet);
      const existing = sheet.getLastRow() >= 2 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).getValues() : [];
      const seenLinks = new Set(existing.map(r => normalizeLink(r[3])).filter(Boolean));
      const seenKeys = new Set(existing.map(r => kunciJudul_(r[1], r[2])));

      const unikPulih = pulih.filter(r => {
        const lk = normalizeLink(r[3]);
        const kk = kunciJudul_(r[1], r[2]);
        if ((lk && seenLinks.has(lk)) || seenKeys.has(kk)) return false;
        if (lk) seenLinks.add(lk);
        seenKeys.add(kk);
        return true;
      });

      const gabungan = unikPulih.concat(existing);
      gabungan.sort((a, b) => parseDateCustom(b[0]) - parseDateCustom(a[0]));
      sheet.getRange(2, 1, gabungan.length, 5).setValues(gabungan);
    }

    arsip.clearContents();
    arsip.getRange(1, 1, 1, CONFIG.HEADER.length).setValues([CONFIG.HEADER]).setFontWeight('bold');
    if (tetapTertolak.length > 0) {
      arsip.getRange(2, 1, tetapTertolak.length, 5).setValues(tetapTertolak);
    }

    simpanCrawlerLog_(ss, [buatBarisLog_('(pemulihan)', 'INFO', arsipRows.length, pulih.length, 0, tetapTertolak.length, 0,
      `${pulih.length} berita dipulihkan dari Arsip_Tertolak`)]);
    return pulih.length;
  } finally {
    lock.releaseLock();
  }
}

// ---------- Dedup judul + media & utilitas tanggal ----------
function normalizeMedia_(name) {
  return String(name || '').toLowerCase()
    .replace(/^www\./, '')
    .replace(/\.(co\.id|or\.id|go\.id|ac\.id|com|net|org|id|co)\b/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

function stripMediaSuffix_(title, media) {
  const t = String(title || '').trim();
  const m = String(media || '').trim();
  if (!m) return t;
  const suffix = (' - ' + m).toLowerCase();
  return t.toLowerCase().endsWith(suffix) ? t.slice(0, t.length - suffix.length) : t;
}

function kunciJudul_(title, media) {
  const bersih = stripMediaSuffix_(title, media).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return bersih + '|' + normalizeMedia_(media);
}

// Deteksi kemiripan judul (adaptasi dari mirip() di skill monitoring-media-bps-lampung)
function hitungKemiripanJudul_(a, b) {
  const toSet = str => {
    const tokens = String(str || '').toLowerCase().match(/[a-z0-9]{3,}/g) || [];
    return new Set(tokens);
  };
  const sa = toSet(a);
  const sb = toSet(b);
  const minSize = Math.min(sa.size, sb.size);
  if (minSize < 4) return 0;
  let irisan = 0;
  sa.forEach(w => { if (sb.has(w)) irisan++; });
  return irisan / Math.max(sa.size, sb.size);
}

function isJudulMiripDenganKandidat_(judulBersih, media, kandidatList) {
  const normMedia = normalizeMedia_(media);
  const ambang = (CONFIG && Number(CONFIG.NEAR_DUP_THRESHOLD)) || 0.72;
  for (let i = 0; i < kandidatList.length; i++) {
    const k = kandidatList[i];
    if (normalizeMedia_(k.media) !== normMedia) continue;
    const judulK = stripMediaSuffix_(k.title, k.media);
    if (hitungKemiripanJudul_(judulBersih, judulK) >= ambang) return true;
  }
  return false;
}

function parseDateCustom(dateStr) {
  if (!dateStr) return new Date(0);
  if (dateStr instanceof Date) return isNaN(dateStr) ? new Date(0) : dateStr;
  const str = String(dateStr);
  if (str === '-') return new Date(0);

  const parts = str.split('/');
  if (parts.length === 3) return new Date(parts[2], parts[1] - 1, parts[0]);

  const parsed = new Date(str);
  return isNaN(parsed.getTime()) ? new Date(0) : parsed;
}

// ---------- Crawler_Log ----------
function buatBarisLog_(sumber, status, itemFeed, baru, dup, tolak, lama, catatan) {
  return [
    Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm:ss'),
    sumber, status, itemFeed, baru, dup, tolak, lama, catatan || ''
  ];
}

function simpanCrawlerLog_(ss, rows) {
  if (!rows || rows.length === 0) return;
  try {
    const sheet = ensureSheet_(ss, CONFIG.LOG_SHEET_NAME, LOG_HEADER);
    sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, LOG_HEADER.length).setValues(rows);
    const kelebihan = sheet.getLastRow() - 1 - CONFIG.LOG_MAX_ROWS;
    if (kelebihan > 0) sheet.deleteRows(2, kelebihan);
  } catch (e) {
    Logger.log('Gagal menulis Crawler_Log: ' + e.message);
  }
}

// ============================================================
// 5. TELEGRAM NOTIFICATION MODULE
// ============================================================


function buildRssUrl(query, windowStr) {
  const w = windowStr === undefined ? CONFIG.RSS_WINDOW : windowStr;
  const q = (w && !/\bwhen:/i.test(query)) ? query + ' when:' + w : query;
  return `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=id&gl=ID&ceid=ID:id`;
}

function normalizeLink(url) {
  if (!url) return '';
  let s = String(url).trim();
  s = s.replace(/([?&])(utm_[^&]+|fbclid|gclid|ref|source|amp)=[^&]*/gi, '$1')
       .replace(/[?&]+$/, '');
  const m = s.match(/^(https?:\/\/[^\/?#]+)([^?#]*)/i);
  if (!m) return s.toLowerCase();
  const host = m[1].toLowerCase().replace(/^https?:\/\/www\./, 'https://');
  return (host + m[2]).replace(/\/$/, '');
}

function getMediaName(item) {
  try {
    const el = item.getChild('source');
    if (el && el.getText()) return el.getText().trim();
  } catch (e) {}
  return 'Google News / Media Online';
}

function formatPubDate(pubDateStr) {
  if (!pubDateStr) return '-';
  const d = new Date(pubDateStr);
  if (isNaN(d.getTime())) return '-';
  return Utilities.formatDate(d, CONFIG.TIMEZONE, 'dd/MM/yyyy');
}

function setupTriggers() {
  const handlers = ['jalankanAutonomousOffice', 'prosesAntreanAnalisis'];
  ScriptApp.getProjectTriggers().forEach(t => {
    if (handlers.indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('jalankanAutonomousOffice').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('prosesAntreanAnalisis').timeBased().everyMinutes(15).create();
  Logger.log('✅ Trigger terpasang: jalankanAutonomousOffice (1 jam) & prosesAntreanAnalisis (15 menit).');
}

function diagnosaFeed() {
  const list = buildSumberList_(CONFIG.RSS_WINDOW);
  const batchSize = Math.max(1, Number(CONFIG.FETCH_BATCH_SIZE) || 6);

  for (let b = 0; b < list.length; b += batchSize) {
    const batch = list.slice(b, b + batchSize);
    const results = fetchFeedBatch_(batch);

    results.forEach((res, idx) => {
      const s = batch[idx];
      const no = b + idx + 1;
      if (!res.ok) {
        Logger.log(`[${no}] ${s.label} GAGAL: ${res.error}`);
        return;
      }
      Logger.log(`[${no}] ${s.label}: ${res.items.length} item`);
      res.items.slice(0, 8).forEach((raw, i) => {
        const it = parseItem_(raw, s.media);
        const judulBersih = s.type === 'gnews' ? bersihkanJudulGnews_(it.title, it.media) : it.title;
        Logger.log(`   #${i + 1} ${it.media} | ${it.title} | relevansi: ${tentukanRelevansi_(judulBersih, it.descPlain, s) || 'DITOLAK'}`);
      });
    });

    if (b + batchSize < list.length) Utilities.sleep(CONFIG.SLEEP_BETWEEN_BATCH_MS);
  }
}

// ============================================================
// 8. DO GET — API BRIDGE
// ============================================================



function klasifikasiUlangKanalMonitoring() {
  const ss = getTargetSpreadsheet_();
  const sheet = getTargetSheet(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  const range = sheet.getRange(2, 1, lastRow - 1, 5);
  const rows = range.getValues();
  let countBps = 0;
  let countPemprov = 0;
  let updated = 0;

  const regexBps = /\b(bps|badan\s+pusat\s+statistik|sensus\s+ekonomi|se2026|berita\s+resmi\s+statistik|brs|ahmadriswan|statistisi|desa\s+cantik|epss)\b/i;

  for (let i = 0; i < rows.length; i++) {
    const judul = String(rows[i][1] || '').trim();
    if (!judul) continue;
    let analisis = String(rows[i][4] || '').trim();

    // Bersihkan tag lama jika ada
    const teksBersih = analisis
      .replace(/^\[KANAL:\s*(?:BPS_INTERNAL|PEMPROV_KEBIJAKAN|PEMPROV)\]\s*/i, '')
      .trim();

    const gabung = `${judul} ${teksBersih}`;
    const isBps = regexBps.test(gabung);
    const kanalTag = isBps ? '[KANAL: BPS_INTERNAL]' : '[KANAL: PEMPROV]';

    if (isBps) countBps++; else countPemprov++;

    const nilaiBaru = teksBersih ? `${kanalTag} ${teksBersih}` : kanalTag;
    if (nilaiBaru !== analisis) {
      rows[i][4] = nilaiBaru;
      updated++;
    }
  }

  if (updated > 0) {
    range.setValues(rows);
    SpreadsheetApp.flush();
  }
  Logger.log(`✅ Klasifikasi ulang selesai: ${updated} baris diperbarui (BPS: ${countBps}, Pemprov: ${countPemprov}).`);
}


function pulihkanKanalPemprovDanBpsDariArsip() {
  const ss = getTargetSpreadsheet_();
  const sheetMon = getTargetSheet(ss);
  const sheetArsip = ss.getSheetByName('Arsip_Tertolak');
  if (!sheetArsip || sheetArsip.getLastRow() < 2) {
    Logger.log('ℹ️ Tab Arsip_Tertolak kosong.');
    return;
  }

  // Ambil daftar URL yang sudah ada di Monitoring agar tidak duplikat
  const monLast = sheetMon.getLastRow();
  const existingUrls = new Set();
  if (monLast >= 2) {
    sheetMon.getRange(2, 4, monLast - 1, 1).getValues().forEach(r => {
      const u = String(r[0] || '').trim().toLowerCase();
      if (u) existingUrls.add(u);
    });
  }

  const arsipLast = sheetArsip.getLastRow();
  const arsipRows = sheetArsip.getRange(2, 1, arsipLast - 1, 5).getValues();
  const regexBps = /\b(bps|badan\s+pusat\s+statistik|sensus\s+ekonomi|se2026|berita\s+resmi\s+statistik|brs|ahmadriswan|statistisi|desa\s+cantik|epss)\b/i;

  const dipulihkan = [];
  const tetapDiArsip = [];

  for (let i = 0; i < arsipRows.length; i++) {
    const row = arsipRows[i];
    const judul = String(row[1] || '').trim();
    const media = String(row[2] || '').trim();
    const link = String(row[3] || '').trim();
    const analisisLama = String(row[4] || '').trim();
    if (!judul) continue;

    if (link && existingUrls.has(link.toLowerCase())) {
      continue; // Sudah ada di Monitoring
    }

    const gabung = `${judul} ${analisisLama}`;
    const isBps = regexBps.test(gabung);
    const isPemprov = !isBps && isBeritaPemprovKebijakan_(judul, analisisLama);

    if (isBps || isPemprov) {
      const tag = isBps ? '[KANAL: BPS_INTERNAL]' : '[KANAL: PEMPROV]';
      const bersih = analisisLama
        .replace(/^\[KANAL:\s*(?:BPS_INTERNAL|PEMPROV|PEMPROV_KEBIJAKAN)\]\s*/i, '')
        .replace(/^\[DITOLAK[^\]]*\]\s*/i, '')
        .trim();
      const analisisBaru = bersih ? `${tag} ${bersih}` : `${tag} ⏳ MENUNGGU ANALISIS`;
      dipulihkan.push([row[0], judul, media, link, analisisBaru]);
      if (link) existingUrls.add(link.toLowerCase());
    } else {
      tetapDiArsip.push(row);
    }
  }

  if (dipulihkan.length > 0) {
    sheetMon.getRange(sheetMon.getLastRow() + 1, 1, dipulihkan.length, 5).setValues(dipulihkan);
    sheetArsip.getRange(2, 1, arsipLast - 1, 5).clearContent();
    if (tetapDiArsip.length > 0) {
      sheetArsip.getRange(2, 1, tetapDiArsip.length, 5).setValues(tetapDiArsip);
    }
    SpreadsheetApp.flush();
  }

  const jmlBps = dipulihkan.filter(r => String(r[4]).includes('[KANAL: BPS_INTERNAL]')).length;
  const jmlPmv = dipulihkan.filter(r => String(r[4]).includes('[KANAL: PEMPROV]')).length;
  Logger.log(`♻️ PEMULIHAN DUAL-KANAL: ${dipulihkan.length} berita dipulihkan (BPS: ${jmlBps}, Pemprov: ${jmlPmv}), ${tetapDiArsip.length} tetap di Arsip_Tertolak.`);
}
