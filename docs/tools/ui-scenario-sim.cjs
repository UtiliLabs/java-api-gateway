// 관리자 UI 전 메뉴 업무 시나리오 시뮬레이션(검토 HTML, Mock 대역).
// 메뉴 진입 → 목록(컬럼·행·검색·감사열·일시 형식) → 상세 → 목록 복귀 → 신규 등록 열기/취소를 실제 브라우저로 조작하고
// 내부 용어·빈값(undefined/null/NaN)·가로 넘침·콘솔 오류를 수집한다. Mock 통과는 실제 서버 인수가 아니다.
// 사용: node docs/tools/ui-scenario-sim.cjs <out.json> [WxH]
const path = require('path');
const fs = require('fs');
const root = path.resolve(__dirname, '../..');
const {chromium} = require(path.join(root, '.jag-local/qa-runtime/node_modules/playwright-core'));
const HTML = 'file:///' + path.join(root, 'admin-ui/index.html').split(path.sep).join('/');
const out = process.argv[2] || path.join(root, '.jag-local/ui-scenario-sim.json');
const [W, H] = (process.argv[3] || '1440x900').split('x').map(Number);
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
// 운영자 화면에 노출되면 안 되는 내부 용어(괄호 안 보조 표기는 허용).
const TERM =
  /(?<![(\w])(Generation|generation|ACK|Revision|revision|boot|digest|fence|epoch|snapshot|Mock|mock|fixture|candidate|HALF_OPEN|RECOVERING|UNKNOWN|PENDING|undefined|null|NaN|\[object)(?![\w)])|시안|검토용|원천 미제공|가상 표본/;
const STAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{3})?$/;
const AUDIT = ['수정자', '수정일시', '등록자', '등록일시'];

(async () => {
  const browser = await chromium.launch({executablePath: CHROME});
  const page = await browser.newPage({viewport: {width: W, height: H}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(HTML);
  await page.click('button:has-text("로그인")');
  await page.waitForSelector('nav[aria-label="주 메뉴"]');
  const expand = async () => {
    for (let i = 0; i < 6; i++) {
      const closed = await page.$$('nav[aria-label="주 메뉴"] button[aria-expanded="false"]');
      if (!closed.length) break;
      for (const c of closed) await c.click();
    }
  };
  await expand();
  const names = await page.$$eval('nav[aria-label="주 메뉴"] button.nav-item', b => b.map(x => x.textContent.trim()));
  const brand = await page.$eval('.side-brand', e => e.textContent.replace(/\s+/g, ' ').trim());
  const report = {viewport: `${W}x${H}`, brand, menus: names.length, screens: []};
  const settle = () => page.waitForTimeout(250);
  const mainText = () => page.evaluate(() => document.querySelector('main')?.innerText || '');
  const terms = async tag => {
    const t = await mainText();
    return t
      .split('\n')
      .filter(l => TERM.test(l))
      .map(l => `${tag}: ${l.trim().slice(0, 120)}`);
  };
  const overflow = () =>
    page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
  for (const name of names) {
    const before = errors.length;
    const r = {name, issues: [], notes: []};
    await expand();
    await page.click(`nav[aria-label="주 메뉴"] button.nav-item:text-is("${name}")`);
    await settle();
    r.title = await page.$eval('main h1', e => e.textContent.trim()).catch(() => '');
    if (r.title !== name) r.issues.push(`제목 불일치: 메뉴 "${name}" / 화면 "${r.title}"`);
    r.breadcrumb = await page.$eval('.breadcrumb', e => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
    const table = await page.$('main table');
    if (table) {
      r.columns = await page.$$eval('main table:first-of-type thead th', t =>
        t.map(x => x.textContent.replace(/[▲▼↕]/g, '').trim())
      );
      r.rows = await page.$$eval('main table:first-of-type tbody tr', t => t.length);
      if (r.columns.some(c => !c)) r.notes.push('빈 컬럼 제목(선택/체크 열일 수 있음)');
      // 감사열 순서: 있으면 끝 4열이 수정자→수정일시→등록자→등록일시, 로그성 목록은 마지막 열이 등록일시.
      const at = r.columns.filter(c => AUDIT.includes(c));
      if (at.length === 4 && r.columns.slice(-4).join() !== AUDIT.join())
        r.issues.push('감사열 순서 위반: ' + r.columns.slice(-4).join(','));
      // 04 U82: 등록일시·수정일시는 기본 표시, 등록자만 기본 숨김이다. 기본 표시는 '수정자·수정일시·등록일시'
      // 또는 '수정일시·등록일시'(흐름 열이 많은 거래 목록은 수정자 숨김)이고 끝 열 순서를 지킨다.
      // 이력 목록(등록일시만)은 대상이 아니다: 수정일시가 있는 관리 목록만 본다.
      if (r.columns.includes('수정일시') && at.length < 4 && !['수정자,수정일시,등록일시', '수정일시,등록일시'].includes(at.join()))
        r.issues.push('감사열 일부만 존재: ' + at.join(','));
      else if (at.length && at.length < 4 && r.columns.slice(-at.length).join() !== at.join())
        r.issues.push('감사열 순서 위반: ' + r.columns.slice(-at.length).join(','));
      // 일시 형식 검사
      const idx = r.columns.map((c, i) => (/일시$/.test(c) ? i : -1)).filter(i => i >= 0);
      if (idx.length) {
        const bad = await page.$$eval(
          'main table:first-of-type tbody tr',
          (trs, idx) =>
            trs.flatMap(tr => idx.map(i => tr.children[i]?.textContent.trim() || '')).filter(v => v && v !== '—'),
          idx
        );
        const wrong = bad.filter(v => !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{3})?$/.test(v));
        if (wrong.length) r.issues.push(`일시 형식 위반 ${wrong.length}건 예: ${wrong.slice(0, 3).join(' / ')}`);
      }
      r.pageSizeOk = r.rows <= 10 || !!(await page.$('main .pagination, main [aria-label*="페이지"]')) ? true : false;
      // 공통 페이지 목록(페이지 번호가 있는 표)만 기본 20건(04 U90)을 검사한다. 대시보드·정책 표 같은 고정 표는 제외.
      r.hasPager = !!(await page.$('main .page-numbers'));
      if (r.rows > 20 && r.hasPager) r.issues.push(`한 페이지 ${r.rows}행(기본 20건 초과)`);
    } else r.notes.push('표 없음(대시보드/폼형 화면)');
    r.searchSlots = await page.$$eval('main .search-slot', s => s.length);
    if (r.searchSlots > 3) r.issues.push(`기본 검색 조건 ${r.searchSlots}개(3개 초과)`);
    r.buttons = await page.$$eval('main button:not([disabled])', b =>
      [...new Set(b.map(x => x.textContent.trim()).filter(Boolean))].slice(0, 25)
    );
    r.terms = await terms('목록');
    r.overflow = await overflow();
    if (r.overflow > 0) r.issues.push(`가로 넘침 ${r.overflow}px`);
    // 상세 진입·복귀
    const ident = await page.$('main tbody tr .record-identity');
    if (ident) {
      const id = (await ident.textContent()).trim();
      await ident.click();
      await settle();
      r.detail = {
        id,
        heading: await page.$eval('main h2, main h3', e => e.textContent.trim()).catch(() => ''),
        fields: await page.$$eval('main dt', d => d.length),
        buttons: await page.$$eval('main button:not([disabled])', b =>
          [...new Set(b.map(x => x.textContent.trim()).filter(Boolean))].slice(0, 20)
        )
      };
      r.terms.push(...(await terms('상세')));
      const emptyDd = await page.$$eval('main dd', d => d.filter(x => !x.textContent.trim()).length);
      if (emptyDd) r.issues.push(`상세 빈 값 ${emptyDd}개(— 또는 사유 표시 필요)`);
      const back = await page.$('main button:text-is("목록으로")');
      if (back) {
        await back.click();
        await settle();
        if (!(await page.$('main tbody tr .record-identity'))) r.issues.push('목록으로 복귀 후 목록 미표시');
      } else r.issues.push('상세에 "목록으로" 없음');
    }
    // 신규 등록 열기 → 취소/목록 복귀
    const create = await page.$('main button:has-text("신규 등록")');
    if (create && (await create.isEnabled())) {
      await create.click();
      await settle();
      // 04 U89: 거래 등록 관리의 [＋ 신규 등록]도 다른 메뉴처럼 바로 등록 양식을 연다(거래 종류 선택 없음).
      r.form = {
        inputs: await page.$$eval('main input:not([type=checkbox]):not([type=radio]), main select, main textarea', x => x.length),
        required: await page.$$eval('main [aria-required="true"], main input[required], main .required', x => x.length)
      };
      r.terms.push(...(await terms('등록')));
      const cancel =
        (await page.$('main button:text-is("취소")')) || (await page.$('main button:text-is("목록으로")'));
      if (cancel) {
        await cancel.click();
        await settle();
        const dlg = await page.$('[role="alertdialog"] button.primary, [role="dialog"] button.primary');
        if (dlg) {
          await dlg.click();
          await settle();
        }
      } else r.issues.push('신규 등록 화면에 취소/목록으로 없음');
    }
    r.errors = errors.slice(before);
    if (r.errors.length) r.issues.push(`콘솔 오류 ${r.errors.length}건`);
    if (r.terms.length) r.issues.push(`내부 용어 ${r.terms.length}줄`);
    report.screens.push(r);
  }
  report.issueCount = report.screens.reduce((a, s) => a + s.issues.length, 0);
  fs.writeFileSync(out, JSON.stringify(report, null, 1), 'utf8');
  for (const s of report.screens)
    console.log(`${s.issues.length ? 'CHECK' : 'PASS '} ${s.name}${s.issues.length ? ' — ' + s.issues.join(' | ') : ''}`);
  console.log(`brand=${brand} menus=${report.menus} issues=${report.issueCount}`);
  await browser.close();
})();
