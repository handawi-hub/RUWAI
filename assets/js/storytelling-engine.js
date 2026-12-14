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
        this.enhanceTopikWithOrangeGlassVisuals();
        this.enhanceReputasiBento();
      });
    },

    getLoadedArticles() {
      const candidates = [
        window.allNewsData,
        window.allNews,
        window.monitoringData,
        window.filteredNewsData,
        window.ruwaiNewsCache,
        window.currentArticles,
        window.dashboardData && window.dashboardData.articles,
        window.dashboardData && window.dashboardData.news
      ];
      for (const c of candidates) {
        if (Array.isArray(c) && c.length > 0) return c;
        if (c && Array.isArray(c.articles) && c.articles.length > 0) return c.articles;
        if (c && Array.isArray(c.data) && c.data.length > 0) return c.data;
      }

      const domItems = [];
      const seenUrls = new Set();
      document.querySelectorAll('#section-news a[href^="http"]').forEach((a) => {
        const href = a.href;
        const title = (a.textContent || '').trim();
        if (!title || title.length < 15 || seenUrls.has(href)) return;
        seenUrls.add(href);
        const card = a.closest('tr, article, .glass-card, div');
        let mediaName = '';
        if (card) {
          const mediaEl = Array.from(card.querySelectorAll('span, td, p, div')).find((el) => {
            const t = (el.textContent || '').trim();
            return t.length >= 3 && t.length <= 36 && !/^(Positif|Netral|Negatif|Semua|Baca|Selengkapnya|\d{2}\/\d{2}\/\d{4})$/i.test(t) && t !== title;
          });
          if (mediaEl) mediaName = mediaEl.textContent.trim();
        }
        if ((!mediaName || /^\d/.test(mediaName)) && title.includes(' - ')) {
          mediaName = title.split(' - ').pop().trim();
        }
        domItems.push({
          title,
          url: href,
          media: mediaName || 'Media Mitra'
        });
      });
      return domItems;
    },

    // Pemetaan otomatis simbol SVG Glassmorphism Oranye berdasarkan topik isu BPS
    getTopicVisualSpec(topicTitle) {
      const t = (topicTitle || '').toLowerCase();

      if (/ekonomi|pdrb|tumbuh|perdagangan|ekspor|impor|investasi/.test(t)) {
        return {
          sector: 'Makroekonomi & PDRB',
          caption: 'Dinamika laju pertumbuhan ekonomi, struktur lapangan usaha, dan neraca perdagangan.',
          svg: `<svg viewBox="0 0 24 24" class="w-6 h-6" fill="none">
            <path d="M4 19.5H20" stroke="#FED7AA" stroke-width="1.75" stroke-linecap="round"/>
            <rect x="5.5" y="13" width="2.8" height="4.5" rx="0.8" fill="#FFB454" fill-opacity="0.45" stroke="#FFEDD5" stroke-width="1.4"/>
            <rect x="10.6" y="10" width="2.8" height="7.5" rx="0.8" fill="#FFB454" fill-opacity="0.7" stroke="#FFEDD5" stroke-width="1.4"/>
            <rect x="15.7" y="6.5" width="2.8" height="11" rx="0.8" fill="#FB923C" stroke="#FFFFFF" stroke-width="1.4"/>
            <path d="M5.5 9.5L10.5 6.8L14.5 7.6L19 4" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="19" cy="4" r="1.5" fill="#FDBA74"/>
          </svg>`
        };
      }

      if (/inflasi|harga|ihk|pangan|beras|cabai|komoditas|deflasi/.test(t)) {
        return {
          sector: 'Indeks Harga & Stabilitas',
          caption: 'Pemantauan perkembangan Indeks Harga Konsumen (IHK) dan komoditas penyumbang inflasi.',
          svg: `<svg viewBox="0 0 24 24" class="w-6 h-6" fill="none">
            <path d="M12 4V20M7 7.5H17" stroke="#FFEDD5" stroke-width="1.75" stroke-linecap="round"/>
            <path d="M7 7.5L4.5 13H9.5L7 7.5Z" fill="#FFB454" fill-opacity="0.55" stroke="#FFFFFF" stroke-width="1.4" stroke-linejoin="round"/>
            <path d="M17 7.5L14.5 13H19.5L17 7.5Z" fill="#FB923C" fill-opacity="0.75" stroke="#FFFFFF" stroke-width="1.4" stroke-linejoin="round"/>
            <path d="M8.5 20H15.5" stroke="#FDBA74" stroke-width="1.8" stroke-linecap="round"/>
          </svg>`
        };
      }

      if (/pertanian|ntp|petani|padi|gabah|panen|perkebunan/.test(t)) {
        return {
          sector: 'Sektor Agrikultur & NTP',
          caption: 'Perkembangan Nilai Tukar Petani (NTP), produksi pangan, dan kesejahteraan petani daerah.',
          svg: `<svg viewBox="0 0 24 24" class="w-6 h-6" fill="none">
            <path d="M12 20V7" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M12 15C8.5 15 6.5 12.8 6.5 10C9.5 10 12 12 12 15Z" fill="#FFB454" fill-opacity="0.65" stroke="#FFEDD5" stroke-width="1.4"/>
            <path d="M12 12C15.5 12 17.5 9.8 17.5 7C14.5 7 12 9 12 12Z" fill="#FB923C" fill-opacity="0.8" stroke="#FFFFFF" stroke-width="1.4"/>
            <path d="M12 7C10.5 5 10.8 3.5 12 2.5C13.2 3.5 13.5 5 12 7Z" fill="#FDBA74"/>
          </svg>`
        };
      }

      if (/kemiskinan|sosial|tenaga|pengangguran|penduduk|ipm|pendidikan|kesehatan/.test(t)) {
        return {
          sector: 'Sosial & Kependudukan',
          caption: 'Indikator kesejahteraan sosial, ketenagakerjaan, dan pembangunan manusia Provinsi Lampung.',
          svg: `<svg viewBox="0 0 24 24" class="w-6 h-6" fill="none">
            <circle cx="9" cy="8.5" r="3" fill="#FFB454" fill-opacity="0.55" stroke="#FFFFFF" stroke-width="1.6"/>
            <circle cx="15.8" cy="9.5" r="2.3" fill="#FB923C" fill-opacity="0.6" stroke="#FFEDD5" stroke-width="1.5"/>
            <path d="M4 18.5C4 15.8 6.2 14 9 14C11.8 14 14 15.8 14 18.5" stroke="#FFFFFF" stroke-width="1.75" stroke-linecap="round"/>
            <path d="M14.5 18.5C14.8 16.6 16.2 15.3 18.2 15.3C19.3 15.3 20.2 15.7 20.8 16.4" stroke="#FDBA74" stroke-width="1.6" stroke-linecap="round"/>
          </svg>`
        };
      }

      return {
        sector: 'Isu Strategis & Kelembagaan',
        caption: 'Sorotan pemberitaan program prioritas, diseminasi data resmi, dan aktivitas BPS Lampung.',
        svg: `<svg viewBox="0 0 24 24" class="w-6 h-6" fill="none">
          <circle cx="12" cy="12" r="7.5" stroke="#FFEDD5" stroke-width="1.6" stroke-dasharray="3 2"/>
          <circle cx="12" cy="12" r="4" fill="#FB923C" fill-opacity="0.65" stroke="#FFFFFF" stroke-width="1.6"/>
          <path d="M12 2.5V5M12 19V21.5M2.5 12H5M19 12H21.5" stroke="#FDBA74" stroke-width="1.8" stroke-linecap="round"/>
        </svg>`
      };
    },

    findMatchingArticlesForTopic(topicTitle, articles) {
      if (!articles || !articles.length) return [];
      const base = (topicTitle || '').toLowerCase();
      const synonyms = {
        inflasi: ['inflasi', 'harga', 'ihk', 'beras', 'cabai', 'pangan', 'sembako', 'komoditas', 'deflasi'],
        harga: ['inflasi', 'harga', 'ihk', 'beras', 'cabai', 'pangan', 'sembako', 'komoditas'],
        pertanian: ['pertanian', 'ntp', 'petani', 'gabah', 'padi', 'panen', 'perkebunan'],
        ntp: ['pertanian', 'ntp', 'petani', 'gabah', 'padi', 'panen'],
        ekonomi: ['ekonomi', 'pdrb', 'pertumbuhan', 'ekspor', 'impor', 'neraca', 'perdagangan', 'investasi', 'riset', 'inovasi']
      };
      const words = base.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 3);
      const keywords = new Set(words);
      words.forEach((w) => {
        if (synonyms[w]) synonyms[w].forEach((s) => keywords.add(s));
      });
      const kwList = Array.from(keywords);

      const matched = articles.filter((art) => {
        const hay = `${art.title || art.judul || ''} ${art.topic || art.topik || art.cluster || ''} ${art.summary || art.ringkasan || ''}`.toLowerCase();
        return kwList.some((kw) => hay.includes(kw));
      });
      return matched.length ? matched : articles.slice(0, 4);
    },

    enhanceTopikWithOrangeGlassVisuals() {
      const secTopik = document.getElementById('section-topik');
      if (!secTopik) return;

      const articles = this.getLoadedArticles();
      const topicCards = Array.from(secTopik.querySelectorAll('.grid > div')).filter((card) => {
        const txt = (card.textContent || '').trim();
        return txt.includes('liputan') && (txt.includes('Lihat Media') || card.querySelector('h3, h4, .font-bold'));
      });

      if (!topicCards.length) return;

      topicCards.forEach((card) => {
        card.classList.add('isu-card-enhanced', 'cursor-pointer', 'transition-all', 'duration-300');
        const headingEl = Array.from(card.querySelectorAll('h3, h4, .text-base, .text-lg, .font-extrabold, .font-bold'))
          .find((el) => !el.closest('.isu-orange-glass-banner') && !(el.textContent || '').includes('Lihat Media'));
        const topicTitle = headingEl ? (headingEl.textContent || '').trim() : 'Isu Utama';
        const spec = this.getTopicVisualSpec(topicTitle);

        // Hapus banner lama jika ada lalu pasang visual Glassmorphism Oranye yang konsisten
        const oldBanner = card.querySelector('.isu-photo-banner');
        if (oldBanner) oldBanner.remove();

        let banner = card.querySelector('.isu-orange-glass-banner');
        if (!banner) {
          banner = document.createElement('div');
          banner.className = 'isu-orange-glass-banner';
          card.insertBefore(banner, card.firstChild);
        }

        banner.innerHTML = `
          <div class="isu-orange-orb"></div>
          <div class="relative z-10 flex items-center justify-between gap-2">
            <span class="isu-orange-icon-box">${spec.svg}</span>
            <span class="px-2.5 py-1 rounded-full bg-orange-500/20 backdrop-blur-md border border-orange-300/35 text-[10px] font-extrabold uppercase tracking-wider text-orange-200">
              ${spec.sector}
            </span>
          </div>
          <p class="relative z-10 text-[11px] font-medium text-orange-50/90 leading-snug line-clamp-2">
            ${spec.caption}
          </p>
        `;

        card.onclick = () => {
          const matched = this.findMatchingArticlesForTopic(topicTitle, articles);
          this.renderTopicHeadlineGallery(secTopik, topicTitle, spec, matched);
        };
      });

      const firstHeading = Array.from(topicCards[0].querySelectorAll('h3, h4, .text-base, .text-lg, .font-extrabold, .font-bold'))
        .find((el) => !el.closest('.isu-orange-glass-banner') && !(el.textContent || '').includes('Lihat Media'));
      const firstTitle = firstHeading ? firstHeading.textContent.trim() : 'Isu Utama';
      this.renderTopicHeadlineGallery(
        secTopik,
        firstTitle,
        this.getTopicVisualSpec(firstTitle),
        this.findMatchingArticlesForTopic(firstTitle, articles)
      );
    },

    renderTopicHeadlineGallery(secTopik, topicTitle, spec, matchedArticles) {
      let drawer = document.getElementById('isuLiveHeadlineDrawer');
      if (!drawer) {
        drawer = document.createElement('div');
        drawer.id = 'isuLiveHeadlineDrawer';
        drawer.className = 'glass-card p-4 rounded-2xl mt-4 border border-orange-400/30';
        const firstMainCard = secTopik.querySelector('.glass-card:not(#isuInteractiveSwitcher)');
        if (firstMainCard && firstMainCard.nextSibling) {
          secTopik.insertBefore(drawer, firstMainCard.nextSibling);
        } else {
          secTopik.appendChild(drawer);
        }
      }

      const items = (matchedArticles || []).slice(0, 4);
      const cardsHtml = items.length
        ? items.map((art) => {
            const rawTitle = art.title || art.judul || 'Berita Terkait';
            let media = (art.media || art.source || art.sumber || '').replace(/^(Positif|Netral|Negatif)\s*/i, '').trim();
            if ((!media || /^\d{2}\/\d{2}\/\d{4}$/.test(media)) && rawTitle.includes(' - ')) {
              media = rawTitle.split(' - ').pop().trim();
            }
            if (!media) media = 'Media Mitra';
            const cleanTitle = rawTitle.includes(' - ') ? rawTitle.slice(0, rawTitle.lastIndexOf(' - ')).trim() : rawTitle;
            const date = art.date || art.tanggal || '';
            const url = art.url || art.link || '#';
            return `
              <a href="${url}" target="_blank" rel="noopener noreferrer" class="isu-news-thumb-card group hover:border-orange-400/50">
                <div class="isu-orange-icon-box shrink-0" style="width:42px;height:42px;">${spec.svg}</div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-1 text-[10px] font-bold text-orange-300 mb-0.5">
                    <span class="truncate">${media}</span>
                    <span class="text-slate-400 font-mono shrink-0">${date}</span>
                  </div>
                  <p class="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-orange-300 line-clamp-2 leading-snug">
                    ${cleanTitle}
                  </p>
                </div>
              </a>
            `;
          }).join('')
        : `<p class="text-xs text-slate-400">Belum ada cuplikan artikel pada periode ini untuk topik ${topicTitle}.</p>`;

      drawer.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-orange-400">Sorotan Pemberitaan • ${spec.sector}</span>
            <h4 class="text-sm font-extrabold text-slate-800 dark:text-white">Daftar Artikel Terkait: ${topicTitle}</h4>
          </div>
          <span class="text-[11px] text-slate-400">Klik kartu artikel untuk membuka portal berita</span>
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
          <div class="flex flex-col items-center justify-center p-4 rounded-2xl bg-slate-950/35 border border-white/10">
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
                <span class="text-3xl font-black text-white tabular-nums leading-none">${scoreVal.toFixed(1)}</span>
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
                <div class="text-xl font-black text-white tabular-nums mt-0.5">${posPct}%</div>
                <div class="text-[10.5px] text-slate-400 mt-0.5">Kontribusi: +${((posPct / 100) * 10).toFixed(2)} poin</div>
              </div>
              <div class="p-3 rounded-xl bg-sky-500/10 border border-sky-400/25">
                <div class="text-[10px] font-bold uppercase tracking-wider text-sky-400">Faktual (Bobot 7.5)</div>
                <div class="text-xl font-black text-white tabular-nums mt-0.5">${neuPct}%</div>
                <div class="text-[10.5px] text-slate-400 mt-0.5">Kontribusi: +${((neuPct / 100) * 7.5).toFixed(2)} poin</div>
              </div>
              <div class="p-3 rounded-xl bg-amber-500/10 border border-amber-400/25">
                <div class="text-[10px] font-bold uppercase tracking-wider text-amber-400">Kritis (Bobot 2.0)</div>
                <div class="text-xl font-black text-white tabular-nums mt-0.5">${negPct}%</div>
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
        'Klik kartu isu di bawah untuk melihat rincian berita pembentuknya',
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
          this.enhanceTopikWithOrangeGlassVisuals();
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
          this._topikTimer = setTimeout(() => this.enhanceTopikWithOrangeGlassVisuals(), 250);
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
          if (tabName === 'topik') self.enhanceTopikWithOrangeGlassVisuals();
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
            this.enhanceTopikWithOrangeGlassVisuals();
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
      const mo = new MutationObserver(() => normalizeMtmBadge(el));
      mo.observe(el, { childList: true, characterData: true, subtree: true });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMtmBadges);
  } else {
    initMtmBadges();
  }
})(window, document);