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
        this.enhanceTopikWithRealNewsPhotos();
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
        const img = card ? card.querySelector('img') : null;
        let mediaName = '';
        if (card) {
          const mediaEl = Array.from(card.querySelectorAll('span, td, p, div')).find((el) => {
            const t = (el.textContent || '').trim();
            return t.length >= 3 && t.length <= 36 && !/^(Positif|Netral|Negatif|Semua|Baca|Selengkapnya|\d{2}\/\d{2}\/\d{4})$/i.test(t) && t !== title;
          });
          if (mediaEl) mediaName = mediaEl.textContent.trim();
        }
        // Ekstrak nama media dari akhiran judul Google News ("Judul Berita - Nama Media")
        if ((!mediaName || /^\d/.test(mediaName)) && title.includes(' - ')) {
          mediaName = title.split(' - ').pop().trim();
        }
        let host = 'Portal Berita';
        try { host = new URL(href).hostname.replace(/^www\./, ''); } catch (_) {}
        domItems.push({
          title,
          url: href,
          media: mediaName || host,
          image: img ? img.src : ''
        });
      });
      return domItems;
    },

    expandTopicKeywords(topicTitle) {
      const base = (topicTitle || '').toLowerCase();
      const synonyms = {
        inflasi: ['inflasi', 'harga', 'ihk', 'beras', 'cabai', 'pangan', 'sembako', 'komoditas', 'deflasi', 'daya beli'],
        harga: ['inflasi', 'harga', 'ihk', 'beras', 'cabai', 'pangan', 'sembako', 'komoditas', 'deflasi'],
        pertanian: ['pertanian', 'ntp', 'petani', 'gabah', 'padi', 'panen', 'perkebunan', 'hortikultura', 'kopi', 'singkong'],
        ntp: ['pertanian', 'ntp', 'petani', 'gabah', 'padi', 'panen', 'nilai tukar'],
        ekonomi: ['ekonomi', 'pdrb', 'pertumbuhan', 'ekspor', 'impor', 'neraca', 'perdagangan', 'investasi', 'industri', 'riset', 'inovasi'],
        kemiskinan: ['kemiskinan', 'miskin', 'ketimpangan', 'gini', 'pengeluaran', 'susenas'],
        tenaga: ['pengangguran', 'tpt', 'tenaga kerja', 'sakernas', 'pekerja', 'upah', 'lowongan', 'formasi'],
        sensus: ['sensus', 'se2026', 'pendataan', 'survei', 'bps']
      };
      const words = base.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 3);
      const expanded = new Set(words);
      words.forEach((w) => {
        if (synonyms[w]) synonyms[w].forEach((s) => expanded.add(s));
      });
      return Array.from(expanded);
    },

    findMatchingArticlesForTopic(topicTitle, articles, usedKeys) {
      if (!articles || !articles.length) return [];
      const keywords = this.expandTopicKeywords(topicTitle);

      const scored = articles.map((art, idx) => {
        const title = art.title || art.judul || '';
        const topic = art.topic || art.topik || art.cluster || art.kategori || '';
        const summary = art.summary || art.ringkasan || art.snippet || '';
        const hay = `${title} ${topic} ${summary}`.toLowerCase();
        const key = art.url || art.link || title || String(idx);

        let score = 0;
        keywords.forEach((kw) => {
          if (topic.toLowerCase().includes(kw)) score += 6;
          if (title.toLowerCase().includes(kw)) score += 4;
          if (hay.includes(kw)) score += 2;
        });
        if (usedKeys && usedKeys.has(key)) score -= 200;
        return { art, score, key };
      });

      scored.sort((a, b) => b.score - a.score);
      const unused = scored.filter((s) => !usedKeys || !usedKeys.has(s.key));
      return (unused.length ? unused : scored).map((s) => s.art);
    },

    // Multi-Resolver Foto Asli Artikel (Direct -> Microlink -> JsonLink -> CORS HTML og:image Scraper)
    async resolveArticleHeroImage(art, imgEl) {
      if (!art || !imgEl) return;
      const direct = art.image || art.thumbnail || art.img || art.foto || art.urlToImage || '';
      if (direct && /^https?:\/\//i.test(direct)) {
        imgEl.src = direct;
        return;
      }
      const rawUrl = art.url || art.link || '';
      if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return;

      const cacheKey = 'ruwai_hero_v2_' + rawUrl;
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        if (cached !== 'NONE') imgEl.src = cached;
        return;
      }

      // Resolver 1: Microlink (mengikuti redirect Google News ke portal asli)
      try {
        const r1 = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(rawUrl)}&meta=true&prerender=false`);
        if (r1.ok) {
          const j1 = await r1.json();
          const u1 = j1?.data?.image?.url || j1?.data?.logo?.url;
          if (u1 && /^https?:\/\//i.test(u1) && !u1.includes('googleusercontent.com/J6_coFbogxhRI9iM864NL_liGXvsQp2AupsKei7z0cNNfDvGUmWUy20nuUhkREQyrpY4bEeIBuc')) {
            sessionStorage.setItem(cacheKey, u1);
            imgEl.src = u1;
            return;
          }
        }
      } catch (_) {}

      // Resolver 2: JsonLink metadata extractor
      try {
        const r2 = await fetch(`https://jsonlink.io/api/extract?url=${encodeURIComponent(rawUrl)}`);
        if (r2.ok) {
          const j2 = await r2.json();
          const u2 = Array.isArray(j2?.images) ? j2.images.find((x) => /^https?:\/\//i.test(x)) : '';
          if (u2) {
            sessionStorage.setItem(cacheKey, u2);
            imgEl.src = u2;
            return;
          }
        }
      } catch (_) {}

      // Resolver 3: AllOrigins HTML parser untuk mengambil <meta property="og:image"> langsung dari sumber
      try {
        const r3 = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(rawUrl)}`);
        if (r3.ok) {
          const j3 = await r3.json();
          const htmlText = j3?.contents || '';
          const m = htmlText.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i)
                 || htmlText.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i);
          if (m && m[1] && /^https?:\/\//i.test(m[1])) {
            sessionStorage.setItem(cacheKey, m[1]);
            imgEl.src = m[1];
            return;
          }
        }
      } catch (_) {}

      sessionStorage.setItem(cacheKey, 'NONE');
    },

    buildEditorialCoverDataUri() {
      // Latar belakang gradien kaca bersih tanpa teks ganda (judul & media dirender rapi oleh HTML overlay)
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320" viewBox="0 0 640 320">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#071e3d"/>
            <stop offset="52%" stop-color="#0f3d68"/>
            <stop offset="100%" stop-color="#19647e"/>
          </linearGradient>
        </defs>
        <rect width="640" height="320" fill="url(#g)"/>
        <circle cx="540" cy="70" r="150" fill="#38bdf8" fill-opacity="0.16"/>
        <circle cx="110" cy="270" r="120" fill="#34d399" fill-opacity="0.12"/>
      </svg>`;
      return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
    },

    enhanceTopikWithRealNewsPhotos() {
      const secTopik = document.getElementById('section-topik');
      if (!secTopik) return;

      const articles = this.getLoadedArticles();
      const topicCards = Array.from(secTopik.querySelectorAll('.grid > div')).filter((card) => {
        const txt = (card.textContent || '').trim();
        return txt.includes('liputan') && (txt.includes('Lihat Media') || card.querySelector('h3, h4, .font-bold'));
      });

      if (!topicCards.length) return;

      const usedArticleKeys = new Set();

      topicCards.forEach((card) => {
        card.classList.add('isu-card-enhanced', 'cursor-pointer', 'transition-all', 'duration-300');
        const headingEl = Array.from(card.querySelectorAll('h3, h4, .text-base, .text-lg, .font-extrabold, .font-bold'))
          .find((el) => !el.closest('.isu-photo-banner') && !(el.textContent || '').includes('Lihat Media'));
        const topicTitle = headingEl ? (headingEl.textContent || '').trim() : 'Isu Utama';

        const matched = this.findMatchingArticlesForTopic(topicTitle, articles, usedArticleKeys);
        const leadArt = matched[0] || {};
        const leadKey = leadArt.url || leadArt.link || leadArt.title || leadArt.judul;
        if (leadKey) usedArticleKeys.add(leadKey);

        let leadMedia = (leadArt.media || leadArt.source || leadArt.sumber || '').replace(/^(Positif|Netral|Negatif)\s*/i, '').trim();
        const rawTitle = leadArt.title || leadArt.judul || `Sorotan Pemberitaan: ${topicTitle}`;
        if ((!leadMedia || /^\d{2}\/\d{2}\/\d{4}$/.test(leadMedia)) && rawTitle.includes(' - ')) {
          leadMedia = rawTitle.split(' - ').pop().trim();
        }
        if (!leadMedia || /^\d{2}\/\d{2}\/\d{4}$/.test(leadMedia)) leadMedia = 'Portal Berita Lampung';
        const cleanTitle = rawTitle.includes(' - ') ? rawTitle.slice(0, rawTitle.lastIndexOf(' - ')).trim() : rawTitle;
        const fallbackCover = this.buildEditorialCoverDataUri();

        let banner = card.querySelector('.isu-photo-banner');
        if (!banner) {
          banner = document.createElement('div');
          banner.className = 'isu-photo-banner';
          card.insertBefore(banner, card.firstChild);
        }

        banner.innerHTML = `
          <img src="${fallbackCover}" alt="${cleanTitle.replace(/"/g, '')}" loading="lazy"
               onerror="this.onerror=null;this.src='${fallbackCover}'">
          <div class="isu-photo-overlay">
            <div class="flex items-center justify-between gap-2">
              <span class="px-2 py-0.5 rounded-md bg-slate-950/75 backdrop-blur-md border border-white/15 text-[10px] font-bold text-sky-300 truncate max-w-[72%]">
                ${leadMedia}
              </span>
              <span class="px-2 py-0.5 rounded-md bg-bps-blue/85 text-[9.5px] font-bold text-white shrink-0">
                Headline Asli
              </span>
            </div>
            <p class="text-[11px] font-semibold text-white leading-snug line-clamp-2 drop-shadow">
              ${cleanTitle}
            </p>
          </div>
        `;

        const imgEl = banner.querySelector('img');
        this.resolveArticleHeroImage(leadArt, imgEl);

        card.onclick = () => {
          this.renderTopicHeadlineGallery(secTopik, topicTitle, matched);
        };
      });

      const firstHeading = Array.from(topicCards[0].querySelectorAll('h3, h4, .text-base, .text-lg, .font-extrabold, .font-bold'))
        .find((el) => !el.closest('.isu-photo-banner') && !(el.textContent || '').includes('Lihat Media'));
      const firstTitle = firstHeading ? firstHeading.textContent.trim() : 'Isu Utama';
      this.renderTopicHeadlineGallery(secTopik, firstTitle, this.findMatchingArticlesForTopic(firstTitle, articles, new Set()));
    },

    renderTopicHeadlineGallery(secTopik, topicTitle, matched);
        };
      });

      const firstHeading = Array.from(topicCards[0].querySelectorAll('h3, h4, .text-base, .text-lg, .font-extrabold, .font-bold'))
        .find((el) => !el.closest('.isu-photo-banner') && !(el.textContent || '').includes('Lihat Media'));
      const firstTitle = firstHeading ? firstHeading.textContent.trim() : 'Isu Utama';
      this.renderTopicHeadlineGallery(secTopik, firstTitle, this.findMatchingArticlesForTopic(firstTitle, articles, new Set()));
    },

    renderTopicHeadlineGallery(secTopik, topicTitle, matchedArticles) {
      let drawer = document.getElementById('isuLiveHeadlineDrawer');
      if (!drawer) {
        drawer = document.createElement('div');
        drawer.id = 'isuLiveHeadlineDrawer';
        drawer.className = 'glass-card p-4 rounded-2xl mt-4 border border-sky-400/25';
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
            const title = art.title || art.judul || 'Berita Terkait';
            const media = (art.media || art.source || art.sumber || 'Portal Berita').replace(/^(Positif|Netral|Negatif)\s*/i, '');
            const date = art.date || art.tanggal || '';
            const url = art.url || art.link || '#';
            const thumb = this.buildEditorialCoverDataUri(media, title);
            return `
              <a href="${url}" target="_blank" rel="noopener noreferrer" class="isu-news-thumb-card group">
                <img src="${thumb}" alt="" class="isu-drawer-thumb w-20 h-16 rounded-lg object-cover shrink-0 border border-white/10"
                     onerror="this.onerror=null;this.src='${thumb}'">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-1 text-[10px] font-bold text-sky-400 mb-0.5">
                    <span class="truncate">${media}</span>
                    <span class="text-slate-400 font-mono shrink-0">${date}</span>
                  </div>
                  <p class="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-bps-blue line-clamp-2 leading-snug">
                    ${title}
                  </p>
                </div>
              </a>
            `;
          }).join('')
        : `<p class="text-xs text-slate-400">Belum ada cuplikan artikel untuk topik ini.</p>`;

      drawer.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">Galeri Headline Berita Asli</span>
            <h4 class="text-sm font-extrabold text-slate-800 dark:text-white">Liputan Visual Topik: ${topicTitle}</h4>
          </div>
          <span class="text-[11px] text-slate-400">Klik berita untuk membuka sumber asli</span>
        </div>
        <div class="isu-headline-preview">${cardsHtml}</div>
      `;

      drawer.querySelectorAll('img.isu-drawer-thumb').forEach((img, idx) => {
        if (items[idx]) this.resolveArticleHeroImage(items[idx], img);
      });
    },

    enhanceReputasiBento() {
      const secRep = document.getElementById('section-reputasi');
      if (!secRep || document.getElementById('repModernBento')) return;

      const rawText = secRep.textContent || '';
      const scoreMatch = rawText.match(/(\d+(?:[.,]\d+)?)\s*\/\s*10/);
      const scoreVal = scoreMatch ? parseFloat(scoreMatch[1].replace(',', '.')) : 9.2;
      const pctMatches = Array.from(rawText.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)).map((m) => parseFloat(m[1].replace(',', '.')));
      const posPct = pctMatches[0] ?? 81.3;
      const neuPct = pctMatches[1] ?? 12.5;
      const negPct = pctMatches[2] ?? 6.3;
      const momMatch = rawText.match(/([+-]\d+(?:[.,]\d+)?\s*poin)/i);
      const momText = momMatch ? momMatch[1] : '+0.5 poin vs bulan lalu';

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
        'Klik kartu isu di bawah untuk menampilkan galeri foto headline berita aslinya',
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
          this.enhanceTopikWithRealNewsPhotos();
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
          this._topikTimer = setTimeout(() => this.enhanceTopikWithRealNewsPhotos(), 250);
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
          if (tabName === 'topik') self.enhanceTopikWithRealNewsPhotos();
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
            this.enhanceTopikWithRealNewsPhotos();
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