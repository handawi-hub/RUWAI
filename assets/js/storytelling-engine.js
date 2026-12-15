(function (window, document) {
  'use strict';

  const ACTIVE_BTN_CLASS = 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition bg-bps-blue text-white shadow-sm';
  const INACTIVE_BTN_CLASS = 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/10';

  const StorytellingEngine = {
    observer: null,

    init() {
      this.setupRevealObserver();
      this.injectIsuSubTabs();
      this.injectMediaKlipingSubTabs();
      this.injectBrsWorkflowStepper();
      this.hookTabTransitions();
      this.bindReanalyzeButton();
      this.observeDynamicRenders();
      requestAnimationFrame(() => {
        this.animateSection('section-dashboard');
        this.enhanceAllTopicCards();
        this.enhanceReputasiBento();
      });
    },

    // Ambil seluruh artikel nyata dari global state maupun DOM Kliping Berita
    getLoadedArticles() {
      const seen = new Set();
      const collected = [];

      const pushItem = (raw) => {
        if (!raw || typeof raw !== 'object') return;
        const title = (raw.title || raw.judul || raw.headline || '').trim();
        const url = (raw.url || raw.link || raw.href || '').trim();
        if (!title || title.length < 12) return;
        const key = url || title.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);

        let media = (raw.media || raw.source || raw.sumber || raw.publisher || '').trim();
        if ((!media || /^\d{2}\/\d{2}\/\d{4}$/.test(media)) && title.includes(' - ')) {
          media = title.split(' - ').pop().trim();
        }
        const cleanTitle = title.includes(' - ') ? title.slice(0, title.lastIndexOf(' - ')).trim() : title;
        collected.push({
          title: cleanTitle,
          rawTitle: title,
          url: url || '#',
          media: media || 'Media Mitra',
          topic: (raw.topic || raw.topik || raw.cluster || raw.kategori || raw.isu || '').trim(),
          sentiment: (raw.sentiment || raw.sentimen || '').trim(),
          date: (raw.date || raw.tanggal || raw.publishedAt || '').trim()
        });
      };

      // 1. Cek semua kemungkinan variabel global di dashboard.html / api-client.js
      Object.keys(window).forEach((k) => {
        if (!/(news|article|monitoring|kliping|data|item|report)/i.test(k)) return;
        try {
          const val = window[k];
          if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'object') {
            val.forEach(pushItem);
          } else if (val && typeof val === 'object') {
            ['articles', 'news', 'data', 'items', 'records', 'rows'].forEach((sub) => {
              if (Array.isArray(val[sub])) val[sub].forEach(pushItem);
            });
          }
        } catch (_) {}
      });

      // 2. Ekstrak juga dari DOM #section-news (kliping berita)
      document.querySelectorAll('#section-news a[href^="http"]').forEach((a) => {
        const href = a.href;
        const title = (a.textContent || '').trim();
        if (!title || title.length < 15) return;
        const row = a.closest('tr, article, .glass-card, li, div');
        let media = '';
        let date = '';
        if (row) {
          row.querySelectorAll('span, td, p, div').forEach((el) => {
            const txt = (el.textContent || '').trim();
            if (!txt || txt === title || txt.length > 42) return;
            if (/^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}$/.test(txt)) date = txt;
            else if (!/^(Positif|Netral|Negatif|Semua|Baca|Selengkapnya|Buka|Link)$/i.test(txt) && !media) {
              media = txt;
            }
          });
        }
        pushItem({ title, url: href, media, date });
      });

      return collected;
    },

    // Ambil judul asli kartu isu (melewati angka ranking "1", "2", "3" dan teks "Lihat Media")
    extractRealTopicTitle(card) {
      const candidates = Array.from(card.querySelectorAll('h2, h3, h4, p, div, span')).filter((el) => {
        if (el.closest('.ruwai-lg-orange-card') || el.closest('.isu-rep-news-box')) return false;
        if (el.children.length > 0) return false;
        const txt = (el.textContent || '').trim();
        if (!txt || txt.length < 4) return false;
        if (/^\d+$/.test(txt)) return false; // Abaikan badge nomor 1, 2, 3
        if (/liputan|Lihat Media|Positif|Netral|Negatif|NORMAL|KONDUSIF|WASPADA/i.test(txt)) return false;
        return true;
      });
      // Prioritaskan elemen yang bertema/berukuran judul
      const heading = candidates.find((el) => /font-bold|font-extrabold|text-base|text-lg|text-xl/.test(el.className || '')) || candidates[0];
      return heading ? heading.textContent.trim() : 'Isu Utama';
    },

    // Simbol Vektor Glassmorphism Oranye yang spesifik per topik
    getTopicVisualSpec(topicTitle) {
      const t = (topicTitle || '').toLowerCase();

      if (/ekonomi|pdrb|tumbuh|perdagangan|ekspor|impor|investasi|industri/.test(t)) {
        return {
          sector: 'Makroekonomi & PDRB',
          svg: `<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none">
            <path d="M3.5 19.5H20.5" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
            <rect x="5" y="13" width="3" height="4.5" rx="0.8" fill="#38bdf8" fill-opacity="0.5" stroke="currentColor" stroke-width="1.4"/>
            <rect x="10.5" y="9.5" width="3" height="8" rx="0.8" fill="#2d95ca" fill-opacity="0.75" stroke="currentColor" stroke-width="1.4"/>
            <rect x="16" y="6" width="3" height="11.5" rx="0.8" fill="#F97316" stroke="currentColor" stroke-width="1.4"/>
            <path d="M5 9.5L10.5 6.5L14.5 7.5L19.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>`
        };
      }

      if (/inflasi|harga|ihk|pangan|beras|cabai|komoditas|deflasi|sembako/.test(t)) {
        return {
          sector: 'Indeks Harga & IHK',
          svg: `<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none">
            <path d="M12 4V20M6.5 7.5H17.5" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
            <path d="M6.5 7.5L4 13H9L6.5 7.5Z" fill="#38bdf8" fill-opacity="0.6" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
            <path d="M17.5 7.5L15 13H20L17.5 7.5Z" fill="#2d95ca" fill-opacity="0.85" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
            <path d="M8.5 20H15.5" stroke="#FDBA74" stroke-width="1.8" stroke-linecap="round"/>
          </svg>`
        };
      }

      if (/pertanian|ntp|petani|padi|gabah|panen|perkebunan|hortikultura/.test(t)) {
        return {
          sector: 'Agrikultur & NTP',
          svg: `<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none">
            <path d="M12 20.5V6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M12 15.5C8.2 15.5 6 13.2 6 10.2C9.2 10.2 12 12.2 12 15.5Z" fill="#38bdf8" fill-opacity="0.65" stroke="currentColor" stroke-width="1.4"/>
            <path d="M12 12C15.8 12 18 9.7 18 6.7C14.8 6.7 12 8.7 12 12Z" fill="#2d95ca" fill-opacity="0.85" stroke="currentColor" stroke-width="1.4"/>
            <path d="M12 6.5C10.5 4.7 10.8 3.2 12 2.2C13.2 3.2 13.5 4.7 12 6.5Z" fill="#0284c7"/>
          </svg>`
        };
      }

      if (/kemiskinan|sosial|tenaga|pengangguran|penduduk|ipm|sensus|se2026|cpns|formasi/.test(t)) {
        return {
          sector: 'Sosial & Kependudukan',
          svg: `<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none">
            <circle cx="9" cy="8.5" r="3" fill="#38bdf8" fill-opacity="0.6" stroke="currentColor" stroke-width="1.6"/>
            <circle cx="16" cy="9.5" r="2.3" fill="#2d95ca" fill-opacity="0.7" stroke="currentColor" stroke-width="1.5"/>
            <path d="M4 18.5C4 15.8 6.2 14 9 14C11.8 14 14 15.8 14 18.5" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
            <path d="M14.5 18.5C14.8 16.6 16.2 15.3 18.2 15.3C19.3 15.3 20.2 15.7 20.8 16.4" stroke="#FDBA74" stroke-width="1.6" stroke-linecap="round"/>
          </svg>`
        };
      }

      return {
        sector: 'Daerah & Kelembagaan',
        svg: `<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none">
          <path d="M4 19.5H20M6 19.5V9.5L12 5L18 9.5V19.5" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/>
          <rect x="10" y="13" width="4" height="6.5" rx="0.6" fill="#2d95ca" stroke="currentColor" stroke-width="1.3"/>
        </svg>`
      };
    },

    findMatchingArticlesForTopic(topicTitle, articles, usedKeys) {
      if (!articles || !articles.length) return [];
      const base = (topicTitle || '').toLowerCase();
      const synonyms = {
        inflasi: ['inflasi', 'harga', 'ihk', 'beras', 'cabai', 'pangan', 'sembako', 'komoditas', 'deflasi', 'daya beli'],
        harga: ['inflasi', 'harga', 'ihk', 'beras', 'cabai', 'pangan', 'sembako', 'komoditas', 'deflasi'],
        pertanian: ['pertanian', 'ntp', 'petani', 'gabah', 'padi', 'panen', 'perkebunan', 'hortikultura', 'kopi'],
        ntp: ['pertanian', 'ntp', 'petani', 'gabah', 'padi', 'panen', 'nilai tukar'],
        ekonomi: ['ekonomi', 'pdrb', 'pertumbuhan', 'ekspor', 'impor', 'neraca', 'perdagangan', 'investasi', 'riset', 'inovasi'],
        daerah: ['lampung', 'metro', 'bandar', 'bps', 'daerah', 'kabupaten', 'kota', 'formasi', 'cpns']
      };
      const words = base.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 3);
      const keywords = new Set(words);
      words.forEach((w) => {
        if (synonyms[w]) synonyms[w].forEach((s) => keywords.add(s));
      });
      const kwList = Array.from(keywords);

      const scored = articles.map((art, idx) => {
        const key = art.url !== '#' ? art.url : `${art.title}_${idx}`;
        const topicMatch = art.topic && art.topic.toLowerCase().includes(base) ? 10 : 0;
        const hay = `${art.title} ${art.topic} ${art.media}`.toLowerCase();
        let kwScore = 0;
        kwList.forEach((kw) => {
          if (hay.includes(kw)) kwScore += 3;
        });
        const usedPenalty = usedKeys && usedKeys.has(key) ? -50 : 0;
        return { art, key, score: topicMatch + kwScore + usedPenalty };
      });

      scored.sort((a, b) => b.score - a.score);
      return scored.map((s) => s.art);
    },

    // Terapkan ke 3 kartu Isu Utama Pemberitaan & kartu klaster di Radar Krisis
    enhanceAllTopicCards() {
      const secTopik = document.getElementById('section-topik');
      if (!secTopik) return;

      const articles = this.getLoadedArticles();
      const allCards = Array.from(secTopik.querySelectorAll('.grid > div')).filter((card) => {
        const txt = (card.textContent || '').trim();
        return txt.includes('liputan') || txt.includes('artikel') || txt.includes('Lihat Media');
      });

      if (!allCards.length) return;
      const usedKeys = new Set();

      allCards.forEach((card) => {
        card.classList.add('isu-card-enhanced', 'cursor-pointer', 'transition-all', 'duration-300');
        const topicTitle = this.extractRealTopicTitle(card);
        const spec = this.getTopicVisualSpec(topicTitle);

        const matched = this.findMatchingArticlesForTopic(topicTitle, articles, usedKeys);
        const repArt = matched[0] || null;
        if (repArt) {
          const k = repArt.url !== '#' ? repArt.url : repArt.title;
          usedKeys.add(k);
        }

        const oldBanner = card.querySelector('.isu-photo-banner');
        if (oldBanner) oldBanner.remove();

        let banner = card.querySelector('.ruwai-lg-orange-card');
        if (!banner) {
          banner = document.createElement('div');
          banner.className = 'ruwai-lg-orange-card';
          card.insertBefore(banner, card.firstChild);
        }

        // Tampilkan 1 berita nyata perwakilan isu (bukan kalimat template statis)
        const newsHtml = repArt
          ? `
            <a href="${repArt.url}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()"
               class="ruwai-lg-news-divider block group/news">
              <div class="flex items-center justify-between gap-1.5 ruwai-lg-media-row">
                <span class="truncate">📰 ${repArt.media}</span>
                <span class="text-orange-100/70 shrink-0 group-hover/news:translate-x-0.5 transition-transform">Baca ↗</span>
              </div>
              <p class="ruwai-lg-headline group-hover/news:text-orange-600 dark:group-hover/news:text-orange-300 line-clamp-2">
                “${repArt.title}”
              </p>
            </a>
          `
          : `
            <div class="isu-rep-news-box relative z-10 text-[11px] font-medium text-orange-100/80">
              Belum ada kliping artikel pada rentang tanggal ini.
            </div>
          `;

        banner.innerHTML = `
          <div class="hidden"></div>
          <div class="relative z-10 flex items-center justify-between gap-2">
            <span class="ruwai-lg-icon-badge">${spec.svg}</span>
            <span class="ruwai-lg-sector-pill">
              ${spec.sector}
            </span>
          </div>
          ${newsHtml}
        `;

        card.onclick = () => {
          this.renderTopicHeadlineGallery(secTopik, topicTitle, spec, matched);
        };
      });

      const firstTitle = this.extractRealTopicTitle(allCards[0]);
      this.renderTopicHeadlineGallery(
        secTopik,
        firstTitle,
        this.getTopicVisualSpec(firstTitle),
        this.findMatchingArticlesForTopic(firstTitle, articles, new Set())
      );
    },

    renderTopicHeadlineGallery(secTopik, topicTitle, spec, matchedArticles) {
      let drawer = document.getElementById('isuLiveHeadlineDrawer');
      if (!drawer) {
        drawer = document.createElement('div');
        drawer.id = 'isuLiveHeadlineDrawer';
        drawer.className = 'glass-card p-4 rounded-2xl mt-4 border border-emerald-400/30';
        const firstMainCard = secTopik.querySelector('.glass-card:not(#isuInteractiveSwitcher)');
        if (firstMainCard && firstMainCard.nextSibling) {
          secTopik.insertBefore(drawer, firstMainCard.nextSibling);
        } else {
          secTopik.appendChild(drawer);
        }
      }

      const items = (matchedArticles || []).slice(0, 4);
      const cardsHtml = items.length
        ? items.map((art) => `
            <a href="${art.url}" target="_blank" rel="noopener noreferrer" class="isu-news-thumb-card group hover:border-emerald-400/50">
              <div class="ruwai-lg-icon-badge shrink-0" style="width:42px;height:42px;">${spec.svg}</div>
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-1 ruwai-lg-media-row">
                  <span class="truncate">${art.media}</span>
                  <span class="text-slate-400 font-mono shrink-0">${art.date}</span>
                </div>
                <p class="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-orange-300 line-clamp-2 leading-snug">
                  ${art.title}
                </p>
              </div>
            </a>
          `).join('')
        : `<p class="text-xs text-slate-400">Belum ada cuplikan artikel pada periode ini untuk topik ${topicTitle}.</p>`;

      drawer.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-emerald-500 dark:text-emerald-400">Sorotan Pemberitaan • ${spec.sector}</span>
            <h4 class="text-sm font-extrabold text-slate-800 dark:text-white">Daftar Berita Terkait Topik: ${topicTitle}</h4>
          </div>
          <span class="text-[11px] text-slate-400">Klik berita untuk membuka sumber asli</span>
        </div>
        <div class="isu-headline-preview">${cardsHtml}</div>
      `;
    },

    enhanceReputasiBento() {
      const secRep = document.getElementById('section-reputasi');
      if (!secRep || document.getElementById('repModernBento')) return;

      const rawText = secRep.textContent || '';
      const scoreMatch = rawText.match(/(\d+(?:[.,]\d+)?)\s*\/\s*10/);
      const scoreVal = scoreMatch ? parseFloat(scoreMatch[1].replace(',', '.')) : 9.2;
      const pctMatches = Array.from(rawText.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)).map((m) => parseFloat(m[1].replace(',', '.')));
      const posPct = pctMatches[0] !== undefined ? pctMatches[0] : 81.3;
      const neuPct = pctMatches[1] !== undefined ? pctMatches[1] : 12.5;
      const negPct = pctMatches[2] !== undefined ? pctMatches[2] : 6.3;
      const momMatch = rawText.match(/([+-]\d+(?:[.,]\d+)?\s*poin)/i);
      const momText = momMatch ? momMatch[1] : '+0.5 poin (m-to-m)';

      const circumference = 2 * Math.PI * 54;
      const offset = circumference - (Math.min(10, Math.max(0, scoreVal)) / 10) * circumference;

      const bento = document.createElement('div');
      bento.id = 'repModernBento';
      bento.className = 'glass-card p-5 rounded-2xl mb-4 border border-white/20';
      bento.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-200/20">
          <div>
            <span class="text-[10px] font-extrabold uppercase tracking-widest text-sky-400">Executive Reputation Telemetry</span>
            <h3 class="text-base sm:text-lg font-extrabold text-slate-800 dark:text-white">Indeks Reputasi PR — BPS Provinsi Lampung</h3>
          </div>
          <span class="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-400/30">
            ▲ ${momText}
          </span>
        </div>

        <div class="rep-bento-grid items-center">
          <div class="flex flex-col items-center justify-center p-4 rounded-2xl rep-gauge-box">
            <div class="relative w-36 h-36 flex items-center justify-center">
              <svg class="w-36 h-36 -rotate-90" viewBox="0 0 128 128">
                <circle cx="64" cy="64" r="54" stroke="rgba(148,163,184,0.18)" stroke-width="11" fill="none"/>
                <circle class="rep-gauge-ring" cx="64" cy="64" r="54" stroke="url(#repGrad)" stroke-width="11"
                        stroke-linecap="round" fill="none"
                        stroke-dasharray="${circumference}" stroke-dashoffset="${offset}"/>
                <defs>
                  <linearGradient id="repGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stop-color="#38bdf8"/>
                    <stop offset="100%" stop-color="#34d399"/>
                  </linearGradient>
                </defs>
              </svg>
              <div class="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span class="text-3xl font-black rep-val-text tabular-nums leading-none">${scoreVal.toFixed(1)}</span>
                <span class="text-[11px] font-bold text-slate-400 mt-1">dari 10.0</span>
              </div>
            </div>
            <span class="mt-2 px-3 py-0.5 rounded-full text-[11px] font-extrabold bg-sky-500/20 text-sky-300 border border-sky-400/30">
              ${scoreVal >= 8.5 ? 'Predikat: Sangat Baik' : scoreVal >= 7.0 ? 'Predikat: Baik' : 'Predikat: Perlu Penguatan'}
            </span>
          </div>

          <div class="space-y-4">
            <div>
              <div class="flex items-center justify-between text-xs font-bold mb-1.5">
                <span class="text-slate-600 dark:text-slate-300">Komposisi Pembentuk Skor Reputasi</span>
                <span class="text-[11px] text-slate-400">Proporsi & kontribusi bobot</span>
              </div>
              <div class="w-full h-4 rounded-full overflow-hidden flex bg-slate-800/60 p-0.5 gap-0.5">
                <div class="rep-seg-pill h-full rounded-l-full bg-gradient-to-r from-emerald-500 to-teal-400" style="width:${posPct}%" title="Apresiatif: ${posPct}%"></div>
                <div class="rep-seg-pill h-full bg-gradient-to-r from-sky-500 to-blue-400" style="width:${neuPct}%" title="Informatif: ${neuPct}%"></div>
                <div class="rep-seg-pill h-full rounded-r-full bg-gradient-to-r from-amber-500 to-orange-500" style="width:${negPct}%" title="Kritis: ${negPct}%"></div>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25">
                <div class="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Apresiatif (Bobot 10)</div>
                <div class="text-xl font-black rep-val-text tabular-nums mt-0.5">${posPct}%</div>
                <div class="text-[10.5px] text-slate-400 mt-0.5">Kontribusi: +${((posPct / 100) * 10).toFixed(2)} poin</div>
              </div>
              <div class="p-3 rounded-xl bg-sky-500/10 border border-sky-400/25">
                <div class="text-[10px] font-bold uppercase tracking-wider text-sky-400">Faktual (Bobot 7.5)</div>
                <div class="text-xl font-black rep-val-text tabular-nums mt-0.5">${neuPct}%</div>
                <div class="text-[10.5px] text-slate-400 mt-0.5">Kontribusi: +${((neuPct / 100) * 7.5).toFixed(2)} poin</div>
              </div>
              <div class="p-3 rounded-xl bg-amber-500/10 border border-amber-400/25">
                <div class="text-[10px] font-bold uppercase tracking-wider text-amber-400">Kritis (Bobot 2.0)</div>
                <div class="text-xl font-black rep-val-text tabular-nums mt-0.5">${negPct}%</div>
                <div class="text-[10.5px] text-slate-400 mt-0.5">Kontribusi: +${((negPct / 100) * 2).toFixed(2)} poin</div>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <strong>Intisari Pimpinan:</strong> Dominasi liputan apresiatif (<strong>${posPct}%</strong>) dan faktual (<strong>${neuPct}%</strong>) menjaga kredibilitas rilis data resmi dengan eksposur kritis terkendali di <strong>${negPct}%</strong>.
              </p>
              <button type="button" onclick="document.getElementById('repLegacyDetails').classList.toggle('hidden')"
                      class="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-white/10 hover:bg-white/20 text-sky-300 border border-white/15 transition shrink-0">
                Lihat Rincian Metodologi AMEC ▾
              </button>
            </div>
          </div>
        </div>
      `;

      const legacyWrapper = document.createElement('div');
      legacyWrapper.id = 'repLegacyDetails';
      legacyWrapper.className = 'hidden space-y-4 mt-3';
      while (secRep.firstChild) {
        legacyWrapper.appendChild(secRep.firstChild);
      }
      secRep.appendChild(bento);
      secRep.appendChild(legacyWrapper);
    },

    createSwitcherBar(id, tabs, helperText, onSelectFnName) {
      const bar = document.createElement('div');
      bar.id = id;
      bar.className = 'glass-card p-2 rounded-2xl mb-4 flex flex-wrap items-center justify-between gap-2 border border-white/40 dark:border-white/10';
      const buttonsHtml = tabs
        .map((t, idx) => `<button type="button" data-subtab="${t.key}" onclick="window.${onSelectFnName}('${t.key}')" class="ruwai-sub-btn ${idx === 0 ? ACTIVE_BTN_CLASS : INACTIVE_BTN_CLASS}">${t.label}</button>`)
        .join('');
      bar.innerHTML = `
        <div class="inline-flex flex-wrap items-center gap-1.5 bg-slate-900/5 dark:bg-white/5 p-1 rounded-xl">
          ${buttonsHtml}
        </div>
        <span class="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-2">${helperText}</span>
      `;
      return bar;
    },

    updateBarState(bar, activeKey) {
      if (!bar) return;
      bar.querySelectorAll('.ruwai-sub-btn').forEach((btn) => {
        btn.className = 'ruwai-sub-btn ' + (btn.dataset.subtab === activeKey ? ACTIVE_BTN_CLASS : INACTIVE_BTN_CLASS);
      });
    },

    injectIsuSubTabs() {
      const secTopik = document.getElementById('section-topik');
      if (!secTopik || document.getElementById('isuInteractiveSwitcher')) return;

      const bar = this.createSwitcherBar(
        'isuInteractiveSwitcher',
        [
          { key: 'radar', label: 'Isu Utama & Radar Krisis' },
          { key: 'narasi', label: 'Narasi & Dinamika Sentimen' }
        ],
        'Setiap kartu isu menampilkan 1 berita utama perwakilannya; klik kartu untuk melihat daftar lengkapnya',
        'setIsuSubTab'
      );
      secTopik.insertBefore(bar, secTopik.firstChild);

      window.setIsuSubTab = (mode) => {
        const topik = document.getElementById('section-topik');
        const insights = document.getElementById('section-insights');
        if (!topik || !insights) return;

        if (mode === 'narasi') {
          insights.insertBefore(bar, insights.firstChild);
          topik.classList.add('hidden');
          insights.classList.remove('hidden');
          this.animateSection('section-insights');
        } else {
          topik.insertBefore(bar, topik.firstChild);
          topik.classList.remove('hidden');
          insights.classList.add('hidden');
          this.animateSection('section-topik');
          this.enhanceAllTopicCards();
        }

        this.updateBarState(bar, mode);
        window.dispatchEvent(new Event('resize'));
      };
    },

    injectMediaKlipingSubTabs() {
      const secMedia = document.getElementById('section-media-partner');
      if (!secMedia || document.getElementById('mediaInteractiveSwitcher')) return;

      const bar = this.createSwitcherBar(
        'mediaInteractiveSwitcher',
        [
          { key: 'sebaran', label: 'Peta Sebaran Media' },
          { key: 'kliping', label: 'Arsip & Kliping Berita' }
        ],
        'Klik nama media mitra untuk langsung menyaring daftar kliping beritanya',
        'setMediaSubTab'
      );
      secMedia.insertBefore(bar, secMedia.firstChild);

      window.setMediaSubTab = (mode, mediaFilter) => {
        const media = document.getElementById('section-media-partner');
        const news = document.getElementById('section-news');
        if (!media || !news) return;

        if (mode === 'kliping') {
          news.insertBefore(bar, news.firstChild);
          media.classList.add('hidden');
          news.classList.remove('hidden');
          this.animateSection('section-news');
        } else {
          media.insertBefore(bar, media.firstChild);
          media.classList.remove('hidden');
          news.classList.add('hidden');
          this.animateSection('section-media-partner');
        }

        if (mediaFilter) {
          const searchInput = news.querySelector('input[type="text"], input[type="search"]');
          if (searchInput) {
            searchInput.value = mediaFilter;
            searchInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }

        this.updateBarState(bar, mode);
        window.dispatchEvent(new Event('resize'));
      };

      secMedia.addEventListener('click', (e) => {
        if (e.target.closest('#mediaInteractiveSwitcher') || e.target.closest('canvas')) return;
        const clickableItem = e.target.closest('[data-media-name], tr, .media-item, .glass-card-interactive');
        if (!clickableItem) return;
        let mediaName = clickableItem.dataset.mediaName || '';
        if (!mediaName) {
          const strongEl = clickableItem.querySelector('strong, .font-bold, .font-extrabold');
          if (strongEl) mediaName = (strongEl.textContent || '').trim();
        }
        if (mediaName && mediaName.length >= 3 && mediaName.length <= 45 && !/Periode|Total|Sebaran|Media/i.test(mediaName)) {
          window.setMediaSubTab('kliping', mediaName);
        }
      });
    },

    injectBrsWorkflowStepper() {
      const secBrs = document.getElementById('section-brs');
      if (!secBrs || document.getElementById('brsWorkflowStepper')) return;

      const bar = this.createSwitcherBar(
        'brsWorkflowStepper',
        [
          { key: 'naskah', label: '1. Penyusunan Naskah Siaran Pers' },
          { key: 'medsos', label: '2. Paket Konten Multi-Kanal' }
        ],
        'Susun naskah rilis resmi pada tahap 1, lalu kelola turunan konten kanal pada tahap 2',
        'setBrsSubTab'
      );
      secBrs.insertBefore(bar, secBrs.firstChild);

      window.setBrsSubTab = (step) => {
        const blocks = Array.from(secBrs.children).filter((el) => el.id !== 'brsWorkflowStepper');
        const targetBlocks = blocks.length <= 1 && blocks[0] ? Array.from(blocks[0].children) : blocks;
        if (targetBlocks.length >= 2) {
          targetBlocks.forEach((el, idx) => {
            if (step === 'naskah') {
              if (idx === 0) el.classList.remove('hidden');
              else el.classList.add('hidden');
            } else {
              if (idx >= 1) el.classList.remove('hidden');
              else el.classList.add('hidden');
            }
          });
        }
        this.updateBarState(bar, step);
        this.animateSection('section-brs');
      };

      setTimeout(() => window.setBrsSubTab('naskah'), 120);
    },

    observeDynamicRenders() {
      const secTopik = document.getElementById('section-topik');
      if (secTopik) {
        const mo = new MutationObserver(() => {
          clearTimeout(this._topikTimer);
          this._topikTimer = setTimeout(() => this.enhanceAllTopicCards(), 250);
        });
        mo.observe(secTopik, { childList: true, subtree: true });
      }
    },

    setupRevealObserver() {
      if (this.observer) this.observer.disconnect();
      this.observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry, idx) => {
            if (entry.isIntersecting) {
              setTimeout(() => entry.target.classList.add('is-visible'), idx * 55);
              this.observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08 }
      );
      document.querySelectorAll('.kpi-card, .glass-card').forEach((el) => {
        if (!el.classList.contains('is-visible')) {
          el.classList.add('story-reveal');
          this.observer.observe(el);
        }
      });
    },

    animateSection(sectionId) {
      const sec = document.getElementById(sectionId);
      if (!sec) return;
      const cards = sec.querySelectorAll('.kpi-card, .glass-card');
      cards.forEach((card, i) => {
        card.classList.remove('is-visible');
        card.classList.add('story-reveal');
        setTimeout(() => card.classList.add('is-visible'), 40 + i * 45);
      });
    },

    hookTabTransitions() {
      if (typeof window.switchTab === 'function' && !window.switchTab.__storyHooked) {
        const origSwitchTab = window.switchTab;
        const self = this;
        window.switchTab = function (tabName) {
          if (tabName === 'news') {
            const res = origSwitchTab.call(this, 'media-partner');
            if (window.setMediaSubTab) window.setMediaSubTab('kliping');
            return res;
          }
          if (tabName === 'insights') {
            const res = origSwitchTab.call(this, 'topik');
            if (window.setIsuSubTab) window.setIsuSubTab('narasi');
            return res;
          }
          const result = origSwitchTab.apply(this, arguments);
          if (tabName === 'topik') self.enhanceAllTopicCards();
          if (tabName === 'reputasi') self.enhanceReputasiBento();
          self.animateSection('section-' + tabName);
          window.dispatchEvent(new Event('resize'));
          return result;
        };
        window.switchTab.__storyHooked = true;
      }
    },

    bindReanalyzeButton() {
      document.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const label = (btn.textContent || '').trim();
        if (label.includes('Analisis Ulang Isu') || btn.id === 'btnRefreshIssues') {
          setTimeout(() => {
            this.enhanceAllTopicCards();
            this.animateSection('section-topik');
          }, 500);
        }
      });
    }
  };

  window.RuwaiStorytelling = StorytellingEngine;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => StorytellingEngine.init());
  } else {
    StorytellingEngine.init();
  }
})(window, document);

/* =========================================================
   BPS MONTH-TO-MONTH (m-to-m) FORMATTER & INTERACTIVE TOOLTIP
   ========================================================= */
(function (window, document) {
  'use strict';

  const MTM_IDS = ['mom-total', 'mom-positif', 'mom-reputasi', 'mom-atensi'];

  function ensureTooltipEl() {
    let tip = document.getElementById('ruwaiMtmTooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'ruwaiMtmTooltip';
      document.body.appendChild(tip);
    }
    return tip;
  }

  function buildExplanation(id, rawText) {
    const clean = (rawText || '').replace(/\s+/g, ' ').trim();
    const vsMatch = clean.match(/vs\s+([A-Za-z]+\s+\d{4})/i);
    const prevMonth = vsMatch ? vsMatch[1] : 'bulan sebelumnya';
    const numMatch = clean.match(/([+-]?\d+(?:[.,]\d+)?)/);
    const numVal = numMatch ? parseFloat(numMatch[1].replace(',', '.')) : 0;
    const isUp = clean.includes('▲') || numVal > 0;
    const isDown = clean.includes('▼') || numVal < 0;

    if (id === 'mom-total') {
      const arah = isUp ? 'meningkat' : isDown ? 'menurun' : 'stabil';
      return {
        tag: 'Perubahan Bulanan (m-to-m) • Volume Liputan',
        title: `Perbandingan terhadap ${prevMonth}`,
        desc: `Volume liputan media bulan berjalan ${arah} dibanding ${prevMonth}. Mengukur intensitas eksposur rilis data dan kegiatan BPS di media massa.`
      };
    }
    if (id === 'mom-positif') {
      const arah = isUp ? 'naik' : isDown ? 'turun' : 'stabil';
      return {
        tag: 'Perubahan Bulanan (m-to-m) • Sentimen Positif',
        title: `Pergeseran Pangsa Apresiatif vs ${prevMonth}`,
        desc: `Proporsi pemberitaan bernada positif ${arah} dibanding ${prevMonth}. Semakin tinggi nilai m-to-m positif, semakin kuat penerimaan publik atas data statistik.`
      };
    }
    if (id === 'mom-reputasi') {
      const arah = isUp ? 'menguat' : isDown ? 'terkoreksi' : 'stabil';
      return {
        tag: 'Perubahan Bulanan (m-to-m) • Indeks Reputasi',
        title: `Dinamika Skor Citra vs ${prevMonth}`,
        desc: `Skor kualitas citra kelembagaan (skala 10) ${arah} dibanding ${prevMonth} berdasarkan pembobotan rasio liputan positif, netral, dan kritis.`
      };
    }
    const maknaAtensi = isDown
      ? `Berita netral/kritis berkurang dibanding ${prevMonth} (tren positif; tekanan isu mereda).`
      : isUp
      ? `Berita netral/kritis bertambah dibanding ${prevMonth}; perlu pemantauan & kesiapan klarifikasi Humas.`
      : `Jumlah liputan atensi relatif sama dibanding ${prevMonth}.`;
    return {
      tag: 'Perubahan Bulanan (m-to-m) • Atensi & Mitigasi',
      title: `Indikator Kewaspadaan Isu vs ${prevMonth}`,
      desc: maknaAtensi
    };
  }

  function normalizeMtmBadge(el) {
    if (!el) return;
    const current = (el.textContent || '').trim();
    if (!current || current.includes('Menghitung')) return;

    if (!current.includes('(m-to-m)')) {
      el.dataset.rawMtm = current;
      const formatted = current
        .replace(/^MoM:\s*/i, '')
        .replace(/\s+vs\s+[A-Za-z]+\s+\d{4}/i, ' (m-to-m)');
      el.textContent = formatted;
    }

    el.classList.add('ruwai-mtm-badge');
    if (el.dataset.mtmBound === '1') return;
    el.dataset.mtmBound = '1';

    el.addEventListener('click', (e) => e.stopPropagation());

    el.addEventListener('mouseenter', () => {
      const tip = ensureTooltipEl();
      const info = buildExplanation(el.id, el.dataset.rawMtm || el.textContent);
      tip.innerHTML = `
        <div style="font-size:9.5px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:#38bdf8;margin-bottom:3px;">${info.tag}</div>
        <div style="font-size:11.5px;font-weight:800;color:#ffffff;margin-bottom:4px;">${info.title}</div>
        <div style="font-size:11px;line-height:1.45;color:#cbd5e1;">${info.desc}</div>
      `;
      const rect = el.getBoundingClientRect();
      tip.classList.add('is-visible');
      const tipRect = tip.getBoundingClientRect();
      let left = rect.right - tipRect.width;
      if (left < 12) left = 12;
      let top = rect.top - tipRect.height - 8;
      if (top < 12) top = rect.bottom + 8;
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
    });

    el.addEventListener('mouseleave', () => {
      const tip = document.getElementById('ruwaiMtmTooltip');
      if (tip) tip.classList.remove('is-visible');
    });
  }

  function initMtmBadges() {
    MTM_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      normalizeMtmBadge(el);
      let busy=false;const mo=new MutationObserver(()=>{if(busy)return;const sig=el.textContent.trim();if(el.dataset.mtmSig===sig)return;busy=true;try{normalizeMtmBadge(el);el.dataset.mtmSig=el.textContent.trim();}finally{busy=false;}});
      mo.observe(el, { childList: true, characterData: true, subtree: true });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMtmBadges);
  } else {
    initMtmBadges();
  }
})(window, document);


/* =========================================================
   PERSISTENT MOBILE/DESKTOP NAV DROPDOWN & RE-RENDER GUARD
   ========================================================= */
(function (window, document) {
  'use strict';

  const MENU_KEYWORDS = /Ikhtisar Eksekutif|Analis Isu|Sebaran & Kliping|Indeks Reputasi|Studio Publikasi|Laporan Kinerja|Tata Kelola|INTELIJEN|PRODUKSI/i;

  function findNavToggleAndItems() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    let headingEl = null;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.children.length === 0 && /^NAVIGASI KEHUMASAN$/i.test((node.textContent || '').trim())) {
        headingEl = node;
        break;
      }
    }
    if (!headingEl) return null;

    // Cari elemen header/tombol terdekat yang memuat "NAVIGASI KEHUMASAN" namun belum memuat seluruh daftar menu
    let toggleEl = headingEl;
    let cur = headingEl.parentElement;
    for (let i = 0; i < 6 && cur && cur !== document.body; i++) {
      const text = (cur.textContent || '').trim();
      const itemMatches = text.match(/Ikhtisar Eksekutif|Analis Isu|Sebaran & Kliping|Indeks Reputasi|Studio Publikasi/gi) || [];
      if (itemMatches.length >= 2) break;
      toggleEl = cur;
      cur = cur.parentElement;
    }

    // Kumpulkan semua elemen saudara/anak di bawah kontainer navigasi yang berisi daftar menu (bukan toggleEl)
    const rootBox = toggleEl.parentElement || document.body;
    const targets = new Set();

    const collectMenuNodes = (container) => {
      Array.from(container.children).forEach((child) => {
        if (child === toggleEl || child.contains(toggleEl)) return;
        const txt = (child.textContent || '').trim();
        if (MENU_KEYWORDS.test(txt) || child.querySelector('button, a, [data-tab], [onclick*="switchTab"]')) {
          targets.add(child);
        }
      });
    };

    collectMenuNodes(rootBox);
    if (targets.size === 0 && rootBox.parentElement) {
      collectMenuNodes(rootBox.parentElement);
    }

    return {
      rootBox,
      toggleEl,
      targets: Array.from(targets)
    };
  }

  function syncActiveTitle(toggleEl) {
    if (!toggleEl) return;
    const activeNav = document.querySelector(
      '[data-tab].active, [data-tab].bg-bps-blue, [onclick*="switchTab"].active, [onclick*="switchTab"].bg-bps-blue, .nav-active, [aria-current="page"]'
    );
    const title = activeNav ? (activeNav.textContent || '').trim() : '';
    if (!title || title.length > 40 || /NAVIGASI KEHUMASAN/i.test(title)) return;

    const candidates = Array.from(toggleEl.querySelectorAll('span, div, p')).filter((el) => {
      if (el.children.length > 0) return false;
      const t = (el.textContent || '').trim();
      return t.length > 0 && !/^NAVIGASI KEHUMASAN$/i.test(t);
    });
    if (candidates.length > 0) {
      candidates[0].textContent = title;
    }
  }

  const state = {
    initialized: false,
    isOpen: window.innerWidth > 768
  };

  function applyDropdownVisualState() {
    const found = findNavToggleAndItems();
    if (!found || found.targets.length === 0) return;

    const { rootBox, toggleEl, targets } = found;
    toggleEl.classList.add('ruwai-nav-toggle-bar');
    toggleEl.setAttribute('role', 'button');
    toggleEl.setAttribute('tabindex', '0');
    toggleEl.setAttribute('aria-expanded', String(state.isOpen));

    const svg = toggleEl.querySelector('svg');
    if (svg) svg.classList.add('ruwai-nav-chevron');

    targets.forEach((el) => {
      if (state.isOpen) {
        el.classList.remove('ruwai-nav-drawer-hidden');
        el.style.removeProperty('display');
        el.style.removeProperty('visibility');
        el.style.removeProperty('height');
      } else {
        el.classList.add('ruwai-nav-drawer-hidden');
        el.style.setProperty('display', 'none', 'important');
        el.style.setProperty('visibility', 'hidden', 'important');
        el.style.setProperty('height', '0', 'important');
      }
    });

    syncActiveTitle(toggleEl);

    if (toggleEl.dataset.ruwaiNavBound !== '1') {
      toggleEl.dataset.ruwaiNavBound = '1';

      const handleToggle = (e) => {
        e.preventDefault();
        e.stopPropagation();
        state.isOpen = !state.isOpen;
        applyDropdownVisualState();
      };

      toggleEl.addEventListener('click', handleToggle, true);
      toggleEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          handleToggle(e);
        }
      }, true);
    }

    if (rootBox.dataset.ruwaiRootBound !== '1') {
      rootBox.dataset.ruwaiRootBound = '1';
      rootBox.addEventListener('click', (e) => {
        if (toggleEl.contains(e.target)) return;
        const navBtn = e.target.closest('button, a, [data-tab], [onclick*="switchTab"]');
        if (navBtn) {
          setTimeout(() => {
            syncActiveTitle(toggleEl);
            if (window.innerWidth <= 768) {
              state.isOpen = false;
              applyDropdownVisualState();
            }
          }, 50);
        }
      }, true);
    }
  }

  function startNavGuard() {
    applyDropdownVisualState();

    // Pantau perubahan DOM jika sidebar/menu di-render ulang oleh skrip utama
    let moTimer = null;
    const observer = new MutationObserver(() => {
      clearTimeout(moTimer);
      moTimer = setTimeout(() => {
        if (window.innerWidth <= 768 && !state.initialized) {
          state.isOpen = false;
          state.initialized = true;
        }
        applyDropdownVisualState();
      }, 80);
    });

    const navTarget=document.querySelector('aside, nav, #sidebar, .sidebar');if(navTarget)observer.observe(navTarget,{childList:true,subtree:true});

    if (window.innerWidth <= 768) {
      state.isOpen = false;
      state.initialized = true;
    }

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (window.innerWidth > 768) {
          state.isOpen = true;
        } else if (!state.initialized) {
          state.isOpen = false;
          state.initialized = true;
        }
        applyDropdownVisualState();
      }, 150);
    }, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(startNavGuard, 100));
  } else {
    setTimeout(startNavGuard, 100);
  }
})(window, document);
/* =========================================================
   ANTI-FREEZE GUARD FOR CUMULATIVE PERIOD FILTER
   ========================================================= */
(function (window, document) {
  'use strict';

  if (!window.RuwaiStorytelling) return;
  const engine = window.RuwaiStorytelling;

  let isUpdating = false;
  let queuedTimer = null;

  function safeRefreshTopics() {
    if (isUpdating) {
      clearTimeout(queuedTimer);
      queuedTimer = setTimeout(safeRefreshTopics, 350);
      return;
    }
    isUpdating = true;

    const runStep = () => {
      try {
        if (typeof engine.enhanceAllTopicCards === 'function') {
          engine.enhanceAllTopicCards();
        }
      } catch (_) {}

      setTimeout(() => {
        try {
          if (typeof engine.setupRevealObserver === 'function') {
            engine.setupRevealObserver();
          }
        } catch (_) {}
        isUpdating = false;
      }, 60);
    };

    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(runStep);
    } else {
      setTimeout(runStep, 30);
    }
  }

  // Bungkus ulang observeDynamicRenders agar tidak memicu loop berat saat data kumulatif masuk
  engine.observeDynamicRenders = function () {
    if (this._safeObserver) this._safeObserver.disconnect();
    const secTopik = document.getElementById('section-topik');
    if (!secTopik) return;

    this._safeObserver = new MutationObserver((mutations) => {
      if (isUpdating) return;
      const meaningful = mutations.some((m) => {
        if (m.target && (m.target.id === 'isuLiveHeadlineDrawer' || m.target.closest('#isuLiveHeadlineDrawer') || m.target.closest('.ruwai-lg-orange-card'))) {
          return false;
        }
        return m.addedNodes.length > 0 || m.type === 'characterData';
      });
      if (!meaningful) return;

      clearTimeout(this._topikDebounce);
      this._topikDebounce = setTimeout(safeRefreshTopics, 400);
    });

    this._safeObserver.observe(secTopik, { childList: true, subtree: true });
  };

  engine.observeDynamicRenders();

  // Beri jeda saat dropdown periode / tahun / kumulatif diubah
  document.addEventListener('change', (e) => {
    const sel = e.target && e.target.closest('select');
    if (!sel) return;
    const labelCtx = `${sel.id || ''} ${sel.name || ''} ${sel.value || ''} ${sel.options && sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : ''}`.toLowerCase();
    if (/periode|kumulatif|tahun|2026|bulan|filter/.test(labelCtx)) {
      clearTimeout(this._periodChangeTimer);
      this._periodChangeTimer = setTimeout(safeRefreshTopics, 450);
    }
  }, { passive: true });
})(window, document);

/* =========================================================
   CUMULATIVE DROPDOWN MAIN-THREAD YIELD & SAFE BATCHING
   ========================================================= */
(function (window, document) {
  'use strict';

  let pendingSelectTimer = null;
  window.__RUWAI_CUMULATIVE_ACTIVE = false;

  function isCumulativeOption(selectEl) {
    if (!selectEl) return false;
    const val = String(selectEl.value || '').toLowerCase();
    const optText = selectEl.options && selectEl.selectedIndex >= 0
      ? String(selectEl.options[selectEl.selectedIndex].text || '').toLowerCase()
      : '';
    return /kumulatif|all|semua|2026|tahun/.test(val + ' ' + optText);
  }

  document.addEventListener('change', (e) => {
    const sel = e.target && e.target.closest('select');
    if (!sel) return;

    const ctx = `${sel.id || ''} ${sel.name || ''} ${sel.getAttribute('aria-label') || ''}`.toLowerCase();
    if (!/periode|period|filter|rentang|waktu/.test(ctx) && !isCumulativeOption(sel)) {
      return;
    }

    const cum = isCumulativeOption(sel);
    window.__RUWAI_CUMULATIVE_ACTIVE = cum;

    clearTimeout(pendingSelectTimer);
    pendingSelectTimer = setTimeout(() => {
      if (window.RuwaiStorytelling && typeof window.RuwaiStorytelling.enhanceAllTopicCards === 'function') {
        window.RuwaiStorytelling.enhanceAllTopicCards();
      }
      window.__RUWAI_CUMULATIVE_ACTIVE = false;
    }, cum ? 350 : 120);
  }, true);
})(window, document);