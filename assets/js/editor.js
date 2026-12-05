/* =========================================================
   UP-DREAM MAGAZINE — 편집자 에디터 (Vanilla JS, No Server/DB)
   - meta.json / columns.json / comics.json / worship.json 전체 편집
   - 자동 임시저장(localStorage) & 사이트 실시간 미리보기(?preview=1)
   - File System Access API 폴더 직접 저장 + 개별/일괄 다운로드 + 백업 복원
   ========================================================= */
(function () {
  const DRAFT_KEY = 'updream_editor_draft_v1';

  const state = {
    tab: 'meta',
    data: { meta: null, columns: [], comics: [], worship: [] },
    original: null,
    selectedColIdx: 0,
    selectedComicIdx: 0,
    selectedWorshipIdx: 0
  };

  const workspace = document.getElementById('editor-workspace');
  const statusEl = document.getElementById('ed-status');
  const draftBanner = document.getElementById('draft-banner');
  const toastEl = document.getElementById('ed-toast');
  let toastTimer = null;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3000);
  }

  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(state.data));
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      statusEl.textContent = `자동 임시저장 (${hh}:${mm}:${ss})`;
      draftBanner.hidden = false;
    } catch (_) {
      statusEl.textContent = '임시저장 공간 부족';
    }
  }

  async function loadJson(path, fallbackKey) {
    try {
      const res = await fetch(path, { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (_) {
      if (window.__FALLBACK_DATA__ && window.__FALLBACK_DATA__[fallbackKey]) {
        return deepClone(window.__FALLBACK_DATA__[fallbackKey]);
      }
      throw new Error('Failed to load ' + path);
    }
  }

  async function initData() {
    const [meta, columns, comics, worship] = await Promise.all([
      loadJson('data/meta.json', 'meta'),
      loadJson('data/columns.json', 'columns'),
      loadJson('data/comics.json', 'comics'),
      loadJson('data/worship.json', 'worship')
    ]);
    state.original = { meta, columns, comics, worship };

    let loadedDraft = false;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.meta && Array.isArray(parsed.columns) && Array.isArray(parsed.comics) && Array.isArray(parsed.worship)) {
          state.data = parsed;
          loadedDraft = true;
        }
      }
    } catch (_) {}

    if (!loadedDraft) {
      state.data = deepClone(state.original);
      statusEl.textContent = '원본 불러옴';
      draftBanner.hidden = true;
    } else {
      statusEl.textContent = '임시저장본 열림';
      draftBanner.hidden = false;
    }
  }

  function moveItem(arr, from, to) {
    if (to < 0 || to >= arr.length) return;
    const [item] = arr.splice(from, 1);
    arr.splice(to, 0, item);
  }

  function buildFallbackJs() {
    return '/* 로컬 file:// 직접 열람 시 CORS 오류 방지용 폴백 데이터 (웹 배포 시 data/*.json이 우선 사용됩니다) */\n'
      + 'window.__FALLBACK_DATA__ = '
      + JSON.stringify(state.data)
      + ';\n';
  }

  function getExportFiles() {
    return [
      { key: 'meta', name: 'meta.json', content: JSON.stringify(state.data.meta, null, 2), type: 'application/json' },
      { key: 'columns', name: 'columns.json', content: JSON.stringify(state.data.columns, null, 2), type: 'application/json' },
      { key: 'comics', name: 'comics.json', content: JSON.stringify(state.data.comics, null, 2), type: 'application/json' },
      { key: 'worship', name: 'worship.json', content: JSON.stringify(state.data.worship, null, 2), type: 'application/json' },
      { key: 'fallback', name: 'fallback-data.js', content: buildFallbackJs(), type: 'application/javascript' }
    ];
  }

  function triggerDownload(filename, content, mime) {
    const blob = new Blob([content], { type: mime + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function saveToDirectoryDirect() {
    if (!window.showDirectoryPicker) {
      showToast('이 브라우저에서는 폴더 직접 저장을 지원하지 않아 다운로드 창을 열게요.');
      openModal('modal-export');
      return;
    }
    try {
      const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
      const files = getExportFiles();
      for (const f of files) {
        const fh = await dirHandle.getFileHandle(f.name, { create: true });
        const writable = await fh.createWritable();
        await writable.write(f.content);
        await writable.close();
      }
      showToast('✅ 선택한 폴더에 data 파일 5개를 모두 저장했어요!');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      showToast('폴더 저장에 실패했어요. 파일 다운로드 버튼을 이용해 주세요.');
    }
  }

  function syncTocFromContent() {
    const seq = state.data.meta.sequence || [];
    const colMap = {};
    state.data.columns.forEach((c) => { colMap[c.id] = c; });

    seq.forEach((item) => {
      if (colMap[item.id]) {
        const c = colMap[item.id];
        item.cornerNumber = c.cornerNumber;
        item.cornerName = c.cornerName;
        item.title = c.subtitle ? `${c.title} – ${c.subtitle}` : c.title;
        item.author = c.author;
        item.pages = c.pages;
        item.route = c.route;
        if (c.leadImage && c.leadImage.src) item.thumb = c.leadImage.src;
      } else if (item.id === '06-comics' && state.data.comics.length) {
        item.title = state.data.comics.map((w) => `「${w.title}」`).join(' & ');
        if (state.data.comics[0].pages && state.data.comics[0].pages[0]) {
          item.thumb = state.data.comics[0].pages[0].thumb || state.data.comics[0].cover;
        }
      } else if (item.id === '07-worship' && state.data.worship.length) {
        const first = state.data.worship[0].weekLabel;
        const last = state.data.worship[state.data.worship.length - 1].weekLabel;
        item.title = `${first} ~ ${last} 가정예배지 (총 ${state.data.worship.length}회)`;
      }
    });
    saveDraft();
    render();
    showToast('홈 목차의 제목·필자·주차 수를 최신 내용으로 맞췄어요!');
  }

  // =========================================================
  // TAB 1: 기본 정보 & 표지 (meta.json)
  // =========================================================
  function renderMetaTab() {
    const m = state.data.meta;
    const seqHtml = (m.sequence || []).map((item, idx) => `
      <div class="ed-card-item" data-seq-idx="${idx}">
        <div class="ed-card-item__head">
          <span class="ed-card-item__tag">${esc(item.cornerNumber)} ${esc(item.cornerName)}</span>
          <div class="ed-card-item__tools">
            <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-seq-act="up" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-seq-act="down" ${idx === m.sequence.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="ed-btn ed-btn--xs ed-btn--danger" data-seq-act="del">삭제</button>
          </div>
        </div>
        <div class="ed-grid ed-grid--3">
          <div class="ed-field">
            <label>코너 번호</label>
            <input type="text" data-seq-field="cornerNumber" value="${esc(item.cornerNumber)}">
          </div>
          <div class="ed-field">
            <label>코너명</label>
            <input type="text" data-seq-field="cornerName" value="${esc(item.cornerName)}">
          </div>
          <div class="ed-field">
            <label>쪽수 표기</label>
            <input type="text" data-seq-field="pages" value="${esc(item.pages)}">
          </div>
        </div>
        <div class="ed-grid ed-grid--2">
          <div class="ed-field">
            <label>제목</label>
            <input type="text" data-seq-field="title" value="${esc(item.title)}">
          </div>
          <div class="ed-field">
            <label>필자 / 작가</label>
            <input type="text" data-seq-field="author" value="${esc(item.author)}">
          </div>
        </div>
        <div class="ed-field">
          <label>한 줄 소개</label>
          <input type="text" data-seq-field="summary" value="${esc(item.summary)}">
        </div>
        <div class="ed-grid ed-grid--2">
          <div class="ed-field">
            <label>이동 주소 (route)</label>
            <input type="text" data-seq-field="route" value="${esc(item.route)}">
          </div>
          <div class="ed-field">
            <label>썸네일 이미지 경로 (선택)</label>
            <input type="text" data-seq-field="thumb" value="${esc(item.thumb || '')}" placeholder="비워두면 텍스트 카드로 표시">
          </div>
        </div>
      </div>
    `).join('');

    workspace.innerHTML = `
      <section class="ed-panel">
        <div class="ed-panel__head">
          <div>
            <h2>표지 및 매거진 기본 정보</h2>
            <p>홈 화면 표지와 푸터에 표시되는 매거진 이름·호수·감사 문구를 수정합니다.</p>
          </div>
        </div>
        <div class="ed-grid ed-grid--2">
          <div class="ed-field">
            <label>매거진 제목</label>
            <input type="text" data-meta="magazineTitle" value="${esc(m.magazineTitle)}">
          </div>
          <div class="ed-field">
            <label>기관명</label>
            <input type="text" data-meta="academyName" value="${esc(m.academyName)}">
          </div>
          <div class="ed-field">
            <label>발행 호수</label>
            <input type="text" data-meta="issueLabel" value="${esc(m.issueLabel)}" placeholder="예: 2027년 1–2월호">
          </div>
          <div class="ed-field">
            <label>하단 푸터 문구</label>
            <input type="text" data-meta="footerText" value="${esc(m.footerText)}">
          </div>
        </div>
      </section>

      <section class="ed-panel">
        <div class="ed-panel__head">
          <div>
            <h2>이번 달 감사 한 줄</h2>
            <p>홈 표지 중앙의 강조 상자에 표시되는 한 줄 문구입니다.</p>
          </div>
        </div>
        <div class="ed-grid ed-grid--2">
          <div class="ed-field">
            <label>상단 배지 이름</label>
            <input type="text" data-quote="label" value="${esc(m.monthlyQuote.label)}">
          </div>
          <div class="ed-field">
            <label>출처</label>
            <input type="text" data-quote="source" value="${esc(m.monthlyQuote.source)}">
          </div>
        </div>
        <div class="ed-field">
          <label>감사 문구 본문</label>
          <textarea data-quote="text" rows="2">${esc(m.monthlyQuote.text)}</textarea>
        </div>
      </section>

      <section class="ed-panel">
        <div class="ed-panel__head">
          <div>
            <h2>홈 화면 목차 카드 & 이전/다음 글 순서</h2>
            <p>홈 목차에 표시되는 순서와 모든 글 하단의 이전/다음 글 연결 순서입니다.</p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" id="btn-sync-toc" class="ed-btn ed-btn--outline ed-btn--xs">🔄 칼럼·예배지 제목 자동 반영</button>
            <button type="button" id="btn-add-seq" class="ed-btn ed-btn--primary ed-btn--xs">+ 목차 항목 추가</button>
          </div>
        </div>
        ${seqHtml}
      </section>
    `;

    workspace.querySelectorAll('[data-meta]').forEach((el) => {
      el.addEventListener('input', () => {
        m[el.dataset.meta] = el.value;
        saveDraft();
      });
    });
    workspace.querySelectorAll('[data-quote]').forEach((el) => {
      el.addEventListener('input', () => {
        m.monthlyQuote[el.dataset.quote] = el.value;
        saveDraft();
      });
    });
    workspace.querySelectorAll('[data-seq-idx]').forEach((card) => {
      const idx = Number(card.dataset.seqIdx);
      card.querySelectorAll('[data-seq-field]').forEach((el) => {
        el.addEventListener('input', () => {
          m.sequence[idx][el.dataset.seqField] = el.value;
          saveDraft();
        });
      });
      card.querySelectorAll('[data-seq-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.seqAct;
          if (act === 'up') moveItem(m.sequence, idx, idx - 1);
          else if (act === 'down') moveItem(m.sequence, idx, idx + 1);
          else if (act === 'del') {
            if (!confirm('이 목차 항목을 삭제할까요?')) return;
            m.sequence.splice(idx, 1);
          }
          saveDraft();
          renderMetaTab();
        });
      });
    });

    workspace.querySelector('#btn-sync-toc').addEventListener('click', syncTocFromContent);
    workspace.querySelector('#btn-add-seq').addEventListener('click', () => {
      const num = String(m.sequence.length + 1).padStart(2, '0');
      m.sequence.push({
        id: `custom-${Date.now()}`,
        cornerNumber: num,
        cornerName: '새 코너',
        title: '새 글 제목',
        author: '대영드림아카데미',
        route: '#/columns',
        summary: '한 줄 소개를 입력하세요.',
        thumb: '',
        pages: ''
      });
      saveDraft();
      renderMetaTab();
    });
  }

  // =========================================================
  // TAB 2: 칼럼 편집 (01~05 columns.json)
  // =========================================================
  function renderBlockCard(block, idx, total) {
    const labels = {
      p: ['일반 문단', ''],
      quote: [block.tone === 'coral' ? '코랄 강조 인용문' : '파란 묵상 인용문', block.tone === 'coral' ? 'ed-card-item__tag--berry' : 'ed-card-item__tag--blue'],
      'highlight-lines': ['코랄 강조 줄 목록', 'ed-card-item__tag--berry'],
      'bold-list': ['굵은 핵심 목록', ''],
      scripture: ['성경 구절 박스', 'ed-card-item__tag--berry'],
      artwork: ['명화 / 작품 이미지', 'ed-card-item__tag--blue'],
      divider: ['구분선', ''],
      references: ['참고도서 목록', '']
    };
    const [label, tagClass] = labels[block.type] || [block.type, ''];

    let bodyHtml = '';
    if (block.type === 'p') {
      const val = block.html != null ? block.html : (block.text || '');
      bodyHtml = `
        <div class="ed-field">
          <label>문단 내용 <span class="ed-help-text">(굵게 강조하려면 <code>&lt;strong&gt;강조 문구&lt;/strong&gt;</code>를 사용하세요)</span></label>
          <textarea data-b-field="pContent" rows="4">${esc(val)}</textarea>
        </div>
      `;
    } else if (block.type === 'quote') {
      const val = block.lines ? block.lines.join('\n') : (block.text || '');
      bodyHtml = `
        <div class="ed-field">
          <label>강조 색상</label>
          <select data-b-field="tone">
            <option value="blue" ${block.tone !== 'coral' ? 'selected' : ''}>겨울 블루 (묵상·인용)</option>
            <option value="coral" ${block.tone === 'coral' ? 'selected' : ''}>겨울 베리 코랄 (강조·질문)</option>
          </select>
        </div>
        <div class="ed-field">
          <label>인용문 내용 (줄바꿈으로 여러 줄 가능)</label>
          <textarea data-b-field="quoteText" rows="3">${esc(val)}</textarea>
        </div>
      `;
    } else if (block.type === 'highlight-lines') {
      bodyHtml = `
        <div class="ed-field">
          <label>강조 줄 목록 (엔터로 한 줄씩 구분)</label>
          <textarea data-b-field="lines" rows="5">${esc((block.lines || []).join('\n'))}</textarea>
        </div>
      `;
    } else if (block.type === 'bold-list') {
      bodyHtml = `
        <div class="ed-field">
          <label>굵은 목록 항목 (엔터로 한 줄씩 구분)</label>
          <textarea data-b-field="items" rows="4">${esc((block.items || []).join('\n'))}</textarea>
        </div>
      `;
    } else if (block.type === 'scripture') {
      const versesText = block.verses
        ? block.verses.map((v) => `${v.num} ${v.text}`).join('\n')
        : (block.text || '');
      bodyHtml = `
        <div class="ed-field">
          <label>성경 말씀 (절 번호가 있으면 <code>13 말씀...</code> 형식으로 한 줄에 한 절씩 입력)</label>
          <textarea data-b-field="scriptureBody" rows="3">${esc(versesText)}</textarea>
        </div>
        <div class="ed-field">
          <label>성경 출처 (예: 데살로니가전서 5장 18절, 우리말성경)</label>
          <input type="text" data-b-field="ref" value="${esc(block.ref || '')}">
        </div>
      `;
    } else if (block.type === 'artwork') {
      bodyHtml = `
        <div style="display:flex; gap:12px; align-items:flex-start; flex-wrap:wrap;">
          ${block.src ? `<img class="ed-img-preview ed-img-preview--wide" src="${esc(block.src)}" alt="">` : ''}
          <div style="flex:1; min-width:220px;">
            <div class="ed-field">
              <label>이미지 경로</label>
              <input type="text" data-b-field="src" value="${esc(block.src || '')}" placeholder="assets/img/columns/...">
            </div>
            <div class="ed-grid ed-grid--2">
              <div class="ed-field">
                <label>작품명 (한글)</label>
                <input type="text" data-b-field="titleKo" value="${esc(block.titleKo || '')}">
              </div>
              <div class="ed-field">
                <label>작품명 (영문)</label>
                <input type="text" data-b-field="titleEn" value="${esc(block.titleEn || '')}">
              </div>
            </div>
            <div class="ed-field">
              <label>이미지 설명 (대체 텍스트 alt)</label>
              <input type="text" data-b-field="alt" value="${esc(block.alt || '')}">
            </div>
          </div>
        </div>
      `;
    } else if (block.type === 'divider') {
      bodyHtml = `<p class="ed-help-text" style="margin:0;">본문 사이에 은은한 가로 구분선이 표시됩니다.</p>`;
    } else if (block.type === 'references') {
      bodyHtml = `
        <div class="ed-field">
          <label>상자 제목</label>
          <input type="text" data-b-field="title" value="${esc(block.title || '참고도서')}">
        </div>
        <div class="ed-field">
          <label>참고도서 목록 (엔터로 한 줄씩 구분)</label>
          <textarea data-b-field="items" rows="3">${esc((block.items || []).join('\n'))}</textarea>
        </div>
      `;
    }

    return `
      <div class="ed-card-item" data-block-idx="${idx}">
        <div class="ed-card-item__head">
          <span class="ed-card-item__tag ${tagClass}">#${idx + 1} ${label}</span>
          <div class="ed-card-item__tools">
            <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-b-act="up" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-b-act="down" ${idx === total - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-b-act="dup">복제</button>
            <button type="button" class="ed-btn ed-btn--xs ed-btn--danger" data-b-act="del">삭제</button>
          </div>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function renderColumnsTab() {
    const cols = state.data.columns;
    if (state.selectedColIdx >= cols.length) state.selectedColIdx = Math.max(0, cols.length - 1);
    const col = cols[state.selectedColIdx];

    const listHtml = cols.map((c, idx) => `
      <button type="button" class="ed-list-item ${idx === state.selectedColIdx ? 'is-active' : ''}" data-sel-col="${idx}">
        <span class="ed-list-item__badge">${esc(c.cornerNumber)} ${esc(c.cornerName)}</span>
        <span class="ed-list-item__title">${esc(c.title)}</span>
        <span class="ed-list-item__sub">${esc(c.author)} · ${esc(c.pages)}</span>
      </button>
    `).join('');

    const hasLead = Boolean(col && col.leadImage);
    const blocksHtml = col ? col.blocks.map((b, i) => renderBlockCard(b, i, col.blocks.length)).join('') : '';

    workspace.innerHTML = `
      <div class="ed-split">
        <aside class="ed-sidebar">
          <div class="ed-sidebar__head">
            <h2>칼럼 목록 (${cols.length})</h2>
            <button type="button" id="btn-add-col" class="ed-btn ed-btn--xs ed-btn--primary">+ 추가</button>
          </div>
          <div class="ed-list">${listHtml}</div>
        </aside>

        <div>
          ${col ? `
            <section class="ed-panel">
              <div class="ed-panel__head">
                <div>
                  <h2>${esc(col.cornerNumber)} ${esc(col.cornerName)} 편집</h2>
                  <p>제목, 필자, 대표 이미지를 수정하면 사이트 상세 페이지에 바로 반영됩니다.</p>
                </div>
                <button type="button" id="btn-del-col" class="ed-btn ed-btn--xs ed-btn--danger">이 칼럼 삭제</button>
              </div>

              <div class="ed-grid ed-grid--3">
                <div class="ed-field">
                  <label>코너 번호</label>
                  <input type="text" data-col="cornerNumber" value="${esc(col.cornerNumber)}">
                </div>
                <div class="ed-field">
                  <label>코너명</label>
                  <input type="text" data-col="cornerName" value="${esc(col.cornerName)}">
                </div>
                <div class="ed-field">
                  <label>메뉴 소속</label>
                  <select data-col="section">
                    <option value="prologue" ${col.section === 'prologue' ? 'selected' : ''}>프롤로그</option>
                    <option value="person" ${col.section === 'person' ? 'selected' : ''}>성품인물</option>
                    <option value="columns" ${col.section === 'columns' ? 'selected' : ''}>성품칼럼</option>
                  </select>
                </div>
              </div>

              <div class="ed-grid ed-grid--2">
                <div class="ed-field">
                  <label>제목</label>
                  <input type="text" data-col="title" value="${esc(col.title)}">
                </div>
                <div class="ed-field">
                  <label>부제목 (선택)</label>
                  <input type="text" data-col="subtitle" value="${esc(col.subtitle || '')}">
                </div>
                <div class="ed-field">
                  <label>필자</label>
                  <input type="text" data-col="author" value="${esc(col.author)}">
                </div>
                <div class="ed-field">
                  <label>쪽수 표기</label>
                  <input type="text" data-col="pages" value="${esc(col.pages)}">
                </div>
              </div>

              <div class="ed-card-item" style="margin-top:12px;">
                <div class="ed-card-item__head">
                  <label class="ed-check-label">
                    <input type="checkbox" id="chk-lead-img" ${hasLead ? 'checked' : ''}>
                    상단 대표 이미지 사용
                  </label>
                </div>
                ${hasLead ? `
                  <div style="display:flex; gap:12px; align-items:flex-start; flex-wrap:wrap;">
                    ${col.leadImage.src ? `<img class="ed-img-preview" src="${esc(col.leadImage.src)}" alt="">` : ''}
                    <div style="flex:1; min-width:220px;">
                      <div class="ed-grid ed-grid--2">
                        <div class="ed-field">
                          <label>이미지 경로</label>
                          <input type="text" data-lead="src" value="${esc(col.leadImage.src || '')}">
                        </div>
                        <div class="ed-field">
                          <label>표시 형태</label>
                          <select data-lead="variant">
                            <option value="" ${!col.leadImage.variant ? 'selected' : ''}>기본 (가로 사진)</option>
                            <option value="portrait" ${col.leadImage.variant === 'portrait' ? 'selected' : ''}>인물 사진 (작은 카드)</option>
                            <option value="book" ${col.leadImage.variant === 'book' ? 'selected' : ''}>책 표지</option>
                          </select>
                        </div>
                      </div>
                      <div class="ed-grid ed-grid--2">
                        <div class="ed-field">
                          <label>캡션</label>
                          <input type="text" data-lead="caption" value="${esc(col.leadImage.caption || '')}">
                        </div>
                        <div class="ed-field">
                          <label>대체 텍스트 (alt)</label>
                          <input type="text" data-lead="alt" value="${esc(col.leadImage.alt || '')}">
                        </div>
                      </div>
                    </div>
                  </div>
                ` : '<p class="ed-help-text" style="margin:0;">체크하면 상단에 대표 사진이나 책 표지를 넣을 수 있습니다.</p>'}
              </div>
            </section>

            <section class="ed-panel">
              <div class="ed-panel__head">
                <div>
                  <h2>본문 블록 편집 (${col.blocks.length}개)</h2>
                  <p>문단, 인용문, 성경 구절, 명화 이미지를 자유롭게 수정하거나 순서를 바꿀 수 있습니다.</p>
                </div>
              </div>
              ${blocksHtml}
              <div class="ed-add-bar">
                <span class="ed-add-bar__title">+ 맨 아래에 새 블록 추가하기</span>
                <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-add-block="p">일반 문단</button>
                <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-add-block="quote-blue">파란 인용문</button>
                <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-add-block="quote-coral">코랄 강조문</button>
                <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-add-block="scripture">성경 구절 박스</button>
                <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-add-block="artwork">명화·이미지</button>
                <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-add-block="bold-list">굵은 목록</button>
                <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-add-block="highlight-lines">코랄 강조 줄</button>
                <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-add-block="divider">구분선</button>
                <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-add-block="references">참고도서</button>
              </div>
            </section>
          ` : '<div class="ed-panel">칼럼을 추가해 주세요.</div>'}
        </div>
      </div>
    `;

    workspace.querySelectorAll('[data-sel-col]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedColIdx = Number(btn.dataset.selCol);
        renderColumnsTab();
      });
    });

    workspace.querySelector('#btn-add-col').addEventListener('click', () => {
      const slug = 'column-' + Date.now();
      const num = String(cols.length + 1).padStart(2, '0');
      cols.push({
        id: slug,
        section: 'columns',
        slug,
        route: '#/columns/' + slug,
        cornerNumber: num,
        cornerName: '새 칼럼',
        title: '새 칼럼 제목을 입력하세요',
        subtitle: '',
        author: '대영드림아카데미',
        pages: '',
        leadImage: null,
        blocks: [{ type: 'p', text: '여기에 본문 내용을 입력해 주세요.' }]
      });
      state.selectedColIdx = cols.length - 1;
      saveDraft();
      renderColumnsTab();
      showToast('새 칼럼을 추가했어요!');
    });

    if (!col) return;

    workspace.querySelector('#btn-del-col').addEventListener('click', () => {
      if (!confirm(`「${col.title}」 칼럼을 삭제할까요?`)) return;
      cols.splice(state.selectedColIdx, 1);
      state.selectedColIdx = Math.max(0, state.selectedColIdx - 1);
      saveDraft();
      renderColumnsTab();
    });

    workspace.querySelectorAll('[data-col]').forEach((el) => {
      const ev = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        col[el.dataset.col] = el.value;
        if (el.dataset.col === 'section') {
          if (el.value === 'prologue') col.route = '#/prologue';
          else if (el.value === 'person') col.route = '#/person/' + col.slug;
          else col.route = '#/columns/' + col.slug;
        }
        saveDraft();
      });
    });

    workspace.querySelector('#chk-lead-img').addEventListener('change', (e) => {
      col.leadImage = e.target.checked
        ? { src: '', alt: '', caption: '', variant: '' }
        : null;
      saveDraft();
      renderColumnsTab();
    });

    workspace.querySelectorAll('[data-lead]').forEach((el) => {
      const ev = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        if (!col.leadImage) return;
        col.leadImage[el.dataset.lead] = el.value;
        saveDraft();
      });
    });

    workspace.querySelectorAll('[data-block-idx]').forEach((card) => {
      const idx = Number(card.dataset.blockIdx);
      const b = col.blocks[idx];

      card.querySelectorAll('[data-b-field]').forEach((el) => {
        const field = el.dataset.bField;
        const ev = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(ev, () => {
          if (field === 'pContent') {
            if (/<strong|<em>|<br/i.test(el.value)) {
              b.html = el.value;
              delete b.text;
            } else {
              b.text = el.value;
              delete b.html;
            }
          } else if (field === 'quoteText') {
            const lines = el.value.split('\n').filter((l) => l.trim() !== '');
            if (lines.length > 1) {
              b.lines = lines;
              delete b.text;
            } else {
              b.text = el.value;
              delete b.lines;
            }
          } else if (field === 'lines') {
            b.lines = el.value.split('\n').filter((l) => l.trim() !== '');
          } else if (field === 'items') {
            b.items = el.value.split('\n').filter((l) => l.trim() !== '');
          } else if (field === 'scriptureBody') {
            const rawLines = el.value.split('\n').map((l) => l.trim()).filter(Boolean);
            const looksNumbered = rawLines.length > 0 && rawLines.every((l) => /^\d+\s+/.test(l));
            if (looksNumbered) {
              b.verses = rawLines.map((l) => {
                const m = l.match(/^(\d+)\s+(.*)$/);
                return { num: m[1], text: m[2] };
              });
              delete b.text;
            } else {
              b.text = el.value;
              delete b.verses;
            }
          } else {
            b[field] = el.value;
          }
          saveDraft();
          if (field === 'tone') renderColumnsTab();
        });
      });

      card.querySelectorAll('[data-b-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.bAct;
          if (act === 'up') moveItem(col.blocks, idx, idx - 1);
          else if (act === 'down') moveItem(col.blocks, idx, idx + 1);
          else if (act === 'dup') col.blocks.splice(idx + 1, 0, deepClone(b));
          else if (act === 'del') col.blocks.splice(idx, 1);
          saveDraft();
          renderColumnsTab();
        });
      });
    });

    workspace.querySelectorAll('[data-add-block]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.addBlock;
        let newBlock = { type: 'p', text: '' };
        if (kind === 'quote-blue') newBlock = { type: 'quote', tone: 'blue', text: '' };
        else if (kind === 'quote-coral') newBlock = { type: 'quote', tone: 'coral', text: '' };
        else if (kind === 'scripture') newBlock = { type: 'scripture', tone: 'coral', text: '', ref: '' };
        else if (kind === 'artwork') newBlock = { type: 'artwork', src: 'assets/img/columns/', titleKo: '', titleEn: '', alt: '' };
        else if (kind === 'bold-list') newBlock = { type: 'bold-list', items: ['첫째, ', '둘째, '] };
        else if (kind === 'highlight-lines') newBlock = { type: 'highlight-lines', tone: 'coral', lines: [''] };
        else if (kind === 'divider') newBlock = { type: 'divider' };
        else if (kind === 'references') newBlock = { type: 'references', title: '참고도서', items: [''] };
        col.blocks.push(newBlock);
        saveDraft();
        renderColumnsTab();
      });
    });
  }

  // =========================================================
  // TAB 3: 성품만화 · 동화 (06 comics.json)
  // =========================================================
  function renderComicsTab() {
    const works = state.data.comics;
    if (state.selectedComicIdx >= works.length) state.selectedComicIdx = Math.max(0, works.length - 1);
    const work = works[state.selectedComicIdx];

    const listHtml = works.map((w, idx) => `
      <button type="button" class="ed-list-item ${idx === state.selectedComicIdx ? 'is-active' : ''}" data-sel-comic="${idx}">
        <span class="ed-list-item__badge">${esc(w.type)} · 총 ${w.pages.length}쪽</span>
        <span class="ed-list-item__title">${esc(w.title)}</span>
        <span class="ed-list-item__sub">글. ${esc(w.writer)} · 그림. ${esc(w.illustrator)}</span>
      </button>
    `).join('');

    const hasSlot = Boolean(work && work.discussionSlot && work.discussionSlot.enabled);
    const questions = hasSlot ? (work.discussionSlot.questions || []) : [];

    const pagesHtml = work ? work.pages.map((p, idx) => `
      <div class="ed-card-item" data-pg-idx="${idx}">
        <div class="ed-card-item__head">
          <span class="ed-card-item__tag">${p.page}쪽</span>
          <div class="ed-card-item__tools">
            <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-pg-act="up" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="ed-btn ed-btn--xs ed-btn--outline" data-pg-act="down" ${idx === work.pages.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="ed-btn ed-btn--xs ed-btn--danger" data-pg-act="del">삭제</button>
          </div>
        </div>
        <div style="display:flex; gap:12px; align-items:flex-start; flex-wrap:wrap;">
          ${(p.thumb || p.src) ? `<img class="ed-img-preview" src="${esc(p.thumb || p.src)}" alt="">` : ''}
          <div style="flex:1; min-width:220px;">
            <div class="ed-grid ed-grid--2">
              <div class="ed-field">
                <label>원본 이미지 경로</label>
                <input type="text" data-pg-field="src" value="${esc(p.src)}">
              </div>
              <div class="ed-field">
                <label>썸네일 이미지 경로</label>
                <input type="text" data-pg-field="thumb" value="${esc(p.thumb)}">
              </div>
            </div>
            <div class="ed-field">
              <label>장면 설명 (대체 텍스트 alt)</label>
              <input type="text" data-pg-field="alt" value="${esc(p.alt)}">
            </div>
            <div class="ed-field">
              <label>“글로 보기” 대사 · 본문</label>
              <textarea data-pg-field="transcript" rows="3">${esc(p.transcript)}</textarea>
            </div>
          </div>
        </div>
      </div>
    `).join('') : '';

    workspace.innerHTML = `
      <div class="ed-split">
        <aside class="ed-sidebar">
          <div class="ed-sidebar__head">
            <h2>작품 목록 (${works.length})</h2>
            <button type="button" id="btn-add-comic" class="ed-btn ed-btn--xs ed-btn--primary">+ 추가</button>
          </div>
          <div class="ed-list">${listHtml}</div>
        </aside>

        <div>
          ${work ? `
            <section class="ed-panel">
              <div class="ed-panel__head">
                <div>
                  <h2>「${esc(work.title)}」 기본 정보</h2>
                  <p>작품 표지·작가 정보와 동화 끝 대화 질문 박스를 관리합니다.</p>
                </div>
                <button type="button" id="btn-del-comic" class="ed-btn ed-btn--xs ed-btn--danger">작품 삭제</button>
              </div>
              <div class="ed-grid ed-grid--3">
                <div class="ed-field">
                  <label>작품 유형</label>
                  <select data-wk="type">
                    <option value="만화" ${work.type === '만화' ? 'selected' : ''}>만화</option>
                    <option value="동화" ${work.type === '동화' ? 'selected' : ''}>동화</option>
                  </select>
                </div>
                <div class="ed-field">
                  <label>글 작가</label>
                  <input type="text" data-wk="writer" value="${esc(work.writer)}">
                </div>
                <div class="ed-field">
                  <label>그림 작가</label>
                  <input type="text" data-wk="illustrator" value="${esc(work.illustrator)}">
                </div>
              </div>
              <div class="ed-grid ed-grid--2">
                <div class="ed-field">
                  <label>작품 제목</label>
                  <input type="text" data-wk="title" value="${esc(work.title)}">
                </div>
                <div class="ed-field">
                  <label>부제목</label>
                  <input type="text" data-wk="subtitle" value="${esc(work.subtitle || '')}">
                </div>
              </div>
              <div class="ed-field">
                <label>표지 이미지 경로</label>
                <input type="text" data-wk="cover" value="${esc(work.cover)}">
              </div>
              <div class="ed-field">
                <label>작품 소개</label>
                <textarea data-wk="description" rows="2">${esc(work.description || '')}</textarea>
              </div>

              <!-- 동화 끝 대화 질문 박스 -->
              <div class="ed-card-item" style="margin-top:14px;">
                <div class="ed-card-item__head">
                  <label class="ed-check-label">
                    <input type="checkbox" id="chk-discussion" ${hasSlot ? 'checked' : ''}>
                    작품 끝 「함께 이야기해봐요」 대화 질문 박스 표시
                  </label>
                </div>
                ${hasSlot ? `
                  <div class="ed-field">
                    <label>박스 제목</label>
                    <input type="text" id="disc-title" value="${esc(work.discussionSlot.title || '함께 이야기해봐요')}">
                  </div>
                  <div class="ed-field">
                    <label>대화 질문 목록 (한 줄에 질문 하나씩 입력 — 비워두면 안내 문구가 표시됩니다)</label>
                    <textarea id="disc-questions" rows="4" placeholder="예:\n1. 손양원 목사님이 가장 감사했던 이유는 무엇일까요?\n2. 우리 가족이 오늘 서로에게 고맙다고 말하고 싶은 일은 무엇인가요?">${esc(questions.join('\n'))}</textarea>
                  </div>
                ` : '<p class="ed-help-text" style="margin:0;">체크하면 동화를 다 읽은 뒤 아이와 함께 나눌 질문 상자를 넣을 수 있습니다.</p>'}
              </div>
            </section>

            <section class="ed-panel">
              <div class="ed-panel__head">
                <div>
                  <h2>쪽별 이미지 · “글로 보기” 대사 (${work.pages.length}쪽)</h2>
                  <p>각 장의 설명(alt)과 대사 텍스트를 수정하거나 새 페이지를 추가합니다.</p>
                </div>
                <button type="button" id="btn-add-page" class="ed-btn ed-btn--xs ed-btn--primary">+ 쪽 추가</button>
              </div>
              ${pagesHtml}
            </section>
          ` : '<div class="ed-panel">작품을 추가해 주세요.</div>'}
        </div>
      </div>
    `;

    workspace.querySelectorAll('[data-sel-comic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedComicIdx = Number(btn.dataset.selComic);
        renderComicsTab();
      });
    });

    workspace.querySelector('#btn-add-comic').addEventListener('click', () => {
      works.push({
        id: 'work-' + Date.now(),
        type: '동화',
        title: '새 성품동화',
        subtitle: '',
        writer: '김동국',
        illustrator: '',
        pageCount: 1,
        cover: '',
        description: '',
        discussionSlot: { enabled: true, title: '함께 이야기해봐요', placeholder: '', questions: [] },
        pages: [{ page: 1, src: '', thumb: '', alt: '1쪽 장면 설명', transcript: '' }]
      });
      state.selectedComicIdx = works.length - 1;
      saveDraft();
      renderComicsTab();
    });

    if (!work) return;

    workspace.querySelector('#btn-del-comic').addEventListener('click', () => {
      if (!confirm(`「${work.title}」 작품을 삭제할까요?`)) return;
      works.splice(state.selectedComicIdx, 1);
      state.selectedComicIdx = Math.max(0, state.selectedComicIdx - 1);
      saveDraft();
      renderComicsTab();
    });

    workspace.querySelectorAll('[data-wk]').forEach((el) => {
      const ev = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        work[el.dataset.wk] = el.value;
        saveDraft();
      });
    });

    workspace.querySelector('#chk-discussion').addEventListener('change', (e) => {
      if (e.target.checked) {
        work.discussionSlot = work.discussionSlot || {
          enabled: true,
          title: '함께 이야기해봐요',
          placeholder: '편집자 에디터에서 동화 대화 질문을 추가할 수 있습니다.',
          questions: []
        };
        work.discussionSlot.enabled = true;
      } else if (work.discussionSlot) {
        work.discussionSlot.enabled = false;
      }
      saveDraft();
      renderComicsTab();
    });

    const discTitle = workspace.querySelector('#disc-title');
    if (discTitle) {
      discTitle.addEventListener('input', () => {
        work.discussionSlot.title = discTitle.value;
        saveDraft();
      });
    }
    const discQ = workspace.querySelector('#disc-questions');
    if (discQ) {
      discQ.addEventListener('input', () => {
        work.discussionSlot.questions = discQ.value.split('\n').map((s) => s.trim()).filter(Boolean);
        saveDraft();
      });
    }

    function renumberPages() {
      work.pages.forEach((p, i) => { p.page = i + 1; });
      work.pageCount = work.pages.length;
    }

    workspace.querySelector('#btn-add-page').addEventListener('click', () => {
      work.pages.push({ page: work.pages.length + 1, src: '', thumb: '', alt: '', transcript: '' });
      renumberPages();
      saveDraft();
      renderComicsTab();
    });

    workspace.querySelectorAll('[data-pg-idx]').forEach((card) => {
      const idx = Number(card.dataset.pgIdx);
      card.querySelectorAll('[data-pg-field]').forEach((el) => {
        el.addEventListener('input', () => {
          work.pages[idx][el.dataset.pgField] = el.value;
          saveDraft();
        });
      });
      card.querySelectorAll('[data-pg-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.pgAct;
          if (act === 'up') moveItem(work.pages, idx, idx - 1);
          else if (act === 'down') moveItem(work.pages, idx, idx + 1);
          else if (act === 'del') work.pages.splice(idx, 1);
          renumberPages();
          saveDraft();
          renderComicsTab();
        });
      });
    });
  }

  // =========================================================
  // TAB 4: 가정예배지 편집 (07 worship.json)
  // =========================================================
  function renderWorshipTab() {
    const weeks = state.data.worship;
    if (state.selectedWorshipIdx >= weeks.length) state.selectedWorshipIdx = Math.max(0, weeks.length - 1);
    const w = weeks[state.selectedWorshipIdx];

    const listHtml = weeks.map((item, idx) => `
      <button type="button" class="ed-list-item ${idx === state.selectedWorshipIdx ? 'is-active' : ''}" data-sel-w="${idx}">
        <span class="ed-list-item__badge">${esc(item.weekLabel)} · ${esc(item.targetDate)}</span>
        <span class="ed-list-item__title">${esc(item.title)}</span>
        <span class="ed-list-item__sub">🎵 ${esc(item.praise.songTitle)}</span>
      </button>
    `).join('');

    const versesHtml = w ? w.verses.map((v, idx) => `
      <div class="ed-verse-row" data-v-idx="${idx}">
        <input type="text" data-v-field="num" value="${esc(v.num)}" placeholder="절" aria-label="절 번호">
        <textarea data-v-field="text" rows="2" placeholder="말씀 본문">${esc(v.text)}</textarea>
        <button type="button" class="ed-btn ed-btn--xs ed-btn--danger" data-v-del>삭제</button>
      </div>
    `).join('') : '';

    workspace.innerHTML = `
      <div class="ed-split">
        <aside class="ed-sidebar">
          <div class="ed-sidebar__head">
            <h2>주차 목록 (${weeks.length}주)</h2>
            <button type="button" id="btn-add-week" class="ed-btn ed-btn--xs ed-btn--primary">+ 추가</button>
          </div>
          <div class="ed-list">${listHtml}</div>
        </aside>

        <div>
          ${w ? `
            <section class="ed-panel">
              <div class="ed-panel__head">
                <div>
                  <h2>${esc(w.weekLabel)} 가정예배지 편집</h2>
                  <p>말씀, 용어, 묵상, 나눔, 찬양 유튜브 링크, 기도문을 한눈에 수정할 수 있습니다.</p>
                </div>
                <button type="button" id="btn-del-week" class="ed-btn ed-btn--xs ed-btn--danger">이 주차 삭제</button>
              </div>

              <div class="ed-grid ed-grid--3">
                <div class="ed-field">
                  <label>주차 라벨</label>
                  <input type="text" data-w="weekLabel" value="${esc(w.weekLabel)}" placeholder="예: 12월 4주">
                </div>
                <div class="ed-field">
                  <label>기준 날짜 (자동 선택 기준)</label>
                  <input type="date" data-w="targetDate" value="${esc(w.targetDate)}">
                </div>
                <div class="ed-field">
                  <label>쪽수 표기</label>
                  <input type="text" data-w="pages" value="${esc(w.pages)}">
                </div>
              </div>

              <div class="ed-grid ed-grid--2">
                <div class="ed-field">
                  <label>예배 제목</label>
                  <input type="text" data-w="title" value="${esc(w.title)}">
                </div>
                <div class="ed-field">
                  <label>성경 본문 위치</label>
                  <input type="text" data-w="scriptureRef" value="${esc(w.scriptureRef)}" placeholder="예: 시편 44:6-8 (개역개정)">
                </div>
              </div>
            </section>

            <section class="ed-panel">
              <div class="ed-panel__head">
                <div><h2>1. 말씀읽기 & 용어알기</h2></div>
                <button type="button" id="btn-add-verse" class="ed-btn ed-btn--xs ed-btn--primary">+ 절 추가</button>
              </div>
              <div class="ed-field">
                <label>성경 구절 (절 번호 / 말씀)</label>
                ${versesHtml}
              </div>
              <div class="ed-grid ed-grid--2" style="margin-top:14px;">
                <div class="ed-field">
                  <label>용어알기 · 단어</label>
                  <input type="text" data-glossary="term" value="${esc(w.glossary.term)}">
                </div>
                <div class="ed-field">
                  <label>용어알기 · 풀이</label>
                  <textarea data-glossary="definition" rows="3">${esc(w.glossary.definition)}</textarea>
                </div>
              </div>
            </section>

            <section class="ed-panel">
              <div class="ed-panel__head">
                <div>
                  <h2>2. 묵상하기</h2>
                  <p>엔터를 두 번(빈 줄) 띄우면 문단이 자동으로 나뉩니다.</p>
                </div>
              </div>
              <div class="ed-field">
                <textarea id="w-meditation" rows="10">${esc((w.meditation || []).join('\n\n'))}</textarea>
              </div>
            </section>

            <section class="ed-panel">
              <div class="ed-panel__head"><div><h2>3. 나눔하기</h2></div></div>
              <div class="ed-field">
                <label>부모님에게</label>
                <textarea data-sharing="forParents" rows="2">${esc(w.sharing.forParents)}</textarea>
              </div>
              <div class="ed-field">
                <label>함께 이야기해봐요 (1)</label>
                <textarea data-sharing="talk1" rows="2">${esc(w.sharing.talk1)}</textarea>
              </div>
              <div class="ed-field">
                <label>함께 이야기해봐요 (2)</label>
                <textarea data-sharing="talk2" rows="2">${esc(w.sharing.talk2)}</textarea>
              </div>
            </section>

            <section class="ed-panel">
              <div class="ed-panel__head"><div><h2>4. 찬양하기 & 5. 기도하기</h2></div></div>
              <div class="ed-grid ed-grid--2">
                <div class="ed-field">
                  <label>찬양 곡명</label>
                  <input type="text" data-praise="songTitle" value="${esc(w.praise.songTitle)}">
                </div>
                <div class="ed-field">
                  <label>유튜브 링크 (비워두면 사이트에서 버튼이 숨겨집니다)</label>
                  <div class="ed-inline-row">
                    <input type="url" id="praise-url" data-praise="youtubeUrl" value="${esc(w.praise.youtubeUrl || '')}" placeholder="https://youtu.be/...">
                    <button type="button" id="btn-test-yt" class="ed-btn ed-btn--xs ed-btn--outline">▶ 열기</button>
                  </div>
                </div>
              </div>
              <div class="ed-field" style="margin-top:12px;">
                <label>기도하기</label>
                <textarea data-w="prayer" rows="4">${esc(w.prayer)}</textarea>
              </div>
            </section>
          ` : '<div class="ed-panel">주차를 추가해 주세요.</div>'}
        </div>
      </div>
    `;

    workspace.querySelectorAll('[data-sel-w]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedWorshipIdx = Number(btn.dataset.selW);
        renderWorshipTab();
      });
    });

    workspace.querySelector('#btn-add-week').addEventListener('click', () => {
      weeks.push({
        id: 'week-' + Date.now(),
        weekLabel: '새 주차',
        targetDate: new Date().toISOString().slice(0, 10),
        pages: '',
        title: '새 가정예배 제목',
        scriptureRef: '',
        verses: [{ num: '1', text: '' }],
        glossary: { term: '', definition: '' },
        meditation: [''],
        sharing: { forParents: '', talk1: '', talk2: '' },
        praise: { songTitle: '', youtubeUrl: '' },
        prayer: ''
      });
      state.selectedWorshipIdx = weeks.length - 1;
      saveDraft();
      renderWorshipTab();
      showToast('새 가정예배 주차를 추가했어요!');
    });

    if (!w) return;

    workspace.querySelector('#btn-del-week').addEventListener('click', () => {
      if (!confirm(`「${w.weekLabel}」 예배지를 삭제할까요?`)) return;
      weeks.splice(state.selectedWorshipIdx, 1);
      state.selectedWorshipIdx = Math.max(0, state.selectedWorshipIdx - 1);
      saveDraft();
      renderWorshipTab();
    });

    workspace.querySelectorAll('[data-w]').forEach((el) => {
      el.addEventListener('input', () => {
        w[el.dataset.w] = el.value;
        saveDraft();
      });
    });
    workspace.querySelectorAll('[data-glossary]').forEach((el) => {
      el.addEventListener('input', () => {
        w.glossary[el.dataset.glossary] = el.value;
        saveDraft();
      });
    });
    workspace.querySelectorAll('[data-sharing]').forEach((el) => {
      el.addEventListener('input', () => {
        w.sharing[el.dataset.sharing] = el.value;
        saveDraft();
      });
    });
    workspace.querySelectorAll('[data-praise]').forEach((el) => {
      el.addEventListener('input', () => {
        w.praise[el.dataset.praise] = el.value;
        saveDraft();
      });
    });

    workspace.querySelector('#w-meditation').addEventListener('input', (e) => {
      w.meditation = e.target.value.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
      saveDraft();
    });

    workspace.querySelector('#btn-add-verse').addEventListener('click', () => {
      const lastNum = w.verses.length ? Number(w.verses[w.verses.length - 1].num) : 0;
      const nextNum = Number.isFinite(lastNum) && lastNum > 0 ? String(lastNum + 1) : '';
      w.verses.push({ num: nextNum, text: '' });
      saveDraft();
      renderWorshipTab();
    });

    workspace.querySelectorAll('[data-v-idx]').forEach((row) => {
      const idx = Number(row.dataset.vIdx);
      row.querySelectorAll('[data-v-field]').forEach((el) => {
        el.addEventListener('input', () => {
          w.verses[idx][el.dataset.vField] = el.value;
          saveDraft();
        });
      });
      row.querySelector('[data-v-del]').addEventListener('click', () => {
        w.verses.splice(idx, 1);
        saveDraft();
        renderWorshipTab();
      });
    });

    workspace.querySelector('#btn-test-yt').addEventListener('click', () => {
      const url = (w.praise.youtubeUrl || '').trim();
      if (!url) {
        showToast('먼저 유튜브 링크를 입력해 주세요.');
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  }

  // =========================================================
  // Render & Modals & Wiring
  // =========================================================
  function render() {
    document.querySelectorAll('.ed-tab').forEach((btn) => {
      const active = btn.dataset.tab === state.tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    if (state.tab === 'meta') renderMetaTab();
    else if (state.tab === 'columns') renderColumnsTab();
    else if (state.tab === 'comics') renderComicsTab();
    else if (state.tab === 'worship') renderWorshipTab();
  }

  function openModal(id) {
    document.getElementById(id).hidden = false;
  }
  function closeAllModals() {
    document.querySelectorAll('.ed-modal').forEach((m) => { m.hidden = true; });
  }

  function resetToOriginal() {
    if (!confirm('지금까지 임시저장된 수정 내용을 지우고 원본 데이터로 되돌릴까요?')) return;
    localStorage.removeItem(DRAFT_KEY);
    state.data = deepClone(state.original);
    draftBanner.hidden = true;
    statusEl.textContent = '원본으로 복구됨';
    closeAllModals();
    render();
    showToast('원본 데이터로 되돌렸어요.');
  }

  function bindGlobalEvents() {
    document.querySelectorAll('.ed-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.tab;
        render();
      });
    });

    document.getElementById('btn-preview').addEventListener('click', () => {
      saveDraft();
      window.open('index.html?preview=1#/', '_blank');
    });

    document.getElementById('btn-save-dir').addEventListener('click', saveToDirectoryDirect);
    document.getElementById('btn-export').addEventListener('click', () => openModal('modal-export'));
    document.getElementById('btn-import').addEventListener('click', () => openModal('modal-import'));
    document.getElementById('btn-help').addEventListener('click', () => openModal('modal-help'));
    document.getElementById('btn-reset-original').addEventListener('click', resetToOriginal);
    document.getElementById('btn-modal-reset').addEventListener('click', resetToOriginal);

    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', closeAllModals);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllModals();
    });

    // Export modal downloads
    document.querySelectorAll('[data-dl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.dl;
        const file = getExportFiles().find((f) => f.key === key);
        if (file) {
          triggerDownload(file.name, file.content, file.type);
          showToast(`${file.name} 파일을 내려받았어요.`);
        }
      });
    });

    document.getElementById('btn-dl-all').addEventListener('click', () => {
      const files = getExportFiles();
      files.forEach((f, idx) => {
        setTimeout(() => triggerDownload(f.name, f.content, f.type), idx * 240);
      });
      showToast('data 파일 5개를 차례로 내려받습니다. data 폴더에 덮어씌워 주세요!');
    });

    document.getElementById('btn-dl-backup').addEventListener('click', () => {
      const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      triggerDownload(`updream-backup-${d}.json`, JSON.stringify(state.data, null, 2), 'application/json');
      showToast('통합 백업 JSON 파일을 저장했어요.');
    });

    // Import JSON (full backup or individual meta/columns/comics/worship)
    document.getElementById('import-file-input').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const json = JSON.parse(text);
        if (json.meta && Array.isArray(json.columns) && Array.isArray(json.comics) && Array.isArray(json.worship)) {
          state.data = json;
          showToast('통합 백업 데이터를 모두 불러왔어요!');
        } else if (json.magazineTitle && json.sequence) {
          state.data.meta = json;
          showToast('meta.json을 불러왔어요!');
        } else if (Array.isArray(json) && json[0] && json[0].blocks) {
          state.data.columns = json;
          showToast('columns.json을 불러왔어요!');
        } else if (Array.isArray(json) && json[0] && json[0].pages) {
          state.data.comics = json;
          showToast('comics.json을 불러왔어요!');
        } else if (Array.isArray(json) && json[0] && json[0].verses) {
          state.data.worship = json;
          showToast('worship.json을 불러왔어요!');
        } else {
          throw new Error('Unknown JSON structure');
        }
        saveDraft();
        closeAllModals();
        render();
      } catch (_) {
        showToast('올바른 UP-DREAM JSON 파일이 아닙니다.');
      } finally {
        e.target.value = '';
      }
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    bindGlobalEvents();
    try {
      await initData();
      render();
    } catch (err) {
      workspace.innerHTML = '<div class="ed-panel">데이터를 불러오지 못했습니다. 폴더 구조를 확인해 주세요.</div>';
    }
  });
})();
