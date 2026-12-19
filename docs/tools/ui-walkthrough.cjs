/*
 * 관리자 UI 전체 메뉴 순회 검수 (내부 전용 로컬 도구).
 *
 * 대상: admin-ui/index.html (review 대역 + 동일 src TSX/CSS, React 19 번들). Mock 결과이며 실제 서버·인가 합격이 아니다.
 * 수행: 로그인 → 모든 메뉴 그룹 펼침 → 각 업무 화면 진입 → 제목·경로·검색 조건·컬럼·건수·가로 넘침·콘솔 오류 수집
 *       → 첫 행 상세 진입·복귀 → 화면 캡처(선택).
 * 실행: node docs/tools/ui-walkthrough.cjs <출력 디렉터리> [폭x높이,...] [--shots]
 * 의존: .jag-local/qa-runtime/node_modules/playwright-core, 로컬 Chrome(CHROME_PATH로 변경 가능).
 */
const path = require('node:path');
const fs = require('node:fs');
const ROOT = path.resolve(__dirname, '../..');
const {chromium} = require(path.join(ROOT, '.jag-local/qa-runtime/node_modules/playwright-core'));
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const HTML = 'file:///' + path.join(ROOT, 'admin-ui/index.html').split(path.sep).join('/');

const out = path.resolve(process.argv[2] || path.join(ROOT, '.jag-local/walkthrough'));
const sizes = (process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : '1366x768').split(',').map(s => s.split('x').map(Number));
const shots = process.argv.includes('--shots');
fs.mkdirSync(out, {recursive: true});

/** 로그인 후 모든 메뉴 그룹을 펼친다. 반환: 업무 메뉴 버튼 이름 목록(문서 순서). */
async function login(page) {
  await page.goto(HTML);
  await page.click('button:has-text("로그인")');
  await page.waitForSelector('nav[aria-label="주 메뉴"]');
  await expandAll(page);
  return page.$$eval('nav[aria-label="주 메뉴"] button.nav-item', bs => bs.map(b => b.textContent.trim()));
}
async function expandAll(page) {
  for (let i = 0; i < 6; i++) {
    const closed = await page.$$('nav[aria-label="주 메뉴"] button[aria-expanded="false"]');
    if (!closed.length) break;
    for (const c of closed) await c.click();
    await page.waitForTimeout(100);
  }
}
/** 현재 화면의 구조 정보를 수집한다. */
function collect(page) {
  return page.evaluate(() => {
    const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
    const main = document.querySelector('main') || document.body;
    const visible = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) && getComputedStyle(el).visibility !== 'hidden';
    const tables = [...main.querySelectorAll('table')].filter(visible);
    // 공통 검색 영역(.list-search: 목록 검색, .history-search: 이력 기간 검색)의 기본 조건과 버튼 배치를 수집한다.
    const filters = [...main.querySelectorAll('.list-search, .history-search')].filter(visible).map(bar => ({
      cls: bar.className,
      fields: [...bar.querySelectorAll('.search-slot, .list-search > label')].filter(visible).map(slot => {
        const chosen = slot.querySelector('.search-field');
        const fixed = slot.querySelector('.search-field-label');
        const name = chosen ? chosen.options[chosen.selectedIndex]?.textContent : fixed ? text(fixed) : text(slot).slice(0, 30);
        const input = slot.querySelector('.search-value, select:not(.search-field), input');
        return name + (input ? ' [' + (input.type || input.tagName.toLowerCase()) + ']' : '');
      }),
      buttons: [...bar.querySelectorAll('button')].filter(visible).map(text),
      height: Math.round(bar.getBoundingClientRect().height)
    }));
    return {
      heading: text(main.querySelector('h1, h2')),
      breadcrumb: text(document.querySelector('.breadcrumb, [aria-label="현재 위치"]')),
      filters,
      tables: tables.map(t => ({
        columns: [...t.querySelectorAll('thead th')].map(text),
        rows: t.querySelectorAll('tbody tr').length,
        firstRow: [...(t.querySelector('tbody tr')?.querySelectorAll('td') || [])].map(td => text(td).slice(0, 40))
      })),
      resultCount: text(main.querySelector('.list-meta span')),
      buttons: [...main.querySelectorAll('button')].filter(visible).map(text).filter(Boolean).slice(0, 60),
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      clipped: [...main.querySelectorAll('label, button, th')].filter(e => visible(e) && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible').map(text).slice(0, 10)
    };
  });
}

(async () => {
  const browser = await chromium.launch({executablePath: CHROME});
  const report = {html: HTML, generatedAt: new Date().toISOString(), sizes: sizes.map(s => s.join('x')), screens: []};
  for (const [width, height] of sizes) {
    const page = await browser.newPage({viewport: {width, height}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const names = await login(page);
    for (const name of ['대시보드', ...names.filter(n => n !== '대시보드')]) {
      const before = errors.length;
      await expandAll(page);
      await page.click(`nav[aria-label="주 메뉴"] button.nav-item:text-is("${name}")`);
      await page.waitForTimeout(350);
      const info = await collect(page);
      const tag = `${width}x${height}`;
      const slug = String(report.screens.filter(s => s.size === tag).length).padStart(2, '0');
      if (shots) await page.screenshot({path: path.join(out, `${tag}-${slug}.png`), fullPage: false});
      // 첫 업무 행 상세 진입 → 목록 복귀
      let detail = null;
      const identity = await page.$('main tbody tr.record-row .identity-cell button, main tbody tr .record-identity');
      if (identity) {
        await identity.click();
        await page.waitForTimeout(300);
        detail = await page.evaluate(() => {
          const t = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
          const main = document.querySelector('main') || document.body;
          return {
            heading: t(main.querySelector('.record-page h2, .record-page h1, [role="dialog"] h2, h2')),
            sections: [...main.querySelectorAll('h3, legend')].map(t).slice(0, 20),
            fields: main.querySelectorAll('dt, .field-label').length,
            actions: [...main.querySelectorAll('.record-page button, [role="dialog"] button')].map(t).filter(Boolean).slice(0, 20)
          };
        });
        if (shots) await page.screenshot({path: path.join(out, `${tag}-${slug}-detail.png`), fullPage: false});
        const back = await page.$('button:text-is("목록으로"), button:text-is("닫기")');
        if (back) { await back.click(); await page.waitForTimeout(200); }
      }
      report.screens.push({size: tag, slug, name, ...info, detail, errors: errors.slice(before)});
    }
    await page.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(out, 'walkthrough.json'), JSON.stringify(report, null, 1));
  const errorCount = report.screens.reduce((n, s) => n + s.errors.length, 0);
  const overflow = report.screens.filter(s => s.overflowX > 0).map(s => `${s.size} ${s.name} +${s.overflowX}px`);
  console.log(`screens=${report.screens.length} consoleErrors=${errorCount} horizontalOverflow=${overflow.length}`);
  if (overflow.length) console.log(overflow.join('\n'));
})().catch(e => { console.error(e); process.exit(1); });
