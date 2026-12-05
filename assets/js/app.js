/* =========================================================
   UP-DREAM MAGAZINE — 메인 앱 & 해시 라우터
   ========================================================= */
window.UpDreamApp = (function () {
  const THEME_KEY = 'updream_theme_v1';
  const FONT_KEY = 'updream_article_font_v1';

  const state = {
    meta: null,
    columns: [],
    comics: [],
    worship: [],
    articleFontSize: 17,
    columnFilter: 'all'
  };

  const mainEl = document.getElementById('main-content');
  const progressWrap = document.getElementById('reading-progress');
  const progressBar = document.getElementById('reading-progress-bar');
  const footerTextEl = document.getElementById('footer-text');
  const toastEl = document.getElementById('toast');
  const lightboxEl = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCaption = document.getElementById('lightbox-caption');

  let toastTimer = null;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  // 데이터 로드 (서버/GitHub Pages/Netlify에서는 항상 data/*.json을 우선 로드)
  async function loadJson(path, fallbackKey) {
    try {
      const res = await fetch(path, { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (err) {
      if (window.__FALLBACK_DATA__ && window.__FALLBACK_DATA__[fallbackKey]) {
        return window.__FALLBACK_DATA__[fallbackKey];
      }
      throw err;
    }
  }

  async function initData() {
    const params = new URLSearchParams(window.location.search);
    const isPreview = params.get('preview') === '1';
    if (isPreview) {
      try {
        const rawDraft = localStorage.getItem('updream_editor_draft_v1');
        if (rawDraft) {
          const draft = JSON.parse(rawDraft);
          if (draft && draft.meta && draft.columns && draft.comics && draft.worship) {
            state.meta = draft.meta;
            state.columns = draft.columns;
            state.comics = draft.comics;
            state.worship = draft.worship;
            const banner = document.getElementById('preview-banner');
            if (banner) banner.hidden = false;
            const exitBtn = document.getElementById('exit-preview-btn');
            if (exitBtn) {
              exitBtn.addEventListener('click', () => {
                window.location.href = 'index.html' + (window.location.hash || '#/');
              });
            }
            if (state.meta.footerText && footerTextEl) {
              footerTextEl.textContent = state.meta.footerText;
            }
            return;
          }
        }
      } catch (_) {}
    }

    const [meta, columns, comics, worship] = await Promise.all([
      loadJson('data/meta.json', 'meta'),
      loadJson('data/columns.json', 'columns'),
      loadJson('data/comics.json', 'comics'),
      loadJson('data/worship.json', 'worship')
    ]);
    state.meta = meta;
    state.columns = columns;
    state.comics = comics;
    state.worship = worship;
    if (meta && meta.footerText && footerTextEl) {
      footerTextEl.textContent = meta.footerText;
    }
  }

  // 은은한 겨울 눈송이 배경 효과 (접근성·배터리 고려)
  function initSnowfall() {
    const canvas = document.getElementById('snow-canvas');
    const toggleBtn = document.getElementById('snow-toggle');
    if (!canvas) return;
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let enabled = !prefersReduced && localStorage.getItem('updream_snow_v1') !== 'off';
    let rafId = null;
    const ctx = canvas.getContext('2d');
    let flakes = [];

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const count = Math.min(48, Math.max(20, Math.floor(window.innerWidth / 28)));
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: 1.4 + Math.random() * 2.8,
        vy: 0.35 + Math.random() * 0.65,
        vx: (Math.random() - 0.5) * 0.35,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.35 + Math.random() * 0.45
      }));
    }

    function draw() {
      if (!enabled || document.hidden) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      ctx.fillStyle = isDark ? 'rgba(241, 236, 230, 0.72)' : 'rgba(176, 202, 224, 0.65)';
      flakes.forEach((f) => {
        f.phase += 0.012;
        f.y += f.vy;
        f.x += f.vx + Math.sin(f.phase) * 0.28;
        if (f.y > canvas.height + 6) {
          f.y = -6;
          f.x = Math.random() * canvas.width;
        }
        if (f.x > canvas.width + 6) f.x = -6;
        if (f.x < -6) f.x = canvas.width + 6;
        ctx.globalAlpha = f.opacity;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(draw);
    }

    function sync() {
      canvas.classList.toggle('is-off', !enabled);
      if (toggleBtn) toggleBtn.setAttribute('aria-pressed', String(enabled));
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (enabled) {
        resize();
        draw();
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        enabled = !enabled;
        try { localStorage.setItem('updream_snow_v1', enabled ? 'on' : 'off'); } catch (_) {}
        sync();
        showToast(enabled ? '겨울 눈송이 배경을 켰어요.' : '겨울 눈송이 배경을 껐어요.');
      });
    }

    window.addEventListener('resize', () => { if (enabled) resize(); });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && enabled && !rafId) draw();
      else if (document.hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    });
    sync();
  }

  // 테마 & 글자 크기 초기화
  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.setAttribute('data-theme', saved);
    }
    const toggleBtn = document.getElementById('theme-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme') || 'light';
        const next = cur === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
        showToast(next === 'dark' ? '다크 모드로 전환했어요.' : '라이트 모드로 전환했어요.');
      });
    }

    const savedFont = Number(localStorage.getItem(FONT_KEY) || 17);
    state.articleFontSize = Math.max(15, Math.min(23, savedFont));
    document.documentElement.style.setProperty('--article-font-size', state.articleFontSize + 'px');
  }

  // 모바일 드로어
  function initDrawer() {
    const menuBtn = document.getElementById('menu-toggle');
    const drawer = document.getElementById('mobile-drawer');
    const backdrop = document.getElementById('drawer-backdrop');
    const closeBtn = document.getElementById('drawer-close');

    function openDrawer() {
      drawer.hidden = false;
      backdrop.hidden = false;
      menuBtn.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
      closeBtn.focus();
    }
    function closeDrawer() {
      drawer.hidden = true;
      backdrop.hidden = true;
      menuBtn.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
    }

    menuBtn.addEventListener('click', openDrawer);
    closeBtn.addEventListener('click', closeDrawer);
    backdrop.addEventListener('click', closeDrawer);
    drawer.addEventListener('click', (e) => {
      if (e.target.closest('a')) closeDrawer();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !drawer.hidden) closeDrawer();
    });
  }

  // 라이트박스 (명화·대표사진 확대)
  function initLightbox() {
    function closeLightbox() {
      lightboxEl.hidden = true;
      lightboxImg.src = '';
      document.body.style.overflow = '';
    }
    lightboxEl.addEventListener('click', (e) => {
      if (e.target.hasAttribute('data-close-lightbox')) closeLightbox();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !lightboxEl.hidden) closeLightbox();
    });
  }

  function openLightbox(src, alt, captionHtml) {
    lightboxImg.src = src;
    lightboxImg.alt = alt || '';
    lightboxCaption.innerHTML = captionHtml || '';
    lightboxEl.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  // 공유 (링크 복사 + 카카오톡/시스템 공유)
  async function copyCurrentLink(title) {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      showToast('링크를 복사했어요! 카카오톡 등에 붙여넣어 공유해 보세요.');
    } catch (_) {
      const tmp = document.createElement('textarea');
      tmp.value = url;
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand('copy');
      tmp.remove();
      showToast('링크를 복사했어요!');
    }
  }

  async function shareKakaoOrNative(title, desc) {
    const url = window.location.href;
    // Kakao JS SDK가 연동된 경우 자동 활용 (선택 사항)
    if (window.Kakao && window.Kakao.isInitialized && window.Kakao.isInitialized() && window.Kakao.Share) {
      window.Kakao.Share.sendDefault({
        objectType: 'feed',
        content: {
          title: title || 'UP-DREAM MAGAZINE',
          description: desc || '대영드림아카데미 성품매거진',
          imageUrl: new URL('assets/img/common/og-cover.png', window.location.href).href,
          link: { mobileWebUrl: url, webUrl: url }
        }
      });
      return;
    }
    // 모바일 네이티브 공유 시트 (카카오톡 바로 선택 가능)
    if (navigator.share) {
      try {
        await navigator.share({
          title: title || 'UP-DREAM MAGAZINE',
          text: desc || '대영드림아카데미 성품매거진',
          url
        });
        return;
      } catch (_) {}
    }
    copyCurrentLink(title);
  }

  // 스크롤 읽기 진행 바
  function initScrollProgress() {
    window.addEventListener('scroll', () => {
      if (!progressWrap.classList.contains('is-active')) return;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)) : 0;
      progressBar.style.width = pct + '%';
    }, { passive: true });
  }

  function setProgressEnabled(enabled) {
    progressWrap.classList.toggle('is-active', enabled);
    if (!enabled) progressBar.style.width = '0%';
  }

  // 상단/하단/드로어 네비게이션 활성화 동기화
  function setActiveNav(navKey) {
    document.querySelectorAll('[data-nav]').forEach((el) => {
      const match = el.dataset.nav === navKey;
      el.classList.toggle('is-active', match);
      if (match) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
  }

  // 원본 순서(01 → 07) 이전/다음 글 네비게이션 HTML
  function buildSeqNav(seqId) {
    const seq = (state.meta && state.meta.sequence) || [];
    const idx = seq.findIndex((item) => item.id === seqId);
    if (idx === -1) return '';
    const prev = idx > 0 ? seq[idx - 1] : null;
    const next = idx < seq.length - 1 ? seq[idx + 1] : null;
    return `
      <nav class="seq-nav" aria-label="이전 글 / 다음 글 이동">
        ${prev
          ? `<a href="${escapeHtml(prev.route)}" class="seq-nav__card">
               <span class="seq-nav__dir">← 이전 글 · ${escapeHtml(prev.cornerNumber)} ${escapeHtml(prev.cornerName)}</span>
               <span class="seq-nav__title">${escapeHtml(prev.title)}</span>
             </a>`
          : '<div></div>'}
        ${next
          ? `<a href="${escapeHtml(next.route)}" class="seq-nav__card seq-nav__card--next">
               <span class="seq-nav__dir">다음 글 · ${escapeHtml(next.cornerNumber)} ${escapeHtml(next.cornerName)} →</span>
               <span class="seq-nav__title">${escapeHtml(next.title)}</span>
             </a>`
          : '<div></div>'}
      </nav>
    `;
  }

  // =========================================================
  // Views
  // =========================================================

  // 1. 홈 (표지 + 이번 달 감사 한 줄 + 01~07 전체 목차 카드)
  function renderHome() {
    setActiveNav('home');
    setProgressEnabled(false);
    document.title = 'UP-DREAM MAGAZINE | 대영드림아카데미 성품매거진';

    const m = state.meta;
    const tocCards = m.sequence.map((item) => `
      <a href="${escapeHtml(item.route)}" class="toc-card">
        <div>
          <div class="toc-card__top">
            <span class="toc-card__corner">${escapeHtml(item.cornerNumber)} ${escapeHtml(item.cornerName)}</span>
            <span class="toc-card__pages">${escapeHtml(item.pages)}</span>
          </div>
          <div class="toc-card__body">
            <div class="toc-card__text">
              <h3 class="toc-card__title">${escapeHtml(item.title)}</h3>
              <p class="toc-card__summary">${escapeHtml(item.summary)}</p>
            </div>
            ${item.thumb ? `<img class="toc-card__thumb" src="${escapeHtml(item.thumb)}" alt="" loading="lazy" decoding="async">` : ''}
          </div>
        </div>
        <div class="toc-card__foot">
          <span class="toc-card__author">${escapeHtml(item.author)}</span>
          <span class="toc-card__go">읽어보기 →</span>
        </div>
      </a>
    `).join('');

    mainEl.innerHTML = `
      <div class="container">
        <section class="cover-hero" aria-label="매거진 표지">
          <div class="cover-hero__deco" aria-hidden="true">
            <img src="assets/img/common/header-winter.svg" alt="">
          </div>
          <div class="cover-hero__content">
            <span class="cover-hero__academy">${escapeHtml(m.academyName)}</span>
            <h1 class="cover-hero__title">${escapeHtml(m.magazineTitle)}</h1>
            <p class="cover-hero__issue">${escapeHtml(m.issueLabel)} · 성품매거진</p>

            <div class="gratitude-banner">
              <span class="gratitude-banner__label">❄️ ${escapeHtml(m.monthlyQuote.label)}</span>
              <p class="gratitude-banner__text">“${escapeHtml(m.monthlyQuote.text)}”</p>
              <p class="gratitude-banner__source">${escapeHtml(m.monthlyQuote.source)}</p>
            </div>
          </div>
        </section>

        <section aria-labelledby="toc-heading">
          <div class="section-heading">
            <h2 id="toc-heading">이번 호 목차 (01–07)</h2>
            <p>카드를 눌러 원하는 코너로 바로 이동하세요</p>
          </div>
          <div class="toc-grid">
            ${tocCards}
          </div>
        </section>
      </div>
    `;
  }

  // 2. 성품인물칼럼 목록 (02 — 다음 호 추가 확장 구조)
  function renderPersonList() {
    setActiveNav('person');
    setProgressEnabled(false);
    document.title = '02 성품인물칼럼 | UP-DREAM MAGAZINE';

    const list = state.columns.filter((c) => c.section === 'person');
    const cards = list.map((col) => `
      <a href="${escapeHtml(col.route)}" class="toc-card">
        <div>
          <div class="toc-card__top">
            <span class="toc-card__corner">${escapeHtml(col.cornerNumber)} ${escapeHtml(col.cornerName)}</span>
            <span class="toc-card__pages">${escapeHtml(col.pages)}</span>
          </div>
          <div class="toc-card__body">
            <div class="toc-card__text">
              <h2 class="toc-card__title">${escapeHtml(col.title)}${col.subtitle ? ' — ' + escapeHtml(col.subtitle) : ''}</h2>
              <p class="toc-card__summary">하루에 3,000번 감사를 고백하고 이웃에게 감사거리를 선물한 다케다 와헤이 회장의 삶</p>
            </div>
            ${col.leadImage ? `<img class="toc-card__thumb" src="${escapeHtml(col.leadImage.src)}" alt="" loading="lazy" decoding="async">` : ''}
          </div>
        </div>
        <div class="toc-card__foot">
          <span class="toc-card__author">${escapeHtml(col.author)}</span>
          <span class="toc-card__go">칼럼 읽기 →</span>
        </div>
      </a>
    `).join('');

    mainEl.innerHTML = `
      <div class="container">
        <section class="page-banner">
          <span class="corner-badge">02 성품인물칼럼</span>
          <h1>성품인물칼럼</h1>
          <p>아름다운 성품으로 삶을 변화시킨 인물들의 이야기를 만납니다.</p>
        </section>
        <div class="toc-grid">${cards}</div>
        <div class="archive-note">
          📌 다음 호가 발행되면 <code>data/columns.json</code>에 새 인물 항목만 추가해 아카이브를 확장할 수 있습니다.
        </div>
        ${buildSeqNav('02-person')}
      </div>
    `;
  }

  // 3. 성품칼럼 목록 (03 부모교육칼럼 / 04 명화이야기 / 05 책소개)
  function renderColumnsList() {
    setActiveNav('columns');
    setProgressEnabled(false);
    document.title = '성품칼럼 (03–05) | UP-DREAM MAGAZINE';

    const colItems = state.columns.filter((c) => c.section === 'columns');
    const filters = [
      { key: 'all', label: '전체 (03–05)' },
      { key: '03-parenting', label: '03 부모교육칼럼' },
      { key: '04-art', label: '04 명화이야기' },
      { key: '05-book', label: '05 책소개' }
    ];

    const filtered = state.columnFilter === 'all'
      ? colItems
      : colItems.filter((c) => c.id === state.columnFilter);

    const summaryById = {};
    state.meta.sequence.forEach((s) => { summaryById[s.id] = s; });

    const cards = filtered.map((col) => {
      const seqItem = summaryById[col.id] || {};
      return `
        <a href="${escapeHtml(col.route)}" class="toc-card">
          <div>
            <div class="toc-card__top">
              <span class="toc-card__corner">${escapeHtml(col.cornerNumber)} ${escapeHtml(col.cornerName)}</span>
              <span class="toc-card__pages">${escapeHtml(col.pages)}</span>
            </div>
            <div class="toc-card__body">
              <div class="toc-card__text">
                <h2 class="toc-card__title">${escapeHtml(col.title)}</h2>
                <p class="toc-card__summary">${escapeHtml(seqItem.summary || '')}</p>
              </div>
              ${seqItem.thumb ? `<img class="toc-card__thumb" src="${escapeHtml(seqItem.thumb)}" alt="" loading="lazy" decoding="async">` : ''}
            </div>
          </div>
          <div class="toc-card__foot">
            <span class="toc-card__author">${escapeHtml(col.author)}</span>
            <span class="toc-card__go">칼럼 읽기 →</span>
          </div>
        </a>
      `;
    }).join('');

    mainEl.innerHTML = `
      <div class="container">
        <section class="page-banner">
          <span class="corner-badge">03–05 성품칼럼</span>
          <h1>성품칼럼</h1>
          <p>부모교육칼럼, 명화이야기, 책소개 코너를 한곳에서 편하게 읽어보세요.</p>
        </section>

        <div class="filter-chips" role="tablist" aria-label="성품칼럼 코너 선택">
          ${filters.map((f) => `
            <button type="button" class="chip ${state.columnFilter === f.key ? 'is-active' : ''}" data-filter="${f.key}" role="tab" aria-selected="${state.columnFilter === f.key}">
              ${escapeHtml(f.label)}
            </button>
          `).join('')}
        </div>

        <div class="toc-grid">${cards}</div>
      </div>
    `;

    mainEl.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.columnFilter = btn.dataset.filter;
        renderColumnsList();
      });
    });
  }

  // 4. 칼럼 상세 (01~05 공통)
  function renderColumnBlock(block) {
    if (block.type === 'p') {
      if (block.html) return `<p>${block.html}</p>`;
      return `<p>${escapeHtml(block.text)}</p>`;
    }
    if (block.type === 'quote') {
      const tone = block.tone === 'coral' ? 'callout-quote--coral' : 'callout-quote--blue';
      if (block.lines) {
        return `<blockquote class="callout-quote ${tone}">${block.lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}</blockquote>`;
      }
      return `<blockquote class="callout-quote ${tone}"><p>${escapeHtml(block.text)}</p></blockquote>`;
    }
    if (block.type === 'highlight-lines') {
      return `<div class="highlight-lines">${block.lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}</div>`;
    }
    if (block.type === 'bold-list') {
      return `<ul class="bold-list">${block.items.map((it) => `<li>${escapeHtml(it)}</li>`).join('')}</ul>`;
    }
    if (block.type === 'scripture') {
      const body = block.verses
        ? block.verses.map((v) => `<p class="scripture-box__verse"><span class="scripture-box__num">${escapeHtml(v.num)}</span>${escapeHtml(v.text)}</p>`).join('')
        : `<p class="scripture-box__text">${escapeHtml(block.text)}</p>`;
      return `
        <div class="scripture-box">
          ${body}
          ${block.ref ? `<p class="scripture-box__ref">— ${escapeHtml(block.ref)}</p>` : ''}
        </div>
      `;
    }
    if (block.type === 'artwork') {
      return `
        <figure class="artwork-card">
          <button type="button" class="artwork-card__btn"
                  data-zoom-src="${escapeHtml(block.src)}"
                  data-zoom-alt="${escapeHtml(block.alt)}"
                  data-zoom-cap="${escapeHtml(block.titleKo + (block.titleEn ? ' · ' + block.titleEn : ''))}">
            <img src="${escapeHtml(block.src)}" alt="${escapeHtml(block.alt)}" loading="lazy" decoding="async">
            <span class="artwork-card__zoom-hint">🔍 탭하여 확대</span>
          </button>
          <figcaption>
            <span class="artwork-card__ko">${escapeHtml(block.titleKo)}</span>
            ${block.titleEn ? `<span class="artwork-card__en">${escapeHtml(block.titleEn)}</span>` : ''}
          </figcaption>
        </figure>
      `;
    }
    if (block.type === 'divider') {
      return `<hr class="article-divider">`;
    }
    if (block.type === 'references') {
      return `
        <aside class="references-box" aria-label="${escapeHtml(block.title)}">
          <h3>[${escapeHtml(block.title)}]</h3>
          <ul>${block.items.map((it) => `<li>${escapeHtml(it)}</li>`).join('')}</ul>
        </aside>
      `;
    }
    return '';
  }

  function renderColumnDetail(col) {
    const navKey = col.section === 'prologue' ? 'prologue' : col.section === 'person' ? 'person' : 'columns';
    setActiveNav(navKey);
    setProgressEnabled(true);
    document.title = `${col.title} | UP-DREAM MAGAZINE`;

    const leadHtml = col.leadImage ? `
      <figure class="lead-figure ${col.leadImage.variant ? 'lead-figure--' + col.leadImage.variant : ''}">
        <img src="${escapeHtml(col.leadImage.src)}"
             alt="${escapeHtml(col.leadImage.alt)}"
             data-zoom-src="${escapeHtml(col.leadImage.src)}"
             data-zoom-alt="${escapeHtml(col.leadImage.alt)}"
             data-zoom-cap="${escapeHtml(col.leadImage.caption || '')}"
             decoding="async">
        ${col.leadImage.caption ? `<figcaption>${escapeHtml(col.leadImage.caption)}</figcaption>` : ''}
      </figure>
    ` : '';

    const backLink = col.section === 'columns'
      ? '<a href="#/columns" class="btn btn--outline btn--sm">← 성품칼럼 목록</a>'
      : col.section === 'person'
      ? '<a href="#/person" class="btn btn--outline btn--sm">← 성품인물 목록</a>'
      : '';

    mainEl.innerHTML = `
      <div class="container">
        ${backLink ? `<div style="margin-bottom:12px;">${backLink}</div>` : ''}
        <article class="article-shell">
          <div class="article-toolbar">
            <div class="toolbar-group" aria-label="글자 크기 조절">
              <button type="button" id="a-font-dec" class="tool-btn" aria-label="글자 작게">가-</button>
              <span id="a-font-val" class="font-indicator">${state.articleFontSize}px</span>
              <button type="button" id="a-font-inc" class="tool-btn" aria-label="글자 크게">가+</button>
            </div>
            <div class="toolbar-group">
              <button type="button" id="a-copy" class="tool-btn" title="링크 복사">🔗 링크 복사</button>
              <button type="button" id="a-kakao" class="tool-btn" title="카카오톡·메신저 공유">💬 공유</button>
              <button type="button" id="a-print" class="tool-btn" title="인쇄 / PDF 저장">🖨️ 인쇄</button>
            </div>
          </div>

          <header class="article-header">
            <div class="article-header__meta">
              <span class="corner-badge">${escapeHtml(col.cornerNumber)} ${escapeHtml(col.cornerName)}</span>
              <span class="article-header__pages">${escapeHtml(col.pages)}</span>
            </div>
            <h1 class="article-header__title">${escapeHtml(col.title)}</h1>
            ${col.subtitle ? `<p class="article-header__subtitle">${escapeHtml(col.subtitle)}</p>` : ''}
            <p class="article-header__author">${escapeHtml(col.author)}</p>
          </header>

          ${leadHtml}

          <div class="article-body">
            ${col.blocks.map(renderColumnBlock).join('')}
          </div>
        </article>

        ${buildSeqNav(col.id)}
      </div>
    `;

    const fontVal = mainEl.querySelector('#a-font-val');
    function setFont(sz) {
      state.articleFontSize = Math.max(15, Math.min(23, sz));
      document.documentElement.style.setProperty('--article-font-size', state.articleFontSize + 'px');
      fontVal.textContent = state.articleFontSize + 'px';
      try { localStorage.setItem(FONT_KEY, String(state.articleFontSize)); } catch (_) {}
    }

    mainEl.querySelector('#a-font-dec').addEventListener('click', () => setFont(state.articleFontSize - 1));
    mainEl.querySelector('#a-font-inc').addEventListener('click', () => setFont(state.articleFontSize + 1));
    mainEl.querySelector('#a-copy').addEventListener('click', () => copyCurrentLink(col.title));
    mainEl.querySelector('#a-kakao').addEventListener('click', () => shareKakaoOrNative(`${col.cornerNumber} ${col.cornerName} · ${col.title}`, `${col.author} — UP-DREAM MAGAZINE`));
    mainEl.querySelector('#a-print').addEventListener('click', () => window.print());

    mainEl.querySelectorAll('[data-zoom-src]').forEach((el) => {
      el.addEventListener('click', () => {
        openLightbox(el.dataset.zoomSrc, el.dataset.zoomAlt, escapeHtml(el.dataset.zoomCap));
      });
    });
  }

  // =========================================================
  // Router
  // =========================================================
  function route() {
    window.UpDreamViewer.cleanup();
    window.UpDreamWorship.cleanup();

    const rawHash = (window.location.hash || '#/').replace(/^#/, '');
    const parts = rawHash.split('/').filter(Boolean).map(decodeURIComponent);

    window.scrollTo({ top: 0, behavior: 'instant' });

    if (parts.length === 0) {
      renderHome();
      return;
    }

    const [section, slug] = parts;

    if (section === 'prologue') {
      const col = state.columns.find((c) => c.id === '01-prologue');
      if (col) renderColumnDetail(col);
      else renderHome();
      return;
    }

    if (section === 'person') {
      if (slug) {
        const col = state.columns.find((c) => c.section === 'person' && (c.slug === slug || c.id === slug));
        if (col) { renderColumnDetail(col); return; }
      }
      renderPersonList();
      return;
    }

    if (section === 'columns') {
      if (slug) {
        const col = state.columns.find((c) => c.section === 'columns' && (c.slug === slug || c.id === slug));
        if (col) { renderColumnDetail(col); return; }
      }
      renderColumnsList();
      return;
    }

    if (section === 'comics') {
      setActiveNav('comics');
      setProgressEnabled(false);
      if (slug) {
        const work = state.comics.find((w) => w.id === slug);
        if (work) {
          document.title = `${work.title} | UP-DREAM MAGAZINE`;
          window.UpDreamViewer.renderViewer(mainEl, work, buildSeqNav('06-comics'), showToast);
          return;
        }
      }
      document.title = '06 성품만화·동화 | UP-DREAM MAGAZINE';
      window.UpDreamViewer.renderList(mainEl, state.comics, buildSeqNav('06-comics'));
      return;
    }

    if (section === 'worship') {
      setActiveNav('worship');
      setProgressEnabled(true);
      document.title = '07 가정예배지 | UP-DREAM MAGAZINE';
      window.UpDreamWorship.render(mainEl, state.worship, slug, buildSeqNav('07-worship'), showToast);
      return;
    }

    renderHome();
  }

  async function boot() {
    initTheme();
    initSnowfall();
    initDrawer();
    initLightbox();
    initScrollProgress();
    try {
      await initData();
      window.addEventListener('hashchange', route);
      route();
    } catch (err) {
      mainEl.innerHTML = `
        <div class="container">
          <div class="page-banner">
            <h1>콘텐츠를 불러오지 못했습니다</h1>
            <p>잠시 후 새로고침하시거나, 배포 서버(GitHub Pages·Netlify) 환경에서 열어주세요.</p>
          </div>
        </div>
      `;
    }
  }

  document.addEventListener('DOMContentLoaded', boot);

  return { copyCurrentLink, showToast };
})();
