/* =========================================================
   성품만화·동화 뷰어 (06)
   - 한 장 보기 / 두 장 펼침(패드·PC) 전환
   - 모바일 스와이프, 더블탭 확대, 두 손가락 핀치 줌, 팬 이동
   - 인접 페이지 프리로드, 썸네일 스트립, 전체화면(iOS 폴백)
   - "글로 보기" 대사 접기/펼치기 + 동화 끝 대화 질문 슬롯
   ========================================================= */
window.UpDreamViewer = (function () {
  let cleanupFns = [];

  function cleanup() {
    cleanupFns.forEach((fn) => {
      try { fn(); } catch (_) {}
    });
    cleanupFns = [];
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderList(container, comics, seqNavHtml) {
    cleanup();
    const cardsHtml = comics.map((work) => `
      <article class="work-card">
        <a href="#/comics/${encodeURIComponent(work.id)}" class="work-card__cover" aria-label="${escapeHtml(work.title)} 보기">
          <img src="${escapeHtml(work.cover)}" alt="${escapeHtml(work.title)} 표지" loading="lazy" decoding="async">
          <span class="work-card__type">${escapeHtml(work.type)}</span>
          <span class="work-card__pages">총 ${work.pageCount}쪽</span>
        </a>
        <div class="work-card__body">
          <h2 class="work-card__title">${escapeHtml(work.title)}</h2>
          <p class="work-card__credits">글. ${escapeHtml(work.writer)} · 그림. ${escapeHtml(work.illustrator)}</p>
          <p class="work-card__desc">${escapeHtml(work.description)}</p>
          <div class="work-card__cta">
            <a href="#/comics/${encodeURIComponent(work.id)}" class="btn btn--primary" style="width:100%;">한 장씩 넘겨보기 →</a>
          </div>
        </div>
      </article>
    `).join('');

    container.innerHTML = `
      <div class="container">
        <section class="page-banner">
          <span class="corner-badge">06 성품만화·동화</span>
          <h1>성품만화 · 동화 뷰어</h1>
          <p>스마트폰에서는 한 장씩 스와이프와 확대로, 패드·PC에서는 두 장 펼침(책 모드)으로 편하게 감상해 보세요.</p>
        </section>
        <section class="works-grid" aria-label="성품만화 및 동화 작품 목록">
          ${cardsHtml}
        </section>
        ${seqNavHtml}
      </div>
    `;
  }

  function renderViewer(container, work, seqNavHtml, showToast) {
    cleanup();
    const pages = work.pages || [];
    const total = pages.length;
    let currentIdx = 0; // 0-based
    let spreadMode = window.innerWidth >= 960 && total > 4;
    let isFullscreen = false;

    // Zoom / Pan state
    let scale = 1;
    let panX = 0;
    let panY = 0;
    const preloadCache = new Set();

    function canSpread() {
      return window.innerWidth >= 900;
    }

    function effectiveSpread() {
      return spreadMode && canSpread();
    }

    function stepSize() {
      return effectiveSpread() ? 2 : 1;
    }

    function normalizeIdx(idx) {
      let clamped = Math.max(0, Math.min(total - 1, idx));
      if (effectiveSpread() && clamped % 2 === 1) {
        clamped = Math.max(0, clamped - 1);
      }
      return clamped;
    }

    function preloadIndices(center) {
      const candidates = [center - 1, center + 1, center + 2, center + 3];
      candidates.forEach((i) => {
        if (i >= 0 && i < total && !preloadCache.has(pages[i].src)) {
          preloadCache.add(pages[i].src);
          const img = new Image();
          img.src = pages[i].src;
        }
      });
    }

    const discussionHtml = work.discussionSlot && work.discussionSlot.enabled
      ? `
        <section class="discussion-slot" aria-label="${escapeHtml(work.discussionSlot.title)}">
          <span class="discussion-slot__badge">동화 읽은 뒤 대화 시간</span>
          <h2>${escapeHtml(work.discussionSlot.title)}</h2>
          ${
            work.discussionSlot.questions && work.discussionSlot.questions.length > 0
              ? `<ol>${work.discussionSlot.questions.map((q) => `<li>${escapeHtml(q)}</li>`).join('')}</ol>`
              : `<p class="discussion-slot__placeholder">${escapeHtml(work.discussionSlot.placeholder)}</p>`
          }
        </section>
      `
      : '';

    const thumbsHtml = pages.map((p, idx) => `
      <button type="button" class="thumb-item" data-thumb-idx="${idx}" aria-label="${p.page}쪽으로 이동">
        <img src="${escapeHtml(p.thumb)}" alt="" loading="lazy" decoding="async">
        <span>${p.page}</span>
      </button>
    `).join('');

    container.innerHTML = `
      <div class="container">
        <div style="margin-bottom:12px;">
          <a href="#/comics" class="btn btn--outline btn--sm">← 작품 목록으로</a>
        </div>

        <section id="viewer-shell" class="viewer-shell" aria-label="${escapeHtml(work.title)} 뷰어">
          <div class="viewer-top">
            <div class="viewer-top__title">
              <h1>${escapeHtml(work.title)}</h1>
              <p class="viewer-top__meta">${escapeHtml(work.type)} · 글. ${escapeHtml(work.writer)} · 그림. ${escapeHtml(work.illustrator)} · 총 ${total}쪽</p>
            </div>
            <div class="viewer-controls">
              <button type="button" id="btn-spread" class="tool-btn" aria-pressed="${effectiveSpread()}" title="한 장 보기 / 두 장 펼침 전환">
                📖 <span>${effectiveSpread() ? '한 장 보기' : '두 장 펼침'}</span>
              </button>
              <button type="button" id="btn-zoom-in" class="tool-btn" aria-label="확대" title="화면 확대">🔍+</button>
              <button type="button" id="btn-zoom-reset" class="tool-btn" aria-label="원래 크기" hidden>100%</button>
              <button type="button" id="btn-fullscreen" class="tool-btn" aria-pressed="false" title="전체화면">⛶ 전체화면</button>
            </div>
          </div>

          <div id="viewer-stage" class="viewer-stage">
            <button type="button" id="zone-prev" class="viewer-nav-zone viewer-nav-zone--prev" aria-label="이전 쪽">
              <span aria-hidden="true">‹</span>
            </button>
            <div id="viewer-viewport" class="viewer-viewport"></div>
            <button type="button" id="zone-next" class="viewer-nav-zone viewer-nav-zone--next" aria-label="다음 쪽">
              <span aria-hidden="true">›</span>
            </button>
            <button type="button" id="zoom-pill" class="viewer-zoom-pill" hidden>확대 해제</button>
          </div>

          <div class="viewer-bottom">
            <div class="viewer-pager">
              <button type="button" id="btn-prev" class="btn btn--outline btn--sm">← 이전 쪽</button>
              <div id="viewer-page-count" class="viewer-page-count" aria-live="polite">1 / ${total}</div>
              <button type="button" id="btn-next" class="btn btn--primary btn--sm">다음 쪽 →</button>
            </div>

            <div id="thumb-strip" class="thumb-strip" role="list" aria-label="쪽 썸네일 목록">
              ${thumbsHtml}
            </div>
            <p class="viewer-hint">좌우 스와이프·방향키로 넘기기 · 더블탭 또는 두 손가락으로 확대할 수 있어요.</p>
          </div>

          <details id="transcript-box" class="transcript-box">
            <summary>
              <span>📝 글로 보기 (현재 쪽 대사·본문)</span>
              <span aria-hidden="true">▾</span>
            </summary>
            <div id="transcript-content" class="transcript-box__content"></div>
          </details>
        </section>

        ${discussionHtml}
        ${seqNavHtml}
      </div>
    `;

    const shell = container.querySelector('#viewer-shell');
    const stage = container.querySelector('#viewer-stage');
    const viewport = container.querySelector('#viewer-viewport');
    const pageCountEl = container.querySelector('#viewer-page-count');
    const thumbStrip = container.querySelector('#thumb-strip');
    const transcriptContent = container.querySelector('#transcript-content');
    const btnPrev = container.querySelector('#btn-prev');
    const btnNext = container.querySelector('#btn-next');
    const zonePrev = container.querySelector('#zone-prev');
    const zoneNext = container.querySelector('#zone-next');
    const btnSpread = container.querySelector('#btn-spread');
    const btnFullscreen = container.querySelector('#btn-fullscreen');
    const btnZoomIn = container.querySelector('#btn-zoom-in');
    const btnZoomReset = container.querySelector('#btn-zoom-reset');
    const zoomPill = container.querySelector('#zoom-pill');

    function applyTransform() {
      const zoomed = scale > 1.02;
      stage.classList.toggle('is-zoomed', zoomed);
      btnZoomReset.hidden = !zoomed;
      zoomPill.hidden = !zoomed;
      if (!zoomed) {
        scale = 1;
        panX = 0;
        panY = 0;
      } else {
        const maxPanX = (stage.clientWidth * (scale - 1)) / 2 + 40;
        const maxPanY = (stage.clientHeight * (scale - 1)) / 2 + 40;
        panX = Math.max(-maxPanX, Math.min(maxPanX, panX));
        panY = Math.max(-maxPanY, Math.min(maxPanY, panY));
        zoomPill.textContent = `${Math.round(scale * 100)}% · 확대 해제`;
      }
      viewport.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${scale})`;
    }

    function resetZoom() {
      scale = 1;
      panX = 0;
      panY = 0;
      applyTransform();
    }

    function renderCurrentPages() {
      resetZoom();
      currentIdx = normalizeIdx(currentIdx);
      const isSpread = effectiveSpread();
      btnSpread.hidden = !canSpread();
      btnSpread.setAttribute('aria-pressed', String(isSpread));
      btnSpread.querySelector('span').textContent = isSpread ? '한 장 보기' : '두 장 펼침';
      viewport.classList.toggle('is-spread', isSpread);

      const visiblePages = isSpread && currentIdx + 1 < total
        ? [pages[currentIdx], pages[currentIdx + 1]]
        : [pages[currentIdx]];

      viewport.innerHTML = visiblePages.map((p) => `
        <figure class="viewer-page" style="margin:0;">
          <img src="${escapeHtml(p.src)}" alt="${escapeHtml(p.alt)}" decoding="async">
        </figure>
      `).join('');

      if (visiblePages.length === 2) {
        pageCountEl.textContent = `${visiblePages[0].page}–${visiblePages[1].page} / ${total}`;
      } else {
        pageCountEl.textContent = `${visiblePages[0].page} / ${total}`;
      }

      const atStart = currentIdx === 0;
      const atEnd = currentIdx + visiblePages.length >= total;
      btnPrev.disabled = atStart;
      zonePrev.disabled = atStart;
      btnNext.disabled = atEnd;
      zoneNext.disabled = atEnd;

      // Update transcript
      transcriptContent.textContent = visiblePages
        .map((p) => `[${p.page}쪽]\n${p.transcript}`)
        .join('\n\n');

      // Active thumbs
      const activeSet = new Set(visiblePages.map((p) => p.page - 1));
      let firstActiveThumb = null;
      thumbStrip.querySelectorAll('.thumb-item').forEach((btn) => {
        const idx = Number(btn.dataset.thumbIdx);
        const active = activeSet.has(idx);
        btn.classList.toggle('is-active', active);
        if (active && !firstActiveThumb) firstActiveThumb = btn;
      });
      if (firstActiveThumb && firstActiveThumb.scrollIntoView) {
        firstActiveThumb.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }

      preloadIndices(currentIdx);
    }

    function goPrev() {
      if (currentIdx > 0) {
        currentIdx = Math.max(0, currentIdx - stepSize());
        renderCurrentPages();
      }
    }

    function goNext() {
      const next = currentIdx + stepSize();
      if (next < total) {
        currentIdx = next;
        renderCurrentPages();
      }
    }

    function toggleFullscreen() {
      isFullscreen = !isFullscreen;
      shell.classList.toggle('is-fullscreen', isFullscreen);
      btnFullscreen.setAttribute('aria-pressed', String(isFullscreen));
      btnFullscreen.textContent = isFullscreen ? '✕ 닫기' : '⛶ 전체화면';
      document.body.style.overflow = isFullscreen ? 'hidden' : '';

      if (isFullscreen && shell.requestFullscreen) {
        shell.requestFullscreen().catch(() => {});
      } else if (!isFullscreen && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    }

    // Button listeners
    btnPrev.addEventListener('click', goPrev);
    zonePrev.addEventListener('click', goPrev);
    btnNext.addEventListener('click', goNext);
    zoneNext.addEventListener('click', goNext);

    btnSpread.addEventListener('click', () => {
      spreadMode = !spreadMode;
      renderCurrentPages();
    });

    btnZoomIn.addEventListener('click', () => {
      scale = scale < 1.8 ? 2 : scale < 2.6 ? 2.8 : 1;
      applyTransform();
    });
    btnZoomReset.addEventListener('click', resetZoom);
    zoomPill.addEventListener('click', resetZoom);
    btnFullscreen.addEventListener('click', toggleFullscreen);

    thumbStrip.addEventListener('click', (e) => {
      const btn = e.target.closest('.thumb-item');
      if (!btn) return;
      currentIdx = Number(btn.dataset.thumbIdx);
      renderCurrentPages();
    });

    // Touch gestures: Swipe, Double-tap zoom, Pinch-to-zoom, Pan
    let touchStartX = 0;
    let touchStartY = 0;
    let lastTapTime = 0;
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    let panStartX = 0;
    let panStartY = 0;
    let isPanning = false;

    function getTouchDist(touches) {
      const dx = touches[0].clientX - touches[1].clientX;
      const dy = touches[0].clientY - touches[1].clientY;
      return Math.hypot(dx, dy);
    }

    stage.addEventListener('touchstart', (e) => {
      if (e.target.closest('button')) return;
      if (e.touches.length === 2) {
        pinchStartDist = getTouchDist(e.touches);
        pinchStartScale = scale;
        viewport.classList.add('is-dragging');
      } else if (e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        if (scale > 1.02) {
          isPanning = true;
          panStartX = panX;
          panStartY = panY;
          viewport.classList.add('is-dragging');
        }
      }
    }, { passive: true });

    stage.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinchStartDist > 0) {
        e.preventDefault();
        const dist = getTouchDist(e.touches);
        scale = Math.max(1, Math.min(3, pinchStartScale * (dist / pinchStartDist)));
        applyTransform();
      } else if (e.touches.length === 1 && isPanning && scale > 1.02) {
        e.preventDefault();
        panX = panStartX + (e.touches[0].clientX - touchStartX);
        panY = panStartY + (e.touches[0].clientY - touchStartY);
        applyTransform();
      }
    }, { passive: false });

    stage.addEventListener('touchend', (e) => {
      viewport.classList.remove('is-dragging');
      if (e.touches.length < 2) pinchStartDist = 0;
      if (isPanning) {
        isPanning = false;
        return;
      }
      if (e.changedTouches.length === 1 && scale <= 1.02 && !e.target.closest('button')) {
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          if (dx < 0) goNext();
          else goPrev();
          return;
        }
        // Double-tap zoom
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
          const now = Date.now();
          if (now - lastTapTime < 280) {
            scale = scale > 1.02 ? 1 : 2.1;
            applyTransform();
            lastTapTime = 0;
          } else {
            lastTapTime = now;
          }
        }
      }
    }, { passive: true });

    // Desktop double-click zoom & drag pan
    stage.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      scale = scale > 1.02 ? 1 : 2.1;
      applyTransform();
    });

    let mouseDown = false;
    let mStartX = 0;
    let mStartY = 0;
    stage.addEventListener('mousedown', (e) => {
      if (scale <= 1.02 || e.target.closest('button')) return;
      mouseDown = true;
      mStartX = e.clientX;
      mStartY = e.clientY;
      panStartX = panX;
      panStartY = panY;
      viewport.classList.add('is-dragging');
    });
    const onMouseMove = (e) => {
      if (!mouseDown) return;
      panX = panStartX + (e.clientX - mStartX);
      panY = panStartY + (e.clientY - mStartY);
      applyTransform();
    };
    const onMouseUp = () => {
      if (!mouseDown) return;
      mouseDown = false;
      viewport.classList.remove('is-dragging');
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    // Keyboard & resize & fullscreenchange listeners
    const onKeyDown = (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); }
      else if (e.key === 'Escape') {
        if (scale > 1.02) resetZoom();
        else if (isFullscreen) toggleFullscreen();
      }
    };
    const onResize = () => renderCurrentPages();
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        isFullscreen = false;
        shell.classList.remove('is-fullscreen');
        btnFullscreen.setAttribute('aria-pressed', 'false');
        btnFullscreen.textContent = '⛶ 전체화면';
        document.body.style.overflow = '';
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFsChange);

    cleanupFns.push(() => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.body.style.overflow = '';
    });

    renderCurrentPages();
  }

  return { renderList, renderViewer, cleanup };
})();
