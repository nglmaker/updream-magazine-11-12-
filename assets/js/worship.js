/* =========================================================
   가정예배지 (07) — 11월 1주 ~ 12월 4주 (총 8회)
   - 오늘 날짜와 가장 가까운 주 자동 선택
   - 아코디언 아닌 위→아래 선형 흐름 (말씀→용어→묵상→나눔→찬양→기도)
   - 큰 글씨 모드(18~24px), 화면 꺼짐 방지 Wake Lock
   - 나눔 체크리스트 localStorage 저장, 유튜브 버튼(url 비면 숨김)
   ========================================================= */
window.UpDreamWorship = (function () {
  const STORAGE_KEY_CHECKS = 'updream_worship_checks_v1';
  const STORAGE_KEY_FONT = 'updream_worship_font_v1';
  let wakeLock = null;
  let wakeActive = false;
  let cleanupFns = [];

  function cleanup() {
    releaseWakeLock();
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

  function loadChecks() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_CHECKS) || '{}');
    } catch (_) {
      return {};
    }
  }

  function saveChecks(data) {
    try {
      localStorage.setItem(STORAGE_KEY_CHECKS, JSON.stringify(data));
    } catch (_) {}
  }

  function isWeekCompleted(checks, weekId) {
    const w = checks[weekId];
    return Boolean(w && w.forParents && w.talk1 && w.talk2);
  }

  function getClosestWeekId(weeks) {
    const today = new Date();
    let best = weeks[0];
    let minDiff = Infinity;
    weeks.forEach((w) => {
      const dt = new Date(w.targetDate + 'T00:00:00');
      const diff = Math.abs(today.getTime() - dt.getTime());
      if (diff < minDiff) {
        minDiff = diff;
        best = w;
      }
    });
    return best ? best.id : weeks[0].id;
  }

  async function requestWakeLock(btn, showToast) {
    if (!('wakeLock' in navigator)) {
      showToast('이 브라우저에서는 화면 꺼짐 방지 기능을 지원하지 않아요.');
      return;
    }
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeActive = true;
      btn.classList.add('is-active');
      btn.setAttribute('aria-pressed', 'true');
      btn.textContent = '💡 읽기 모드 켜짐';
      showToast('예배 중 화면이 꺼지지 않도록 설정했어요.');
      wakeLock.addEventListener('release', () => {
        if (!document.hidden && wakeActive) {
          wakeActive = false;
          btn.classList.remove('is-active');
          btn.setAttribute('aria-pressed', 'false');
          btn.textContent = '🌙 읽기 모드';
        }
      });
    } catch (_) {
      showToast('화면 꺼짐 방지를 켤 수 없어요. (배터리 절전 모드를 확인해 주세요)');
    }
  }

  function releaseWakeLock(btn) {
    wakeActive = false;
    if (wakeLock) {
      wakeLock.release().catch(() => {});
      wakeLock = null;
    }
    if (btn) {
      btn.classList.remove('is-active');
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = '🌙 읽기 모드';
    }
  }

  function render(container, weeks, requestedWeekId, seqNavHtml, showToast) {
    cleanup();
    const checks = loadChecks();
    const activeId = requestedWeekId && weeks.some((w) => w.id === requestedWeekId)
      ? requestedWeekId
      : getClosestWeekId(weeks);

    const activeIdx = weeks.findIndex((w) => w.id === activeId);
    const week = weeks[activeIdx] || weeks[0];
    const weekChecks = checks[week.id] || {};
    const completed = isWeekCompleted(checks, week.id);

    // Restore font size (18 ~ 24px)
    let fontSize = Number(localStorage.getItem(STORAGE_KEY_FONT) || 18);
    fontSize = Math.max(18, Math.min(24, fontSize));
    document.documentElement.style.setProperty('--worship-font-size', fontSize + 'px');

    const isWide = window.innerWidth >= 768;

    const chipsHtml = weeks.map((w) => {
      const done = isWeekCompleted(checks, w.id);
      const isActive = w.id === week.id;
      return `
        <a href="#/worship/${encodeURIComponent(w.id)}"
           class="week-chip ${isActive ? 'is-active' : ''}"
           aria-current="${isActive ? 'page' : 'false'}">
          <span>${escapeHtml(w.weekLabel)}</span>
          ${done ? '<span class="week-chip__check" title="예배 완료">✓</span>' : ''}
        </a>
      `;
    }).join('');

    const versesHtml = week.verses.map((v) => `
      <div class="verse-line">
        <span class="verse-num">${escapeHtml(v.num)}</span>
        <span>${escapeHtml(v.text)}</span>
      </div>
    `).join('');

    const meditationHtml = week.meditation.map((p) => `<p>${escapeHtml(p)}</p>`).join('');

    const shareItems = [
      { key: 'forParents', label: '부모님에게', text: week.sharing.forParents },
      { key: 'talk1', label: '함께 이야기해봐요 (1)', text: week.sharing.talk1 },
      { key: 'talk2', label: '함께 이야기해봐요 (2)', text: week.sharing.talk2 }
    ];

    const sharingHtml = shareItems.map((item) => {
      const checked = Boolean(weekChecks[item.key]);
      return `
        <label class="sharing-item ${checked ? 'is-checked' : ''}">
          <input type="checkbox" data-share-key="${item.key}" ${checked ? 'checked' : ''}>
          <div class="sharing-item__content">
            <span class="sharing-item__tag">${escapeHtml(item.label)}</span>
            <p class="sharing-item__text">${escapeHtml(item.text)}</p>
          </div>
        </label>
      `;
    }).join('');

    const youtubeBtnHtml = week.praise && week.praise.youtubeUrl && week.praise.youtubeUrl.trim()
      ? `<a href="${escapeHtml(week.praise.youtubeUrl)}" target="_blank" rel="noopener noreferrer" class="youtube-btn">
           <span aria-hidden="true">▶</span> 유튜브로 듣기
         </a>`
      : '';

    const prevWeek = activeIdx > 0 ? weeks[activeIdx - 1] : null;
    const nextWeek = activeIdx < weeks.length - 1 ? weeks[activeIdx + 1] : null;

    container.innerHTML = `
      <div class="container">
        <nav class="week-chips" id="week-chips" aria-label="가정예배지 주차 선택">
          ${chipsHtml}
        </nav>

        <article class="worship-shell">
          <div class="worship-controls">
            <div class="toolbar-group" aria-label="글자 크기 조절">
              <button type="button" id="w-font-dec" class="tool-btn" aria-label="글자 작게">가-</button>
              <span id="w-font-val" class="font-indicator">${fontSize}px</span>
              <button type="button" id="w-font-inc" class="tool-btn" aria-label="글자 크게">가+</button>
            </div>
            <div class="toolbar-group">
              <button type="button" id="w-wakelock" class="tool-btn" aria-pressed="false" title="예배 중 화면 꺼짐 방지">🌙 읽기 모드</button>
              <button type="button" id="w-share" class="tool-btn" title="이 예배지 링크 복사">🔗 공유</button>
              <button type="button" id="w-print" class="tool-btn" title="인쇄 및 PDF 저장">🖨️ 인쇄</button>
            </div>
          </div>

          <header class="worship-head">
            <div class="worship-head__meta">
              <span class="corner-badge">07 가정예배지 · ${escapeHtml(week.weekLabel)}</span>
              <span class="article-header__pages">${escapeHtml(week.pages)}</span>
            </div>
            <h1 class="worship-head__title">${escapeHtml(week.title)}</h1>
            <p class="worship-head__ref">📖 ${escapeHtml(week.scriptureRef)}</p>
          </header>

          <div class="worship-flow">
            <!-- 1. 말씀읽기 + 용어알기 -->
            <section class="worship-section" aria-labelledby="sec-scripture">
              <h2 id="sec-scripture" class="worship-label worship-label--coral">말씀읽기</h2>
              <div class="scripture-glossary-grid">
                <div class="verses-card">
                  ${versesHtml}
                </div>
                <details class="glossary-card" ${isWide ? 'open' : ''}>
                  <summary>
                    <span>💡 용어알기 · ${escapeHtml(week.glossary.term)}</span>
                    <span aria-hidden="true">▾</span>
                  </summary>
                  <div class="glossary-card__body">
                    <p class="glossary-card__term">${escapeHtml(week.glossary.term)}</p>
                    <p class="glossary-card__def">${escapeHtml(week.glossary.definition)}</p>
                  </div>
                </details>
              </div>
            </section>

            <!-- 2. 묵상하기 -->
            <section class="worship-section" aria-labelledby="sec-meditation">
              <h2 id="sec-meditation" class="worship-label worship-label--coral">묵상하기</h2>
              <div class="meditation-card">
                ${meditationHtml}
              </div>
            </section>

            <!-- 3. 나눔하기 -->
            <section class="worship-section" aria-labelledby="sec-sharing">
              <h2 id="sec-sharing" class="worship-label worship-label--teal">나눔하기</h2>
              <div class="sharing-list" id="sharing-list">
                ${sharingHtml}
              </div>
              <div id="worship-complete-banner" class="worship-complete-banner" ${completed ? '' : 'hidden'}>
                <span>🎉 ${escapeHtml(week.weekLabel)} 가정예배 나눔을 모두 완료했어요!</span>
              </div>
            </section>

            <!-- 4. 찬양하기 -->
            <section class="worship-section" aria-labelledby="sec-praise">
              <h2 id="sec-praise" class="worship-label worship-label--teal">찬양하기</h2>
              <div class="praise-card">
                <p class="praise-card__song">🎵 ${escapeHtml(week.praise.songTitle)}</p>
                ${youtubeBtnHtml}
              </div>
            </section>

            <!-- 5. 기도하기 -->
            <section class="worship-section" aria-labelledby="sec-prayer">
              <h2 id="sec-prayer" class="worship-label worship-label--teal">기도하기</h2>
              <div class="prayer-card">
                <p>${escapeHtml(week.prayer)}</p>
              </div>
            </section>
          </div>

          <nav class="week-pager" aria-label="이전 주 / 다음 주 예배지 이동">
            ${prevWeek
              ? `<a href="#/worship/${encodeURIComponent(prevWeek.id)}" class="btn btn--outline">← ${escapeHtml(prevWeek.weekLabel)}</a>`
              : '<span></span>'}
            ${nextWeek
              ? `<a href="#/worship/${encodeURIComponent(nextWeek.id)}" class="btn btn--primary">${escapeHtml(nextWeek.weekLabel)} →</a>`
              : '<span></span>'}
          </nav>
        </article>

        ${seqNavHtml}
      </div>
    `;

    // Center active week chip
    const activeChip = container.querySelector('.week-chip.is-active');
    if (activeChip && activeChip.scrollIntoView) {
      activeChip.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }

    // Font size buttons (18 ~ 24px)
    const fontVal = container.querySelector('#w-font-val');
    function setFont(sz) {
      fontSize = Math.max(18, Math.min(24, sz));
      document.documentElement.style.setProperty('--worship-font-size', fontSize + 'px');
      fontVal.textContent = fontSize + 'px';
      try { localStorage.setItem(STORAGE_KEY_FONT, String(fontSize)); } catch (_) {}
    }
    container.querySelector('#w-font-dec').addEventListener('click', () => setFont(fontSize - 2));
    container.querySelector('#w-font-inc').addEventListener('click', () => setFont(fontSize + 2));

    // Wake Lock toggle
    const wakeBtn = container.querySelector('#w-wakelock');
    wakeBtn.addEventListener('click', () => {
      if (wakeActive) {
        releaseWakeLock(wakeBtn);
        showToast('읽기 모드를 해제했어요.');
      } else {
        requestWakeLock(wakeBtn, showToast);
      }
    });

    const onVisibility = () => {
      if (!document.hidden && wakeActive && !wakeLock) {
        requestWakeLock(wakeBtn, () => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    cleanupFns.push(() => document.removeEventListener('visibilitychange', onVisibility));

    // Share & Print
    container.querySelector('#w-share').addEventListener('click', () => {
      if (window.UpDreamApp && window.UpDreamApp.copyCurrentLink) {
        window.UpDreamApp.copyCurrentLink(`${week.weekLabel} 가정예배지 · ${week.title}`);
      }
    });
    container.querySelector('#w-print').addEventListener('click', () => window.print());

    // Sharing checkboxes persistence
    const sharingList = container.querySelector('#sharing-list');
    const completeBanner = container.querySelector('#worship-complete-banner');
    sharingList.addEventListener('change', (e) => {
      const input = e.target;
      if (!input.matches('input[type="checkbox"]')) return;
      const key = input.dataset.shareKey;
      const label = input.closest('.sharing-item');
      label.classList.toggle('is-checked', input.checked);

      const allChecks = loadChecks();
      if (!allChecks[week.id]) allChecks[week.id] = {};
      allChecks[week.id][key] = input.checked;
      saveChecks(allChecks);

      const doneNow = isWeekCompleted(allChecks, week.id);
      completeBanner.hidden = !doneNow;

      // Update week chip checkmark
      const chip = container.querySelector(`.week-chip.is-active`);
      if (chip) {
        let mark = chip.querySelector('.week-chip__check');
        if (doneNow && !mark) {
          mark = document.createElement('span');
          mark.className = 'week-chip__check';
          mark.title = '예배 완료';
          mark.textContent = '✓';
          chip.appendChild(mark);
        } else if (!doneNow && mark) {
          mark.remove();
        }
      }
      if (doneNow) {
        showToast(`${week.weekLabel} 가족 예배 완료를 기록했어요!`);
      }
    });
  }

  return { render, cleanup };
})();
