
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
        // Tanpa waktu untuk membaca isi, berita dibiarkan mengantre daripada dinilai dari judulnya saja.
        const bahan = siapkanBahanAnalisis_(stripMediaSuffix_(c.title, c.media), c.link, c.descPlain, startMs + BATAS_BACA_ARTIKEL_MS);
        if (bahan) {
          percobaan++;
          if (percobaan === 1 || percobaan % 5 === 0) {
            updateAgentStatus('crawler', 'WORKING',
              `Menganalisis (${percobaan}/${Math.min(CONFIG.MAX_ANALYSIS_PER_RUN, dipilih.length)}): ${c.title.substring(0, 50)}...`,
              ss.getUrl());
          }
          const r = analisisGemini_(c.title, bahan.isi, c.media, c.kanal, bahan.hanyaJudul, startMs + BATAS_BACA_ARTIKEL_MS);
          if (r.ok) {
            analisis = bahan.tanda + '\n' + r.text;
            berhasil++;
            gagalBeruntun = 0;
          } else {
            gagalBeruntun++;
            Logger.log('⚠️ Analisis Gemini gagal: ' + r.error);
          }
          Utilities.sleep(CONFIG.SLEEP_BETWEEN_CALLS_MS);
        }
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
    if (antre.length === 0) {
      pantauAntreanSelesai_(0, 0, ss.getUrl());
      return 0;
    }

    antre.sort((a, b) => parseDateCustom(rows[b][0]) - parseDateCustom(rows[a][0]));
    updateAgentStatus('crawler', 'WORKING', `Menganalisis antrean (${antre.length} berita)...`, ss.getUrl());

    const selesai = new Set();
    const jawabanRusak = [];
    let berhasil = 0, dikembalikan = 0, gagalBeruntun = 0;

    for (let k = 0; k < antre.length && k < CONFIG.MAX_ANALYSIS_PER_QUEUE_RUN; k++) {
      if (gagalBeruntun >= CONFIG.MAX_GEMINI_FAIL_BERUNTUN || Date.now() - startMs > CONFIG.MAX_RUNTIME_MS) break;

      const idx = antre[k];
      const judul = String(rows[idx][1] || '');
      const media = String(rows[idx][2] || '');
      const kanalAntre = ambilKanalDariAnalisis_(rows[idx][4]);
      const prefix = ambilPrefixAnalisis_(rows[idx][4], kanalAntre);
      const judulBersih = stripMediaSuffix_(judul, media);
      const bahan = siapkanBahanAnalisis_(judulBersih, rows[idx][3], '', startMs + BATAS_BACA_ARTIKEL_MS);
      if (!bahan) {
        if (Date.now() - startMs >= BATAS_BACA_ARTIKEL_MS) break; // sisanya dibaca pada putaran berikutnya
        continue;
      }
      const r = analisisGemini_(judulBersih, bahan.isi, media, kanalAntre, bahan.hanyaJudul, startMs + BATAS_BACA_ARTIKEL_MS);
      if (r.ok) {
        sheet.getRange(idx + 2, 5).setValue(prefix + bahan.tanda + '\n' + r.text);
        selesai.add(idx);
        berhasil++;
        gagalBeruntun = 0;
      } else {
        gagalBeruntun++;
        Logger.log('⚠️ Antrean: analisis gagal (' + r.error + ') untuk: ' + judul);
        if (r.semuaDitolak) {
          Logger.log('⏸️ Semua model Gemini menolak. Sisa antrean dicoba lagi pada putaran berikutnya.');
          break;
        }
        if (r.jawabanRusak) jawabanRusak.push(idx);
        // Jawaban AI yang rusak pada baris antre ulang: kembalikan penilaian lama agar antrean tidak macet.
        const lama = isAntreUlang_(rows[idx][4]) ? ambilBadanAnalisis_(rows[idx][4]) : '';
        if (lama && r.jawabanRusak) {
          sheet.getRange(idx + 2, 5).setValue(prefix + lama);
          selesai.add(idx);
          dikembalikan++;
        }
      }
      Utilities.sleep(CONFIG.SLEEP_BETWEEN_CALLS_MS);
    }

    let template = 0;
    // Template hanya untuk berita yang sudah dicoba dan jawabannya rusak. Gangguan kuota atau
    // server tidak menghapus berita dari antrean.
    jawabanRusak.forEach(idx => {
      if (selesai.has(idx) || isAntreUlang_(rows[idx][4])) return;
      const umurHari = (Date.now() - parseDateCustom(rows[idx][0])) / 86400000;
      if (umurHari <= CONFIG.FALLBACK_SETELAH_HARI) return;
      const kanalAntre = ambilKanalDariAnalisis_(rows[idx][4]);
      sheet.getRange(idx + 2, 5).setValue(ambilPrefixAnalisis_(rows[idx][4], kanalAntre) + fallbackAnalisis_(String(rows[idx][1] || ''), kanalAntre));
      selesai.add(idx);
      template++;
    });

    // Autonomous Self-Cleaning pasca-analisis AI
    if (berhasil > 0) {
      bersihkanSheetTakRelevan_(false, true);
    }

    const sisa = antre.length - selesai.size;
    Logger.log(`✅ Antrean | berhasil: ${berhasil} | template: ${template} | dikembalikan ke penilaian lama: ${dikembalikan} | sisa: ${sisa}`);
    updateAgentStatus('crawler', 'DONE',
      `Antrean analisis: ${berhasil} selesai${template ? `, ${template} template` : ''}, sisa ${sisa}.`, ss.getUrl());
    pantauAntreanSelesai_(antre.length, sisa, ss.getUrl());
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
  const mTier = s.match(/\[TIER:[^\]\n]*\]/i);
  const mRel = s.match(/(?:^|\])[ \t]*(RELEVANSI:[^\n]*)/m);
  return '[KANAL: ' + k + ']' + (mTier ? ' ' + mTier[0] : '') + '\n' + (mRel ? mRel[1] + '\n' : '');
}

function isAntreUlang_(selAnalisis) {
  return String(selAnalisis || '').indexOf(TANDA_ANTRE_ULANG) !== -1;
}

// ---------- Antre ulang penilaian lama (manual) ----------
const TANDA_ANTRE_ULANG = 'MENUNGGU ANALISIS (antre ulang)'; // wajib memuat PENDING_TAG

/** Teks analisis tanpa tag KANAL/TIER, baris RELEVANSI, dan penanda antre ulang. */
function ambilBadanAnalisis_(selAnalisis) {
  return String(selAnalisis || '')
    .replace(/^\s*(?:\[(?:KANAL|TIER):[^\]\n]*\]\s*)*/i, '')
    .replace(/^RELEVANSI:[^\n]*(?:\n|$)/i, '')
    .replace('\u23F3 ' + TANDA_ANTRE_ULANG, '')
    .trim();
}

function alasanAntreUlang_(selAnalisis) {
  const s = String(selAnalisis || '');
  if (s.indexOf(PENDING_TAG) !== -1) return ''; // sudah mengantre
  if (s.indexOf('[Template otomatis') !== -1) return 'template';
  if (!/(?:^|\])\s*PERAN_BPS:\s*\[?\s*(?:Subjek|Rilis data|Sepintas)/im.test(s)) return 'tanpa PERAN_BPS';
  // Penilaian versi lama hanya membaca judul dan belum mencatat dasar penilaiannya.
  if (!/(?:^|\])\s*DASAR_PENILAIAN:/im.test(s)) return 'tanpa DASAR_PENILAIAN';
  const aturan = s.match(/(?:^|\])\s*ATURAN_PENILAIAN:\s*(\d+)/im);
  if (!aturan || Number(aturan[1]) < ATURAN_PENILAIAN_MINIMAL) return 'aturan lama';
  return '';
}

/** Jalankan ini lebih dulu: hanya menampilkan daftar di log, sheet tidak diubah. */
function pratinjauAntreUlang() { return antreUlangAnalisis_(true); }
/** Mengantrekan ulang baris; penilaian lama tetap tersimpan di sel sampai penilaian baru berhasil. */
function jalankanAntreUlang() { return antreUlangAnalisis_(false); }

function antreUlangAnalisis_(dryRun) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    Logger.log('⏭️ Antre ulang dilewati: proses lain berjalan.');
    return 0;
  }
  try {
    const sheet = getTargetSheet(getTargetSpreadsheet_());
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return 0;

    const rows = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
    const kolom = rows.map(r => [r[4]]);
    const jumlah = { 'template': 0, 'tanpa PERAN_BPS': 0, 'tanpa DASAR_PENILAIAN': 0, 'aturan lama': 0 };
    let total = 0;

    rows.forEach((r, i) => {
      if (!String(r[1] || '').trim()) return;
      const alasan = alasanAntreUlang_(r[4]);
      if (!alasan) return;
      jumlah[alasan]++;
      total++;
      if (dryRun) Logger.log(`   - baris ${i + 2} [${alasan}] ${r[1]} | ${r[2]}`);
      const lama = ambilBadanAnalisis_(r[4]);
      kolom[i][0] = ambilPrefixAnalisis_(r[4]) + '\u23F3 ' + TANDA_ANTRE_ULANG + (lama ? '\n' + lama : '');
    });

    if (!dryRun && total > 0) {
      sheet.getRange(2, 5, kolom.length, 1).setValues(kolom);
      SpreadsheetApp.flush();
    }
    Logger.log(`${dryRun ? '🔍 PRATINJAU (sheet tidak diubah)' : '🔁 ANTRE ULANG'}: ${total} dari ${rows.length} baris | ` +
      `template: ${jumlah['template']} | tanpa PERAN_BPS: ${jumlah['tanpa PERAN_BPS']} | tanpa DASAR_PENILAIAN: ${jumlah['tanpa DASAR_PENILAIAN']} | aturan lama: ${jumlah['aturan lama']} | ` +
      `perlu sedikitnya ${Math.ceil(total / CONFIG.MAX_ANALYSIS_PER_QUEUE_RUN)} putaran antrean.`);
    return total;
  } finally {
    lock.releaseLock();
  }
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

// ---------- Pembacaan isi artikel (menghormati robots.txt) ----------
const UA_RUWAI = 'Mozilla/5.0 (compatible; RUWAI-BPS-Lampung/7.3.0)';
// Artikel tidak lagi dibuka setelah detik ke-200, agar sisa proses selesai sebelum batas 6 menit Apps Script.
const BATAS_BACA_ARTIKEL_MS = 200000;
const MAKS_ISI_ARTIKEL = 6000;
const MIN_ISI_ARTIKEL = 300;
// Aturan untuk umum (*), untuk RUWAI, dan untuk alat AI sama-sama dipatuhi karena isi berita dibaca Gemini.
const AGEN_ROBOTS = ['*', 'ruwai', 'ruwai-bps-lampung', 'google-apps-script', 'google-extended', 'chatgpt-user', 'claude-user'];
// Larangan tertulis di halaman, misalnya catatan kaki ANTARA ("Dilarang keras mengambil konten ... untuk AI").
const POLA_LARANGAN_AI = /\b(?:dilarang|tidak\s+diizinkan|tidak\s+diperbolehkan)\b[^.]{0,120}\b(?:mengambil\s+konten|crawling|scraping|pengindeksan)\b[^.]{0,120}\b(?:AI|kecerdasan\s+(?:buatan|artifisial))\b/i;
// Judul bagian setelah berita selesai; blok sesudahnya adalah berita lain atau kolom komentar.
const POLA_AKHIR_ARTIKEL = /^(?:(?:berita|artikel|postingan|pos)\s+(?:terkait|lainnya|terkini|terbaru|populer)|related\b|you\s+may\s+also|tinggalkan\s+balasan|leave\s+a\s+(?:reply|comment)|kirimkan\s+ini\s+lewat|post\s+views|rekomendasi\s+(?:berita|untuk))/i;
const ROBOTS_MEMORI_ = {};
const AKSES_HOST_ = {};

function parseRobots_(teks) {
  const hasil = { aturan: [], jeda: 0 };
  let agen = [], sebelumnya = '';
  String(teks || '').split(/\r?\n/).forEach(baris => {
    const m = baris.replace(/#.*$/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!m) return;
    const kunci = m[1].toLowerCase();
    if (kunci === 'user-agent') {
      if (sebelumnya !== 'user-agent') agen = [];
      agen.push(m[2].toLowerCase());
    } else if (kunci === 'allow' || kunci === 'disallow') {
      if (m[2]) agen.filter(a => AGEN_ROBOTS.indexOf(a) !== -1).forEach(a => hasil.aturan.push([a, kunci === 'allow', m[2]]));
    } else if (kunci === 'crawl-delay') {
      if (agen.some(a => AGEN_ROBOTS.indexOf(a) !== -1)) hasil.jeda = Math.max(hasil.jeda, Number(m[2]) || 0);
    } else {
      return;
    }
    sebelumnya = kunci;
  });
  return hasil;
}

function cocokPolaRobots_(pola, jalur) {
  const akhir = /\$$/.test(pola);
  const re = (akhir ? pola.slice(0, -1) : pola)
    .split(/\*+/).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp('^' + re + (akhir ? '$' : '')).test(jalur);
}

/** Pola terpanjang menentukan; satu kelompok agen saja yang melarang sudah cukup untuk menolak. */
function jalurDiizinkanRobots_(robots, jalur) {
  return AGEN_ROBOTS.every(agen => {
    let terbaik = null;
    robots.aturan.forEach(r => {
      if (r[0] !== agen || !cocokPolaRobots_(r[2], jalur)) return;
      if (!terbaik || r[2].length > terbaik[2].length || (r[2].length === terbaik[2].length && r[1])) terbaik = r;
    });
    return !terbaik || terbaik[1];
  });
}

/** Mengembalikan null bila aturan situs tidak bisa dipastikan; pemanggil wajib menganggapnya dilarang. */
function ambilRobots_(asal) {
  if (ROBOTS_MEMORI_[asal] !== undefined) return ROBOTS_MEMORI_[asal];
  const kunci = 'robots:' + asal;
  let cache = null;
  try {
    cache = CacheService.getScriptCache();
    const simpanan = cache.get(kunci);
    if (simpanan) return (ROBOTS_MEMORI_[asal] = JSON.parse(simpanan));
  } catch (e) { /* cache hanya untuk menghemat permintaan */ }

  let robots = null;
  try {
    const resp = UrlFetchApp.fetch(asal + '/robots.txt', {
      muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': UA_RUWAI }
    });
    const code = resp.getResponseCode();
    if (code === 200) {
      const teks = resp.getContentText() || '';
      robots = /<html|<!doctype/i.test(teks.substring(0, 800)) ? { aturan: [], jeda: 0 } : parseRobots_(teks);
    } else if (code >= 400 && code < 500 && [401, 403, 429].indexOf(code) === -1) {
      robots = { aturan: [], jeda: 0 }; // situs tidak memasang robots.txt
    }
  } catch (e) {
    Logger.log('⚠️ robots.txt tidak terbaca: ' + asal);
  }
  ROBOTS_MEMORI_[asal] = robots;
  if (robots && cache) {
    try { cache.put(kunci, JSON.stringify(robots), 21600); } catch (e) { /* terlalu besar untuk cache */ }
  }
  return robots;
}

function dekodeEntitas_(s) {
  const kode = (asli, n) => (n > 0 && n <= 0x10FFFF) ? String.fromCodePoint(n) : asli;
  return String(s || '')
    .replace(/&#x([0-9a-f]{1,6});/gi, (a, h) => kode(a, parseInt(h, 16)))
    .replace(/&#(\d{1,7});/g, (a, d) => kode(a, Number(d)))
    .replace(/&[lr]dquo;/gi, '"').replace(/&[lr]squo;/gi, "'").replace(/&[mn]dash;/gi, '-').replace(/&hellip;/gi, '...');
}

function judulHalamanCocok_(judul, judulHalaman) {
  const kata = s => new Set(String(s || '').toLowerCase().match(/[a-z0-9]{3,}/g) || []);
  const a = kata(judul), b = kata(judulHalaman);
  const min = Math.min(a.size, b.size);
  if (min === 0) return false;
  let sama = 0;
  a.forEach(w => { if (b.has(w)) sama++; });
  return sama / min >= 0.5;
}

/** Mengambil teks berita dari HTML. Halaman berbayar dan halaman yang judulnya berbeda ditolak. */
function ekstrakArtikel_(html, judul) {
  const h = String(html || '').substring(0, 1500000);
  if (/"isAccessibleForFree"\s*:\s*"?false/i.test(h)) return { ok: false, alasan: 'konten berbayar' };
  if (POLA_LARANGAN_AI.test(stripHtml_(h)) || /<meta\b[^>]*\bnoai\b/i.test(h)) return { ok: false, alasan: 'situs melarang pengambilan untuk AI' };

  const meta = (h.match(/<meta\b[^>]*>/gi) || []).find(t => /["']og:title["']/i.test(t)) || '';
  const mIsi = meta.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const mTitle = h.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const judulHalaman = stripHtml_(dekodeEntitas_((mIsi && (mIsi[1] || mIsi[2])) || (mTitle && mTitle[1]) || ''));
  if (!judulHalamanCocok_(judul, judulHalaman)) return { ok: false, alasan: 'judul halaman berbeda' };

  // 1. Data terstruktur (JSON-LD) bila situs menyediakannya
  let isi = '';
  const cari = (o, dalam) => {
    if (!o || typeof o !== 'object' || dalam > 6) return;
    if (typeof o.articleBody === 'string' && o.articleBody.length > isi.length) isi = o.articleBody;
    Object.keys(o).forEach(k => cari(o[k], dalam + 1));
  };
  const reLd = /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = reLd.exec(h)) !== null) {
    try { cari(JSON.parse(m[1]), 0); } catch (e) { /* JSON-LD rusak: pakai teks halaman */ }
  }
  isi = stripHtml_(dekodeEntitas_(isi));

  // 2. Paragraf halaman: hanya blok panjang yang berupa kalimat, sehingga menu dan daftar tautan tidak ikut
  if (isi.length < MIN_ISI_ARTIKEL) {
    let badan = h.replace(/<!--[\s\S]*?-->/g, ' ');
    ['script', 'style', 'noscript', 'nav', 'header', 'footer', 'aside'].forEach(t => {
      badan = badan.replace(new RegExp('<' + t + '\\b[\\s\\S]*?<\\/' + t + '>', 'gi'), ' ');
    });
    const terlihat = new Set();
    let panjang = 0, selesai = false;
    isi = badan
      .replace(/[\r\n]+/g, ' ')
      .replace(/<(?:br|\/?(?:p|div|li|ul|ol|h[1-6]|article|section|table|tr|td|blockquote|figure|figcaption))\b[^>]*>/gi, '\n')
      .split('\n')
      .map(b => stripHtml_(dekodeEntitas_(b)))
      .filter(b => {
        if (panjang >= MIN_ISI_ARTIKEL && POLA_AKHIR_ARTIKEL.test(b)) selesai = true;
        if (selesai || b.length < 60 || !/[.!?]["'”’)]*(\s|$)/.test(b) || terlihat.has(b)) return false;
        if (/(?:\.{3}|…|\[(?:\.{3}|…)\])$/.test(b)) return false; // cuplikan berita lain
        terlihat.add(b);
        panjang += b.length;
        return true;
      })
      .join(' ');
  }
  if (isi.length < MIN_ISI_ARTIKEL) return { ok: false, alasan: 'teks berita tidak ditemukan' };
  return { ok: true, isi: ringkasUntukAi_(isi) };
}

/** Awal berita, ditambah kalimat tentang BPS dari sisanya agar PERAN_BPS tidak salah dinilai. */
function ringkasUntukAi_(isi) {
  if (isi.length <= MAKS_ISI_ARTIKEL) return isi;
  const sisa = isi.substring(MAKS_ISI_ARTIKEL).split(/(?<=[.!?])\s+/).filter(k => REGEX_ENTITAS_BPS.test(k)).join(' ');
  return isi.substring(0, MAKS_ISI_ARTIKEL) + (sisa ? ' [...] ' + sisa.substring(0, 1500) : '');
}

/**
 * Membuka satu tautan berita. Tidak pernah melempar error.
 * habisWaktu=true berarti belum sempat dicoba, sehingga berita sebaiknya tetap mengantre.
 */
function ambilIsiArtikel_(link, judul, batasMs) {
  const gagal = alasan => ({ ok: false, isi: '', alasan: alasan, habisWaktu: false });
  let url = String(link || '').trim().replace(/#.*$/, '');
  if (!url) return gagal('tautan kosong');

  try {
    for (let lompat = 0; lompat < 4; lompat++) {
      const bagian = url.match(/^(https?:\/\/[^\/?#\s]+)([^\s]*)$/i);
      if (!bagian) return gagal('tautan tidak valid');
      const asal = bagian[1].toLowerCase();
      // robots.txt Google News melarang alamat artikelnya; tautan aslinya tidak ditebak atau diakali.
      if (/^https?:\/\/news\.google\./.test(asal)) return gagal('tautan Google News tidak boleh dibuka otomatis');

      if (Date.now() >= batasMs) return { ok: false, isi: '', alasan: 'waktu habis', habisWaktu: true };
      const robots = ambilRobots_(asal);
      if (!robots) return gagal('robots.txt situs tidak dapat dipastikan');
      const jalur = bagian[2].charAt(0) === '/' ? bagian[2] : '/' + bagian[2];
      if (!jalurDiizinkanRobots_(robots, jalur)) return gagal('dilarang robots.txt');

      const tunggu = AKSES_HOST_[asal] ? AKSES_HOST_[asal] + robots.jeda * 1000 - Date.now() : 0;
      if (tunggu > 10000) return { ok: false, isi: '', alasan: 'menunggu jeda situs', habisWaktu: true };
      if (tunggu > 0) Utilities.sleep(tunggu);
      if (Date.now() >= batasMs) return { ok: false, isi: '', alasan: 'waktu habis', habisWaktu: true };

      const resp = UrlFetchApp.fetch(url, {
        muteHttpExceptions: true, followRedirects: false,
        headers: { 'User-Agent': UA_RUWAI, 'Accept': 'text/html,application/xhtml+xml' }
      });
      AKSES_HOST_[asal] = Date.now();
      const code = resp.getResponseCode();
      const headers = resp.getHeaders() || {};
      const header = nama => {
        const k = Object.keys(headers).find(x => x.toLowerCase() === nama);
        return k ? String(Array.isArray(headers[k]) ? headers[k][0] : headers[k]) : '';
      };

      if (code >= 300 && code < 400) {
        // Pengalihan diikuti satu per satu supaya robots.txt situs tujuan juga diperiksa.
        const tujuan = header('location').trim().replace(/#.*$/, '');
        if (/^https?:\/\//i.test(tujuan)) url = tujuan;
        else if (/^\/\//.test(tujuan)) url = asal.split('//')[0] + tujuan;
        else if (/^\//.test(tujuan)) url = asal + tujuan;
        else return gagal('pengalihan tidak dikenali');
        continue;
      }
      if (code !== 200) return gagal('HTTP ' + code);
      const jenis = header('content-type');
      if (jenis && !/html/i.test(jenis)) return gagal('bukan halaman berita');

      const artikel = ekstrakArtikel_(resp.getContentText(), judul);
      return artikel.ok ? { ok: true, isi: artikel.isi, alasan: '', habisWaktu: false } : gagal(artikel.alasan);
    }
    return gagal('terlalu banyak pengalihan');
  } catch (err) {
    Logger.log('⚠️ Artikel tidak terbaca: ' + err.message);
    return gagal('situs tidak merespons');
  }
}

/**
 * Menyiapkan bahan baca AI beserta tanda DASAR_PENILAIAN.
 * Mengembalikan null bila waktu habis, artinya berita dibiarkan mengantre.
 */
function siapkanBahanAnalisis_(judul, link, cuplikan, batasMs) {
  const isiUmpan = String(cuplikan || '').trim();
  const tambahan = isiUmpan.length - String(judul || '').length;
  if (tambahan >= 600) return { isi: isiUmpan, hanyaJudul: false, tanda: 'DASAR_PENILAIAN: Isi berita dari umpan media' };

  const a = ambilIsiArtikel_(link, judul, batasMs);
  if (a.ok) return { isi: a.isi, hanyaJudul: false, tanda: 'DASAR_PENILAIAN: Isi artikel' };
  if (a.habisWaktu) return null;
  if (tambahan >= 80) return { isi: isiUmpan, hanyaJudul: false, tanda: 'DASAR_PENILAIAN: Cuplikan umpan media (isi artikel tidak terbaca: ' + a.alasan + ')' };
  return { isi: judul, hanyaJudul: true, tanda: 'DASAR_PENILAIAN: Judul saja (isi artikel tidak terbaca: ' + a.alasan + ')' };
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

  const isSensusEkonomiLampung =
    /\b(sensus\s*ekonomi|se\s*2026)\b/.test(plain) &&
    REGEX_WILAYAH_LAMPUNG.test(plain);

  return (
    eksplisitLampung ||
    isSensusEkonomiLampung ||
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
      !/bps\s*(provinsi\s*)?lampung|sensus\s*ekonomi|\bse\s*2026\b|ahmadriswan|hermawan\s*prasetyo/i.test(rawLower)) {
    return false;
  }

  // 3. Cek JUDUL terlebih dahulu tanpa mencampur teks Analisis AI
  if (isBeritaBpsLampung_(judulBersih, '')) return true;

  // 4. Jika judul tidak menyebut BPS eksplisit, periksa bagian RINGKASAN saja (bukan REKOMENDASI).
  //    Baris antre ulang masih menyimpan ringkasan lama, jadi statusnya tidak berubah selama menunggu.
  const analisis = String(row[4] || '');
  if (analisis && (analisis.indexOf(PENDING_TAG) === -1 || isAntreUlang_(analisis)) && analisis.indexOf('[Template otomatis') === -1) {
    const matchRingkasan = analisis.match(/RINGKASAN:\s*([\s\S]*?)(?=\n\s*(?:SENTIMEN|REKOMENDASI|PERAN(?:_BPS)?|FRAMING|SELARAS|TEMA|NARASUMBER|DASAR_PENILAIAN):|$)/i);
    const teksRingkasan = matchRingkasan ? matchRingkasan[1] : '';
    if (teksRingkasan && isBeritaBpsLampung_(judulBersih, teksRingkasan)) {
      return true;
    }
  }

  // 5. Fallback terakhir: Judul memuat indikator statistik makro resmi atau SE2026 + wilayah Lampung
  if (REGEX_WILAYAH_LAMPUNG.test(judulBersih) &&
      (REGEX_INDIKATOR_MAKRO.test(judulBersih) || /\b(sensus\s*ekonomi|se\s*2026)\b/i.test(judulBersih))) {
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
