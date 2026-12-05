# UP-DREAM MAGAZINE (대영드림아카데미 성품매거진 2026년 11–12월호 · 겨울호)

서버와 DB 없이 동작하는 모바일 우선 반응형 정적 웹사이트 + 내장 편집자 에디터입니다.
이 폴더를 그대로 **Netlify Drop** 또는 **GitHub Pages**에 올리면 즉시 배포됩니다.

## 파일 구성
- `index.html`: 독자용 매거진 메인 사이트 (겨울 배경 · 눈송이 효과 토글 · 다크모드 지원)
- `editor.html`: **편집자 에디터** (코드 수정 없이 브라우저에서 글·이미지·찬양 링크·새 주차/새 칼럼 편집 가능)
- `assets/css/`: `style.css`(겨울 테마 디자인), `print.css`(인쇄/PDF 저장), `editor.css`(에디터 화면)
- `assets/js/`: `app.js`, `viewer.js`, `worship.js`, `editor.js`
- `assets/img/`: 겨울 상·하단 일러스트 SVG, WebP 최적화 사진·명화·만화·동화 이미지
- `data/`: 콘텐츠 데이터 (`meta.json`, `columns.json`, `comics.json`, `worship.json`, `fallback-data.js`)

## 편집자 에디터 사용법 (3단계)
1. 폴더 안의 `editor.html`을 열거나, 배포된 사이트 맨 아래 푸터의 **「✏️ 편집자 에디터」**를 클릭합니다.
2. 상단 탭(기본 정보 / 칼럼 / 만화·동화 / 가정예배지)에서 내용을 수정하고 **「👁️ 사이트 미리보기」**로 확인합니다.
3. 저장 후 반영하기:
   - **Chrome·Edge**: **「📂 폴더에 바로 저장」**을 눌러 `updream-magazine/data` 폴더를 선택하면 5개 파일이 한 번에 저장됩니다.
   - **그 외 브라우저**: **「💾 파일 다운로드」**에서 5개 파일을 내려받아 `data` 폴더에 덮어씌웁니다.
   - 저장이 끝난 `updream-magazine` 폴더를 Netlify Drop 또는 GitHub Pages에 다시 올리면 사이트에 바로 반영됩니다.
